// Every flat-sided piece of the arena: walls, hall, deck, ramps, trim and light strips.
// Boxes with textures in metres, merged into one mesh per material.
import * as THREE from 'three';
import { HALF_Z, HALL, DECK, RAMP, RAMP_OPEN, TANKS, WALLS, X0, X1, rampHeight } from './arena.js';
import { material } from './materials.js';
import { furnish } from './train.js';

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
  const SKIN = { blue: ['wallBlue', 5], red: ['wallRed', 5], rivet: ['yard', 5], hall: ['hall', 6.2], steel: ['yard', 4.4], roof: ['roofing', 4], beam: ['dark', 2], deck: ['grip', 1.6], rail: ['rail', 2] };
  for (const w of WALLS) {
    const [skin, tile] = SKIN[w.skin];
    block(skin, w.x, w.y + w.h / 2, w.z, w.w, w.h, w.d, tile);
    if (w.skin === 'rail') {   // cap and a stripe of light
      block('dark', w.x, w.y + w.h + 0.03, w.z, w.w + 0.1, 0.08, 0.2, 2);
    }
  }
  const middle = (X0 + X1) / 2, wide = X1 - X0;
  for (const s of [1, -1]) {
    const edge = s > 0 ? X1 : X0;
    block('dark', middle, 5.08, s * (HALF_Z + 0.2), wide + 1, 0.22, 0.7, 2);
    block('dark', edge + s * 0.2, 5.08, 0, 0.7, 0.22, HALF_Z * 2 + 1, 2);
    block('dark', middle, 0.12, s * (HALF_Z - 0.05), wide, 0.24, 0.2, 2);
    block('dark', edge - s * 0.05, 0.12, 0, 0.2, 0.24, HALF_Z * 2, 2);
    // Ramp: tread, stringers, handrail.
    const rise = DECK.top, run = RAMP.z1 - RAMP.z0, tip = Math.atan2(rise, run), len = Math.hypot(rise, run);
    const rx = (RAMP.x0 + RAMP.x1) / 2, rz = s * (RAMP.z0 + RAMP.z1) / 2, rw = RAMP.x1 - RAMP.x0;
    block('grip', rx, rise / 2 - 0.08, rz, rw, 0.16, len + 0.1, 1.6, s * tip);
    for (const e of [RAMP.x0 + 0.06, RAMP.x1 - 0.06]) {
      block('dark', e, rise / 2 - 0.14, rz, 0.12, 0.34, len, 2, s * tip);
      block('dark', e, rise / 2 + 0.95, rz, 0.07, 0.07, len, 2, s * tip);
      for (let k = 0; k <= 5; k++) block('dark', e, rampHeight(rx, RAMP.z0 + 0.01 + k * 1.99) + 0.46, s * (RAMP.z0 + k * 2), 0.06, 1, 0.06, 2);
    }
    // Underneath: posts at the high end, and yellow panels closing off the part too low to stand in.
    for (const e of [RAMP.x0 + 0.1, RAMP.x1 - 0.1]) block('dark', e, 1.4, s * 2.3, 0.2, 2.8, 0.2, 2);
    const shut = rampHeight(rx, RAMP_OPEN + 0.01);
    block('rail', rx, shut / 2 - 0.12, s * (RAMP_OPEN + 0.06), rw - 0.1, shut - 0.24, 0.12, 2);
    for (let k = 0; k < 7; k++) for (const e of [RAMP.x0 + 0.12, RAMP.x1 - 0.12]) {
      const z = RAMP_OPEN + 0.5 + k, h = rampHeight(rx, Math.min(z, RAMP.z1 - 0.1));
      if (h > 0.3) block('rail', e, h / 2 - 0.12, s * z, 0.1, h - 0.22, 1, 2);
    }
    // Hall doorways, framed.
    const jamb = (x, z, w, d, h) => block('dark', x, h / 2, z, w, h, d, 2);
    jamb(17.45, s * HALL.z, 0.25, 0.7, 3.8); jamb(22.45, s * HALL.z, 0.25, 0.7, 3.8); block('dark', 19.95, 3.9, s * HALL.z, 5.3, 0.25, 0.7, 2);
    jamb(HALL.x0, s * 10.45, 0.7, 0.2, 3.1); jamb(HALL.x0, s * 13.95, 0.7, 0.2, 3.1); block('dark', HALL.x0, 3.2, s * 12.2, 0.7, 0.22, 3.7, 2);
    block('dark', HALL.x0, HALL.h + 0.1, s * 8.6, 0.8, 0.3, 17.6, 2); block('dark', 20.3, HALL.h + 0.1, s * HALL.z, 19.4, 0.3, 0.8, 2);
    // Reactor cradles.
    for (const e of [-1.5, 1.5]) block('dark', 20 + e, 0.25, s * 4.6, 0.35, 0.5, 2, 2);
  }
  for (const [x, w] of [[12.95, 0.2], [15.35, 0.2], [24.65, 0.2], [26.85, 0.2]]) block('dark', x, 1.5, 0, w, 3, 0.7, 2);
  // The rail the train hangs from, and its gantries.
  block('dark', -27.5, 5.25, 0, 0.55, 0.55, HALF_Z * 2, 2);
  for (let z = -56; z <= 56; z += 14) {
    block('dark', -29.75, 3, z, 0.45, 6, 0.6, 2); block('dark', -28.4, 5.85, z, 3.2, 0.5, 0.5, 2);
  }
  // Fuel tanks: a riveted drum, bands, a domed lid and a ladder.
  for (const { x, z, r, h } of TANKS) {
    const parts = [[new THREE.CylinderGeometry(r, r, h, 48, 1, true), 'drum', h / 2], [new THREE.SphereGeometry(r * 1.9, 40, 6, 0, Math.PI * 2, 0, Math.asin(1 / 1.9)), 'drum', h - r * 1.9 * Math.cos(Math.asin(1 / 1.9))]];
    for (const y of [0.15, h * 0.5, h - 0.1]) parts.push([new THREE.CylinderGeometry(r + 0.07, r + 0.07, 0.2, 48, 1), 'dark', y]);
    for (const [g, skin, y] of parts) {
      const uv = g.attributes.uv, round = Math.round(r * 6.28 / 5);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, (1 - uv.getY(i)) * h / 5);
      const mesh = new THREE.Mesh(g, material(skin));
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
    }
    for (const e of [-0.25, 0.25]) block('dark', x + e, h / 2, z + r + 0.16, 0.06, h, 0.06, 2);
    for (let y = 0.4; y < h; y += 0.4) block('dark', x, y, z + r + 0.16, 0.5, 0.05, 0.05, 2);
  }
  // Light strips.
  const strip = (name, x, y, z, w, h, d) => block('glow' + name, x, y, z, w, h, d, 1);
  for (const [s, name] of [[1, 'Blue'], [-1, 'Red']]) {
    strip(name, middle, 4.86, s * (HALF_Z - 0.03), wide - 1, 0.09, 0.08);
    strip(name, -0.35, DECK.top - 0.14, s * 2.02, 13.7, 0.08, 0.05);
    strip(name, 19.95, 3.72, s * (HALL.z + 0.36), 4.6, 0.09, 0.06);
    strip(name, HALL.x0 - 0.37, 3.02, s * 12.2, 0.06, 0.08, 3.2);
    strip(name, middle, 0.3, s * (HALF_Z - 0.18), wide - 1, 0.05, 0.05);
    // The checkpoint's wall caps, and a light over each way in.
    for (const [x, z, w, d] of [[15.2, 31, 3.4, 0.5], [23, 31, 5, 0.5], [16.4, 40, 5.8, 0.5], [24, 40, 3, 0.5], [13.5, 32.6, 0.5, 3.6], [13.5, 38.5, 0.5, 3.4], [25.5, 34, 0.5, 6.4], [25.5, 39.7, 0.5, 0.9]]) block('dark', x, 3.16, s * z, w + 0.1, 0.16, d + 0.05, 2);
    for (const [x, z] of [[16.9, 31], [20.5, 31], [19.3, 40], [22.5, 40]]) { block('dark', x, 1.6, s * z, 0.2, 3.2, 0.6, 2); strip(name, x, 2.4, s * (z + 0.33), 0.08, 1.2, 0.05); }
  }
  for (const s of [1, -1]) for (const z of [3, 9, 15]) for (const x of [14.4, 20, 25.6]) strip('Warm', x, HALL.h - 0.62, s * z, 0.14, 0.1, 2.6);
  for (const s of [1, -1]) strip('Warm', 20, 4.45, s * 0.24, 8.8, 0.08, 0.06);
  for (const x of [14.15, 25.75]) for (const s of [1, -1]) strip('Warm', x, 2.94, s * 0.24, 2.1, 0.07, 0.05);

  furnish(block);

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
