// The arena: sky, fog, lights, floor, instanced cover and props, plus collision and raycasts.
import * as THREE from 'three';
import { HALF, BOXES, SPAWNS, NODES } from './arena.js';
import { createTextures } from './textures.js';

const RADIUS = 0.35;
const HORIZON = 0xc3b8ac, ZENITH = 0x40618f;
const CYAN = 0x2fd8ff, AMBER = 0xff6a2a;

export function createWorld(scene) {
  const root = new THREE.Group();
  scene.add(root);
  scene.fog = new THREE.FogExp2(HORIZON, 0.011);
  scene.background = new THREE.Color(HORIZON);
  const tex = createTextures();

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(150, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { horizon: { value: new THREE.Color(HORIZON) }, zenith: { value: new THREE.Color(ZENITH) } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 horizon; uniform vec3 zenith; varying vec3 vDir;
        void main() {
          float h = max(normalize(vDir).y, 0.0);
          gl_FragColor = vec4(mix(horizon, zenith, pow(h, 0.6)), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  root.add(sky);

  // One static sun, its shadow box just covering the arena.
  const hemi = new THREE.HemisphereLight(0xbcd6ff, 0x5c5348, 1.35);
  const sun = new THREE.DirectionalLight(0xffdcae, 2.7);
  sun.position.set(18, 34, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 5, far: 80 });
  root.add(hemi, sun);
  for (const [z, colour] of [[19.5, CYAN], [-19.5, AMBER]]) {
    const glow = new THREE.PointLight(colour, 9, 12, 2);
    glow.position.set(0, 2.1, z);
    root.add(glow);
  }

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2),
    new THREE.MeshStandardMaterial({ map: tex.floor, roughness: 0.92 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // One InstancedMesh per kind of object. Items: [x, y, z, sx, sy, sz, colour?, rotX?, rotZ?]
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler();
  const position = new THREE.Vector3(), scale = new THREE.Vector3(), tint = new THREE.Color();
  function instances(geometry, material, items, casts = true) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach(([x, y, z, sx, sy, sz, c = 0xffffff, rx = 0, rz = 0], i) => {
      quat.setFromEuler(euler.set(rx, 0, rz));
      mesh.setMatrixAt(i, matrix.compose(position.set(x, y, z), quat, scale.set(sx, sy, sz)));
      mesh.setColorAt(i, tint.set(c));
    });
    mesh.castShadow = casts;
    mesh.receiveShadow = casts;
    root.add(mesh);
  }
  const mat = (extra) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...extra });
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const of = (...kinds) => BOXES.filter((b) => kinds.includes(b.kind));
  const full = (b, colour) => [b.x, b.y + b.h / 2, b.z, b.w, b.h, b.d, colour];

  const concrete = mat({ map: tex.wall, bumpMap: tex.wallBump, bumpScale: 2 });
  instances(unit, concrete, of('wall', 'pillar', 'screen', 'lintel', 'post', 'awning').map((b) => full(b)));
  instances(unit, mat({ map: tex.metal, bumpMap: tex.ribs, bumpScale: 4, roughness: 0.55, metalness: 0.35 }),
    of('container').map((b) => full(b, b.z > 0 ? 0x3d7890 : 0xa3502f)));
  instances(unit, mat({ map: tex.wood, bumpMap: tex.woodBump, bumpScale: 3 }), of('crate').map((b) => full(b)));

  // Jersey barrier cross-section, one unit long, wide and tall.
  const profile = new THREE.Shape();
  [[-0.5, 0], [0.5, 0], [0.5, 0.18], [0.22, 0.42], [0.17, 1], [-0.17, 1], [-0.22, 0.42], [-0.5, 0.18]]
    .forEach(([x, y], i) => profile[i ? 'lineTo' : 'moveTo'](x, y));
  const jersey = new THREE.ExtrudeGeometry(profile, { depth: 1, bevelEnabled: false });
  jersey.translate(0, 0, -0.5);
  jersey.rotateY(Math.PI / 2);
  instances(jersey, mat({ color: 0xc9c7be }), of('barrier').map((b) => [b.x, 0, b.z, b.w, b.h, b.d]));

  // Steel plates lean slightly, with a hazard stripe and two braces.
  const steel = mat({ color: 0x59636e, roughness: 0.4, metalness: 0.65 });
  instances(unit, steel, of('plate').map((b) => [b.x, b.h / 2, b.z, b.w, b.h, 0.16, 0xffffff, Math.sign(b.z) * 0.1]));
  instances(unit, steel, of('plate').flatMap((b) => [-0.6, 0.6].map((o) =>
    [b.x + o, b.h * 0.3, b.z, 0.12, b.h * 0.65, 0.3, 0xffffff, -Math.sign(b.z) * 0.3])));
  instances(unit, mat({ color: 0xe0b12f }), of('plate').map((b) => [b.x, b.h - 0.08, b.z - Math.sign(b.z) * 0.07, b.w + 0.05, 0.14, 0.2]), false);

  const post = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  instances(post, steel, of('bollard').map((b) => full(b)));
  instances(post, mat({ color: 0xe0b12f }), of('bollard').map((b) => [b.x, b.h - 0.1, b.z, b.w + 0.03, 0.12, b.d + 0.03]), false);

  // Industrial trim: wall caps, fence posts and rails, roof edges, cross-beams, floodlight towers.
  const edge = HALF + 0.1;
  const fence = [], rails = [], trim = [], lamps = [], towers = [], heads = [];
  for (let s = -21; s <= 21; s += 3.5) {
    for (const side of [-1, 1]) fence.push([s, 5.5, side * edge, 0.1, 1, 0.1], [side * edge, 5.5, s, 0.1, 1, 0.1]);
  }
  for (const side of [-1, 1]) {
    rails.push([0, 5.9, side * edge, 44, 0.06, 0.06], [side * edge, 5.9, 0, 0.06, 0.06, 44]);
    trim.push([0, 5.08, side * HALF, 45, 0.18, 0.3], [side * HALF, 5.08, 0, 0.3, 0.18, 45]);
    trim.push([0, 6, side * 9, 45, 0.28, 0.28]);
    for (const x of [-14, -3.5, 3.5, 14]) {
      trim.push([x, 5.65, side * 9, 0.06, 0.5, 0.06]);
      lamps.push([x, 5.35, side * 9, 0.7, 0.14, 0.35, 0xffe6b0]);
    }
    for (const sx of [-1, 1]) {
      towers.push([sx * 25, 5, side * 25, 0.45, 10, 0.45, 0xffffff, side * 0.06, -sx * 0.06]);
      heads.push([sx * 24.4, 10.2, side * 24.4, 1.8, 0.9, 0.5, 0xfff4d6, side * 0.4, -sx * 0.4]);
    }
  }
  instances(unit, steel, fence, false);
  instances(unit, steel, rails, false);
  instances(unit, steel, trim);
  instances(unit, steel, towers, false);
  const bright = new THREE.MeshBasicMaterial({ toneMapped: false });
  instances(unit, bright, lamps.concat(heads), false);

  // Team light strips along the awnings and screen walls.
  const strips = [];
  for (const [side, colour] of [[1, CYAN], [-1, AMBER]]) {
    strips.push([0, 3.06, side * 16.98, 9.6, 0.1, 0.06, colour], [0, 2.32, side * 15, 5.02, 0.07, 0.64, colour]);
    for (const x of [-4.8, 4.8]) strips.push([x, 1.5, side * 16.98, 0.08, 2.6, 0.06, colour]);
    strips.push([0, 3.6, side * (HALF - 0.02), 9, 0.18, 0.06, colour]);
  }
  instances(unit, bright, strips, false);

  // Collision boxes as [minX, minY, minZ, maxX, maxY, maxZ].
  const solids = BOXES.map((b) => [b.x - b.w / 2, b.y, b.z - b.d / 2, b.x + b.w / 2, b.y + b.h, b.z + b.d / 2]);

  // Push a position out of walls and cover; returns the floor height underneath it.
  function collide(pos) {
    let ground = 0;
    pos.x = THREE.MathUtils.clamp(pos.x, -HALF + RADIUS, HALF - RADIUS);
    pos.z = THREE.MathUtils.clamp(pos.z, -HALF + RADIUS, HALF - RADIUS);
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      if (b[1] >= 2.4) continue;   // overhead: walk under it
      const left = pos.x - (b[0] - RADIUS), right = b[3] + RADIUS - pos.x;
      const near = pos.z - (b[2] - RADIUS), far = b[5] + RADIUS - pos.z;
      if (left <= 0 || right <= 0 || near <= 0 || far <= 0) continue;
      if (pos.y >= b[4] - 0.25) { ground = Math.max(ground, b[4]); continue; }
      const ox = Math.min(left, right), oz = Math.min(near, far);
      if (ox < oz) pos.x += left < right ? -ox : ox;
      else pos.z += near < far ? -oz : oz;
    }
    return ground;
  }

  // Distance along a unit `dir` to the first box or the floor, or `max` for a miss.
  // Writes the surface normal of a hit into `normal`.
  function raycast(origin, dir, max, normal) {
    let best = max;
    if (dir.y < 0) {
      const t = -origin.y / dir.y;
      if (t >= 0 && t < best) { best = t; normal.set(0, 1, 0); }
    }
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      let near = -Infinity, far = Infinity, axis = 0;
      for (let a = 0; a < 3; a++) {
        const o = a === 0 ? origin.x : a === 1 ? origin.y : origin.z;
        const d = a === 0 ? dir.x : a === 1 ? dir.y : dir.z;
        if (Math.abs(d) < 1e-8) {
          if (o < b[a] || o > b[a + 3]) { far = -Infinity; break; }
          continue;
        }
        const t1 = (b[a] - o) / d, t2 = (b[a + 3] - o) / d;
        const enter = Math.min(t1, t2);
        if (enter > near) { near = enter; axis = a; }
        far = Math.min(far, Math.max(t1, t2));
      }
      if (near < 0 || near > far || near >= best) continue;
      best = near;
      normal.set(0, 0, 0);
      if (axis === 0) normal.x = -Math.sign(dir.x);
      else if (axis === 1) normal.y = -Math.sign(dir.y);
      else normal.z = -Math.sign(dir.z);
    }
    return best;
  }

  function dispose() {
    root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      o.geometry?.dispose();
      o.material?.dispose();
    });
    Object.values(tex).forEach((t) => t.dispose());
    sun.dispose();
    scene.remove(root);
    scene.fog = scene.background = null;
  }

  // `focus` is the player position: only the sky follows it.
  function update(dt, focus) {
    if (focus) sky.position.set(focus.x, 0, focus.z);
  }

  return { update, dispose, collide, raycast, spawns: SPAWNS, nodes: NODES };
}
