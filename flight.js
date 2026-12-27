// Grenades in the air: how they fly, bounce and roll. Used for real ones and for the arc drawn while aiming.
import * as THREE from 'three';

export const GRAVITY = 15, SPEED = 20.5, SIZE = 0.05;
const ROLL = 3.4;
const dir = new THREE.Vector3(), normal = new THREE.Vector3();
export const struckAt = normal;   // which way the last thing hit was facing

// Moves `p` by `v` for `dt`. Returns the speed of a bounce, or 0. Slow ones on flat ground roll to a stop.
export function fly(world, p, v, dt) {
  v.y -= GRAVITY * dt;
  let left = dt, struck = 0;
  for (let i = 0; i < 3 && left > 1e-4; i++) {
    const speed = v.length(), far = speed * left;
    if (far < 1e-5) break;
    dir.copy(v).divideScalar(speed);
    const hit = world.raycast(p, dir, far + SIZE, normal);
    if (hit >= far + SIZE) { p.addScaledVector(dir, far); break; }
    p.addScaledVector(dir, Math.max(0, hit - SIZE));
    const into = v.dot(normal);
    if (into >= 0) { p.addScaledVector(normal, 0.01); break; }
    struck = Math.max(struck, -into);
    // Loses more along its path than off it, as metal does on broken ground; one that is only rolling slows bit by bit.
    v.addScaledVector(normal, -into).multiplyScalar(-into < 0.9 && normal.y > 0.6 ? Math.exp(-ROLL * dt) : normal.y > 0.6 ? 0.72 : 0.62);
    v.addScaledVector(normal, -into * (-into > 1.6 ? 0.36 : 0));
    left -= left * Math.max(0, hit - SIZE) / far;
    p.addScaledVector(normal, 0.004);
  }
  if (p.y < SIZE) p.y = SIZE;
  return struck > 1.1 ? struck : 0;
}

// The throw along a look: a little above it, so a level look still carries.
export function launch(look, out, power = 1) {
  out.copy(look);
  out.y += 0.2 * (1 - Math.abs(look.y));
  return out.normalize().multiplyScalar(SPEED * power);
}

// The dotted line and landing ring shown while a throw is held.
export function createArc(scene, world) {
  const DOTS = 40, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, fog: false }), DOTS);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  dots.frustumCulled = false;
  dots.visible = ring.visible = false;
  dots.renderOrder = ring.renderOrder = 7;
  scene.add(dots, ring);
  const p = new THREE.Vector3(), v = new THREE.Vector3(), m = new THREE.Matrix4(), flat = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0);
  function show(from, speed, color, reach, eye) {
    p.copy(from);
    v.copy(speed);
    let n = 0, landed = false;
    for (let i = 0; i < 90 && !landed; i++) {
      landed = fly(world, p, v, 0.033) > 0;
      if (i && n < DOTS) { const s = 0.012 + p.distanceTo(eye) * 0.0036; m.makeScale(s, s, s).setPosition(p); dots.setMatrixAt(n++, m); }
    }
    dots.count = n;
    dots.instanceMatrix.needsUpdate = true;
    dots.visible = true;
    ring.visible = landed;
    ring.position.copy(p).addScaledVector(normal, 0.03 - SIZE);
    ring.quaternion.setFromUnitVectors(flat, normal.y > 0.5 ? up : normal);
    ring.scale.setScalar(normal.y > 0.5 ? reach : 0.25);
    ring.material.color.setHex(color);
  }
  return { show, hide() { dots.visible = ring.visible = false; } };
}
