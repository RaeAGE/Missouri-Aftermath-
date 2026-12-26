// The freight: every copy of each model, drawn at the detail its distance needs, and not at all when it is
// out of view or fully behind something solid.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HALF_Z, LOOK, WALLS, X0, X1 } from './arena.js';
import { loading, material } from './materials.js';
import { createShapes } from './shapes.js';
import { quality } from './quality.js';

// Plain boxes stand in for these in the shadow map.
const STAND_IN = LOOK.boxes, NO_SHADOW = LOOK.noShadow;
const UP = new THREE.Vector3(0, 1, 0), TALL = 2.4, WIDE = 2.4;

// `list` holds { model, x, y, z, yaw, team, far? }; `far` ones cast no shadow.
export function createProps(root, list) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), size = new THREE.Vector3(1, 1, 1), box = new THREE.Box3();
  const shapes = createShapes();
  const variants = [], casters = [], frustum = new THREE.Frustum(), sphere = new THREE.Sphere(), tilt = new THREE.Euler();

  // Boxes nothing can be seen through, a little smaller than what they stand for.
  const blockers = [[X0 - 0.4, 0, -HALF_Z, X0 - 0.1, 5, HALF_Z], [X1 + 0.1, 0, -HALF_Z, X1 + 0.4, 5, HALF_Z], [X0, 0, HALF_Z + 0.1, X1, 5, HALF_Z + 0.4], [X0, 0, -HALF_Z - 0.4, X1, 5, -HALF_Z - 0.1]];
  for (const w of WALLS) if (!['blue', 'red', 'rail', 'beam'].includes(w.skin) && w.h > 2 && (w.w > WIDE || w.d > WIDE)) blockers.push([w.x - w.w / 2, w.y, w.z - w.d / 2, w.x + w.w / 2, w.y + w.h, w.z + w.d / 2]);
  for (const o of list) if (STAND_IN[o.model] && !o.far && Math.abs(Math.sin(o.yaw * 2)) < 0.02) {
    const turned = Math.abs(Math.sin(o.yaw)) > 0.5, [a, b, c] = STAND_IN[o.model], w = (turned ? c : a) / 2 - 0.15, d = (turned ? a : c) / 2 - 0.15;
    blockers.push([o.x - w, o.y + 0.25, o.z - d, o.x + w, o.y + b - 0.2, o.z + d]);
  }

  // Whether the box blocks the straight line from `eye` to a point.
  function blocks(b, eye, x, y, z) {
    let near = 0, far = 1;
    for (let a = 0; a < 3; a++) {
      const from = a === 0 ? eye.x : a === 1 ? eye.y : eye.z, step = (a === 0 ? x : a === 1 ? y : z) - from;
      if (Math.abs(step) < 1e-6) { if (from < b[a] || from > b[a + 3]) return false; continue; }
      const t1 = (b[a] - from) / step, t2 = (b[a + 3] - from) / step;
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
    }
    return near > 0 && near < far;
  }
  // Hidden when one box blocks every corner. `item.by` remembers which, as it is most likely the same again.
  function covers(b, eye, c) {
    for (let k = 0; k < c.length; k += 3) if (!blocks(b, eye, c[k], c[k + 1], c[k + 2])) return false;
    return true;
  }
  function hidden(item, eye) {
    if (item.by >= 0 && covers(blockers[item.by], eye, item.corners)) return true;
    for (let i = 0; i < blockers.length; i++) if (covers(blockers[i], eye, item.corners)) { item.by = i; return true; }
    item.by = -1;
    return false;
  }

  const extra = new GLTFLoader(loading).loadAsync(LOOK.supply);
  const ready = new THREE.FileLoader(loading).setResponseType('blob').loadAsync(LOOK.kit)
    .then((file) => new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    .then((data) => new GLTFLoader(loading).parseAsync(data, '')).then(async ({ scene }) => {
    scene.add(...(await extra).scene.children);
    const parts = (name) => { const out = []; scene.getObjectByName(name).traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
    const place = (o) => m.compose(p.set(o.x, o.y, o.z), q.setFromAxisAngle(UP, o.yaw), size.set(1, 1, 1));
    const kinds = new Map(), shades = new Map();
    for (const o of list) {
      const key = o.model;
      if (!kinds.has(key)) kinds.set(key, []);
      kinds.get(key).push(o);
      if (o.far || NO_SHADOW.includes(o.model)) continue;
      const patch = `${STAND_IN[o.model] ? 'box' : o.model}|${Math.floor((o.z + HALF_Z) / 30)}`;
      if (!shades.has(patch)) shades.set(patch, []);
      shades.get(patch).push(o);
    }
    for (const [key, items] of kinds) {
      const model = key;
      box.makeEmpty();
      for (const { geometry } of parts(model)) { geometry.computeBoundingBox(); box.union(geometry.boundingBox); }
      const near = items.filter((o) => !o.far);
      if (near.length) shapes.add(parts(`${model}_lod1`).map((o) => o.geometry), near, parts(`${model}_lod1`).map((o) => o.material.name));
      const { min, max } = box, corners = [];
      for (let k = 0; k < 8; k++) corners.push(new THREE.Vector3(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z));
      const levels = ['', '_lod1', '_lod2'].map((level) => parts(model + level).map(({ geometry, material: { name } }) => {
        const mesh = new THREE.InstancedMesh(geometry, material(name), items.length);
        if (items.some((o) => o.site)) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3).fill(1), 3);
        mesh.receiveShadow = !mesh.material.isMeshBasicMaterial;
        mesh.frustumCulled = mesh.visible = false;   // cull() decides, copy by copy
        root.add(mesh);
        return mesh;
      }));
      variants.push({ levels, items: items.map((o) => {
        const matrix = place(o).clone(), spots = [];
        for (const c of corners) spots.push(...p.copy(c).applyMatrix4(matrix).toArray());
        const centre = box.getCenter(new THREE.Vector3()).applyMatrix4(matrix);
        return { matrix, whole: matrix.clone(), site: o.site, burnt: false, corners: spots, centre, radius: min.distanceTo(max) / 2, level: -1, by: -1 };
      }) });
    }
    // Shadow casters: all copies, lighter models, in patches so far ones are skipped.
    for (const [key, items] of shades) {
      const [model] = key.split('|');
      for (const geometry of model === 'box' ? [new THREE.BoxGeometry(1, 1, 1)] : parts(`${model}_lod1`).filter((o) => !material(o.material.name).isMeshBasicMaterial).map((o) => o.geometry)) {
        const mesh = new THREE.InstancedMesh(geometry, undefined, items.length);
        items.forEach((o, i) => {
          place(o);
          if (model === 'box') { const [w, h, d] = STAND_IN[o.model]; m.compose(p.set(o.x, o.y + h / 2 + 0.02, o.z), q, size.set(w, h, d)); }
          mesh.setMatrixAt(i, m);
        });
        casters.push(mesh);
      }
    }
  });

  // Chars everything at a bomb site and knocks it askew, or puts it back.
  function burn(site, on) {
    for (const { items } of variants) for (const item of items) if (item.site && (!site || item.site === site) && item.burnt !== on) {
      item.burnt = on;
      item.level = -2;   // refill
      item.matrix.copy(item.whole);
      if (on) item.matrix.multiply(m.makeRotationFromEuler(tilt.set(Math.random() * 0.24 - 0.12, Math.random() * 0.9 - 0.45, Math.random() * 0.24 - 0.12)));
    }
  }

  // Decides what to draw for this view, and refills the copies of a model only when that changed.
  function cull(camera) {
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = camera.position, zoom = Math.tan(camera.fov * Math.PI / 360) / 0.577, { detail } = quality;
    for (let v = 0; v < variants.length; v++) {
      const { items, levels } = variants[v];
      let changed = false;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        sphere.center.copy(item.centre);
        sphere.radius = item.radius;
        let level = -1;
        if (frustum.intersectsSphere(sphere) && !hidden(item, eye)) {
          const away = Math.max(0, eye.distanceTo(item.centre) - item.radius) * zoom;
          // A little slack, so standing on the line does not flicker between two.
          level = away > detail[1] - (item.level === 2 ? 1.5 : 0) ? 2 : away > detail[0] - (item.level >= 1 ? 1.5 : 0) ? 1 : 0;
        }
        if (level !== item.level) { item.level = level; changed = true; }
      }
      if (!changed) continue;
      for (let l = 0; l < 3; l++) for (let k = 0; k < levels[l].length; k++) {
        const mesh = levels[l][k];
        let n = 0;
        for (let i = 0; i < items.length; i++) if (items[i].level === l) {
          if (mesh.instanceColor) mesh.instanceColor.array.fill(items[i].burnt ? 0.05 : 1, n * 3, n * 3 + 3);
          items[i].matrix.toArray(mesh.instanceMatrix.array, 16 * n++);
        }
        mesh.count = n;
        mesh.visible = n > 0;
        if (n) mesh.instanceMatrix.needsUpdate = true;
        if (n && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  // The same test for a soldier at `at`: feet to raised gun, arms out.
  const body = { corners: new Float32Array(24), by: -1 };
  function outOfSight(at, eye) {
    for (let k = 0; k < 8; k++) { body.corners[k * 3] = at.x + (k & 1 ? 1.1 : -1.1); body.corners[k * 3 + 1] = at.y + (k & 2 ? 2.1 : 0); body.corners[k * 3 + 2] = at.z + (k & 4 ? 1.1 : -1.1); }
    return hidden(body, eye);
  }
  return { ready, casters, cull, burn, outOfSight, raycast: shapes.raycast, struck: shapes.struck };
}
