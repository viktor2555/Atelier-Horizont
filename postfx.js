/**
 * postfx.js — pós-processamento para realismo:
 *   RenderPass  → cena com antialias (MSAA 4x no render target)
 *   GTAOPass    → ambient occlusion: sombras de contato em cantos, móveis e encontros de parede
 *   Bloom       → brilho suave só nas áreas muito claras (sol, reflexos no vidro)
 *   OutputPass  → tone mapping + conversão sRGB (usa as configurações do renderer)
 *
 * Em celulares/qualidade "low" o AO e o bloom ficam desligados para manter a fluidez.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function createPostFX(renderer, scene, camera, { quality, ao, bloom }) {
  const size = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,   // HDR: guarda luzes acima de 1.0 para o bloom/tone mapping
    samples: 4,                  // MSAA: bordas suaves mesmo com pós-processamento
  });

  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(size.x, size.y);
  composer.addPass(new RenderPass(scene, camera));

  let gtao = null;
  if (quality === 'high' && ao.enabled) {
    gtao = new GTAOPass(scene, camera, size.x, size.y);
    gtao.output = GTAOPass.OUTPUT.Default;
    gtao.blendIntensity = ao.intensity;
    gtao.updateGtaoMaterial({
      radius: ao.radius,          // alcance da oclusão em unidades do modelo
      distanceExponent: 1.4,
      thickness: 1.2,
      scale: 1,
      samples: 16,
    });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    composer.addPass(gtao);
  }

  if (quality === 'high' && bloom.enabled) {
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(size.x, size.y), bloom.strength, bloom.radius, bloom.threshold));
  }

  composer.addPass(new OutputPass());

  return {
    composer,
    gtao,
    setSize(w, h) { composer.setSize(w, h); },
    render() { composer.render(); },
  };
}
