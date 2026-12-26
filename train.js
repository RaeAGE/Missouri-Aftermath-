// The four walk-in train cars: where they stand, what is solid, how high the floor is, and their
// interiors. The model in kit.glb is only an outer shell. Lengths run along each car from its middle:
// the coupling end (with the bellows) is at about -7.5 and the plain end at 9.65.
const X = -27.5;
export const CARS = [{ z: 9.75, s: 1 }, { z: 9.75, s: -1 }, { z: 34.9, s: 1 }, { z: 34.9, s: -1 }];   // s: which half of the map
const FLOOR = 0.4, TOP = 3.05, FROM = -5.9, TO = 8.9;   // the cabin
const IN = 1.52, OUT = 1.72, DOOR = 0.6;                // inner and outer face of its sides; half a doorway
const SILL = 1.43, HEAD = 2.58;
const WINDOWS = [[-5.8, -4.91], [-4.21, -3.86], [-3.56, -3.22], [-2.54, 0.31], [1, 1.35], [1.65, 1.99], [2.68, 5.53], [6.22, 6.57], [6.87, 7.21], [7.9, 8.8]];
const PILLARS = WINDOWS.map(([, end], i) => [end, WINDOWS[i + 1]?.[0] ?? TO]).concat([[FROM, -5.8]]);
const SCREENS = [[-2.8, 1], [2.34, -1], [5.86, 1]];     // half-width partitions, so no one can fire straight down the car
const BENCHES = [[-1.1, 2.5], [4.1, 2.7]];              // under the wide windows: middle and length

// Solids as [minX, minY, minZ, maxX, maxY, maxZ]. `glass` stops bodies and the camera but not bullets,
// `over` is overhead, and `floor` only stops bullets: feet use trainFloor().
export function trainSolids() {
  const out = [];
  for (const car of CARS) {
    const add = (x0, x1, y0, y1, a, b, flag) => {
      const z0 = car.s * (car.z + a), z1 = car.s * (car.z + b);
      const box = [X + x0, y0, Math.min(z0, z1), X + x1, y1, Math.max(z0, z1)];
      if (flag) box[flag] = true;
      out.push(box);
    };
    const sides = (x0, x1, ...rest) => { add(x0, x1, ...rest); add(-x1, -x0, ...rest); };
    sides(IN, OUT, 0, TOP, FROM, TO, 'glass');
    sides(IN, OUT, 0, SILL, FROM, TO);
    sides(IN, OUT, HEAD, TOP, FROM, TO, 'over');
    for (const [a, b] of PILLARS) sides(IN, OUT, SILL, HEAD, a, b);
    sides(DOOR + 0.03, 1.25, 0, TOP, 8.85, 9.54); sides(1.25, OUT, 0, TOP, 8.85, 9.2);
    sides(DOOR + 0.03, 1.25, 0, TOP, -6.55, -5.85); sides(1.25, OUT, 0, TOP, -6.2, -5.85);
    sides(0.56, 0.68, 0, TOP, -7.5, -6.5);
    add(-OUT, OUT, TOP, 4.9, -7.5, 9.5, 'over');
    add(-DOOR, DOOR, 2.6, TOP, 9, 9.6, 'over'); add(-DOOR, DOOR, 2.55, TOP, -7.5, -6, 'over');
    add(-IN, IN, 0, FLOOR, FROM, 9.6, 'floor'); add(-0.56, 0.56, 0, 0.48, -7.45, FROM, 'floor');
    for (const [z, side] of SCREENS) add(side > 0 ? 0.3 : -IN, side > 0 ? IN : -0.3, FLOOR, 2.5, z - 0.05, z + 0.05);
    for (const [z, length] of BENCHES) sides(1.02, IN, 0, FLOOR + 0.46, z - length / 2, z + length / 2);
  }
  return out;
}

// Floor height in a car or on the plates leading up to its ends; 0 anywhere else.
const PROFILE = [[-8.7, 0], [-7.5, 0.5], [-6.6, 0.5], [-5.9, FLOOR], [9.6, FLOOR], [10.6, 0]];
export function trainFloor(x, z) {
  const across = Math.abs(x - X), along = Math.abs(z);
  if (across > IN) return 0;
  for (let i = 0; i < CARS.length; i += 2) {
    const at = along - CARS[i].z;
    if (at < PROFILE[0][0] || at > PROFILE[5][0] || (across > 0.75 && (at < FROM || at > 9.6))) continue;
    for (let k = 1; k < PROFILE.length; k++) {
      const [z0, h0] = PROFILE[k - 1], [z1, h1] = PROFILE[k];
      if (at <= z1) return h0 + (h1 - h0) * (at - z0) / (z1 - z0);
    }
  }
  return 0;
}

