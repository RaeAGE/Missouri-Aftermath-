// Freight Yard: the 5v5 arena as plain data. Blue starts at +z, red at -z; every piece on one
// half is repeated on the other, so both teams get the same routes, cover and sight lines.
export const HALF_X = 30, HALF_Z = 44;
export const HALL = { x0: 11, x1: 29.6, z: 17, h: 6.2 };
export const DECK = { x0: -9.6, x1: 11, z: 2, top: 3.3 };
export const RAMP = { x0: -9.6, x1: -7.2, z0: 2, z1: 12 };

// Footprint of each model in assets/arena/kit.glb: width (x), height, depth (z).
const SIZE = {
  container: [3.1, 3.1, 6.25], containerGrey: [3.1, 3.1, 6.25], frameA: [2.6, 3, 5.8], frameB: [3.05, 3.1, 6.1],
  boxA: [1.3, 1, 2.4], boxB: [0.8, 0.63, 1.6], box2: [1.2, 0.9, 2.5], box3: [1.2, 0.92, 2.5], box4: [1.1, 0.72, 2],
  box5a: [1.65, 1.07, 2.9], box5b: [1.65, 1.07, 2.9], barrelA: [0.56, 0.9, 0.56], barrelB: [0.56, 0.9, 0.56],
  tank1: [0.26, 1.42, 0.26], tank3: [0.55, 1.42, 0.55], floodlight: [0.6, 3.6, 0.6], barrier: [2.9, 1.2, 0.4],
  sign: [2.4, 1.32, 0.7], lift: [1.45, 1.1, 4.4], small2: [1, 0.84, 0.65], reactor: [2.1, 2.1, 4.9],
  truck: [4.2, 3.2, 8.2], forklift: [3.2, 1.75, 7], coach: [4, 4.9, 19.4], loco: [4.1, 5.1, 20.4],
  pallet: [1.6, 0.17, 2.3], tripod: [0.5, 1.16, 0.5], pipe: [0.87, 0.87, 4.4], ext: [0.6, 1.55, 0.3], small4: [0.5, 0.35, 0.33],
};

export const PROPS = [];    // { model, x, y, z, yaw, team }
export const WALLS = [];    // { skin, x, y (underside), z, w, h, d, roof? }
export const SOLIDS = [];   // [minX, minY, minZ, maxX, maxY, maxZ]
const solid = (x, y, z, w, h, d) => SOLIDS.push([x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2]);

function put(model, x, z, { turn = 0, tilt = 0, y = 0, team = '', ghost = false } = {}) {
  PROPS.push({ model, x, y, z, yaw: turn * Math.PI / 2 + tilt, team });
  if (ghost) return;
  const [w, h, d] = SIZE[model];
  solid(x, y, z, turn % 2 ? d : w, h, turn % 2 ? w : d);
}
// One on each half, turned to match.
function pair(model, x, z, o = {}) {
  const colour = o.team === 'own';
  put(model === 'crate' ? 'box5a' : model, x, z, { ...o, team: colour ? 'blue' : '' });
  put(model === 'crate' ? 'box5b' : model, x, -z, { ...o, turn: (o.turn || 0) + 2, team: colour ? 'red' : '' });
}
function wall(skin, x, z, w, d, h, y = 0, extra = {}) {
  WALLS.push({ skin, x, y, z, w, h, d, ...extra });
  solid(x, y, z, w, h, d);
}
const walls = (skin, x, z, w, d, h, y, extra) => { wall(skin, x, z, w, d, h, y, extra); wall(skin, x, -z, w, d, h, y, extra); };

// Perimeter.
for (let x = -27.5; x <= 27.5; x += 5) {
  wall('blue', x, HALF_Z + 0.25, 5, 0.5, 5);
  wall('red', x, -HALF_Z - 0.25, 5, 0.5, 5);
}
for (let z = -41.5; z <= 41.5; z += 5.1875) {
  wall('rivet', -HALF_X - 0.25, z, 0.5, 5.1875, 5);
  wall('rivet', HALF_X + 0.25, z, 0.5, 5.1875, 5);
}

