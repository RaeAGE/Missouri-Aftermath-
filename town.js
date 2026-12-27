// Misery, the 5v5 arena as plain data: a shelled Missouri town the army has moved into. Blue starts at +z, red
// at -z, and every piece on one half is repeated on the other. Ruined houses are in ruins.js.
import { createLayout } from './layout.js';
import { DECK, HALF_Z, HALL, X0, X1 } from './bounds.js';
import { buildRuins } from './ruins.js';

// Footprint of each model in assets/town/kit2.glb: width (x), height, depth (z).
export const SIZE = {
  supply: [0.98, 0.6, 1.2], tank: [3.6, 2.35, 7.1], truck: [2.3, 2.9, 6.75], jeep: [2.1, 1.8, 4.5], wreck: [2.1, 1.65, 4.5], covered: [1.75, 1.35, 4.3],
  boxBlue: [2.75, 2.87, 6.15], boxRed: [2.75, 2.87, 6.15], boxArmy: [2.75, 2.87, 6.15], hesco: [1.42, 1.45, 6.2], hesco2: [1.42, 2.85, 6.2],
  cratesA: [1.2, 0.93, 2.55], cratesB: [1.1, 1, 2.6], crate1: [0.7, 0.8, 1.3], sacks: [1.4, 0.82, 1.2], drum: [0.6, 0.93, 0.6], drumRed: [0.56, 0.88, 0.56], drums: [1.15, 0.93, 1.1],
  jersey: [3.4, 0.9, 0.6], blast: [3.35, 1.17, 0.5], bags: [2.95, 1.03, 0.7], bagsLow: [2.4, 0.7, 0.7], nest: [3.6, 1.03, 2.8], hedgehog: [1, 1.1, 1],
  fuel: [2.15, 2.12, 5.6], gen: [0.9, 0.95, 1.3], comp: [0.6, 1.1, 1.6], utility: [0.92, 1.12, 0.43], lamps: [0.4, 2.2, 0.4], tyres: [1.35, 0.75, 1.3], bin: [0.6, 0.91, 0.55],
  aircon: [0.8, 0.93, 0.37], heap: [2.9, 1, 2.4], heapLow: [1.3, 0.3, 1.2], heapBig: [4.4, 1.6, 3.2], pole: [0.3, 8, 0.3], silo: [6, 17, 6], tower1: [12, 27, 10], tower2: [11, 27, 11], tower3: [13, 27, 12],
};
// Hoods, trunks and flatbeds are lower than the rest: [from z, to z, height, width].
const PARTS = {
  covered: [[-2.15, -1.6, 0.93], [-1.6, 1.05, 1.35], [1.05, 2.15, 0.93]], truck: [[-3.38, 1.1, 2.9], [1.1, 3.38, 2.55]],
  jeep: [[-2.25, -1.3, 1.3], [-1.3, 0.75, 1.8], [0.75, 2.25, 1.2]], wreck: [[-2.25, -1.3, 1.1], [-1.3, 0.75, 1.6], [0.75, 2.25, 1]], fuel: [[-2.8, -0.7, 2.12], [-0.7, 0.7, 0.65], [0.7, 2.8, 2.12]],
};
const layout = createLayout(SIZE, (model, blue) => (model !== 'box' ? model : blue ? 'boxBlue' : 'boxRed'), PARTS);
const { PROPS, WALLS, SOLIDS, solid, put, pair, wall, walls } = layout;
export { PROPS, WALLS, SOLIDS };
const own = { team: 'own' }, across = { turn: 1 };
const HIGH = 2.87;   // a second container on top of the first

// ---- Blast walls all the way round.
for (let x = X0 + 2.5; x < X1; x += 5) {
  const w = Math.min(5, X1 - x + 2.5), at = x - 2.5 + w / 2;
  walls('tee', at, HALF_Z + 0.25, w, 0.5, 5);
}
for (let z = -57.5; z <= 57.5; z += 5) { wall('tee', X0 - 0.25, z, 0.5, 5, 5); wall('tee', X1 + 0.25, z, 0.5, 5, 5); }

