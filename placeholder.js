/**
 * placeholder.js — sala de teste usada quando o .glb não carrega
 * (arquivo ausente, caminho errado, ou abrindo index.html direto sem servidor).
 * Tem o mesmo tamanho aproximado do modelo real, então os hotspots continuam no lugar.
 */
import * as THREE from 'three';

export function buildPlaceholderRoom() {
  const g = new THREE.Group();
  g.name = 'placeholder-room';

  const mat = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const box = (w, h, d, x, y, z, m) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  // Plataforma circular
  const base = new THREE.Mesh(new THREE.CylinderGeometry(30, 31, 1.2, 96), mat(0xdcd8d0));
  base.position.y = -0.6;
  base.receiveShadow = true;
  g.add(base);

  const wall = mat(0xf4f2ee);
  const wood = mat(0xb8875a, 0.6);
  const dark = mat(0x2a2d31, 0.7);
  const fabric = mat(0xc9c4ba, 0.95);

  // Paredes em L (deixam a sala aberta para a câmera)
  box(40, 9, 0.6, 2, 0, -14, wall);
  box(0.6, 9, 26, -18, 0, -1, wall);
  // Laje
  box(26, 0.6, 22, 9, 9, -3, wall);

  // Sala (perto do hotspot "Home")
  box(9, 1.4, 3.2, 8, 0, 4, fabric);          // sofá
  box(9, 2.2, 0.8, 8, 0, 2.6, fabric);        // encosto
  box(4, 0.8, 2.4, 8, 0, 8, wood);            // mesa de centro

  // Árvore (hotspot "Sobre")
  box(0.8, 5, 0.8, -15, 0, 2.8, dark);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 16), mat(0x6f7a5c, 1));
  crown.position.set(-15, 7.2, 2.8);
  crown.castShadow = true;
  g.add(crown);

  // Cozinha (hotspot "Contato")
  box(14, 3.6, 2.4, 12, 0, -10, dark);        // bancada
  box(7, 1.0, 2.4, 12, 0, -6.8, wood);        // mesa

  return g;
}
