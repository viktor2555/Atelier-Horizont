/**
 * audio.js — apresentação em áudio: locução + trilha ambiente suave, com fade in / fade out.
 *
 * LOCUÇÃO
 *  1) Os arquivos de CONFIG.audio.narration.tracks tocam uma vez, em sequência,
 *     cada um com fade in e fade out reais (GainNode). Depois fica só o som ambiente.
 *  2) Senão, o navegador lê o texto (Web Speech API) com uma voz pt-BR. O fade é feito
 *     frase a frase: as primeiras frases começam mais baixas e as últimas terminam mais baixas.
 *
 * TRILHA (gerada ao vivo com Web Audio, sem arquivo, sem emendas no loop)
 *  - pad de acordes lentos (Cmaj9 → Am9 → Fmaj7 → G6/9), osciladores levemente desafinados
 *  - notas de "sino" esparsas numa escala pentatônica
 *  - vento: ruído rosa filtrado, com movimento lento
 *  - reverberação gerada (sala grande) + filtro passa-baixa para ficar macio
 *  - "ducking": a música abaixa um pouco enquanto a voz fala
 *
 * Navegadores só liberam som depois de um clique/toque: chame start() dentro de um evento de clique.
 */

const midiToHz = (m) => 440 * 2 ** ((m - 69) / 12);

