/**
 * config.js — TUDO que você costuma ajustar fica aqui.
 *
 * Unidades: as mesmas do seu modelo .glb (este modelo usa ~1 unidade = 1 metro aprox.).
 * Ângulos da câmera em RADIANOS:
 *   theta  = giro horizontal em volta do alvo (0 = câmera no lado +Z, olhando para -Z)
 *   phi    = inclinação a partir do topo (0 = vista de cima, PI/2 = altura do horizonte)
 *   radius = distância da câmera até o alvo
 */
export const CONFIG = {
  model: {
    url: '/_blob/acb438b086beed57ac0158ae1b5c5d33', // versão online; no seu projeto: './assets/models/interior.glb'
    // Transformação aplicada ao grupo do modelo (os hotspots acompanham, pois são filhos dele)
    position: [0, 0, 0],
    rotationY: 0,
    scale: 1,
    // Malhas maiores que este raio são tratadas como "céu/panorama" (sem sombra, sem iluminação)
    skyRadius: 40,
  },

  // Decodificadores para modelos comprimidos (Draco / Meshopt). Só são baixados se o .glb precisar.
  decoders: {
    draco: 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/',
  },

  camera: {
    fov: 36,             // lente mais "fotográfica" (menos distorção nas bordas)
    target: [2, 2, -1],                                // ponto em volta do qual a câmera gira
    start: { theta: -0.9, phi: 1.05, radius: 44 },    // posição antes da animação de entrada
    limits: { minPhi: 0.75, maxPhi: 1.48, minRadius: 14, maxRadius: 44 },
    damping: 6,          // suavização do arrasto (maior = responde mais rápido)
    flyDamping: 2.6,     // suavização ao clicar num item do menu (menor = viagem mais lenta)
    inertia: 3.5,        // quanto o giro "desliza" depois de soltar o mouse
    dragSpeed: 0.0055,   // radianos por pixel arrastado
    wheelSpeed: 0.0016,  // radianos por pixel de rolagem
    keyStep: 0.35,       // radianos por toque nas setas
    autoRotate: { enabled: true, speed: 0.045, delay: 7000 },  // gira sozinho após 7 s parado
  },

  render: {
    quality: 'auto',            // 'auto' | 'high' | 'low'  (auto = leve no celular)
    background: '#13151b',
    exposure: 1.05,
    environmentIntensity: 1.0,  // força da luz/reflexo vinda da foto 360° (IBL)
    hemiIntensity: 0.35,        // luz de preenchimento
    skyBrightness: 1.08,        // brilho da panorâmica
    // Sol alinhado com o ponto mais claro da panorâmica (frente-esquerda), um pouco mais alto
    sun: { direction: [-0.6, 0.48, 0.64], color: '#ffe8cf', intensity: 2.8 },
    fog: { enabled: true, color: '#c3c8ce', density: 0.0055 },
    ao: { enabled: true, radius: 1.2, intensity: 1.0 },          // sombras de contato
    bloom: { enabled: true, strength: 0.22, radius: 0.5, threshold: 0.88 },
  },

  /**
   * Itens do menu presos ao espaço 3D.
   *  position → coordenada do ponto no modelo (use Alt + clique no modelo para descobrir)
   *  view     → para onde a câmera vai quando o item é clicado (opcional:
   *             sem "view", o ângulo é calculado a partir da posição do ponto)
   */
  hotspots: [
    {
      id: 'home',
      label: 'Home',
      position: [8, 3.4, 7.6],          // varanda / sala com vista
      view: { theta: 0.28, phi: 1.26, radius: 30 },
    },
    {
      id: 'sobre',
      label: 'Sobre',
      position: [-15, 9.8, 2.8],        // copa da árvore, bloco à esquerda
      view: { theta: -1.15, phi: 1.2, radius: 32 },
    },
    {
      id: 'contato',
      label: 'Contato',
      position: [12, 2.8, -6.8],        // mesa da cozinha, lateral aberta
      view: { theta: 1.95, phi: 1.22, radius: 30 },
    },
  ],

  // Apresentação em áudio (locução + trilha suave). Começa ao clicar em "Entrar".
  audio: {
    enabled: true,
    narration: {
      // Locuções tocadas EM SEQUÊNCIA, cada uma com fade in / fade out.
      // duckTo = quanto a trilha do site abaixa durante aquela faixa (0 = some, 1 = não abaixa).
      // Se nenhum arquivo carregar, o navegador lê o "text" abaixo com voz pt-BR.
      tracks: [
        { url: './assets/audio/atelier-horizon.mp3', duckTo: 0.18 },  // já tem música própria
        // Para tocar outra locução depois, adicione aqui, ex.:
        // { url: './assets/audio/meditacao.mp3', duckTo: 0.55 },
      ],
      // A locução toca UMA vez por visita; depois fica só o som ambiente (trilha + vento).
      gap: 1.5,          // pausa entre uma locução e a próxima (s)
      delay: 2.2,        // segundos depois da entrada (a música começa antes)
      fadeIn: 1.8,       // fade in da voz (s)
      fadeOut: 3,        // fade out da voz (s)
      // usados só na voz do navegador (reserva):
      text: 'Bem-vindo ao Atelier Horizonte. Aqui, cada espaço nasce da luz natural e da paisagem. ' +
            'Gire o ambiente e explore cada canto. Poucos materiais, muita luz e a vista certa ' +
            'transformam uma casa em refúgio. Quando quiser, toque em Sobre para conhecer o estúdio, ' +
            'ou em Contato para começarmos o seu projeto.',
      preferVoices: ['Francisca', 'Thalita', 'Natural', 'Google português', 'Luciana', 'Maria'],
      rate: 0.92,
      pitch: 1.0,
    },
    music: {
      volume: 0.55,      // volume da trilha (0 a 1)
      duckTo: 0.55,      // padrão (voz do navegador): a trilha cai para 55% enquanto a voz fala
      windLevel: 0.05,   // ruído de vento bem leve
      fadeIn: 4,         // fade in geral ao entrar (s)
    },
  },

  // Item aberto ao terminar o carregamento (ou o que vier no endereço: #sobre, #contato)
  initial: 'home',
};
