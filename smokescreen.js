// Smoke grenades. The cloud spreads through real space, a cell at a time: round corners, through doors and windows, up to the
// roof, never through a wall. Each cell is drawn as a soft puff lit by the sun it can see. Bots cannot see through it either.
import * as THREE from 'three';
import { grain } from './explosion.js';
import { quality } from './quality.js';

const CLOUDS = 4, MOST = 150, SPREAD = 3.2, HOLD = 13, FADE = 5;   // seconds to fill, to stand, and to thin out
const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
// Cells in a cloud and metres between them: about the same volume in every mode, in fewer, larger puffs on phones.
const plan = () => (quality.lean ? [50, 1.5] : quality.effects ? [150, 1.04] : [112, 1.15]);

export function createSmokescreen(scene, world, toSun) {
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), ALL = CLOUDS * MOST;
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  const make = () => new THREE.InstancedBufferAttribute(new Float32Array(ALL * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const place = make(), look = make(), light = make();   // x, y, z, size | turn, seed, density, age | sun, sky, floor, -
  g.setAttribute('place', place);
  g.setAttribute('look', look);
  g.setAttribute('light', light);
  g.instanceCount = 0;
  const uniforms = { grain: { value: grain(256) }, toSun: { value: toSun }, time: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 place; attribute vec4 look; attribute vec4 light; varying vec2 at; varying vec4 vLook; varying vec4 vLight; varying vec3 sunView; varying float high; uniform vec3 toSun;
      void main() {
        float c = cos(look.x), s = sin(look.x);
        at = position.xy * 2.0; vLook = look; vLight = light;
        vec3 sun = (viewMatrix * vec4(toSun, 0.0)).xyz;
        sunView = vec3(c * sun.x + s * sun.y, -s * sun.x + c * sun.y, sun.z);
        vec4 mv = viewMatrix * vec4(place.xyz, 1.0);
        vec2 corner = mat2(c, s, -s, c) * position.xy * place.w;
        mv.xy += corner;
        high = place.y + corner.x * viewMatrix[1][0] + corner.y * viewMatrix[1][1] - light.z;   // above its floor
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D grain; uniform float time; varying vec2 at; varying vec4 vLook; varying vec4 vLight; varying vec3 sunView; varying float high;
      void main() {
        float r = length(at);
        if (r > 1.0) discard;
        // Two layers sliding over each other, the second bent by the first, so it curls instead of just turning.
        vec2 p = at * 0.21 + vec2(vLook.y * 0.71, vLook.y * 0.37);
        vec4 a = texture2D(grain, p + vec2(time * 0.011, -time * 0.016));
        vec4 n = texture2D(grain, p * 1.9 + (a.rg - 0.5) * 0.24 + vec2(-time * 0.013, -time * 0.021));
        float lump = a.r * 0.45 + n.g * 0.35 + n.b * 0.2;
        float body = smoothstep(1.05, 0.05, r + (0.5 - lump) * 1.25) * smoothstep(1.0, 0.55, r);
        body = clamp(body * 1.25 - (1.0 - vLook.z) * (0.55 + 0.75 * (1.0 - lump)), 0.0, 1.0) * vLook.z;   // thins into rags, not evenly
        body *= smoothstep(-0.05, 0.5, high);
        if (body < 0.008) discard;
        vec3 face = normalize(vec3(at * 0.55 + (n.gb - 0.5) * 1.1 + (a.gb - 0.5) * 0.9, sqrt(max(0.15, 1.0 - r * r))));
        float day = clamp(dot(face, sunView) * 0.5 + 0.5, 0.0, 1.0), rim = pow(clamp(-sunView.z, 0.0, 1.0), 3.0) * (1.0 - body) * 0.7;
        float fold = 0.62 + 0.7 * lump;
        vec3 color = (vec3(0.165, 0.169, 0.176) * vLight.y * (0.82 + 0.25 * face.y) + vec3(0.17, 0.153, 0.132) * vLight.x * (day * 0.85 + rim)) * fold;
        gl_FragColor = vec4(color * body, body);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 6;
  scene.add(mesh);
  // Inside it: one sheet over the whole view, in place of dozens of puffs at the end of your nose.
  const inside = { thick: { value: 0 }, sun: { value: 0 }, grain: uniforms.grain, time: uniforms.time };
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, uniforms: inside,
    vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D grain; uniform float time; uniform float thick; uniform float sun; varying vec2 at;
      void main() {
        vec4 a = texture2D(grain, at * vec2(0.3, 0.18) + vec2(time * 0.03, time * 0.013)), n = texture2D(grain, at * vec2(0.62, 0.4) + (a.rg - 0.5) * 0.3 - vec2(time * 0.041, 0.0));
        float lump = a.r * 0.55 + n.g * 0.45;
        gl_FragColor = vec4((vec3(0.15, 0.155, 0.163) + vec3(0.12, 0.108, 0.093) * sun) * (0.66 + 0.62 * lump) * (0.95 + 0.12 * at.y), clamp(thick * (0.8 + 0.45 * lump), 0.0, 0.985));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sheet.frustumCulled = sheet.visible = false;
  sheet.renderOrder = 8;
  scene.add(sheet);

  const cell = () => ({ x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, px: 0, py: 0, pz: 0, i: 0, j: 0, k: 0, cost: 0, born: 0, ends: 0, seed: 0, sun: 1, sky: 1, floor: 0, dense: 0, torn: 0, far: 0 });
  const clouds = Array.from({ length: CLOUDS }, () => ({ live: false, age: 0, n: 0, most: 0, gap: 1, filled: false, lit: 0, reach: 1, x: 0, y: 0, z: 0, cells: Array.from({ length: MOST }, cell), taken: new Set(), open: [] }));
  const from = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3(), order = [];
  const blocked = (a, x, y, z, long) => { from.set(a.x, a.y, a.z); dir.set(x, y, z); return world.raycast(from, dir, long, normal) < long; };
  const key = (i, j, k) => (i + 64) * 16384 + (j + 64) * 128 + k + 64;

  function release(x, y, z) {
    let c = clouds.find((q) => !q.live) ?? clouds.reduce((a, b) => (a.age > b.age ? a : b));
    const [most, gap] = plan();
    // Landed in among rubble: starts from just above it.
    for (let up = 0; up < 4; up++, y += 0.35) { from.set(x, y + 0.35, z); let shut = 0; for (const [dx, , dz] of WAYS.slice(0, 4)) if (world.raycast(from, dir.set(dx, 0, dz), gap, normal) < gap) shut++; if (shut < 3) break; }
    Object.assign(c, { live: true, age: 0, n: 0, most, gap, filled: false, lit: 0, reach: 1, x, y, z });
    c.taken.clear();
    c.open.length = 0;
    c.open.push({ i: 0, j: 0, k: 0, cost: 0, by: null });
    c.taken.add(key(0, 0, 0));
  }

  // The floor just beneath, where the smoke has to end softly; far below when there is none.
  function under(x, y, z) { from.set(x, y, z); const d = world.raycast(from, dir.set(0, -1, 0), 1.6, normal); return d < 1.6 && normal.y > 0.9 ? y - d : -9; }

  // Claims the cheapest open cells first: near ones, along the ground, then up. A few each frame.
  function fill(c) {
    const { gap, cells, open, taken } = c, high = gap * 0.86;
    for (let step = 0; step < 9 && c.n < c.most && open.length; step++) {
      let at = 0;
      for (let q = 1; q < open.length; q++) if (open[q].cost < open[at].cost) at = q;
      const o = open[at], s = cells[c.n];
      open[at] = open[open.length - 1];
      open.pop();
      const x = c.x + o.i * gap, y = c.y + 0.35 + o.j * high, z = c.z + o.k * gap;
      Object.assign(s, { x, y, z, i: o.i, j: o.j, k: o.k, cost: o.cost, seed: Math.random() * 40, torn: 0, dense: 0, sun: 1, sky: 1, floor: under(x, y, z) });
      const by = o.by ?? s;
      s.fx = by.x; s.fy = by.y; s.fz = by.z;
      c.n++;
      c.reach = Math.max(c.reach, Math.hypot(x - c.x, y - c.y, z - c.z) + gap);
      for (const [dx, dy, dz] of WAYS) {
        const i = o.i + dx, j = o.j + dy, k = o.k + dz, id = key(i, j, k);
        if (taken.has(id) || c.y + 0.35 + j * high < 0.25 || Math.abs(i) > 9 || Math.abs(k) > 9 || j > 6) continue;
        if (blocked(s, dx, dy, dz, (dy ? high : gap) * 0.98)) continue;   // a wall: maybe reached another way
        taken.add(id);
        open.push({ i, j, k, by: s, cost: Math.hypot(i, k) * 0.55 + o.cost * 0.45 + (dy > 0 ? 1.25 : dy < 0 ? 0.3 : 0.6) * (0.65 + Math.random() * 0.7) + Math.max(0, j) * 0.5 });
      }
    }
    if (c.n < c.most && open.length) return;
    c.filled = true;
    let last = 0.01;
    for (let q = 0; q < c.n; q++) last = Math.max(last, cells[q].cost);
    // Bursts out, then slows as it runs out of push; the edges go first when it clears.
    for (let q = 0; q < c.n; q++) { const s = cells[q], t = s.cost / last; s.born = t ** 1.7 * SPREAD; s.ends = HOLD + (1 - t) * FADE * 0.7 + Math.random() * 0.8; }
  }

  // How much sun gets to each cell past the others and past any roof, and how much sky.
  function shine(c) {
    for (let step = 0; step < 14 && c.lit < c.n; step++, c.lit++) {
      const s = c.cells[c.lit];
      let sun = 0, over = 0;
      for (let q = 0; q < c.n; q++) {
        const o = c.cells[q], x = o.x - s.x, y = o.y - s.y, z = o.z - s.z, along = x * toSun.x + y * toSun.y + z * toSun.z;
        if (along > 0.2 && x * x + y * y + z * z - along * along < (c.gap * 0.85) ** 2) sun++;
        if (y > 0.2 && x * x + z * z < c.gap * c.gap * 0.5) over++;
      }
      from.set(s.x, s.y, s.z);
      const open = world.raycast(from, toSun, 40, normal) >= 40, roof = world.raycast(from, dir.set(0, 1, 0), 12, normal) < 12;
      s.sun = (open ? 1 : 0.04) * Math.exp(-sun * c.gap * 0.3);
      s.sky = (roof ? 0.6 : 1) * (0.55 + 0.45 * Math.exp(-over * c.gap * 0.35));
    }
  }

  // An explosion tears a hole that closes again.
  function tear(x, y, z, reach) {
    for (const c of clouds) if (c.live) for (let q = 0; q < c.n; q++) { const s = c.cells[q], d = Math.hypot(s.x - x, s.y - y, s.z - z); if (d < reach) s.torn = Math.max(s.torn, 3.2 * (1 - d / reach) + 0.8); }
  }

  // How much smoke lies between two points, in metres of thick smoke. Bots see nothing past about one.
  function depth(ax, ay, az, bx, by, bz) {
    let sum = 0;
    const ux = bx - ax, uy = by - ay, uz = bz - az, long = Math.hypot(ux, uy, uz) || 1;
    for (let n = 0; n < CLOUDS; n++) {
      const c = clouds[n];
      if (!c.live) continue;
      let t = Math.min(1, Math.max(0, ((c.x - ax) * ux + (c.y - ay) * uy + (c.z - az) * uz) / (long * long)));
      if (Math.hypot(ax + ux * t - c.x, ay + uy * t - c.y, az + uz * t - c.z) > c.reach + 0.5) continue;
      const r = c.gap * 0.72;
      for (let q = 0; q < c.n; q++) {
        const s = c.cells[q];
        if (s.dense < 0.25) continue;
        t = Math.min(1, Math.max(0, ((s.px - ax) * ux + (s.py - ay) * uy + (s.pz - az) * uz) / (long * long)));
        const off = (ax + ux * t - s.px) ** 2 + (ay + uy * t - s.py) ** 2 + (az + uz * t - s.pz) ** 2;
        if (off < r * r) sum += Math.sqrt(r * r - off) * s.dense;
      }
    }
    return sum;
  }
  const veil = (ax, ay, az, bx, by, bz) => depth(ax, ay, az, bx, by, bz) > 1;

  function clear() { for (const c of clouds) c.live = false; mesh.visible = sheet.visible = false; }

  function update(dt, camera) {
    uniforms.time.value = (uniforms.time.value + dt) % 1000;
    const eye = camera.position, { time } = uniforms;
    let live = 0, near = 0, sunny = 0;
    order.length = 0;
    for (let n = 0; n < CLOUDS; n++) {
      const c = clouds[n];
      if (!c.live) continue;
      if (!c.filled) fill(c);
      else { c.age += dt; if (c.lit < c.n) shine(c); }
      if (c.age > HOLD + FADE + 3) { c.live = false; continue; }
      for (let q = 0; q < (c.filled ? c.n : 0); q++) {
        const s = c.cells[q], age = c.age - s.born;
        if (age <= 0) { s.dense = 0; continue; }
        s.torn = Math.max(0, s.torn - dt);
        const come = 1 - Math.exp(-age * 2.6), go = Math.min(1, Math.max(0, (c.age - s.ends) / 2.6)), w = time.value * 0.45 + s.seed;
        s.dense = Math.min(1, age * 2.2) * (1 - go) * (1 - Math.min(1, s.torn));
        if (s.dense < 0.02) continue;
        s.px = s.fx + (s.x - s.fx) * come + Math.sin(w) * 0.13; s.py = s.fy + (s.y - s.fy) * come + Math.sin(w * 0.8 + 2) * 0.09 + go * 0.5; s.pz = s.fz + (s.z - s.fz) * come + Math.cos(w * 0.9) * 0.13;
        const away = Math.hypot(s.px - eye.x, s.py - eye.y, s.pz - eye.z);
        s.size = c.gap * (1.6 + ((quality.lean ? 1.35 : 1.75) + (s.seed % 1) * (quality.lean ? 0.5 : 0.8)) * come + go * 0.9);
        s.far = away;
        const close = 1 - away / (c.gap * 1.15);
        if (close > 0) { near += close * s.dense; sunny += close * s.sun; }
        s.fade = Math.min(1, Math.max(0, (away - 0.7) / 1.1));   // the sheet takes over up close
        if (s.fade > 0.01) { order.push(s); live++; }
      }
    }
    mesh.visible = live > 0;
    sheet.visible = near > 0.02;
    inside.thick.value += (Math.min(1, near * 1.5) - inside.thick.value) * (1 - Math.exp(-14 * dt));
    inside.sun.value += (near ? sunny / near * 0.8 - inside.sun.value : 0) * (1 - Math.exp(-6 * dt));
    if (inside.thick.value > 0.96) mesh.visible = false;   // deep inside, the sheet alone hides everything
    if (!mesh.visible) return;
    order.sort((a, b) => b.far - a.far);
    for (let i = 0; i < live; i++) {
      const s = order[i], o = i * 4;
      place.array[o] = s.px; place.array[o + 1] = s.py; place.array[o + 2] = s.pz; place.array[o + 3] = s.size;
      look.array[o] = s.seed + time.value * (s.seed % 2 < 1 ? 0.05 : -0.05); look.array[o + 1] = s.seed; look.array[o + 2] = s.dense * s.fade; look.array[o + 3] = 0;
      light.array[o] = s.sun; light.array[o + 1] = s.sky; light.array[o + 2] = s.floor;
    }
    place.needsUpdate = look.needsUpdate = light.needsUpdate = true;
    g.instanceCount = live;
  }
  return { release, update, clear, tear, veil, clouds };
}
