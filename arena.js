// Arena layout as plain data: solid boxes, spawn points and the bot's navigation nodes.
// Everything is written once and mirrored, so both halves (and both flanks) match.
export const HALF = 22.5;
export const SPAWNS = { player: { x: 0, z: 19.5, yaw: 0 }, bot: { x: 0, z: -19.5 } };

// Calls `add` for the point and its mirror images; points on an axis are not doubled.
function mirror(x, z, add) {
  for (const sx of x ? [1, -1] : [1]) {
    for (const sz of z ? [1, -1] : [1]) add(x * sx, z * sz);
  }
}

// Boxes: { kind, x, y (underside), z, w, h, d }
export const BOXES = [];
function box(kind, x, z, w, h, d, y = 0) {
  mirror(x, z, (px, pz) => BOXES.push({ kind, x: px, y, z: pz, w, h, d }));
}

// Perimeter blast walls, in short segments so the texture does not stretch.
for (let s = -20; s <= 20; s += 5) {
  for (const side of [-1, 1]) {
    BOXES.push({ kind: 'wall', x: s, y: 0, z: side * (HALF + 0.5), w: 5, h: 5, d: 1 });
    BOXES.push({ kind: 'wall', x: side * (HALF + 0.5), y: 0, z: s, w: 1, h: 5, d: 5 });
  }
}

// Lane dividers: a container each side, and a doorway arch in the middle.
box('container', 8, 7.5, 2.4, 2.6, 7);
box('pillar', 8, 1.7, 0.9, 3, 1);
box('lintel', 8, 0, 0.9, 0.5, 2.4, 2.5);
// Flank corners and crates.
box('container', 19.5, 3, 6, 2.6, 2.4);
box('crate', 14.5, 8.5, 1.5, 1.3, 1.5);
box('crate', 15.9, 8.7, 1.1, 0.9, 1.1);
box('crate', 11, 17, 1.4, 1.4, 1.4);
// Mid lane: jersey barriers and steel cover plates.
box('barrier', 0, 0, 3, 1.2, 0.7);
box('barrier', 3.2, 6, 2.4, 1.2, 0.7);
box('plate', 5.2, 11, 1.7, 1.6, 0.35);
// Spawn bases: screen wall, awning and its posts, bollards.
box('screen', 0, 15, 5, 2.3, 0.6);
box('awning', 0, 19.75, 10, 0.3, 5.5, 3);
box('post', 4.8, 17.2, 0.4, 3, 0.4);
box('post', 4.8, 22.2, 0.4, 3, 0.4);
box('bollard', 6.4, 15.5, 0.3, 0.9, 0.3);

// Navigation nodes: a few in the open lanes, plus spots tucked beside each piece of cover.
export const NODES = [];
const node = (x, z) => mirror(x, z, (px, pz) => NODES.push({ x: px, z: pz }));
for (const [x, z] of [
  [0, 19.5], [6, 19], [3.6, 17], [3.6, 13.5], [0, 12], [0, 8.5], [0, 3], [3.5, 2.5], [5.8, 0],
  [5.8, 3.2], [10.5, 3.2], [10.5, 0], [13.5, 0], [12.5, 6], [12.5, 11], [17, 11], [20, 8],
  [20.5, 16], [15, 16], [8, 14], [0, 13.5],
]) node(x, z);
for (const [x, z] of [
  [0, 1.2], [3.2, 6.9], [3.2, 5.1], [5.2, 11.8], [5.2, 10.2], [6.2, 7.5], [9.8, 7.5],
  [14.5, 7.2], [14.5, 10], [19, 5], [19, 1], [11, 15.6],
]) node(x, z);
