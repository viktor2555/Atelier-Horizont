/**
 * modelLoader.js — carrega o .glb/.gltf (com suporte a Draco e Meshopt)
 * e prepara as malhas: sombras, e o "céu" panorâmico sem iluminação.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/**
 * @param {string} url              caminho do modelo
 * @param {object} opts
 * @param {string} [opts.dracoPath] pasta dos decodificadores Draco
 * @param {(p:number)=>void} [opts.onProgress] progresso de 0 a 1
 * @returns {Promise<import('three/addons/loaders/GLTFLoader.js').GLTF>}
 */
export function loadModel(url, { dracoPath, onProgress } = {}) {
  const loader = new GLTFLoader();

  // Draco: o decodificador (wasm) só é baixado se o arquivo usar KHR_draco_mesh_compression
  if (dracoPath) {
    const draco = new DRACOLoader();
    draco.setDecoderPath(dracoPath);
    loader.setDRACOLoader(draco);
  }
  // Meshopt: outra compressão comum (gltfpack / gltf-transform)
  loader.setMeshoptDecoder(MeshoptDecoder);

  return new Promise((resolve, reject) => {
    loader.load(
      url,
      resolve,
      (xhr) => { if (onProgress && xhr.total) onProgress(xhr.loaded / xhr.total); },
      reject,
    );
  });
}

/**
 * Percorre o modelo e prepara para um visual realista:
 *  - esfera panorâmica (malhas gigantes) → material sem iluminação e sem névoa;
 *  - sombras em todas as malhas sólidas;
 *  - texturas com filtragem anisotrópica (nítidas em ângulos rasantes, ex.: piso);
 *  - vidros mais reflexivos (refletem o céu via mapa de ambiente);
 *  - madeira/pedra com reflexo de ambiente na medida certa.
 */
export function prepareModel(root, { skyRadius = 40, maxAnisotropy = 8, skyBrightness = 1 } = {}) {
  root.updateMatrixWorld(true);
  const meshes = [];
  const sky = [];
  const textureSlots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.geometry.computeBoundingSphere();
    const radius = obj.geometry.boundingSphere.radius * obj.matrixWorld.getMaxScaleOnAxis();

    if (radius > skyRadius && !Array.isArray(obj.material)) {
      const old = obj.material;
      const map = old.map || old.emissiveMap || null;
      if (map) map.anisotropy = maxAnisotropy;
      obj.material = new THREE.MeshBasicMaterial({
        map,
        color: map ? new THREE.Color(skyBrightness, skyBrightness, skyBrightness) : old.color,
        side: THREE.DoubleSide,
        fog: false,                 // a paisagem já tem a própria neblina
      });
      old.dispose();
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.userData.isSky = true;
      sky.push(obj);
      return;
    }

    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      for (const slot of textureSlots) if (m[slot]) m[slot].anisotropy = maxAnisotropy;

      if (m.transparent && m.opacity < 0.9) {
        // vidro: liso, reflete o céu, não projeta sombra sólida
        obj.castShadow = false;
        m.roughness = 0.02;
        m.metalness = 0;
        m.envMapIntensity = 1.6;
        m.depthWrite = false;
      } else {
        m.envMapIntensity = 0.9;
        // superfícies 100% foscas ficam "de plástico": um mínimo de brilho deixa mais natural
        if (m.roughness !== undefined && m.roughness > 0.97) m.roughness = 0.92;
      }
      m.needsUpdate = true;
    }
    meshes.push(obj);
  });

  return { meshes, sky };
}