// Builds the cabins out of walls.js boxes.
export function furnish(box) {
  for (const { z, s } of CARS) {
    const block = (skin, x, y, at, w, h, d, tile = 2, slope = 0) => box(skin, X + x, y, s * (z + at), w, h, d, tile, s * slope);
    const both = (skin, x, ...rest) => { block(skin, x, ...rest); block(skin, -x, ...rest); };
    const middle = (FROM + TO) / 2, length = TO - FROM, wall = (IN + 1.62) / 2;
    block('grip', 0, FLOOR - 0.03, middle, 3.2, 0.06, length, 1.6);
    block('cabin', 0, TOP + 0.03, middle, 3.5, 0.06, length, 3);
    both('cabin', wall - 0.01, (FLOOR + SILL) / 2, middle, 0.08, SILL - FLOOR, length, 3);
    both('cabin', 1.62, (HEAD + TOP) / 2, middle, 0.2, TOP - HEAD, length, 3);
    both('dark', 1.6, SILL, middle, 0.2, 0.05, length); both('dark', 1.62, HEAD, middle, 0.24, 0.05, length);
    both('dark', IN - 0.01, FLOOR + 0.06, middle, 0.04, 0.12, length);
    for (const [a, b] of PILLARS) both('cabin', 1.61, (SILL + HEAD) / 2, (a + b) / 2, 0.18, HEAD - SILL, b - a, 3);
    // Doors: a frame around each closed pair, and the seam between the leaves.
    for (const at of [-3.71, 1.5, 6.71]) {
      for (const e of [-0.62, 0.62]) both('dark', IN - 0.02, (FLOOR + HEAD) / 2, at + e, 0.06, HEAD - FLOOR, 0.07);
      both('dark', IN - 0.015, (FLOOR + SILL) / 2, at, 0.05, SILL - FLOOR, 0.03);
      both('rail', IN - 0.03, 1.2, at - 0.1, 0.05, 0.42, 0.04); both('rail', IN - 0.03, 1.2, at + 0.1, 0.05, 0.42, 0.04);
      both(s > 0 ? 'glowBlue' : 'glowRed', IN - 0.01, HEAD + 0.12, at, 0.03, 0.04, 0.9, 1);
    }
    // End walls around the doorways, and the lining of each passage.
    for (const [at, far, head, low] of [[8.86, 9.6, 2.62, FLOOR], [-5.86, -7.42, 2.55, 0.48]]) {
      const side = (DOOR + 1.6) / 2, deep = Math.abs(far - at), mid = (at + far) / 2, half = at > 0 ? DOOR : 0.55;
      both('cabin', side, (FLOOR + TOP) / 2, at, 1.6 - DOOR, TOP - FLOOR, 0.1, 3);
      block('cabin', 0, (head + TOP) / 2, at, DOOR * 2 + 0.02, TOP - head, 0.1, 3);
      both('dark', half + 0.025, (low + head) / 2, mid, 0.05, head - low, deep);
      block('dark', 0, head + 0.02, mid, half * 2, 0.04, deep);
      block('grip', 0, low - 0.02, mid, half * 2, 0.06, deep, 1.6);
      both('rail', DOOR + 0.05, (FLOOR + head) / 2, at + (at > 0 ? -0.06 : 0.06), 0.09, head - FLOOR, 0.04);
    }
    // Plates up from the ground.
    block('grip', 0, 0.2, 10.1, 1.3, 0.05, 1.08, 1.6, Math.atan2(0.4, 1));
    block('grip', 0, 0.23, -8.08, 1.3, 0.05, 1.3, 1.6, -Math.atan2(0.5, 1.2));
    for (const [at, side] of SCREENS) {
      block('cabin', side * 0.92, 0.95, at, 1.2, 1.1, 0.08, 3); block('dark', side * 0.92, 1.52, at, 1.24, 0.06, 0.12);
      block('cabin', side * 0.92, 2.02, at, 1.2, 0.94, 0.06, 3); block('dark', side * 0.92, 2.5, at, 1.24, 0.06, 0.12);
      block('rail', side * 0.3, (FLOOR + TOP) / 2, at, 0.06, TOP - FLOOR, 0.06);
    }
    for (const [at, long] of BENCHES) {
      both('seat', 1.26, FLOOR + 0.42, at, 0.48, 0.09, long); both('seat', 1.46, FLOOR + 0.73, at, 0.09, 0.5, long);
      both('dark', 1.3, FLOOR + 0.19, at, 0.34, 0.38, long - 0.2);
      for (let k = -1; k <= 1; k++) both('dark', 1.27, FLOOR + 0.48, at + k * long / 3.2, 0.5, 0.05, 0.03);
      for (const e of [-1, 1]) both('rail', 0.98, (FLOOR + TOP) / 2, at + e * long / 2, 0.045, TOP - FLOOR, 0.045);
      both('rail', 0.98, 2.36, at, 0.04, 0.04, long);
      both('dark', 1.33, HEAD + 0.08, at, 0.4, 0.05, long);   // luggage rack
    }
    for (const at of [-4.6, -1.1, 1.6, 4.1, 7.4]) both('glowWarm', 0.55, TOP - 0.02, at, 0.12, 0.05, 1.7, 1);
  }
}