// ---- Back lots (far west): the army's camp behind the houses.
put('hesco2', -38.2, 0, across); put('hesco', -42.8, 0); pair('heap', -34.6, 3.1, { tilt: 0.5 });
pair('jeep', -41.4, 7.4, { tilt: 0.5 }); pair('bags', -36.2, 7.6, { tilt: 0.12 });
pair('truck', -42.6, 15.2, { tilt: 0.08 }); pair('cratesB', -36.8, 13.2, { turn: 1, tilt: 0.08 }); pair('drums', -34.2, 17.2); pair('gen', -38.6, 17.4, { tilt: 0.3 });
pair('box', -38.4, 22.6, { turn: 1, ...own }); pair('hedgehog', -33.6, 24.2, { tilt: 0.4 }); pair('hedgehog', -43.6, 21.2, { tilt: 1 });
pair('fuel', -43.6, 31.4); pair('hesco', -36.4, 29.6, across); pair('tyres', -33.4, 33.4);
nest(-38.4, 36.6); pair('crate1', -34.2, 38.8, { tilt: 0.3 }); pair('jersey', -42.4, 40.6, { tilt: 0.08 });
pair('truck', -37.2, 46.8, { turn: 1, tilt: 0.05 }); pair('heap', -44, 46.4); pair('comp', -33.2, 43.4, { tilt: 0.7 });

// ---- Main street (west): long range, a knocked-out line of cars and a tank in the middle.
put('tank', -19.2, 0, { tilt: 0.1 });
pair('bags', -21.2, 7.4, { tilt: 0.12 }); pair('cratesA', -14.2, 11.4); pair('crate1', -14.2, 11.4, { y: 0.93, tilt: 0.3 });
pair('covered', -20.6, 15.6, { tilt: 0.35 }); pair('drums', -17.2, 14.4); pair('heap', -14.6, 20.6, { tilt: 0.7 });
pair('hedgehog', -19.4, 20.8, { tilt: 0.3 }); pair('hedgehog', -17.4, 23.9, { tilt: 1.1 }); pair('jersey', -20.8, 26, { tilt: 0.1 });
pair('wreck', -16.2, 30.4, { turn: 1, tilt: 0.25 }); pair('hesco2', -21.8, 34.4); pair('boxArmy', -15.4, 38.4); pair('cratesB', -21.6, 42.4, { tilt: 0.08 });
pair('pole', -23.6, 21.2, { tilt: 0.1 }); pair('pole', -23.6, 45, { tilt: 0.1 }); pair('heapLow', -18.6, 34.8); pair('bin', -23.8, 27.2);

// ---- The line between the street and the overpass, open at the centre and at z = 18.
pair('box', -11.2, 6.75, own); pair('hesco2', -11.4, 13.1);
pair('box', -11.2, 23.4, own); pair('boxArmy', -11.2, 23.4, { y: HIGH, tilt: 0.05 });
pair('hesco2', -11.4, 33.4); pair('box', -11.2, 39.7, own);

// ---- Overpass (centre): a concrete deck, one ramp up per team.
const { x0, x1, top } = DECK;
wall('deck', (x0 + x1) / 2, 0, x1 - x0, DECK.z * 2, 0.3, top - 0.3);
for (const z of [1.95, -1.95]) {      // parapets, open at the ramp and at one drop
  wall('rail', -0.35, z, 13.7, 0.1, 1, top);
  wall('rail', 9.9, z, 2.2, 0.1, 1, top);
}
put('boxArmy', 1.2, 0);
for (const x of [-4.4, 6.6]) for (const z of [1.5, -1.5]) wall('beam', x, z, 0.6, 0.6, top - 0.3);
put('cratesA', 8.7, 0, { tilt: 0.1 });
pair('blast', -3.2, 8.6, { tilt: -0.1 }); pair('cratesB', 5.6, 9.4, across); pair('crate1', 5.4, 9.4, { turn: 1, y: 1, tilt: 0.1 });
pair('sacks', -3.6, 15.2, { tilt: 0.1 }); pair('drum', -2.4, 15.5); pair('hesco2', 2, 20.6, across); pair('truck', -6.3, 22.2, across);
pair('jersey', 1.2, 26.4, { tilt: 0.14 }); pair('utility', 9.9, 14.7, { turn: 1 }); pair('bin', 10.2, 13.6); pair('hesco2', 9.7, 25.8, across); pair('heap', 3.4, 14.6, { tilt: 0.3 });

