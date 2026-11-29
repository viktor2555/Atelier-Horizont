/**
 * main.js — ponto de entrada. Liga as peças:
 *   cena (sceneSetup) → modelo (modelLoader / placeholder) → hotspots → câmera (cameraRig) → UI
 * e roda o loop de animação.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createWorld } from './sceneSetup.js';
import { loadModel, prepareModel } from './modelLoader.js';
import { buildPlaceholderRoom } from './placeholder.js';
import { CameraRig } from './cameraRig.js';
import { createHotspots } from './hotspots.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';

const stage = document.getElementById('stage');

// Sem WebGL não há o que fazer: avisa e para.
if (!window.WebGLRenderingContext || !document.createElement('canvas').getContext('webgl2')) {
  document.getElementById('loader-text').textContent =
    'Seu navegador não suporta WebGL 2. Tente um navegador atualizado.';
  throw new Error('WebGL2 indisponível');
}

const world = createWorld(stage, CONFIG);
const { scene, camera, renderer } = world;

// ---------------- Câmera
const rig = new CameraRig(camera, stage, CONFIG.camera);

// ---------------- UI
let activeId = null;
const ui = createUI({
  onNavigate: (id) => navigate(id),
  onExplore: () => {
    // "Explorar": recua um pouco e deixa o giro automático começar logo
    rig.flyTo({ theta: rig.theta - 0.9, phi: 1.12, radius: 40 });
    hotspots?.setActive(null);
    activeId = null;
  },
});
rig.onUserInput = () => ui.fadeHint();

// ---------------- Modelo
// Grupo que recebe a transformação da config; modelo e hotspots são filhos dele.
const modelRoot = new THREE.Group();
modelRoot.position.fromArray(CONFIG.model.position);
modelRoot.rotation.y = CONFIG.model.rotationY;
modelRoot.scale.setScalar(CONFIG.model.scale);
scene.add(modelRoot);

let hotspots = null;
let pickables = [];

async function init() {
  try {
    const gltf = await loadModel(CONFIG.model.url, {
      dracoPath: CONFIG.decoders.draco,
      onProgress: (p) => ui.setProgress(p * 0.95),
    });
    modelRoot.add(gltf.scene);
    const { meshes, sky } = prepareModel(modelRoot, {
      skyRadius: CONFIG.model.skyRadius,
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      skyBrightness: CONFIG.render.skyBrightness,
    });
    pickables = meshes;
    // a foto 360° do próprio modelo passa a iluminar e refletir na cena (IBL)
    try { world.useSkyAsEnvironment(sky, rig.target); } catch (e) { console.warn('[interior-3d] IBL do céu falhou', e); }
  } catch (err) {
    console.warn('[interior-3d] Não foi possível carregar o modelo, usando sala de teste.', err);
    const room = buildPlaceholderRoom();
    modelRoot.add(room);
    room.traverse((o) => { if (o.isMesh) pickables.push(o); });
    ui.toast('Modelo não encontrado — exibindo sala de teste. Veja o README.', 5000);
  }

  // Hotspots presos ao modelo
  hotspots = createHotspots(CONFIG.hotspots, modelRoot, navigate);
  ui.buildCompass(CONFIG.hotspots);

  // Tela de entrada: o clique em "Entrar" libera o som (voz + trilha com fade in)
  const audio = CONFIG.audio.enabled ? createAudio(CONFIG.audio) : null;
  if (audio) {
    ui.bindSound(audio);
    const { sound } = await ui.waitForEnter();
    if (sound) audio.start();
  } else {
    ui.doneLoading();
  }

  // Abre o item do endereço (#sobre) ou o inicial, com a animação de entrada
  const fromHash = location.hash.slice(1);
  const first = CONFIG.hotspots.some((h) => h.id === fromHash) ? fromHash : CONFIG.initial;
  setTimeout(() => navigate(first), 350);
}

// ---------------- Navegação do menu
function navigate(id) {
  if (!hotspots) return;
  const view = hotspots.viewFor(id, rig.target, CONFIG.camera.start);
  if (!view) return;

  activeId = id;
  rig.flyTo(view);              // rotação suave até o ângulo do item
  hotspots.setActive(id);

  // o quadro atual some na hora; o novo aparece enquanto a câmera termina de chegar
  ui.openPanel(id, 550);

  try { history.replaceState(null, '', `#${id}`); } catch { /* sandbox pode bloquear */ }
}

window.addEventListener('hashchange', () => {
  const id = location.hash.slice(1);
  if (id && id !== activeId) navigate(id);
});

// ---------------- Ferramenta: Alt + clique mostra a coordenada 3D do ponto clicado
// Use para posicionar novos hotspots no seu próprio modelo.
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
stage.addEventListener('click', (e) => {
  if (!e.altKey) return;
  const rect = stage.getBoundingClientRect();
  ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(pickables, false)[0];
  if (!hit) return;
  const local = modelRoot.worldToLocal(hit.point.clone());   // coordenada no espaço do modelo
  const text = `[${local.x.toFixed(2)}, ${local.y.toFixed(2)}, ${local.z.toFixed(2)}]`;
  console.log('Posição para hotspot:', text, '| malha:', hit.object.name);
  ui.toast(`Posição: ${text}`);
  navigator.clipboard?.writeText(text).catch(() => {});
});

// ---------------- Loop
const clock = new THREE.Clock();
const azimuths = {};

renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  rig.update(dt);

  if (hotspots) {
    hotspots.update(camera, rig.target);
    for (const h of hotspots.list) azimuths[h.item.id] = hotspots.azimuthOf(h, rig.target);
    ui.updateCompass(rig.heading, azimuths, activeId);
  }

  world.render();   // pós-processamento (AO, bloom, tone mapping) + rótulos HTML
});

init();
