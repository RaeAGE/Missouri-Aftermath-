// Every flat-sided piece of the arena. trim.js adds the rest.
// Boxes with textures in metres, merged into one mesh per material.
import * as THREE from 'three';
import { WALLS } from './arena.js';
import { material } from './materials.js';
import { SKIN, dress } from './trim.js';

export function createWalls(root) {
  // ---- Walls and trim: boxes with textures in metres, merged per material.
  const sheets = new Map();
  // A box; `tile` is how many metres one texture repeat covers. `slope` tips it for the ramps.
  function block(skin, x, y, z, w, h, d, tile = 3, slope = 0) {
    if (!sheets.has(skin)) sheets.set(skin, { pos: [], nor: [], uv: [], index: [] });
    const s = sheets.get(skin), c = Math.cos(slope), n = Math.sin(slope);
    const faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const [fx, fy, fz] of faces) {
      const base = s.pos.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const lx = fx ? fx : fy ? a : fz * a, ly = fy ? fy : b, lz = fz ? fz : fx ? -fx * a : -fy * b;
        const px = lx * w / 2, py = ly * h / 2, pz = lz * d / 2;
        s.pos.push(x + px, y + py * c - pz * n, z + py * n + pz * c);
        s.nor.push(fx, fy * c - fz * n, fy * n + fz * c);
        const along = fx ? z + pz : x + px;
        const up = fy ? z + pz : y + py;
        s.uv.push(along / tile * (fx > 0 || fz < 0 ? -1 : 1), fy ? up / tile : 1 - up / tile);
      }
      s.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  for (const w of WALLS) {
    if (!SKIN[w.skin]) continue;   // drawn by dress()
    const [skin, tile] = SKIN[w.skin];
    block(skin, w.x, w.y + w.h / 2, w.z, w.w, w.h, w.d, tile);
  }
  dress(block, root);

  for (const [skin, s] of sheets) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2));
    g.setIndex(s.index);
    const mesh = new THREE.Mesh(g, material(skin));
    mesh.castShadow = mesh.receiveShadow = !mesh.material.isMeshBasicMaterial;
    root.add(mesh);
  }
}
