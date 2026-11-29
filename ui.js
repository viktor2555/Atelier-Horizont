/**
 * ui.js — interface 2D: painéis de conteúdo, bússola, loader, toast e formulário.
 * Nada aqui sabe de Three.js; recebe só ângulos e ids.
 */

export function createUI({ onNavigate, onExplore }) {
  const $ = (s) => document.querySelector(s);
  const panel = $('#panel');
  const sections = [...panel.querySelectorAll('[data-panel]')];
  const loader = $('#loader');
  const loaderFill = $('#loader-fill');
  const loaderText = $('#loader-text');
  const toastEl = $('#toast');
  const hint = $('#hint');
  const compass = $('.compass');
  const compassMarks = $('.compass__marks');
  let current = null;
  let closeTimer = 0;
  let toastTimer = 0;

  // ---------------- Letras com brilho ao passar o mouse
  // Quebra o texto em <span class="char"> por letra (palavras ficam inteiras na quebra de linha).
  // Leitores de tela continuam lendo o texto original via aria-label.
  function splitLetters(el) {
    const text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    el.textContent = '';
    text.split(/(\s+)/).forEach((part) => {
      if (/^\s+$/.test(part)) { el.append(' '); return; }
      const word = document.createElement('span');
      word.className = 'word';
      word.setAttribute('aria-hidden', 'true');
      for (const ch of part) {
        const c = document.createElement('span');
        c.className = 'char';
        c.textContent = ch;
        word.append(c);
      }
      el.append(word);
    });
  }
  document.querySelectorAll('.panel h1, .panel h2, .panel__kicker, .brand__name, .facts strong')
    .forEach(splitLetters);

  // ---------------- Painel: fade in / fade out
  const FADE = 320;          // ms — mesmo tempo do CSS (--fade)
  let swapTimer = 0;
  let openTimer = 0;

  function showSection(id) {
    const section = sections.find((s) => s.dataset.panel === id);
    sections.forEach((s) => s.classList.toggle('is-current', s === section));
    // escalona a entrada dos elementos do quadro
    [...section.children].forEach((child, i) => child.style.setProperty('--i', i));
    panel.scrollTop = 0;
  }

  /**
   * Abre um quadro. Se outro já estiver aberto, ele some (fade out) na hora
   * e o novo aparece (fade in) depois de `delay` ms — enquanto a câmera gira.
   */
  function openPanel(id, delay = 0) {
    if (!sections.some((s) => s.dataset.panel === id)) return;
    clearTimeout(closeTimer); clearTimeout(swapTimer); clearTimeout(openTimer);
    const wasOpen = panel.classList.contains('is-open');

    if (wasOpen && current !== id) {
      panel.classList.add('is-swapping');                 // conteúdo atual: fade out
      swapTimer = setTimeout(() => {
        showSection(id);
        panel.classList.remove('is-swapping');            // conteúdo novo: fade in
      }, Math.max(delay, FADE));
    } else if (!wasOpen) {
      openTimer = setTimeout(() => {
        showSection(id);
        panel.hidden = false;
        panel.classList.remove('is-swapping');
        requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('is-open')));
      }, delay);
    }
    current = id;
  }

  function closePanel() {
    clearTimeout(swapTimer); clearTimeout(openTimer);
    panel.classList.remove('is-open');                    // quadro inteiro: fade out
    closeTimer = setTimeout(() => { panel.hidden = true; }, 550);
    current = null;
  }

  panel.querySelector('.panel__close').addEventListener('click', closePanel);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && current) closePanel(); });
  panel.querySelector('[data-action="explore"]')?.addEventListener('click', () => {
    closePanel();
    onExplore?.();
  });

  // Botões que levam a outro item do menu (ex.: "Fale conosco" → contato)
  panel.querySelectorAll('[data-goto]').forEach((b) =>
    b.addEventListener('click', () => onNavigate(b.dataset.goto)));

  // ---------------- Formulário de contato
  // Envia por AJAX para o FormSubmit (https://formsubmit.co), que repassa ao e-mail do atributo data-email.
  // Se o envio for bloqueado (sem internet, bloqueador, ou página de pré-visualização),
  // abre o programa de e-mail do visitante com a mensagem já preenchida.
  const form = $('#contact-form');
  const status = $('#form-status');
  const sendBtn = form.querySelector('[type="submit"]');
  const to = form.dataset.email;

  const setStatus = (text, kind = '') => {
    status.textContent = text;
    status.className = `form__status ${kind ? `is-${kind}` : ''}`;
  };

  function mailtoLink(data) {
    const subject = data.get('assunto') || `Contato pelo site — ${data.get('nome')}`;
    const body = `${data.get('mensagem')}\n\n— ${data.get('nome')} (${data.get('email')})`;
    return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) {
      setStatus('Preencha nome, um e-mail válido e a mensagem.', 'error');
      form.querySelector(':invalid')?.focus();
      return;
    }
    const data = new FormData(form);
    if (data.get('_honey')) return;            // robô preencheu o campo-isca
    data.append('_subject', data.get('assunto') || 'Novo contato pelo site');
    data.append('_template', 'table');
    data.append('_captcha', 'false');

    sendBtn.disabled = true;
    setStatus('Enviando…');
    try {
      const res = await fetch(`https://formsubmit.co/ajax/${to}`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: data,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || String(json.success) === 'false') throw new Error(json.message || res.status);
      setStatus('Mensagem enviada! Responderemos em breve.', 'ok');
      form.reset();
    } catch (err) {
      console.warn('[contato] envio falhou, usando e-mail como alternativa', err);
      status.className = 'form__status is-error';
      status.textContent = 'Não foi possível enviar por aqui. ';
      const a = document.createElement('a');
      a.href = mailtoLink(data);
      a.textContent = `Enviar pelo seu e-mail para ${to}`;
      status.append(a);
    } finally {
      sendBtn.disabled = false;
    }
  });

  form.querySelector('[data-action="copy-email"]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(to);
      toast(`E-mail copiado: ${to}`);
    } catch {
      toast(`E-mail: ${to}`, 5000);
    }
  });

  // ---------------- Bússola
  let marks = [];
  function buildCompass(items) {
    compassMarks.replaceChildren();
    marks = items.map(({ id, label }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'compass__mark';
      b.title = label;
      b.setAttribute('aria-label', label);
      b.append(document.createElement('span'));
      b.addEventListener('click', () => onNavigate(id));
      compassMarks.append(b);
      return { id, el: b, az: 0 };
    });
  }

  /** heading = theta da câmera; azimuths = { id: theta do ponto } */
  function updateCompass(heading, azimuths, activeId) {
    const size = compass.clientWidth;
    const r = (44 / 120) * size; // mesmo raio do círculo do SVG
    for (const m of marks) {
      const a = azimuths[m.id] - heading;              // 0 = ponto voltado para a câmera (topo)
      m.el.style.transform = `translate(${Math.sin(a) * r}px, ${-Math.cos(a) * r}px)`;
      m.el.classList.toggle('is-active', m.id === activeId);
    }
    // a agulha do SVG fica fixa no topo = lado onde a câmera está
  }

  // ---------------- Loader e mensagens
  function setProgress(p) {
    const pct = Math.round(p * 100);
    loaderFill.style.width = `${pct}%`;
    loaderText.textContent = `Carregando ambiente… ${pct}%`;
  }
  function doneLoading() { setProgress(1); loader.classList.add('is-done'); }

  /**
   * Mostra "Entrar" / "Entrar sem som" ao fim do carregamento.
   * O clique é o que permite ao navegador tocar áudio. Resolve com { sound: boolean }.
   */
  function waitForEnter() {
    setProgress(1);
    const box = $('#loader-enter');
    loader.classList.add('is-ready');
    box.hidden = false;
    box.querySelector('[data-enter="sound"]').focus({ preventScroll: true });
    return new Promise((resolve) => {
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-enter]');
        if (!b) return;
        loader.classList.add('is-done');
        resolve({ sound: b.dataset.enter === 'sound' });
      }, { once: false });
    });
  }

  /** Liga o botão de som ao módulo de áudio */
  function bindSound(audio) {
    const wrap = $('#sound');
    const toggle = $('#sound-toggle');
    toggle.addEventListener('click', () => audio.toggle());
    audio.onChange(({ started, muted }) => {
      const on = started && !muted;
      wrap.classList.toggle('is-on', on);
      toggle.setAttribute('aria-pressed', String(on));
      toggle.setAttribute('aria-label', on ? 'Desligar som' : 'Ligar som');
      toggle.title = on ? 'Desligar som' : 'Ligar som';
    });
  }

  function toast(msg, ms = 3200) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), ms);
  }

  let hintFaded = false;
  function fadeHint() {
    if (hintFaded) return;
    hintFaded = true;
    setTimeout(() => hint.classList.add('is-faded'), 2500);
  }

  return {
    openPanel, closePanel, buildCompass, updateCompass, setProgress, doneLoading, waitForEnter, bindSound, toast, fadeHint,
    get current() { return current; },
  };
}
