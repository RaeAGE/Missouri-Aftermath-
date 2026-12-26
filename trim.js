// Misery's trim: blast walls and their wire, the overpass, the factory's openings, ruined tops and the town outside.
import * as THREE from 'three';
import { DECK, HALF_Z, HALL, RAMP, RAMP_OPEN, WALLS, X0, X1, rampHeight } from './arena.js';
import { material } from './materials.js';
import { RUBBLE } from './ruins.js';

// Which material a wall wears, and how many metres one repeat of it covers. Blast walls are drawn here, slab by slab.
export const SKIN = { hall: ['brickold', 2], roof: ['tin', 2.4], girder: ['steel', 2], beam: ['concrete', 3], deck: ['concrete', 3.5], rail: ['concrete', 3], ruin: ['brick', 1.5], inner: ['plaster', 3], slab: ['concrete', 3], sill: ['concrete', 2] };

export function dress(block, root) {
  let seed = 77;
  const dice = (a, b) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647);

  // Blast walls: tall slabs side by side, none quite like the next, on wide feet.
  for (const w of WALLS) if (w.skin === 'tee') {
    const alongX = w.w > w.d, long = alongX ? w.w : w.d, thick = Math.min(w.w, w.d), n = Math.max(1, Math.round(long / 1.25)), wide = long / n;
    for (let i = 0; i < n; i++) {
      const at = (alongX ? w.x : w.z) - long / 2 + (i + 0.5) * wide, h = w.h + dice(-0.05, 0.05), t = thick * dice(0.72, 0.84), off = dice(-0.02, 0.02);
      const put = (y, high, deep, len) => (alongX ? block('concrete', at, y, w.z + off, len, high, deep, 3.1) : block('concrete', w.x + off, y, at, deep, high, len, 3.1));
      put(h / 2, h, t, wide - 0.035);
      put(0.19, 0.38, thick + 0.36, wide - 0.05); put(0.5, 0.26, thick + 0.1, wide - 0.05);
    }
  }
  // Team bands sprayed along each end, and stencilled plates.
  for (const [s, paint] of [[1, 'bandBlue'], [-1, 'bandRed']]) block(paint, (X0 + X1) / 2, 3.7, s * (HALF_Z + 0.035), X1 - X0, 0.5, 0.02, 3);
  razor(root);

  // Overpass: edge beams, columns' heads, parapet caps, ramps on solid sides.
  const rise = DECK.top, run = RAMP.z1 - RAMP.z0, tip = Math.atan2(rise, run), len = Math.hypot(rise, run), rx = (RAMP.x0 + RAMP.x1) / 2, rw = RAMP.x1 - RAMP.x0;
  for (const w of WALLS) if (w.skin === 'rail') block('concrete', w.x, w.y + w.h + 0.04, w.z, w.w + 0.06, 0.1, 0.24, 3);
  for (const s of [1, -1]) {
    block('concrete', 0.7, rise - 0.28, s * 1.9, DECK.x1 - DECK.x0, 0.5, 0.26, 3.5);
    block('stripes', -0.35, rise - 0.16, s * 2.04, 13.7, 0.2, 0.02, 1.6);
    for (const x of [-4.4, 6.6]) block('concrete', x, rise - 0.46, 0, 0.8, 0.4, 3.9, 3);
    const rz = s * (RAMP.z0 + RAMP.z1) / 2;
    block('concrete', rx, rise / 2 - 0.09, rz, rw, 0.18, len + 0.1, 3, s * tip);
    for (const e of [RAMP.x0 + 0.08, RAMP.x1 - 0.08]) { block('concrete', e, rise / 2 + 0.28, rz, 0.16, 0.62, len, 3, s * tip); block('steel', e, rise / 2 + 0.98, rz, 0.06, 0.06, len, 2, s * tip); for (let k = 0; k <= 5; k++) block('steel', e, rampHeight(rx, RAMP.z0 + 0.01 + k * 1.99) + 0.7, s * (RAMP.z0 + k * 2), 0.05, 0.56, 0.05, 2); }
    const shut = rampHeight(rx, RAMP_OPEN + 0.01);
    block('brick', rx, shut / 2 - 0.12, s * (RAMP_OPEN + 0.06), rw - 0.1, shut - 0.24, 0.12, 1.5);
    for (let k = 0; k < 7; k++) for (const e of [RAMP.x0 + 0.12, RAMP.x1 - 0.12]) {
      const z = RAMP_OPEN + 0.5 + k, h = rampHeight(rx, Math.min(z, RAMP.z1 - 0.1));
      if (h > 0.3) block('brick', e, h / 2 - 0.12, s * z, 0.12, h - 0.2, 1, 1.5);
    }
    // Factory: concrete door frames, piers, a broken cornice and barred windows.
    const jamb = (x, z, w, d, h) => block('concrete', x, h / 2, z, w, h, d, 3);
    jamb(17.4, s * HALL.z, 0.35, 0.62, 3.8); jamb(22.5, s * HALL.z, 0.35, 0.62, 3.8); block('concrete', 19.95, 3.95, s * HALL.z, 5.5, 0.35, 0.62, 3);
    jamb(HALL.x0, s * 10.4, 0.62, 0.3, 3.1); jamb(HALL.x0, s * 14, 0.62, 0.3, 3.1); block('concrete', HALL.x0, 3.24, s * 12.2, 0.62, 0.3, 3.9, 3);
    for (let z = 0; z <= 17; z += 0.55) { const h = 0.21 * Math.round(dice(0, 4)); if (h) block('brickold', HALL.x0, HALL.h + h / 2, s * (z + 0.27), 0.4, h, 0.55, 2); }
    for (let x = HALL.x0; x < HALL.x1; x += 0.55) { const h = 0.21 * Math.round(dice(0, 5)); if (h) block('brickold', x + 0.27, HALL.h + h / 2, s * HALL.z, 0.55, h, 0.4, 2); }
    for (const z of [2.2, 5.2, 8.2]) window_(HALL.x0 - 0.21, 4.4, s * z, 'x');
    for (const x of [13, 15.4, 24, 26.6]) window_(x, 4.4, s * (HALL.z + 0.21), 'z');
    for (const z of [0.6, 3.7, 6.7, 9.7]) block('brickold', HALL.x0 - 0.12, HALL.h / 2, s * z, 0.3, HALL.h, 0.5, 2);
  }
  function window_(x, y, z, axis) {
    const w = 1.7, h = 1.9, flat = axis === 'x';
    block('hollow', x, y, z, flat ? 0.05 : w, h, flat ? w : 0.05, 2);
    block('concrete', x, y - h / 2 - 0.05, z, flat ? 0.3 : w + 0.2, 0.14, flat ? w + 0.2 : 0.3, 3);
    for (const o of [-0.57, 0, 0.57]) block('steel', flat ? x - 0.03 : x + o, y, flat ? z + o : z + 0.03 * Math.sign(z), flat ? 0.05 : 0.06, h, flat ? 0.06 : 0.05, 2);
    for (const o of [-0.45, 0.45]) block('steel', flat ? x - 0.03 : x, y + o, flat ? z : z + 0.03 * Math.sign(z), flat ? 0.05 : w, 0.06, flat ? w : 0.05, 2);
  }
  // Work lamps in the factory.
  for (const s of [1, -1]) for (const z of [3, 9, 15]) for (const x of [14.4, 25.6]) block('glowWarm', x, HALL.h - 0.62, s * z, 0.14, 0.1, 1.3, 1);

  for (const r of RUBBLE) { const [skin, tile] = SKIN[r.skin]; block(skin, r.x, r.y + r.h / 2, r.z, r.w, r.h, r.d, tile); }
  outskirts(block, dice);
}

