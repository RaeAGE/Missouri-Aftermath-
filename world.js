// The arena: freight models, ground and field around it, plus collision and raycasts.
import * as THREE from 'three';
import { BACKDROP, HALF_Z, HALL, MAP, PROPS, SOLIDS, SPAWNS, X0, X1, rampHeight } from './arena.js';
import { lit, loaded, material, texture } from './materials.js';
import { NODES } from './nodes.js';
import { createMarkings } from './markings.js';
import { createWalls } from './walls.js';
import { createProps } from './props.js';
import { createSmoke } from './smoke.js';
import { createShadows, movers } from './shadows.js';
import { createSky } from './sky.js';
import { quality } from './quality.js';

const RADIUS = 0.35;

export function createWorld(scene, renderer) {
  const root = new THREE.Group();
  scene.add(root);
  createWalls(root);
  const sky = createSky(scene, renderer);
  createSmoke(scene);
  const props = createProps(root, [...PROPS, ...BACKDROP]);

  // ---- Ground: broken street, factory floor, paint and scorch marks, then mud melting into the haze.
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
  const p = new THREE.Vector3(), cx = MAP.x + MAP.w / 2;
  plane(MAP.w, MAP.d, 5, material('street'), cx, 0);
  plane(HALL.x1 - HALL.x0, HALL.z * 2, 3.1, material('hallFloor'), (HALL.x0 + HALL.x1) / 2, 0.012);
  plane(MAP.w, MAP.d, 0, lit(new THREE.MeshStandardMaterial({
    map: createMarkings(4, quality.lean ? 20 : 32), transparent: true, roughness: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }), 'paint'), cx, 0.016).renderOrder = 1;

  const gravel = new THREE.MeshStandardMaterial({
    map: texture('mud_a', { colour: true }), normalMap: texture('mud_n'), color: 0xb8a890, roughness: 0.95, transparent: true, vertexColors: true, fog: false,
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
  let shadows = null;
  const models = props.ready.then(() => {
    const still = [...props.casters];
    root.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; if (o.isMesh && o.castShadow) still.push(o); });
    shadows = createShadows(renderer, sky.sun, sky.toSun, still);
  });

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
      if (b.bars) continue;   // a handrail: bullets and sight pass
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

  // Call once a frame, after everything has moved and before drawing. `focus` is the player's position.
  function prepare(camera, focus) {
    scene.matrixWorldAutoUpdate = true;
    scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;   // done for this frame, however many passes follow
    camera.updateMatrixWorld();
    props.cull(camera);
    // Soldiers fully behind something solid keep their shadow but are not drawn.
    for (let i = 0; i < movers.length; i++) {
      const { body } = movers[i].userData;
      if (!body) continue;
      const seen = !props.outOfSight(p.setFromMatrixPosition(movers[i].matrixWorld), camera.position);
      if (body.seen !== seen) { body.seen = seen; body.near.layers.set(seen ? 0 : 1); body.far.layers.set(seen ? 0 : 1); }
    }
    shadows?.render(focus);
  }
  return { prepare, burn: props.burn, collide, raycast, spawns: SPAWNS, nodes: NODES, ready: Promise.all([models, sky.ready, loaded]) };
}
