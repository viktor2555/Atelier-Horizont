/**
 * sceneSetup.js — renderer WebGL, camada de rótulos (CSS2DRenderer), cena, câmera,
 * iluminação, névoa e pós-processamento. Também cuida do redimensionamento.
 *
 * Realismo:
 *  - Iluminação por imagem (IBL): depois que o modelo carrega, a própria foto 360° do céu
 *    vira o mapa de ambiente → reflexos e luz difusa batem com a paisagem (useSkyAsEnvironment).
 *  - Sol direcional alinhado com o ponto mais claro da panorâmica, com sombras suaves.
 *  - Neutral tone mapping (mantém as cores das texturas fiéis), névoa atmosférica leve,
 *    ambient occlusion e bloom (postfx.js).
 */
import * as THREE from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createPostFX } from './postfx.js';

/** "auto" = alta qualidade no computador, leve em celular/tablet */
function resolveQuality(q) {
  if (q !== 'auto') return q;
  const coarse = matchMedia('(pointer: coarse)').matches;
  return coarse || Math.min(innerWidth, innerHeight) < 600 ? 'low' : 'high';
}

export function createWorld(container, cfg) {
  const r = cfg.render;
  const quality = resolveQuality(r.quality);
  const width = () => container.clientWidth || window.innerWidth;
  const height = () => container.clientHeight || window.innerHeight;

  // --- Renderer WebGL ---
  const renderer = new THREE.WebGLRenderer({ antialias: quality === 'low', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 2 : 1.5));
  renderer.setSize(width(), height());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = r.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // --- Renderer de rótulos HTML presos a pontos 3D ---
  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(width(), height());
  labelRenderer.domElement.className = 'label-layer';
  container.appendChild(labelRenderer.domElement);

  // --- Cena ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(r.background);
  // névoa atmosférica bem leve, na cor da neblina da panorâmica (o céu não recebe névoa)
  if (r.fog.enabled) scene.fog = new THREE.FogExp2(r.fog.color, r.fog.density);

  // Ambiente provisório (até o céu do modelo carregar)
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = r.environmentIntensity;

  // --- Câmera ---
  const camera = new THREE.PerspectiveCamera(cfg.camera.fov, width() / height(), 0.1, 500);

  // --- Luzes ---
  // Preenchimento fraco: quem ilumina de verdade é o mapa de ambiente (IBL) + o sol
  const hemi = new THREE.HemisphereLight(0xdfe6ee, 0x6b6256, r.hemiIntensity);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(r.sun.color, r.sun.intensity);
  sun.position.fromArray(r.sun.direction).normalize().multiplyScalar(60);
  sun.castShadow = true;
  const mapSize = quality === 'high' ? 4096 : 2048;
  sun.shadow.mapSize.set(mapSize, mapSize);
  const s = sun.shadow.camera;
  s.left = -40; s.right = 40; s.top = 40; s.bottom = -40; s.near = 1; s.far = 140;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);

  // --- Pós-processamento ---
  const fx = createPostFX(renderer, scene, camera, { quality, ao: r.ao, bloom: r.bloom });

  /**
   * Usa as malhas do céu panorâmico como mapa de ambiente (reflexos + luz difusa).
   * Renderiza um cubemap a partir do centro da esfera e converte com PMREM.
   */
  function useSkyAsEnvironment(skyMeshes, center = new THREE.Vector3()) {
    if (!skyMeshes.length) return;
    const envScene = new THREE.Scene();
    for (const m of skyMeshes) {
      m.updateWorldMatrix(true, false);
      const copy = new THREE.Mesh(m.geometry, m.material);
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(m.matrixWorld);
      envScene.add(copy);
    }
    const next = pmrem.fromScene(envScene, 0.02, 0.1, 400, { position: center });
    envTarget.dispose();
    envTarget = next;
    scene.environment = envTarget.texture;
  }

  // --- Redimensionamento ---
  const resize = () => {
    const w = width(), h = height();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
    fx.setSize(w, h);
  };
  new ResizeObserver(resize).observe(container);

  function render() {
    fx.render();
    labelRenderer.render(scene, camera);
  }

  return { renderer, labelRenderer, scene, camera, sun, quality, render, useSkyAsEnvironment };
}
