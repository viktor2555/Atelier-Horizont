/**
 * hotspots.js — itens do menu como elementos HTML presos a coordenadas 3D.
 *
 * Cada item vira um CSS2DObject: um <button> comum, mas que o CSS2DRenderer
 * reposiciona a cada quadro projetando o ponto 3D na tela. Como os objetos são
 * filhos do modelo, eles giram/escalam junto com ele.
 *
 * Bônus: pontos que ficam "atrás" da casa em relação à câmera esmaecem
 * (variável CSS --vis), para o menu não poluir a vista.
 */
import { Vector3, MathUtils } from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

export function createHotspots(items, parent, onSelect) {
  const list = items.map((item) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'hotspot';
    el.dataset.id = item.id;
    el.setAttribute('aria-label', `Ir para ${item.label}`);

    const dot = document.createElement('span');
    dot.className = 'hotspot__dot';
    dot.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'hotspot__label';
    label.textContent = item.label;
    el.append(dot, label);

    el.addEventListener('pointerdown', (e) => e.stopPropagation()); // não inicia arrasto
    el.addEventListener('click', (e) => { e.stopPropagation(); onSelect(item.id); });

    const obj = new CSS2DObject(el);
    obj.position.fromArray(item.position);
    obj.name = `hotspot:${item.id}`;
    parent.add(obj);

    return { item, el, obj };
  });

  const world = new Vector3();
  const toPoint = new Vector3();
  const toCam = new Vector3();

  /** Ângulo horizontal (theta) do ponto em relação ao alvo da câmera */
  function azimuthOf(entry, target) {
    entry.obj.getWorldPosition(world);
    return Math.atan2(world.x - target.x, world.z - target.z);
  }

  /** Ponto de vista para um item: usa o "view" da config ou calcula pela posição */
  function viewFor(id, target, fallback) {
    const entry = list.find((h) => h.item.id === id);
    if (!entry) return null;
    if (entry.item.view) return entry.item.view;
    return { theta: azimuthOf(entry, target), phi: fallback.phi, radius: fallback.radius };
  }

  /** Atualiza visibilidade conforme o lado da casa voltado para a câmera */
  function update(camera, target) {
    toCam.set(camera.position.x - target.x, 0, camera.position.z - target.z).normalize();
    for (const h of list) {
      h.obj.getWorldPosition(world);
      toPoint.set(world.x - target.x, 0, world.z - target.z);
      const facing = toPoint.lengthSq() > 1e-4 ? toPoint.normalize().dot(toCam) : 1;
      const vis = MathUtils.smoothstep(facing, -0.55, 0.15);
      h.el.style.setProperty('--vis', vis.toFixed(3));
      h.el.classList.toggle('is-hidden', vis < 0.2);
    }
  }

  function setActive(id) {
    for (const h of list) h.el.classList.toggle('is-active', h.item.id === id);
  }

  return { list, update, setActive, viewFor, azimuthOf };
}