export function createAudio(cfg) {
  let ctx = null;
  let master, musicBus, voiceBus;
  let started = false;
  let muted = false;
  let chordTimer = 0, bellTimer = 0;
  let chordIndex = 0;
  let voiceState = 'idle';           // idle | playing | done
  let voiceSource = null;
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn({ started, muted, voiceState }));

  // ------------------------------------------------------------ grafo de áudio
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // compressor suave evita picos quando voz e música somam
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.4;
    comp.connect(master);

    voiceBus = ctx.createGain();
    voiceBus.gain.value = 0;
    voiceBus.connect(comp);

    musicBus = ctx.createGain();
    musicBus.gain.value = cfg.music.volume;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 2200; tone.Q.value = 0.3;
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(4.5, 2.4);
    const wet = ctx.createGain(); wet.gain.value = 0.65;
    const dry = ctx.createGain(); dry.gain.value = 0.55;
    musicBus.connect(tone);
    tone.connect(dry).connect(comp);
    tone.connect(reverb).connect(wet).connect(comp);
  }

  /** Resposta de impulso estéreo: ruído com decaimento exponencial (reverb de sala grande) */
  function impulse(seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
    return buf;
  }

  // ------------------------------------------------------------ trilha
  const CHORDS = [
    [48, 55, 59, 64, 74],   // Cmaj9
    [45, 52, 55, 60, 71],   // Am9
    [41, 48, 52, 57, 67],   // Fmaj7 (add9)
    [43, 50, 57, 62, 64],   // G6/9
  ];
  const BELLS = [72, 74, 76, 79, 81, 84, 86, 88];   // pentatônica de Dó, região aguda
  const CHORD_SECONDS = 9;

  function padNote(midi, when, dur, level) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(level, when + 3.2);            // ataque lento
    g.gain.setValueAtTime(level, when + dur - 4);
    g.gain.linearRampToValueAtTime(0, when + dur);                // soltura longa
    g.connect(musicBus);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = (Math.random() - 0.5) * 0.7; pan.connect(g); }
    for (const [type, cents, mul] of [['sine', -4, 1], ['triangle', 5, 0.35]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = midiToHz(midi);
      o.detune.value = cents;
      const og = ctx.createGain(); og.gain.value = mul;
      o.connect(og).connect(pan || g);
      o.start(when); o.stop(when + dur + 0.1);
    }
  }

  function playChord() {
    if (!ctx || ctx.state !== 'running') return;
    const when = ctx.currentTime + 0.05;
    const notes = CHORDS[chordIndex++ % CHORDS.length];
    notes.forEach((m, i) => padNote(m, when + i * 0.12, CHORD_SECONDS + 4, i === 0 ? 0.05 : 0.032));
  }

  function playBell() {
    if (ctx && ctx.state === 'running') {
      const when = ctx.currentTime + 0.05;
      const f = midiToHz(BELLS[Math.floor(Math.random() * BELLS.length)]);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(0.022, when + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 5);
      g.connect(musicBus);
      for (const [mul, lvl] of [[1, 1], [2.01, 0.25], [3.98, 0.08]]) {   // parciais de sino
        const o = ctx.createOscillator();
        o.type = 'sine'; o.frequency.value = f * mul;
        const og = ctx.createGain(); og.gain.value = lvl;
        o.connect(og).connect(g);
        o.start(when); o.stop(when + 5.2);
      }
    }
    bellTimer = setTimeout(playBell, 4500 + Math.random() * 6000);
  }

  function startWind() {
    // ruído rosa (filtro de Paul Kellet) em loop de 6 s
    const len = ctx.sampleRate * 6;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;    b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;    b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.value = cfg.music.windLevel;
    // LFO lento: o "vento" sobe e desce
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 260;
    lfo.connect(lfoAmt).connect(bp.frequency);
    src.connect(bp).connect(g).connect(musicBus);
    src.start(); lfo.start();
  }

  function startMusic() {
    playChord();
    chordTimer = setInterval(playChord, CHORD_SECONDS * 1000);
    bellTimer = setTimeout(playBell, 3000);
    startWind();
  }

  // ------------------------------------------------------------ locução
  /** Abaixa (on=true) ou devolve a trilha. level = fração do volume durante a voz */
  function duck(on, level = cfg.music.duckTo) {
    const t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(cfg.music.volume * (on ? level : 1), t + (on ? 1.2 : 3));
  }

  function voiceEnded() {
    voiceState = 'done';
    duck(false);
    emit();
  }

  const bufferCache = new Map();
  async function loadTrack(url) {
    if (!bufferCache.has(url)) {
      bufferCache.set(url, fetch(url).then((res) => {
        if (!res.ok) throw new Error(`${url}: ${res.status}`);
        return res.arrayBuffer();
      }).then((data) => ctx.decodeAudioData(data)));
    }
    return bufferCache.get(url);
  }

  /** Toca uma faixa com fade in/out e chama onDone ao terminar */
  function playBuffer(buf, track, onDone) {
    const n = cfg.narration;
    voiceSource = ctx.createBufferSource();
    voiceSource.buffer = buf;
    voiceSource.connect(voiceBus);
    const t = ctx.currentTime + 0.05;
    const end = t + buf.duration;
    const fi = Math.min(n.fadeIn, buf.duration / 3);
    const fo = Math.min(n.fadeOut, buf.duration / 3);
    voiceBus.gain.cancelScheduledValues(t);
    voiceBus.gain.setValueAtTime(0, t);
    voiceBus.gain.linearRampToValueAtTime(1, t + fi);          // fade in
    voiceBus.gain.setValueAtTime(1, end - fo);
    voiceBus.gain.linearRampToValueAtTime(0, end);              // fade out
    duck(true, track.duckTo ?? cfg.music.duckTo);
    voiceSource.onended = onDone;
    voiceSource.start(t);
  }

  let sequenceId = 0;
  /** Toca as locuções em sequência; se nenhuma carregar, usa a voz do navegador */
  async function playNarration() {
    const id = ++sequenceId;                 // cancela uma sequência anterior (botão ↻)
    voiceState = 'playing';
    emit();
    const tracks = cfg.narration.tracks || [];
    let played = 0;

    const next = async (i) => {
      if (id !== sequenceId) return;
      if (i >= tracks.length) {
        if (played === 0) speakText(cfg.narration.text);
        else voiceEnded();
        return;
      }
      try {
        const buf = await loadTrack(tracks[i].url);
        if (id !== sequenceId) return;
        if (i + 1 < tracks.length) loadTrack(tracks[i + 1].url).catch(() => {}); // pré-carrega a próxima
        played++;
        playBuffer(buf, tracks[i], () => {
          if (id !== sequenceId) return;
          setTimeout(() => next(i + 1), (cfg.narration.gap ?? 1) * 1000);
        });
      } catch (err) {
        console.warn('[audio] faixa não carregou, pulando:', err);
        next(i + 1);
      }
    };
    next(0);
  }

  function pickVoice() {
    const voices = speechSynthesis.getVoices();
    const pt = voices.filter((v) => /^pt(-|_)BR/i.test(v.lang));
    const pool = pt.length ? pt : voices.filter((v) => /^pt/i.test(v.lang));
    for (const hint of cfg.narration.preferVoices) {
      const v = pool.find((x) => x.name.toLowerCase().includes(hint.toLowerCase()));
      if (v) return v;
    }
    return pool[0] || null;
  }

  function speakText(text) {
    if (!('speechSynthesis' in window)) { voiceEnded(); return; }
    const go = () => {
      const voice = pickVoice();
      const parts = text.match(/[^.!?]+[.!?]*/g).map((s) => s.trim()).filter(Boolean);
      const ramp = (k) => Math.min(1, 0.4 + k * 0.3);   // 0.4 → 0.7 → 1.0
      speechSynthesis.cancel();
      duck(true);
      voiceBus.gain.value = 1;
      parts.forEach((part, i) => {
        const u = new SpeechSynthesisUtterance(part);
        u.lang = 'pt-BR';
        if (voice) u.voice = voice;
        u.rate = cfg.narration.rate;
        u.pitch = cfg.narration.pitch;
        // fade in nas primeiras frases e fade out nas últimas
        u.volume = muted ? 0 : Math.min(ramp(i), ramp(parts.length - 1 - i));
        if (i === parts.length - 1) { u.onend = voiceEnded; u.onerror = voiceEnded; }
        speechSynthesis.speak(u);
      });
    };
    // a lista de vozes carrega de forma assíncrona em alguns navegadores
    if (speechSynthesis.getVoices().length) go();
    else {
      let done = false;
      const once = () => { if (!done) { done = true; go(); } };
      speechSynthesis.addEventListener('voiceschanged', once, { once: true });
      setTimeout(once, 800);
    }
  }

  // ------------------------------------------------------------ controle geral
  function fadeMaster(to, seconds) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(to, t + seconds);
  }

  /** Inicia tudo (chamar dentro de um clique). Música entra em fade in; voz entra depois. */
  function start() {
    if (started) { if (muted) setMuted(false); return; }
    build();
    ctx.resume();
    started = true;
    muted = false;
    startMusic();
    fadeMaster(1, cfg.music.fadeIn);                 // fade in geral
    setTimeout(playNarration, cfg.narration.delay * 1000);   // única vez por visita
    emit();
  }

  function setMuted(value) {
    if (!started) { if (!value) start(); return; }
    muted = value;
    if (muted) {
      fadeMaster(0, 1.2);                            // fade out
      if (window.speechSynthesis?.speaking) speechSynthesis.pause();
      setTimeout(() => { if (muted) ctx.suspend(); }, 1300);
    } else {
      ctx.resume().then(() => fadeMaster(1, 1.8));  // fade in
      if (window.speechSynthesis?.paused) speechSynthesis.resume();
    }
    emit();
  }

  /** Ouvir a locução de novo */
  function replayVoice() {
    if (!started) { start(); return; }
    if (muted) setMuted(false);
    if (voiceSource) {
      voiceSource.onended = null;   // não dispara o "fim" da locução antiga
      try { voiceSource.stop(); } catch { /* já parou */ }
    }
    window.speechSynthesis?.cancel();
    playNarration();
  }

  // pausa quando a aba vai para segundo plano e volta com fade in
  document.addEventListener('visibilitychange', () => {
    if (!started || muted) return;
    if (document.hidden) { fadeMaster(0, 0.4); setTimeout(() => document.hidden && ctx.suspend(), 450); }
    else ctx.resume().then(() => fadeMaster(1, 1.5));
  });

  return {
    start, setMuted, replayVoice,
    toggle() { setMuted(started ? !muted : false); },
    onChange(fn) { listeners.add(fn); fn({ started, muted, voiceState }); },
    get started() { return started; },
    get muted() { return muted; },
  };
}
