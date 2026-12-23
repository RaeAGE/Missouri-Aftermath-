// Practice-range bots: models, head/body hitboxes, damage, knock-down and respawn.
import * as THREE from 'three';

const HEALTH = 100, BODY_DAMAGE = 34, HEAD_DAMAGE = 100, RESPAWN = 2.5, FLASH = 0.14;

// [x, floor y, z] — a staggered row in the open, 9 to 25 units ahead of spawn (which faces -Z).
const SPOTS = [
  [2.5, 0, -9], [-4, 0, -10], [-1.5, 0, -13], [4.5, 0, -14],
  [-7.5, 0, -18], [6.5, 0, -19], [-9, 0, -23], [8, 0, -23],
];

export function createTargets(scene) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const post = new THREE.CylinderGeometry(0.05, 0.07, 0.7, 8);
  const disc = new THREE.CylinderGeometry(0.34, 0.4, 0.08, 12);
  const dark = new THREE.MeshStandardMaterial({ color: 0x262b36, roughness: 0.85, flatShading: true });

  // Shared local-space hitboxes, matching the meshes below.
  const bodyBox = new THREE.Box3(new THREE.Vector3(-0.32, 0.72, -0.17), new THREE.Vector3(0.32, 1.5, 0.19));
  const headSphere = new THREE.Sphere(new THREE.Vector3(0, 1.74, 0), 0.21);
  const ray = new THREE.Ray(), point = new THREE.Vector3();

  const targets = SPOTS.map(([x, y, z]) => {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.rotation.y = Math.atan2(-x, -z);   // face the spawn point
    scene.add(root);
    const shell = new THREE.MeshStandardMaterial({ color: 0xd9dde5, roughness: 0.8, flatShading: true });
    const chest = new THREE.MeshStandardMaterial({ color: 0xff8a3d, emissive: 0xff5a1f, emissiveIntensity: 0.8 });
    const face = new THREE.MeshStandardMaterial({ color: 0x5ff5ff, emissive: 0x18d8ff, emissiveIntensity: 0.8 });
    const tilt = new THREE.Group();          // pivots at the feet for the fall
    function part(parent, geometry, material, px, py, pz, sx = 1, sy = 1, sz = 1) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(px, py, pz);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      parent.add(mesh);
    }
    part(root, disc, dark, 0, 0.04, 0);
    part(tilt, post, dark, 0, 0.4, 0);
    part(tilt, box, shell, 0, 1.11, 0, 0.62, 0.76, 0.3);
    part(tilt, box, chest, 0, 1.2, 0.16, 0.3, 0.3, 0.04);
    part(tilt, ball, shell, 0, 1.74, 0, 0.19, 0.2, 0.19);
    part(tilt, box, face, 0, 1.75, 0.17, 0.24, 0.1, 0.05);
    root.add(tilt);
    root.updateMatrixWorld(true);
    return {
      tilt, shell, chest, face, inverse: root.matrixWorld.clone().invert(),
      health: HEALTH, down: 0, flash: 0, fall: 0,
    };
  });

  let struck = null, struckHead = false;
  const result = { head: false, amount: 0, killed: false };

  // Distance to the nearest standing target closer than `max`, or `max` for a miss.
  function raycast(origin, dir, max) {
    let best = max;
    struck = null;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (t.down > 0) continue;
      ray.origin.copy(origin);
      ray.direction.copy(dir);
      ray.applyMatrix4(t.inverse);
      for (let zone = 0; zone < 2; zone++) {
        const hit = zone ? ray.intersectSphere(headSphere, point) : ray.intersectBox(bodyBox, point);
        if (!hit) continue;
        const d = point.distanceTo(ray.origin);
        if (d < best) { best = d; struck = t; struckHead = zone === 1; }
      }
    }
    return best;
  }

  // Damages whatever the last raycast struck; returns a reused result, or null.
  function damage() {
    if (!struck) return null;
    result.head = struckHead;
    result.amount = struckHead ? HEAD_DAMAGE : BODY_DAMAGE;
    struck.health -= result.amount;
    struck.flash = FLASH;
    result.killed = struck.health <= 0;
    if (result.killed) struck.down = RESPAWN;
    struck = null;
    return result;
  }

  function glow(material, flash, colour, rest) {
    material.emissive.setHex(flash > FLASH / 2 ? 0xffffff : flash > 0 ? 0xff2030 : colour);
    material.emissiveIntensity = flash > 0 ? 1 : rest;
  }

  function update(dt) {
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (t.down > 0) {
        t.down -= dt;
        if (t.down <= 0) t.health = HEALTH;
      }
      // `fall` runs 0 (standing) to 1 (flat): it speeds up on the way down and rises smoothly.
      t.fall = t.down > 0 ? Math.min(1, t.fall + dt * 2.8) : Math.max(0, t.fall - dt * 2.5);
      t.tilt.rotation.x = -Math.PI / 2 * t.fall * t.fall;
      t.flash = Math.max(0, t.flash - dt);
      glow(t.shell, t.flash, 0x000000, 0);
      glow(t.chest, t.flash, 0xff5a1f, 0.8);
      glow(t.face, t.flash, 0x18d8ff, 0.8);
    }
  }

  return { raycast, damage, update };
}
