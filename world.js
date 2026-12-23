// Stylized daylight world: sky dome, fog, lights, ground, blocks and instanced props.
import * as THREE from 'three';

const HALF = 50, RADIUS = 0.35;
const HORIZON = 0xbfe6ff, ZENITH = 0x2f7fe0;

// Solid blocks: [x, z, width, height, depth, tint]
const BLOCKS = [
  [6, -6, 3, 2, 3, 0xf08a6e], [-7, -9, 2, 4, 2, 0xf4c95d], [10, 5, 5, 1, 2, 0x74b3e8],
  [-10, 6, 2, 2, 6, 0xb59be0], [0, -16, 8, 3, 2, 0xe8a0bf], [15, -12, 3, 5, 3, 0x66c7b4],
  [-4, 12, 1.5, 0.8, 1.5, 0xf2a65a],
];

// Seeded random, so the scenery is identical on every load.
function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function canvasTexture(size, paint, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size, seeded(size + repeat));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function paintGrass(g, n, rand) {
  g.fillStyle = '#6fbf4a'; g.fillRect(0, 0, n, n);
  const shades = ['#66b443', '#79c952', '#83d15a', '#62ab40'];
  for (let i = 0; i < 700; i++) {
    g.fillStyle = shades[(rand() * shades.length) | 0];
    g.fillRect(rand() * n, rand() * n, 2 + rand() * 3, 3 + rand() * 7);
  }
}

function paintConcrete(g, n, rand) {
  g.fillStyle = '#d8d6cf'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = rand() < 0.5 ? '#cfcdc5' : '#e3e1da';
    g.fillRect(rand() * n, rand() * n, 2, 2);
  }
  g.strokeStyle = '#aaa79e'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, n - 3, n - 3);
  g.strokeStyle = '#eeece5'; g.lineWidth = 2; g.strokeRect(5, 5, n - 10, n - 10);
}