// ---- Rail line (west): long range. The hanging train is its outer wall.
put('coach', -27.5, 9.75); put('coach', -27.5, -9.7); put('coach', -27.5, 29.2); put('loco', -27.5, -29.6, { turn: 2 });
put('truck', -19.2, 0, { tilt: 0.06 });
pair('sign', -23.6, 9, { tilt: 0.12 });
pair('box3', -14.2, 11.6); pair('box3', -14.2, 11.6, { y: 0.9, tilt: 0.05 });
pair('crate', -20.4, 15.5, { turn: 1, tilt: 0.08 });
pair('barrelA', -18.2, 15.1); pair('barrelB', -17.6, 15.6);
pair('containerGrey', -23.9, 23.6);
pair('barrier', -16.6, 21.4, { tilt: 0.1 });
pair('box4', -14.1, 26);

// ---- Divider between rail line and overpass: containers, open at the centre and at z = 18.
pair('container', -11.2, 6.75, { team: 'own' });
pair('containerGrey', -11.2, 13.1);
pair('container', -11.2, 13.1, { y: 3.12, tilt: 0.05, team: 'own' });
pair('container', -11.2, 23.4, { team: 'own' });
pair('frameB', -11.2, 23.4, { y: 3.12, tilt: -0.04 });

// ---- Overpass (centre): a deck over the middle, one ramp up per team.
const { x0, x1, top } = DECK;
wall('deck', (x0 + x1) / 2, 0, x1 - x0, DECK.z * 2, 0.3, top - 0.3);
for (const z of [1.95, -1.95]) {      // rails, open at the ramp and at one drop
  wall('rail', -0.35, z, 13.7, 0.1, 1, top);
  wall('rail', 9.9, z, 2.2, 0.1, 1, top);
}
put('containerGrey', 1.2, 0);
for (const x of [-4.4, 6.6]) for (const z of [1.5, -1.5]) wall('beam', x, z, 0.45, 0.45, top - 0.3);
put('lift', 8.7, 0, { tilt: 0.1 });
pair('sign', -3.2, 8.6, { tilt: -0.1 });
pair('crate', 5.6, 9.4, { turn: 1 }); pair('box2', 5.5, 9.4, { turn: 1, y: 1.07, tilt: 0.06 });
pair('boxA', -3.6, 15.4, { tilt: 0.1 }); pair('barrelB', -2.5, 15); pair('barrelA', -2.4, 15.8);
pair('containerGrey', 2, 20.6, { turn: 1 });
pair('frameA', -6.4, 22, { turn: 1 });
pair('sign', 1.2, 26.4, { tilt: 0.14 });
pair('small2', 9.9, 14.6, { turn: 1 }); pair('tank3', 10.3, 13.5);
pair('frameB', 9.7, 25.8, { turn: 1 });

// ---- Generator hall (east): close quarters, indoors.
const H = HALL, mid = (H.x0 + H.x1) / 2;
walls('hall', H.x0, 15.6, 0.4, 3.2, H.h);             // west side, a door each half
walls('hall', H.x0, 5.2, 0.4, 10.4, H.h);
walls('hall', H.x0, 12.2, 0.4, 3.6, H.h - 3.1, 3.1);
walls('hall', 14.35, H.z, 6.3, 0.4, H.h);             // ends, with a loading door
walls('hall', 26, H.z, 7.2, 0.4, H.h);
walls('hall', 19.95, H.z, 4.9, 0.4, H.h - 3.8, 3.8);
wall('hall', H.x1, 0, 0.4, H.z * 2 + 0.4, H.h);
wall('steel', 12.05, 0, 1.7, 0.4, 4.4);               // the dividing wall and its two doors
wall('steel', 20, 0, 9.2, 0.4, 4.4);
wall('steel', 28.2, 0, 2.6, 0.4, 4.4);
wall('steel', 14.15, 0, 2.5, 0.4, 1.4, 3); wall('steel', 25.75, 0, 2.3, 0.4, 1.4, 3);
pair('reactor', 20, 4.6, { turn: 1, y: 0.12 });
pair('crate', 13, 7.6, { turn: 0 });
pair('box3', 26.6, 8.6, { turn: 1 }); pair('box2', 26.6, 8.6, { turn: 1, y: 0.92, tilt: 0.07 });
pair('box5a', 19.6, 11.6, { turn: 1, tilt: 0.05 });
pair('tank3', 28.9, 4.2); pair('tank3', 28.9, 5); pair('barrelA', 28.8, 12.2); pair('barrelB', 28.8, 13); pair('barrelA', 28.1, 12.7);
pair('boxA', 13.6, 14.6, { turn: 1 });
pair('ext', 29.2, 1.6, { turn: 3, y: 0.7, ghost: true });
for (let x = 13; x < 29; x += 5.533) {                // roof slabs with skylights between
  wall('roof', x + 1.35, 0, 3.1, H.z * 2 + 0.4, 0.25, H.h, { roof: true });
}
for (let z = -15; z <= 15; z += 6) wall('beam', mid, z, H.x1 - H.x0, 0.3, 0.45, H.h - 0.5, { roof: true });

