// Path finding over the arena's navigation nodes, on the ground and on the deck. All buffers are built once.
import * as THREE from 'three';
import { DECK, RAMP, rampHeight } from './arena.js';

export function createNav(world) {
  const nodes = world.nodes, n = nodes.length;
  const origin = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3();
  const links = nodes.map(() => []);
  const cost = new Float32Array(n), from = new Int16Array(n), done = new Uint8Array(n);

  // True when a body can walk straight between two points on one floor: three rays at knee height.
  function walkable(ax, az, bx, bz, floor = 0) {
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 0.01) return true;
    dir.set((bx - ax) / length, 0, (bz - az) / length);
    for (let i = -1; i <= 1; i++) {
      origin.set(ax - dir.z * 0.38 * i, floor + 0.5, az + dir.x * 0.38 * i);
      if (world.raycast(origin, dir, length, normal, true) < length) return false;
    }
    return true;
  }

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = nodes[i], b = nodes[j], length = Math.hypot(a.x - b.x, a.z - b.z);
      if (a.y !== b.y || length > 11 || !walkable(a.x, a.z, b.x, b.z, a.y)) continue;
      links[i].push(j, length);
      links[j].push(i, length);
    }
  }

  // Between floors: up and down each ramp, and a one-way drop through the gap in the deck's rails.
  // `links` is searched from the goal backwards, so a link lists where you can come from.
  const closest = (x, z, y) => nodes.reduce((best, node, i) => (node.y === y && Math.hypot(node.x - x, node.z - z) < Math.hypot(nodes[best].x - x, nodes[best].z - z) ? i : best), nodes.findIndex((node) => node.y === y));
  const rampX = (RAMP.x0 + RAMP.x1) / 2;
  for (const s of [1, -1]) {
    const foot = closest(rampX, s * (RAMP.z1 + 0.9), 0), head = closest(rampX, s * 1.6, DECK.top);
    links[foot].push(head, 12);
    links[head].push(foot, 12);
    links[closest(7.65, s * 3.8, 0)].push(closest(7.65, 0, DECK.top), 5);
  }

  // The closest node on the same floor that can be walked to; from a ramp, its top or foot.
  function nearest(x, z, y = 0) {
    const onRamp = y > 0.3 && y < DECK.top - 0.3 && rampHeight(x, z) > 0, floor = y > DECK.top / 2 ? DECK.top : 0;
    let best = 0, bestLength = Infinity;
    for (let i = 0; i < n; i++) {
      const length = Math.hypot(nodes[i].x - x, nodes[i].z - z);
      if (length < bestLength && nodes[i].y === floor && (onRamp ? Math.abs(nodes[i].x - rampX) < 0.2 : walkable(x, z, nodes[i].x, nodes[i].z, floor))) { best = i; bestLength = length; }
    }
    return best;
  }

  // Writes the node indices from (x, y, z) to `goal` into `path`; returns how many.
  function route(x, z, y, goal, path) {
    const start = nearest(x, z, y);
    cost.fill(Infinity);
    done.fill(0);
    cost[goal] = 0;   // searched backwards, so `from` points towards the goal
    for (;;) {
      let current = -1;
      for (let i = 0; i < n; i++) if (!done[i] && cost[i] < Infinity && (current < 0 || cost[i] < cost[current])) current = i;
      if (current < 0 || current === start) break;
      done[current] = 1;
      const list = links[current];
      for (let k = 0; k < list.length; k += 2) {
        const next = list[k], total = cost[current] + list[k + 1];
        if (total < cost[next]) { cost[next] = total; from[next] = current; }
      }
    }
    if (cost[start] === Infinity) return 0;
    let count = 0, at = start;
    path[count++] = at;
    while (at !== goal) path[count++] = at = from[at];
    return count;
  }

  return { nodes, links, walkable, nearest, route };
}