export function createWorld(scene) {
  const root = new THREE.Group();
  scene.add(root);
  scene.fog = new THREE.Fog(HORIZON, 35, 110);

  // Sky dome. Not tone mapped, so its horizon matches the fog colour exactly.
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

  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6f7f4a, 1.5);
  const sun = new THREE.DirectionalLight(0xffe4b8, 2.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
  root.add(hemi, sun, sun.target);

  function surface(w, d, texture, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  surface(HALF * 2, HALF * 2, canvasTexture(256, paintGrass, 25), 0, 0, 0);
  surface(10, 10, canvasTexture(128, paintConcrete, 5), 0, 0.01, 0);
  const path = canvasTexture(128, paintConcrete);
  path.repeat.set(2, 20);   // square slabs along the long path
  surface(4, 40, path, 0, 0.02, -25);

  // One InstancedMesh per kind of repeated object. Items: [x, y, z, sx, sy, sz, colour]
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion();
  const position = new THREE.Vector3(), scale = new THREE.Vector3(), colour = new THREE.Color();
  function instances(geometry, material, items, casts = true) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach(([x, y, z, sx, sy, sz, c], i) => {
      mesh.setMatrixAt(i, matrix.compose(position.set(x, y, z), quat, scale.set(sx, sy, sz)));
      mesh.setColorAt(i, colour.set(c));
    });
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  const matte = (extra) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...extra });

  const concrete = canvasTexture(128, paintConcrete);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  instances(unit, matte({ map: concrete }), BLOCKS.map(([x, z, w, h, d, c]) => [x, h / 2, z, w, h, d, c]));
  // Trim caps: tops sit just above the collision height.
  instances(unit, matte({ roughness: 0.6 }), BLOCKS.map(([x, z, w, h, d]) => [x, h - 0.06, z, w + 0.16, 0.14, d + 0.16, 0xf6f1e4]));
  instances(unit, matte(), BLOCKS.map(([x, z, w, , d]) => [x, 0.09, z, w + 0.12, 0.18, d + 0.12, 0x6d6a66]));

  // Walk-through scenery.
  const rand = seeded(42);
  const trunks = [], crowns = [], bushes = [], flowers = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + rand() * 0.12, r = 30 + rand() * 17, s = 0.8 + rand() * 0.6;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 4 && z < 0) continue;   // keep the path clear
    trunks.push([x, 1.2 * s, z, s, s, s, 0x8a5a34]);
    const green = rand() < 0.5 ? 0x3f9e45 : 0x57b23f;
    crowns.push([x, 3 * s, z, 1.7 * s, 1.5 * s, 1.7 * s, green], [x, 4.2 * s, z, 1.1 * s, 1.1 * s, 1.1 * s, green]);
  }
  for (let i = 0; i < 140; i++) {
    const x = (rand() - 0.5) * 56, z = (rand() - 0.5) * 56;
    if (Math.abs(x) < 6 && z < 6) continue;
    if (i < 35) bushes.push([x, 0.18, z, 0.5, 0.35, 0.5, 0x4aa843]);
    else flowers.push([x, 0.1, z, 0.08, 0.08, 0.08, [0xffffff, 0xffd84a, 0xff7ab0][i % 3]]);
  }
  const blob = new THREE.IcosahedronGeometry(1, 1);
  instances(new THREE.CylinderGeometry(0.22, 0.34, 2.4, 8), matte(), trunks);
  instances(blob, matte({ flatShading: true }), crowns);
  instances(blob, matte({ flatShading: true }), bushes);
  instances(blob, matte(), flowers, false);

  // Push a position out of blocks; returns the floor height underneath it.
  function collide(pos) {
    let floor = 0;
    pos.x = THREE.MathUtils.clamp(pos.x, -HALF + 1, HALF - 1);
    pos.z = THREE.MathUtils.clamp(pos.z, -HALF + 1, HALF - 1);
    for (let i = 0; i < BLOCKS.length; i++) {
      const b = BLOCKS[i];
      const h = b[3];
      const dx = pos.x - b[0], dz = pos.z - b[1];
      const ox = b[2] / 2 + RADIUS - Math.abs(dx), oz = b[4] / 2 + RADIUS - Math.abs(dz);
      if (ox <= 0 || oz <= 0) continue;
      if (pos.y >= h - 0.25) floor = Math.max(floor, h);
      else if (ox < oz) pos.x += dx < 0 ? -ox : ox;
      else pos.z += dz < 0 ? -oz : oz;
    }
    return floor;
  }

  // Distance along a unit `dir` to the first block or the ground, or `max` for a miss.
  // Writes the surface normal of a hit into `normal`.
  function raycast(origin, dir, max, normal) {
    let best = max;
    if (dir.y < 0) {
      const t = -origin.y / dir.y;
      if (t >= 0 && t < best) { best = t; normal.set(0, 1, 0); }
    }
    for (let i = 0; i < BLOCKS.length; i++) {
      const b = BLOCKS[i];
      let near = -Infinity, far = Infinity, axis = 0;
      for (let a = 0; a < 3; a++) {
        const o = a === 0 ? origin.x - b[0] : a === 1 ? origin.y - b[3] / 2 : origin.z - b[1];
        const d = a === 0 ? dir.x : a === 1 ? dir.y : dir.z;
        const half = b[2 + a] / 2;
        if (Math.abs(d) < 1e-8) {
          if (Math.abs(o) > half) { far = -Infinity; break; }
          continue;
        }
        const t1 = (-half - o) / d, t2 = (half - o) / d;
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

  // `focus` is the player position: the sky and shadow area follow it.
  function update(dt, focus) {
    if (!focus) return;
    sky.position.set(focus.x, 0, focus.z);
    sun.target.position.copy(focus);
    sun.position.set(focus.x + 14, focus.y + 22, focus.z + 9);
  }

  function dispose() {
    root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
    });
    sun.dispose();
    scene.remove(root);
    scene.fog = null;
  }

  return { update, dispose, collide, raycast };
}