// Shells of houses just outside the walls: only what shows above them.
function outskirts(block, dice) {
  function shell(x, z, long, floors, alongX, skin) {
    const bay = 2.4, n = Math.round(long / bay), storey = 3.3, box = (o, y, w, h, d = 0.45) => (alongX ? block(skin, x + o, y, z, w, h, d, 2) : block(skin, x, y, z + o, d, h, w, 2));
    for (let f = 1; f < floors; f++) for (let i = 0; i <= n; i++) {
      const o = (i - n / 2) * bay, last = f === floors - 1, left = last ? dice(0, 1) : 1;
      if (left < 0.25) continue;
      const y = f * storey;
      box(o, y + storey * left / 2, 0.95, storey * left);
      if (i < n && (!last || left > 0.6)) { box(o + bay / 2, y + 0.45, bay - 0.95, 0.9); if (!last) box(o + bay / 2, y + storey - 0.25, bay - 0.95, 0.5); }
      if (i < n && !last && dice(0, 1) < 0.5) { const b = alongX ? [x + o + bay / 2, z] : [x, z + o + bay / 2]; block('hollow', b[0], y + 1.85, b[1], alongX ? 1.4 : 0.1, 1.9, alongX ? 0.1 : 1.4, 2); }
    }
  }
  const skins = ['brick', 'brickold', 'ruin'];
  let k = 0;
  for (const [x, z, long, floors] of [[-30, 1, 19, 4], [-6, 1, 17, 3], [14, 1, 19, 4], [-34, -1, 17, 3], [-12, -1, 19, 4], [10, -1, 17, 3], [26, -1, 12, 4]]) { shell(x, z * 67, long, floors, true, skins[k % 3]); shell(x, z * 74, long, floors, true, skins[k++ % 3]); }
  for (const [x, z, long, floors] of [[-1, -44, 19, 3], [-1, -18, 22, 4], [-1, 22, 17, 3], [-1, 46, 19, 4], [1, -34, 22, 4], [1, 26, 19, 3], [1, 50, 17, 4]]) { const at = x < 0 ? -53 : 37; shell(at, z, long, floors, false, skins[k % 3]); shell(at + x * 7, z, long, floors, false, skins[k++ % 3]); }
}