// ---- Factory (east): close quarters, indoors.
const H = HALL, mid = (H.x0 + H.x1) / 2;
walls('hall', H.x0, 15.6, 0.4, 3.2, H.h);             // west side, a door each half
walls('hall', H.x0, 5.2, 0.4, 10.4, H.h);
walls('hall', H.x0, 12.2, 0.4, 3.6, H.h - 3.1, 3.1);
walls('hall', 14.35, H.z, 6.3, 0.4, H.h);             // ends, with a loading door
walls('hall', 26, H.z, 7.2, 0.4, H.h);
walls('hall', 19.95, H.z, 4.9, 0.4, H.h - 3.8, 3.8);
wall('hall', H.x1, 0, 0.4, H.z * 2 + 0.4, H.h);
wall('hall', 12.05, 0, 1.7, 0.4, 4.4);               // the dividing wall and its two doors
wall('hall', 20, 0, 9.2, 0.4, 4.4);
wall('hall', 28.2, 0, 2.6, 0.4, 4.4);
wall('hall', 14.15, 0, 2.5, 0.4, 1.4, 3); wall('hall', 25.75, 0, 2.3, 0.4, 1.4, 3);
pair('fuel', 20, 4.6, across); pair('cratesB', 13, 7.6); pair('cratesA', 26.6, 8.6, across); pair('crate1', 26.4, 8.6, { turn: 1, y: 0.93, tilt: 0.07 });
pair('sacks', 19.2, 11.6, { tilt: 0.1 }); pair('sacks', 20.8, 11.6, { tilt: -0.06 }); pair('comp', 28.6, 4.4); pair('drums', 28.3, 12.8); pair('crate1', 13.6, 14.6, across);
pair('gen', 28.4, 2, across); pair('heapLow', 16.4, 2.6, { ghost: true }); pair('heapLow', 23.6, 13.6, { ghost: true, tilt: 1 });
for (let x = 13; x < 29; x += 5.533) wall('roof', x + 1.35, 0, 3.1, H.z * 2 + 0.4, 0.25, H.h, { roof: true });   // open strips between
for (let z = -15; z <= 15; z += 6) wall('girder', mid, z, H.x1 - H.x0, 0.3, 0.45, H.h - 0.5, { roof: true });

// ---- Between the factory and the bases.
pair('box', 19.8, 24.2, { turn: 1, ...own }); pair('wreck', 27, 23.2, { tilt: 0.2 }); pair('jersey', 13.4, 22.2, { tilt: 0.1 });

// ---- Supply yard (centre, behind the overpass).
pair('jeep', -5.4, 34.4, { tilt: 0.35 }); pair('hesco2', 2.6, 33.4, across); pair('boxArmy', 8.4, 38.2);
pair('cratesB', -1.6, 40.8, { turn: 1, tilt: 0.06 }); pair('drums', 5, 38.8); pair('jersey', -7, 41.4, { tilt: -0.12 }); pair('sacks', -4.6, 29.4); pair('tyres', 6.4, 29.6);

// ---- Checkpoint (east): blast walls with a way through each side, and a gun nest inside.
walls('tee', 15.2, 31, 3.4, 0.35, 3.1); walls('tee', 23, 31, 5, 0.35, 3.1);
walls('tee', 16.4, 40, 5.8, 0.35, 3.1); walls('tee', 24, 40, 3, 0.35, 3.1);
walls('tee', 13.5, 32.6, 0.35, 3.6, 3.1); walls('tee', 13.5, 38.5, 0.35, 3.4, 3.1);
walls('tee', 25.5, 34, 0.35, 6.4, 3.1); walls('tee', 25.5, 39.7, 0.35, 0.9, 3.1);
nest(19.4, 35.4); pair('drums', 24.5, 32.4); pair('gen', 14.6, 39); pair('cratesB', 28.6, 30.4); pair('bags', 28.2, 42.6);

// ---- Home ends: screened from every lane.
pair('box', -3.3, 47, { turn: 1, ...own }); pair('box', 3.3, 47, { turn: 1, ...own }); pair('boxArmy', 0.2, 47, { turn: 1, y: HIGH });
pair('hesco2', -20.4, 47.4, across); pair('boxArmy', -14.4, 51.7); pair('box', 16, 47, { turn: 1, ...own });
pair('truck', 25.2, 53.6, { tilt: 0.15 }); pair('cratesB', -10.6, 56.8, across); pair('sacks', 12, 57.6); pair('box', -29.4, 53.4, own);
pair('lamps', -22.4, 58.4, { turn: 2, tilt: -0.5 }); pair('lamps', 20, 58.4, { turn: 2, tilt: 0.4 }); pair('lamps', -44.6, 52, { turn: 2, tilt: -0.9 }); pair('lamps', -8.6, 45.4, { turn: 2 });

// ---- Bomb sites: a fuel tank against each end wall, low cover around it, ways in on three sides.
export const SITES = { blue: { x: 3, z: 53.6, r: 4.6 }, red: { x: 3, z: -53.6, r: 4.6 } };
const site = { site: true };
pair('fuel', 3, 57.8, { ...across, ...site }); pair('drumRed', -0.6, 58.6, site); pair('drumRed', 6.6, 58.5, site); pair('drum', 7.3, 57.7, site); pair('drum', -1.2, 57.6, site);
pair('bags', -2.8, 51, { tilt: 0.08, ...site }); pair('cratesA', 8.8, 51.6, { tilt: 0.1, ...site }); pair('jersey', 3.4, 50, { tilt: 0.05, ...site });

