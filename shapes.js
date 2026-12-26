// What bullets and eyes meet: the true shape of every model, so nothing invisible stops a shot and nothing solid lets one by.
// Each model's triangles are sorted once into a tree of boxes; every copy on the map shares it.
const LEAF = 4;

// `tri`: nine numbers a triangle, in the model's own space.
function tree(tri, made) {
  const n = tri.length / 9, order = Uint32Array.from({ length: n }, (_, i) => i), mid = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) mid[i * 3 + a] = (tri[i * 9 + a] + tri[i * 9 + 3 + a] + tri[i * 9 + 6 + a]) / 3;
  const boxes = [], links = [];   // six numbers a box; [first child or triangle, count (0 for a branch)]
  (function split(from, to) {
    const at = links.length / 2, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let k = from; k < to; k++) for (let c = 0; c < 9; c++) { const v = tri[order[k] * 9 + c], a = c % 3; if (v < low[a]) low[a] = v; if (v > high[a]) high[a] = v; }
    boxes.push(...low, ...high);
    links.push(from, to - from);
    if (to - from <= LEAF) return at;
    const size = [0, 1, 2].map((a) => high[a] - low[a]), axis = size.indexOf(Math.max(...size)), half = (from + to) >> 1;
    order.subarray(from, to).sort((p, q) => mid[p * 3 + axis] - mid[q * 3 + axis]);
    split(from, half);   // always the next box along
    links[at * 2] = split(half, to);
    links[at * 2 + 1] = 0;
    return at;
  })(0, n);
  const sorted = new Float32Array(tri.length);
  const stuff = new Uint8Array(n);
  for (let i = 0; i < n; i++) { sorted.set(tri.subarray(order[i] * 9, order[i] * 9 + 9), i * 9); stuff[i] = made[order[i]]; }
  return { stuff, tri: sorted, boxes: Float32Array.from(boxes), links: Uint32Array.from(links) };
}

const stack = new Uint32Array(64), hit = { x: 0, y: 0, z: 0, i: 0 };
function enters(b, i, ox, oy, oz, ix, iy, iz, best) {
  const x1 = (b[i] - ox) * ix, x2 = (b[i + 3] - ox) * ix, y1 = (b[i + 1] - oy) * iy, y2 = (b[i + 4] - oy) * iy, z1 = (b[i + 2] - oz) * iz, z2 = (b[i + 5] - oz) * iz;
  const near = Math.max(Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2)), far = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2));
  return far >= 0 && near <= far && near < best;
}
// Distance to the first triangle, or `best`; its facing goes into `hit`.
function trace({ tri, boxes, links }, ox, oy, oz, dx, dy, dz, best) {
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  let top = 0;
  stack[top++] = 0;
  while (top) {
    const at = stack[--top];
    if (!enters(boxes, at * 6, ox, oy, oz, ix, iy, iz, best)) continue;
    const first = links[at * 2], count = links[at * 2 + 1];
    if (!count) { stack[top++] = at + 1; stack[top++] = first; continue; }
    for (let i = first * 9; i < (first + count) * 9; i += 9) {
      const ax = tri[i], ay = tri[i + 1], az = tri[i + 2], ux = tri[i + 3] - ax, uy = tri[i + 4] - ay, uz = tri[i + 5] - az, vx = tri[i + 6] - ax, vy = tri[i + 7] - ay, vz = tri[i + 8] - az;
      const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz;
      if (Math.abs(det) < 1e-10) continue;
      const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * hx + sy * hy + sz * hz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det;
      if (t < 0 || t >= best) continue;
      best = t;
      hit.i = i / 9;
      hit.x = uy * vz - uz * vy; hit.y = uz * vx - ux * vz; hit.z = ux * vy - uy * vx;
    }
  }
  return best;
}

export function createShapes() {
  const copies = [], struck = { skin: '' };   // the material last hit
  // `skins`: the material of each geometry. `items`: where its copies stand, { x, y, z, yaw }.
  function add(geometries, items, skins) {
    let n = 0;
    for (const g of geometries) n += g.index.count;
    const tri = new Float32Array(n * 3), made = new Uint8Array(n / 3);
    let k = 0, from = 0;
    geometries.forEach(({ index }, i) => { made.fill(i, from, from += index.count / 3); });
    for (const { index, attributes: { position: p } } of geometries) for (let i = 0; i < index.count; i++) { const v = index.getX(i); tri[k++] = p.getX(v); tri[k++] = p.getY(v); tri[k++] = p.getZ(v); }
    const shape = tree(tri, made), b = shape.boxes;
    const cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, cz = (b[2] + b[5]) / 2, r = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2;
    for (const o of items) {
      const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
      copies.push({ shape, skins, x: o.x, y: o.y, z: o.z, c, s, mx: o.x + cx * c + cz * s, my: o.y + cy, mz: o.z - cx * s + cz * c, rr: r * r });
    }
  }
  // As world.raycast, over the models only: returns the distance or `best`, and writes `normal` on a hit.
  function raycast(o, d, best, normal) {
    for (let i = 0; i < copies.length; i++) {
      const m = copies[i], tx = m.mx - o.x, ty = m.my - o.y, tz = m.mz - o.z, along = tx * d.x + ty * d.y + tz * d.z, off = tx * tx + ty * ty + tz * tz;
      if (off - along * along > m.rr || (along < 0 && off > m.rr) || (along > best && (along - best) ** 2 > m.rr)) continue;
      const x = o.x - m.x, z = o.z - m.z, dx = d.x * m.c - d.z * m.s, dz = d.x * m.s + d.z * m.c;
      const t = trace(m.shape, x * m.c - z * m.s, o.y - m.y, x * m.s + z * m.c, dx, d.y, dz, best);
      if (t >= best) continue;
      best = t;
      struck.skin = m.skins[m.shape.stuff[hit.i]];
      const face = (hit.x * dx + hit.y * d.y + hit.z * dz > 0 ? -1 : 1) / Math.hypot(hit.x, hit.y, hit.z), nx = hit.x * face, nz = hit.z * face;
      normal.set(nx * m.c + nz * m.s, hit.y * face, nz * m.c - nx * m.s);
    }
    return best;
  }
  return { add, raycast, struck };
}