// Coils of razor wire along the top of the outer walls: two crossed sheets with the coil drawn on.
function razor(root) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 512; c.height = 256;
  g.strokeStyle = '#a7a49c'; g.lineWidth = 6;
  for (let i = -1; i < 6; i++) for (const o of [0, 512]) {
    g.beginPath(); g.ellipse(i * 85.33 + 60 + o - 512, 128, 74, 112, 0.12, 0, 7); g.stroke();
    for (let a = 0; a < 6.28; a += 0.42) { const x = i * 85.33 + 60 + o - 512 + Math.cos(a) * 74, y = 128 + Math.sin(a) * 112; g.fillStyle = '#b9b6ae'; g.fillRect(x - 9, y - 3, 18, 6); }
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const pos = [], uv = [], index = [], wide = X1 - X0;
  const sheet = (ax, az, bx, bz, long) => { for (const lean of [0.3, -0.3]) {
    const nx = (bz - az) / long * lean, nz = -(bx - ax) / long * lean, n = pos.length / 3;
    pos.push(ax - nx, 4.92, az - nz, bx - nx, 4.92, bz - nz, bx + nx, 5.72, bz + nz, ax + nx, 5.72, az + nz);
    uv.push(0, 0, long / 1.6, 0, long / 1.6, 1, 0, 1); index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  } };
  for (const s of [1, -1]) { sheet(X0, s * (HALF_Z + 0.25), X1, s * (HALF_Z + 0.25), wide); const x = s > 0 ? X1 + 0.25 : X0 - 0.25; sheet(x, -HALF_Z, x, HALF_Z, HALF_Z * 2); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(index); geometry.computeVertexNormals();
  root.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, alphaTest: 0.3, side: THREE.DoubleSide, color: 0x8f8a82 })));
}
