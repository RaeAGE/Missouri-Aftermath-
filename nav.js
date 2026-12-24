// Path finding over the arena's navigation nodes. All buffers are built once.
import * as THREE from 'three';

export function createNav(world) {
  const nodes = world.nodes, n = nodes.length;
  const origin = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3();
  const links = nodes.map(() => []);
  const cost = new Float32Array(n), from = new Int16Array(n), done = new Uint8Array(n);

  // True when a body can walk straight between two points: three rays at knee height.
  function walkable(ax, az, bx, bz) {
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 0.01) return true;
    dir.set((bx - ax) / length, 0, (bz - az) / length);
    for (let i = -1; i <= 1; i++) {
      origin.set(ax - dir.z * 0.38 * i, 0.5, az + dir.x * 0.38 * i);
      if (world.raycast(origin, dir, length, normal) < length) return false;
    }
    return true;
  }

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = nodes[i], b = nodes[j], length = Math.hypot(a.x - b.x, a.z - b.z);
      if (length > 11 || !walkable(a.x, a.z, b.x, b.z)) continue;
      links[i].push(j, length);
      links[j].push(i, length);
    }
  }

  // The closest node that can be walked to from a point.
  function nearest(x, z) {
    let best = 0, bestLength = Infinity;
    for (let i = 0; i < n; i++) {
      const length = Math.hypot(nodes[i].x - x, nodes[i].z - z);
      if (length < bestLength && walkable(x, z, nodes[i].x, nodes[i].z)) { best = i; bestLength = length; }
    }
    return best;
  }

  // Writes the node indices from (x, z) to `goal` into `path`; returns how many.
  function route(x, z, goal, path) {
    const start = nearest(x, z);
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
