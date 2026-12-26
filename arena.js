// Freight Yard: the 5v5 arena as plain data. Blue starts at +z, red at -z; every piece on one
// half is repeated on the other, so both teams get the same routes, cover and sight lines.
import { trainSolids } from './train.js';

export const X0 = -46, X1 = 30, HALF_Z = 60;   // west wall, east wall, and the end walls
export const MAP = { x: -47, z: -61, w: 78, d: 122 };   // what the ground, its paint and the baked light cover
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

function put(model, x, z, { turn = 0, tilt = 0, y = 0, team = '', ghost = false, site = false } = {}) {
  PROPS.push({ model, x, y, z, yaw: turn * Math.PI / 2 + tilt, team, site: site ? (z > 0 ? 'blue' : 'red') : '' });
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
for (let x = X0 + 2.5; x < X1; x += 5) {
  const w = Math.min(5, X1 - x + 2.5), at = x - 2.5 + w / 2;
  wall('blue', at, HALF_Z + 0.25, w, 0.5, 5);
  wall('red', at, -HALF_Z - 0.25, w, 0.5, 5);
}
for (let z = -57.5; z <= 57.5; z += 5) {
  wall('rivet', X0 - 0.25, z, 0.5, 5, 5);
  wall('rivet', X1 + 0.25, z, 0.5, 5, 5);
}

// ---- Tank yard (far west): wide open ground around fuel tanks, behind the train.
export const TANKS = [];   // { x, z, r, h }
function tank(x, z, r, h) {
  TANKS.push({ x, z, r, h });
  // A round tank as two crossed boxes, close enough for shoulders and bullets.
  solid(x, 0, z, r * 1.88, h, r * 1.1); solid(x, 0, z, r * 1.1, h, r * 1.88); solid(x, 0, z, r * 1.5, h, r * 1.5);
}
tank(-38.2, 0, 3.6, 6.4);
for (const s of [1, -1]) { tank(-41.6, s * 14.5, 2.5, 5); tank(-34.6, s * 31.5, 2.5, 5); }
pair('reactor', -33.4, 9.4, { y: 0.12 });
pair('crate', -38, 8.6, { turn: 1, tilt: 0.1 });
pair('box3', -44.6, 7.4); pair('box3', -44.6, 7.4, { y: 0.9, tilt: 0.06 });
pair('container', -38.4, 22.6, { turn: 1, team: 'own' });
pair('sign', -33.2, 18.2, { tilt: 0.1 }); pair('barrelA', -32.2, 16.4); pair('barrelB', -31.6, 16.9);
pair('containerGrey', -43.6, 32, { tilt: 0.03 });
pair('crate', -40.2, 38.6, { turn: 1, tilt: -0.08 }); pair('box2', -40.2, 38.6, { turn: 1, y: 1.07 });
pair('sign', -33.4, 41.6, { tilt: 0.08 });
pair('containerGrey', -37.6, 47.8, { turn: 1 });
pair('tank3', -44.9, 20); pair('tank3', -44.9, 20.8);

// ---- Rail line (west): long range. The hanging train divides it from the tank yard, with gaps at z = 0 and 22.
pair('coach', -27.5, 9.75, { ghost: true }); pair('coach', -27.5, 34.9, { ghost: true });   // solid and walk-in: see train.js
SOLIDS.push(...trainSolids());
for (let z = -56; z <= 56; z += 14) solid(-29.75, 0, z, 0.45, 6, 0.6);
put('truck', -19.2, 0, { tilt: 0.06 });
pair('sign', -23.6, 9, { tilt: 0.12 });
pair('box3', -14.2, 11.6); pair('box3', -14.2, 11.6, { y: 0.9, tilt: 0.05 });
pair('crate', -20.4, 15.5, { turn: 1, tilt: 0.08 });
pair('barrelA', -18.2, 15.1); pair('barrelB', -17.6, 15.6);
pair('containerGrey', -23.9, 23.6);
pair('barrier', -16.6, 21.4, { tilt: 0.1 });
pair('box4', -14.1, 26);
pair('container', -19.6, 36.4, { team: 'own' }); pair('crate', -15.2, 32.2, { tilt: 0.1 }); pair('sign', -22.7, 30.6, { tilt: 0.1 });
pair('box3', -15.4, 42.2, { turn: 1 }); pair('box3', -15.4, 42.2, { turn: 1, y: 0.9, tilt: 0.05 });

// ---- Divider between rail line and overpass: containers, open at the centre and at z = 18.
pair('container', -11.2, 6.75, { team: 'own' });
pair('containerGrey', -11.2, 13.1);
pair('container', -11.2, 13.1, { y: 3.12, tilt: 0.05, team: 'own' });
pair('container', -11.2, 23.4, { team: 'own' });
pair('frameB', -11.2, 23.4, { y: 3.12, tilt: -0.04 });
pair('containerGrey', -11.2, 33.4); pair('container', -11.2, 39.7, { team: 'own' }); pair('containerGrey', -11.2, 39.7, { y: 3.12, tilt: 0.04 });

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

// ---- Loading bay (centre, behind the overpass).
pair('forklift', -5.4, 34.4, { tilt: 0.3 });
pair('container', 2.6, 33.4, { turn: 1, team: 'own' }); pair('container', 2.6, 33.4, { turn: 1, y: 3.12, tilt: 0.05, team: 'own' });
pair('frameA', 8.4, 38.2); pair('crate', -1.6, 40.8, { turn: 1, tilt: 0.06 });
pair('barrelA', 4.6, 38.4); pair('barrelB', 5.2, 38.9); pair('sign', -7, 41.4, { tilt: -0.12 });

// ---- Checkpoint (east): an open-topped walled yard with a way through each side.
walls('steel', 15.2, 31, 3.4, 0.35, 3.1); walls('steel', 23, 31, 5, 0.35, 3.1);
walls('steel', 16.4, 40, 5.8, 0.35, 3.1); walls('steel', 24, 40, 3, 0.35, 3.1);
walls('steel', 13.5, 32.6, 0.35, 3.6, 3.1); walls('steel', 13.5, 38.5, 0.35, 3.4, 3.1);
walls('steel', 25.5, 34, 0.35, 6.4, 3.1); walls('steel', 25.5, 39.7, 0.35, 0.9, 3.1);
pair('box5a', 19.2, 35.6, { tilt: 0.08 }); pair('box2', 19.2, 35.6, { y: 1.07, tilt: -0.05 });
pair('barrelA', 24.6, 32.2); pair('barrelB', 24.7, 33); pair('small2', 14.6, 39.2);
pair('box3', 28.6, 30.2); pair('box3', 28.6, 30.2, { y: 0.9 }); pair('crate', 28.2, 42.6, { tilt: 0.05 });

// ---- Home ends: screened from every lane.
pair('container', -3.4, 47, { turn: 1, team: 'own' }); pair('container', 3.4, 47, { turn: 1, team: 'own' });
pair('containerGrey', 0.2, 47, { turn: 1, y: 3.12 });
pair('containerGrey', -20.4, 47.4, { turn: 1 }); pair('containerGrey', -14.4, 51.7);
pair('container', 16, 47, { turn: 1, team: 'own' });
pair('forklift', 25.4, 53.6, { tilt: 0.2 });
pair('crate', -10.6, 56.6, { turn: 1 }); pair('box4', 12, 57.6, { turn: 1 });
pair('pallet', -13.6, 57.4, { ghost: true, tilt: 0.3 }); pair('container', -29.4, 53.4, { team: 'own' });
pair('floodlight', -22.4, 58.6, { turn: 2, tilt: -0.5 }); pair('floodlight', 20, 58.6, { turn: 2, tilt: 0.4 }); pair('floodlight', -44.6, 44, { turn: 2, tilt: -0.9 });
pair('tripod', -8.6, 45.4); pair('floodlight', -13.4, 17.6, { turn: 2, tilt: 0.6 });

// ---- Bomb sites: a fuel reactor against each end wall, low cover around it, ways in on three sides.
export const SITES = { blue: { x: 3, z: 53.6, r: 4.6 }, red: { x: 3, z: -53.6, r: 4.6 } };
pair('reactor', 3, 57.9, { turn: 1, y: 0.12, site: true });
pair('tank3', -0.4, 58.6, { site: true }); pair('tank3', 6.4, 58.6, { site: true }); pair('barrelA', 7.2, 57.6, { site: true }); pair('barrelB', -1.2, 57.6, { site: true });
pair('crate', -2.8, 51, { turn: 1, tilt: 0.12, site: true }); pair('box2', 8.8, 51.6, { tilt: 0.1, site: true }); pair('sign', 3.4, 50, { tilt: 0.06, site: true });

// Ramps, as steps for bullets and shoulders; feet use rampHeight(). The high end is open below, so
// you can walk in under it; the low end, too low to stand in, is boxed in where walls.js shows it.
export const RAMP_OPEN = 5;   // metres from the middle where the space underneath closes
for (let i = 0; i < 10; i++) {
  for (const s of [1, -1]) {
    const z = s * (RAMP.z1 - 0.5 - i), h = DECK.top * (i + 0.5) / 10, under = Math.abs(z) < RAMP_OPEN ? h - 0.3 : 0;
    SOLIDS.push(Object.assign([RAMP.x0, under, z - 0.5, RAMP.x1, h, z + 0.5], { step: true }));
  }
}
export function rampHeight(x, z) {
  const a = Math.abs(z);
  if (x < RAMP.x0 - 0.2 || x > RAMP.x1 + 0.1 || a < RAMP.z0 || a > RAMP.z1) return 0;
  return DECK.top * (RAMP.z1 - a) / (RAMP.z1 - RAMP.z0);
}

// Where each team starts a match, and every place anyone may come back in. match.js picks the safest.
const START = [[-5, 55.6], [-8.6, 52.4], [10.4, 54.6], [12.6, 51.6], [15.4, 55]];
const RETURN = [...START, [-20, 54], [-24, 51.6], [-34, 55], [-42, 54], [20, 51], [27.6, 47.6], [-26, 57],
  [-44, 40.5], [-32, 45], [-31.6, 36.4], [-23, 41], [-15.6, 38.4], [-8, 38], [-1, 37], [6, 43.4], [11, 43], [27.8, 36], [16, 34], [22.6, 38],
  [-43.8, 27], [-31.4, 26.6], [27.6, 27], [6, 28.4], [-17.4, 27.6]];
const face = (x, z) => ({ x, z, yaw: z > 0 ? 0 : Math.PI });
export const SPAWNS = {
  blue: START.map(([x, z]) => face(x, z)), red: START.map(([x, z]) => face(x, -z)),
  all: RETURN.flatMap(([x, z]) => [face(x, z), face(x, -z)]),
};

// Lane centres for the bots' plans: rail line, overpass, hall, tank yard.
export const LANES = [-19, 0, 20, -38];

// Cover worth hiding behind: anything on the ground that hides a crouching soldier.
export const COVER = PROPS.filter((p) => p.y < 0.2 && SIZE[p.model][1] >= 0.9 && !['tripod', 'floodlight', 'coach', 'loco', 'barrier', 'ext'].includes(p.model)).map((p) => {
  const [w, h, d] = SIZE[p.model], turned = Math.round(p.yaw / (Math.PI / 2)) % 2 !== 0;
  const above = PROPS.find((q) => q.y > 0.2 && Math.hypot(q.x - p.x, q.z - p.z) < 0.5);
  return { x: p.x, z: p.z, w: turned ? d : w, d: turned ? w : d, h: above ? above.y + SIZE[above.model][1] : h };
}).filter((c) => c.h >= 1.3).concat(TANKS.map((t) => ({ x: t.x, z: t.z, w: t.r * 1.9, d: t.r * 1.9, h: t.h })));

// Where the helicopter may drop the bomb: open ground in the middle third, clear of the hall's roof and the train.
export const DROPS = [[-15.6, 3.4], [-15, -8], [-20.8, 12.4], [-22.6, -4.6], [-4.4, 12.4], [0, -12.6], [3.4, 13.4], [8, -7.4], [2, 6.2], [-6, -11.6], [-33.6, 3], [-32.4, -13.4], [-42.6, 0], [-15.4, 18.4], [-3.6, -18.4], [7.6, 17.4]];
