// Shelled brick houses, built from boxes: walls with doors and windows, jagged where the top was blown off.
// town.js adds them to the map; trim.js draws the pieces in RUBBLE, which are too high up to matter to anyone.
export const RUBBLE = [];   // { skin, x, y, z, w, h, d }
const THICK = 0.36, HEAD = 2.35, STOREY = 3.1;

// Openings along a wall, as [middle, width, sill]; a sill of 0 is a doorway.
const HOUSES = [
  { x0: -31, x1: -24.4, z0: 3.4, z1: 19.2, tall: 6.4,
    west: [[6, 1.5, 0], [9.6, 1.5, 1], [13, 1.5, 1], [16.6, 1.5, 0]], east: [[5.6, 1.6, 1], [9, 1.7, 0], [12.6, 1.6, 1], [16.4, 1.7, 0]],
    near: [[-27.7, 1.7, 0]], far: [[-29.2, 1.4, 1], [-26.4, 1.6, 0]], inside: [[11, -29.3, 1.6]], slab: [11.2, 19] },
  { x0: -31, x1: -24.4, z0: 25.2, z1: 44.2, tall: 5.2,
    west: [[28, 1.5, 0], [31.8, 1.5, 1], [36.2, 1.6, 0], [40.4, 1.5, 1]], east: [[27.6, 1.6, 1], [31, 1.7, 0], [35, 1.6, 1], [38.6, 1.6, 1], [42, 1.7, 0]],
    near: [[-29, 1.6, 0], [-26.2, 1.4, 1]], far: [[-27.7, 1.7, 0]], inside: [[34, -26, 1.6], [39.6, -29.4, 1.6]], slab: [25.4, 33.8] },
];

export function buildRuins({ wall, solid, pair }) {
  let seed = 41;
  const dice = (a, b) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647);

  // One wall from `a` to `b`. `along` is 'x' or 'z', `at` its position on the other axis, `s` the half of the map.
  function ruin(along, at, a, b, holes, tall, s, skin = 'ruin') {
    const box = (from, to, y, h, low = true) => {
      if (to - from < 0.02) return;
      const m = (from + to) / 2, long = to - from;
      const [x, z, w, d] = along === 'x' ? [m, s * at, long, THICK] : [at, s * m, THICK, long];
      if (low) wall(skin, x, z, w, d, h, y); else RUBBLE.push({ skin, x, y, z, w, h, d });
    };
    let from = a;
    for (const [m, w, sill] of holes) {
      box(from, m - w / 2, 0, STOREY);
      if (sill) { box(m - w / 2, m + w / 2, 0, sill); RUBBLE.push(ledge(along, at, m, w, sill, s)); }
      box(m - w / 2, m + w / 2, HEAD, STOREY - HEAD);
      RUBBLE.push(ledge(along, at, m, w + 0.3, HEAD + 0.14, s, 0.02));
      from = m + w / 2;
    }
    box(from, b, 0, STOREY);
    // What is left of the upper floor: columns of brick, stepped where they broke, with window gaps.
    const step = 0.42, count = Math.round((b - a) / step), rise = [];
    let level = dice(0.2, 1);
    for (let i = 0; i < count; i++) {
      level = Math.min(1, Math.max(0, level + dice(-0.3, 0.3)));
      const end = Math.min(i, count - 1 - i) < 3 ? 0.35 : 0;   // corners stand longest
      rise.push(Math.round(Math.min(1, level + end) * (tall - STOREY) / 0.21) * 0.21);
    }
    for (let i = 0; i < count; i++) {
      const f = a + i * (b - a) / count, t = f + (b - a) / count, m = (f + t) / 2;
      const gap = holes.some(([h, w]) => Math.abs(h - m) < w / 2);
      if (gap) { box(f, t, STOREY, Math.min(rise[i], 0.84), false); if (rise[i] > 2.5) box(f, t, STOREY + 2.31, rise[i] - 2.31, false); } else if (rise[i] > 0) box(f, t, STOREY, rise[i], false);
    }
    // Solid as far as the lowest stretch, so shots do not pass through brick.
    for (let i = 0; i + 4 <= count; i += 4) {
      const low = Math.min(...rise.slice(i, i + 4));
      if (low < 0.4) continue;
      const f = a + i * (b - a) / count, long = 4 * (b - a) / count;
      if (along === 'x') solid(f + long / 2, STOREY, s * at, long, low, THICK); else solid(at, STOREY, s * (f + long / 2), THICK, low, long);
    }
  }
  const ledge = (along, at, m, w, y, s, out = 0.1) => (along === 'x'
    ? { skin: 'sill', x: m, y: y - 0.02, z: s * at, w: w + 0.12, h: 0.12, d: THICK + out }
    : { skin: 'sill', x: at, y: y - 0.02, z: s * m, w: THICK + out, h: 0.12, d: w + 0.12 });

  for (const h of HOUSES) for (const s of [1, -1]) {
    const e = THICK / 2;
    ruin('z', h.x0, h.z0 - e, h.z1 + e, h.west, h.tall, s); ruin('z', h.x1, h.z0 - e, h.z1 + e, h.east, h.tall, s);
    ruin('x', h.z0, h.x0 + e, h.x1 - e, h.near, h.tall + 0.8, s); ruin('x', h.z1, h.x0 + e, h.x1 - e, h.far, h.tall + 0.8, s);
    for (const [z, door, w] of h.inside) ruin('x', z, h.x0 + e, h.x1 - e, [[door, w, 0]], STOREY + 0.9, s, 'inner');
    const [a, b] = h.slab;   // the part of the upper floor that held
    wall('slab', (h.x0 + h.x1) / 2, s * (a + b) / 2, h.x1 - h.x0 - THICK, b - a, 0.22, STOREY - 0.22);
  }
  // Inside and against the houses.
  pair('heapLow', -29.6, 6.2, { ghost: true }); pair('crate1', -25.4, 7, { tilt: 0.2 }); pair('drum', -30.2, 13.6); pair('crate1', -25.2, 13, { tilt: 0.06 }); pair('heapLow', -25.8, 12.2, { ghost: true, tilt: 0.6 }); pair('sacks', -29.8, 18);
  pair('cratesA', -25.4, 28.3, { tilt: 0.04 }); pair('heapLow', -28.6, 31.6, { ghost: true }); pair('bagsLow', -28.2, 34.9, { y: -0.02 }); pair('drums', -30.2, 43.3); pair('heapLow', -25.6, 40.2, { ghost: true, tilt: 1 }); pair('crate1', -25.3, 36.8);
  pair('heapLow', -23.4, 12.4, { ghost: true, tilt: 2 }); pair('heapLow', -32, 11.4, { ghost: true }); pair('heapLow', -23.2, 36.4, { ghost: true }); pair('heapLow', -32.2, 30, { ghost: true, tilt: 1 });
}
