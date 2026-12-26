// The arena: freight models, ground and field around it, plus collision and raycasts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HALF_Z, HALL, MAP, PROPS, SOLIDS, SPAWNS, X0, X1, rampHeight } from './arena.js';
import { NODES } from './nodes.js';
import { lit, loaded, loading, material, texture } from './materials.js';
import { createMarkings } from './markings.js';
import { createWalls } from './walls.js';
import { createSky } from './sky.js';

const RADIUS = 0.35;
// Big and boxy: plain boxes stand in for these in the shadow map, which saves most of its cost.
const STAND_IN = { container: [2.9, 3, 6], containerGrey: [2.9, 3, 6], coach: [3.3, 4, 16.6], loco: [3.4, 4, 17] };

export function createWorld(scene, renderer) {
  const root = new THREE.Group();
  scene.add(root);
  createWalls(root);
  const sky = createSky(scene, renderer);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), size = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);

  // ---- Models: one instanced mesh per model, part and team colour.
  const batches = new Map(), shades = [];
  function place(o, shadow = true) {
    const key = `${o.model}|${o.team}|${o.x < -30 ? 'west' : o.z > 0 ? 'near' : 'far'}`;   // in three regions, so what is out of view is skipped
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(o);
    if (shadow && STAND_IN[o.model]) shades.push(o);
  }
  PROPS.forEach((o) => place(o));
  // Freight stacked beyond the walls, only where it shows above them.
  const far = (model, x, y, z, yaw, team = '') => place({ model, x, y, z, yaw, team }, false);
  for (let i = 0; i < 12; i++) {
    const z = -55 + i * 10;
    far('container', -50.6, 3.12, z + 3, 0.03, i % 2 ? 'red' : 'blue');
    far('container', 34.6, 3.12, z + 0.4, -0.03, i % 3 ? 'red' : 'blue');
    if (i % 2) far('containerGrey', 34.4, 6.24, z + 0.2, 0.05);
  }
  for (let i = 0; i < 10; i++) for (const s of [1, -1]) {
    const x = -42 + i * 7.6, team = s > 0 ? 'blue' : 'red';
    if (i % 3) far(i % 2 ? 'containerGrey' : 'container', x + 0.4, 3.12, s * 64.7, Math.PI / 2 + 0.03, i % 2 ? '' : team);
    if (i % 3 === 1) far('container', x + 0.2, 6.24, s * 64.6, Math.PI / 2 - 0.02, team);
  }
  const models = new GLTFLoader(loading).loadAsync('./assets/arena/kit.glb').then((kit) => {
    for (const [key, list] of batches) {
      const [model, team] = key.split('|');
      kit.scene.getObjectByName(model).traverse((part) => {
        if (!part.isMesh) return;
        let { name } = part.material;
        if (name === 'container2' && team === 'blue') name = 'container1';
        const mesh = new THREE.InstancedMesh(part.geometry, material(name), list.length);
        size.set(1, 1, 1);
        list.forEach((o, i) => mesh.setMatrixAt(i, m.compose(p.set(o.x, o.y, o.z), q.setFromAxisAngle(UP, o.yaw), size)));
        mesh.receiveShadow = !mesh.material.isMeshBasicMaterial;
        mesh.castShadow = mesh.receiveShadow && !STAND_IN[model];
        root.add(mesh);
      });
    }
  });
  const shade = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), shades.length);
  shades.forEach((o, i) => {
    const [w, h, d] = STAND_IN[o.model];
    shade.setMatrixAt(i, m.compose(p.set(o.x, o.y + h / 2 + 0.02, o.z), q.setFromAxisAngle(UP, o.yaw), size.set(w, h, d)));
  });
  shade.castShadow = true;
  root.add(shade);

  // ---- Ground: concrete yard, steel hall floor, worn paint, then gravel melting into the photographed field.
  function plane(w, d, tile, skin, x, y) {
    const g = new THREE.PlaneGeometry(w, d), a = g.attributes.uv;
    if (tile) for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * w / tile, a.getY(i) * d / tile);
    const mesh = new THREE.Mesh(g, skin);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, 0);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  const slab = new THREE.MeshStandardMaterial({ map: texture('concrete_a', { colour: true }), normalMap: texture('concrete_n'), roughnessMap: texture('concrete_o') });
  slab.normalScale.set(1, -1);
  const cx = MAP.x + MAP.w / 2;
  plane(MAP.w, MAP.d, 5, lit(slab, true), cx, 0);
  plane(HALL.x1 - HALL.x0, HALL.z * 2, 3.1, material('hallFloor'), (HALL.x0 + HALL.x1) / 2, 0.012);
  plane(MAP.w, MAP.d, 0, lit(new THREE.MeshStandardMaterial({
    map: createMarkings(4), transparent: true, roughness: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }), 'paint'), cx, 0.016).renderOrder = 1;

  const gravel = new THREE.MeshStandardMaterial({
    map: texture('gravel_a', { colour: true }), normalMap: texture('gravel_n'), color: 0x9aa07c, roughness: 0.95, transparent: true, vertexColors: true, fog: false,
  });
  gravel.normalScale.set(1, -1);
  const field = new THREE.RingGeometry(1, 220, 48, 24), spots = field.attributes.position, fade = [];
  for (let i = 0; i < spots.count; i++) {
    field.attributes.uv.setXY(i, spots.getX(i) / 4, spots.getY(i) / 4);
    fade.push(1, 1, 1, 1 - THREE.MathUtils.smoothstep(Math.hypot(spots.getX(i), spots.getY(i)), 80, 160));
  }
  field.setAttribute('color', new THREE.Float32BufferAttribute(fade, 4));
  const meadow = new THREE.Mesh(field, gravel);
  meadow.rotation.x = -Math.PI / 2;
  meadow.position.set(cx, -0.06, 0);
  meadow.renderOrder = -1;
  root.add(meadow);

  // Nothing in here moves by itself.
  root.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });

  // Keeps a position out of walls and cover; returns the floor height beneath it.
  function collide(pos) {
    pos.x = THREE.MathUtils.clamp(pos.x, X0 + RADIUS, X1 - RADIUS);
    pos.z = THREE.MathUtils.clamp(pos.z, -HALF_Z + RADIUS, HALF_Z - RADIUS);
    const slope = rampHeight(pos.x, pos.z);
    let ground = slope && pos.y > slope - 0.7 ? slope : 0;
    for (let i = 0; i < SOLIDS.length; i++) {
      const b = SOLIDS[i];
      if (b[1] > pos.y + 1.85) continue;   // overhead: walk under it
      const left = pos.x - (b[0] - RADIUS), right = b[3] + RADIUS - pos.x;
      const near = pos.z - (b[2] - RADIUS), far = b[5] + RADIUS - pos.z;
      if (left <= 0 || right <= 0 || near <= 0 || far <= 0) continue;
      if (b.step) { if (pos.y > b[4] - 0.75) continue; } else if (pos.y >= b[4] - 0.35) { ground = Math.max(ground, b[4]); continue; }
      const ox = Math.min(left, right), oz = Math.min(near, far);
      if (ox < oz) pos.x += left < right ? -ox : ox;
      else pos.z += near < far ? -oz : oz;
    }
    return ground;
  }

  // Distance along a unit `dir` to the first solid or the floor; the surface normal goes into `normal`.
  function raycast(o, d, max, normal) {
    let best = max;
    if (d.y < 0 && -o.y / d.y < best) { best = Math.max(0, -o.y / d.y); normal.set(0, 1, 0); }
    for (let i = 0; i < SOLIDS.length; i++) {
      const b = SOLIDS[i];
      let near = -Infinity, far = Infinity, axis = 0;
      for (let a = 0; a < 3; a++) {
        const from = a === 0 ? o.x : a === 1 ? o.y : o.z, step = a === 0 ? d.x : a === 1 ? d.y : d.z;
        if (Math.abs(step) < 1e-8) { if (from < b[a] || from > b[a + 3]) { far = -Infinity; break; } continue; }
        const t1 = (b[a] - from) / step, t2 = (b[a + 3] - from) / step;
        if (Math.min(t1, t2) > near) { near = Math.min(t1, t2); axis = a; }
        far = Math.min(far, Math.max(t1, t2));
      }
      if (near < 0 || near > far || near >= best) continue;
      best = near;
      normal.set(axis === 0 ? -Math.sign(d.x) : 0, axis === 1 ? -Math.sign(d.y) : 0, axis === 2 ? -Math.sign(d.z) : 0);
    }
    return best;
  }

  // `focus` is the player position: the sharp shadows stay around it.
  const update = (dt, focus) => sky.follow(focus);
  return { update, collide, raycast, spawns: SPAWNS, nodes: NODES, ready: Promise.all([models, sky.ready, loaded]) };
}