// ---- Between the hall and the spawns.
pair('container', 19.8, 24.2, { turn: 1, team: 'own' });
pair('box4', 26.8, 23, { tilt: 0.2 }); pair('sign', 13.4, 22.4, { tilt: 0.1 });

// ---- Spawns: screened from every lane.
pair('container', -3.4, 31, { turn: 1, team: 'own' }); pair('container', 3.4, 31, { turn: 1, team: 'own' });
pair('containerGrey', 0.2, 31, { turn: 1, y: 3.12 });
pair('containerGrey', -20, 31.4, { turn: 1 });
pair('containerGrey', -14.4, 35.7);
pair('container', 16, 32.4, { turn: 1, team: 'own' });
pair('forklift', 25.4, 37.6, { tilt: 0.2 });
pair('crate', -10.6, 40.6, { turn: 1 }); pair('box4', 11, 41.4, { turn: 1 });
pair('pallet', -13.6, 40.8, { ghost: true, tilt: 0.3 });
pair('floodlight', -22.4, 42.6, { turn: 2, tilt: -0.5 }); pair('floodlight', 20, 42.6, { turn: 2, tilt: 0.4 });
pair('tripod', -9.2, 28.8); pair('floodlight', -13.4, 17.6, { turn: 2, tilt: 0.6 });

// Ramps, as steps for bullets and shoulders; feet use rampHeight().
for (let i = 0; i < 10; i++) {
  for (const s of [1, -1]) {
    const z = s * (RAMP.z1 - 0.5 - i), h = DECK.top * (i + 0.5) / 10;
    SOLIDS.push(Object.assign([RAMP.x0, 0, z - 0.5, RAMP.x1, h, z + 0.5], { step: true }));
  }
}
export function rampHeight(x, z) {
  const a = Math.abs(z);
  if (x < RAMP.x0 - 0.2 || x > RAMP.x1 + 0.1 || a < RAMP.z0 || a > RAMP.z1) return 0;
  return DECK.top * (RAMP.z1 - a) / (RAMP.z1 - RAMP.z0);
}

// Five spawn points per team, all screened from the lanes. Blue faces -z, red +z.
const SPOTS = [[-3, 38], [3.5, 37], [-8.4, 36.6], [9.4, 36], [14, 38]];
export const SPAWNS = { blue: SPOTS.map(([x, z]) => ({ x, z, yaw: 0 })), red: SPOTS.map(([x, z]) => ({ x, z: -z, yaw: Math.PI })) };

// Lane centres (west to east) for the bots' plans.
export const LANES = [-19, 0, 20];

// Cover worth hiding behind: anything on the ground that hides a crouching soldier.
export const COVER = PROPS.filter((p) => p.y < 0.2 && SIZE[p.model][1] >= 0.9 && !['tripod', 'floodlight', 'coach', 'loco', 'barrier', 'ext'].includes(p.model)).map((p) => {
  const [w, h, d] = SIZE[p.model], turned = Math.round(p.yaw / (Math.PI / 2)) % 2 !== 0;
  const above = PROPS.find((q) => q.y > 0.2 && Math.hypot(q.x - p.x, q.z - p.z) < 0.5);
  return { x: p.x, z: p.z, w: turned ? d : w, d: turned ? w : d, h: above ? above.y + SIZE[above.model][1] : h };
}).filter((c) => c.h >= 1.3);