buildRuins(layout);

// ---- Ammo points: each base, the street twice, the far west, the factory and the supply yard.
export const SUPPLY = [[-13.4, 58.8, 1], [-12.75, 30.95, 2], [-12.75, 15.6, 2], [-45.2, 11, 0], [28.8, 10.4, 2], [0.4, 34.75, 3]].flatMap(([x, z, turn]) => {
  pair('supply', x, z, { turn });
  return [{ x, z }, { x, z: -z }];
});

// A ring of sandbags you can stand inside, open at the back.
function nest(x, z) {
  for (const s of [1, -1]) {
    put('nest', x, s * z, { ghost: true, tilt: s > 0 ? 2.37 : 5.51 });
    const flip = s > 0 ? 1 : -1;
    solid(x, 0, s * z - flip * 1.5, 2.6, 1.03, 0.5, true);
    solid(x + 1.45, 0, s * z - flip * 0.4, 0.5, 1.03, 1.8, true); solid(x - 1.45, 0, s * z - flip * 0.4, 0.5, 1.03, 1.8, true);
  }
}

export const START = [[-5, 55.6], [-8.6, 52.4], [10.4, 54.6], [12.6, 51.6], [15.4, 55]];
export const RETURN = [...START, [-20, 54], [-24, 51.6], [-34, 55], [-42, 54.6], [20, 51], [27.6, 47.6], [-26, 57],
  [-44.6, 43.4], [-32.4, 49.6], [-32.2, 36.4], [-23, 40], [-18, 41.6], [-8, 38], [-1, 37], [6, 43.4], [11, 43], [27.8, 36], [16, 34.4], [22.8, 38],
  [-43.8, 25.4], [-32.4, 27.4], [27.6, 27], [6, 28], [-15, 34.4]];
export const NO_COVER = ['supply', 'lamps', 'pole', 'hedgehog', 'nest', 'gen', 'comp', 'heapLow', 'bin'];

// Where the helicopter may drop the bomb: open ground in the middle third, clear of every roof.
export const DROPS = [[-15.6, 3.4], [-15, -8], [-17.6, 11.4], [-22.6, -4.6], [-5.4, 12.4], [0, -12.6], [3.4, 11.4], [8, -7.4], [2, 6.2], [-6, -11.6], [-33.6, 6.4], [-32.8, -13.4], [-40, 3.4], [-15.4, 17.4], [-3.6, -18.4], [7.6, 17.4]];

// The town beyond the walls: [model, x, z, yaw, y]. Seen, never reached.
export const BACKDROP = [
  ['tower1', -64, -34, 0.4], ['tower2', -72, 8, 1.3], ['tower3', -62, 44, 2.2], ['tower2', -40, 84, 0.2], ['tower1', -12, 92, 1.8], ['tower3', 20, 82, 2.9], ['tower2', 50, 60, 0.9],
  ['tower1', 52, 18, 2.4], ['tower3', 56, -22, 0.6], ['tower2', 42, -68, 2], ['tower1', 8, -86, 0.8], ['tower3', -24, -80, 1.5], ['tower2', -56, -72, 2.6], ['tower3', -92, -10, 0.3], ['tower1', 84, -4, 1.1],
  ['silo', 43, -6, 0.3], ['silo', 43, 3, 2], ['pole', -49, -20, 0, 1], ['pole', -49, 12, 0, 1], ['pole', -49, 40, 0, 1], ['pole', 33, -42, 0, 1], ['pole', 33, 34, 0, 1], ['pole', 33, 54, 0, 1],
].map(([model, x, z, yaw, y = 0]) => ({ model, x, y, z, yaw, team: '', far: true }));

export const LOOK = {
  kit: './assets/town/kit2.glb.gz', supply: './assets/town/supply.glb', light: 'light', sun: 'sun', sky: './assets/town/sky.jpg', hdr: './assets/town/sky.hdr',
  boxes: { boxBlue: [2.75, 2.85, 6.1], boxRed: [2.75, 2.85, 6.1], boxArmy: [2.75, 2.85, 6.1], hesco2: [1.42, 2.85, 6.2] }, noShadow: ['pole'],
  fog: [0xb5aca0, 0.0062], sunlight: [0xffd9a8, 3.9], bright: 0.85, backdrop: 0.8,
};
