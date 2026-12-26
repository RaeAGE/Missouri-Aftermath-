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
      // Something standing at an angle is dealt with in its own frame.
      const { spin } = b, box = spin ? spin.box : b, dx = spin ? pos.x - spin.x : 0, dz = spin ? pos.z - spin.z : 0;
      const x = spin ? dx * spin.c - dz * spin.s : pos.x, z = spin ? dx * spin.s + dz * spin.c : pos.z;
      const left = x - (box[0] - RADIUS), right = box[3] + RADIUS - x;
      const near = z - (box[2] - RADIUS), far = box[5] + RADIUS - z;
      if (left <= 0 || right <= 0 || near <= 0 || far <= 0) continue;
      if (b.step) { if (pos.y > b[4] - 0.75) continue; } else if (pos.y >= b[4] - 0.35) { ground = Math.max(ground, b[4]); continue; }
      const ox = Math.min(left, right), oz = Math.min(near, far);
      const px = ox < oz ? (left < right ? -ox : ox) : 0, pz = ox < oz ? 0 : near < far ? -oz : oz;
      pos.x += spin ? px * spin.c + pz * spin.s : px;
      pos.z += spin ? pz * spin.c - px * spin.s : pz;
    }
    return ground;
  }

  // Distance along a unit `dir` to the first thing in the way or the floor; the surface normal goes into `normal`.
  // Bullets and eyes meet the models as they look. `body`: what stops a person instead, whose models are plain boxes.
  const STILL = SOLIDS.filter((b) => !b.prop && !b.bars);
  const { struck } = props;
  function raycast(o, d, max, normal, body = false) {
    let best = max;
    if (d.y < 0 && -o.y / d.y < best) { best = Math.max(0, -o.y / d.y); struck.skin = 'street'; normal.set(0, 1, 0); }
    const list = body ? SOLIDS : STILL;   // handrails are only for bodies
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const { spin } = b, box = spin ? spin.box : b, rx = spin ? o.x - spin.x : 0, rz = spin ? o.z - spin.z : 0;
      const ox = spin ? rx * spin.c - rz * spin.s : o.x, oz = spin ? rx * spin.s + rz * spin.c : o.z;
      const dx = spin ? d.x * spin.c - d.z * spin.s : d.x, dz = spin ? d.x * spin.s + d.z * spin.c : d.z;
      let near = -Infinity, far = Infinity, axis = 0;
      for (let a = 0; a < 3; a++) {
        const from = a === 0 ? ox : a === 1 ? o.y : oz, step = a === 0 ? dx : a === 1 ? d.y : dz;
        if (Math.abs(step) < 1e-8) { if (from < box[a] || from > box[a + 3]) { far = -Infinity; break; } continue; }
        const t1 = (box[a] - from) / step, t2 = (box[a + 3] - from) / step;
        if (Math.min(t1, t2) > near) { near = Math.min(t1, t2); axis = a; }
        far = Math.min(far, Math.max(t1, t2));
      }
      if (near < 0 || near > far || near >= best) continue;
      best = near;
      struck.skin = b.skin ?? 'concrete';
      const nx = axis === 0 ? -Math.sign(dx) : 0, nz = axis === 2 ? -Math.sign(dz) : 0;
      normal.set(spin ? nx * spin.c + nz * spin.s : nx, axis === 1 ? -Math.sign(d.y) : 0, spin ? nz * spin.c - nx * spin.s : nz);
    }
    return body ? best : props.raycast(o, d, best, normal);
  }

  // What the surface at a spot is made of, as a material's name. `normal` is its facing.
  const back = new THREE.Vector3(), into = new THREE.Vector3(), spare = new THREE.Vector3();
  function skinAt(point, normal) {
    struck.skin = '';
    raycast(back.copy(point).addScaledVector(normal, 0.05), into.copy(normal).negate(), 0.12, spare);
    return struck.skin === 'street' && point.x > HALL.x0 && point.x < HALL.x1 && Math.abs(point.z) < HALL.z ? 'hallFloor' : struck.skin;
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
  // `veil` is replaced by smokescreen.js: whether smoke hides one point from another.
  return { prepare, veil: () => false, toSun: sky.toSun, burn: props.burn, collide, raycast, skinAt, spawns: SPAWNS, nodes: NODES, ready: Promise.all([models, sky.ready, loaded]) };
}
