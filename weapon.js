// Procedural compact sci-fi rifle: model, fire rate, recoil spring, muzzle flash and sway.
import * as THREE from 'three';

const INTERVAL = 0.12, FLASH = 0.05, STIFF = 420, DAMP = 30;
const MAG = 30, RESERVE = 120, RELOAD = 1.4;   // the reserve never runs out

export function createWeapon() {
  const carbon = new THREE.MeshStandardMaterial({ color: 0x56637a, roughness: 0.7, flatShading: true });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.3, metalness: 0.7, flatShading: true });
  const neon = new THREE.MeshBasicMaterial({ color: 0x2ff5df });
  const box = new THREE.BoxGeometry(1, 1, 1);

  // `root` is aimed by the player; `body` moves inside it for recoil and sway. +Z is forward.
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  function slab(material, x, y, z, w, h, d, rx = 0) {
    const mesh = new THREE.Mesh(box, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.rotation.x = rx;
    mesh.castShadow = true;
    body.add(mesh);
  }
  slab(carbon, 0, 0.055, 0.07, 0.055, 0.085, 0.3);      // receiver
  slab(carbon, 0, 0.045, -0.14, 0.045, 0.075, 0.13);    // stock
  slab(carbon, 0, -0.015, 0, 0.038, 0.09, 0.048, 0.28); // grip
  slab(carbon, 0, -0.025, 0.11, 0.035, 0.11, 0.06, -0.15); // magazine
  slab(carbon, 0, 0.045, 0.25, 0.048, 0.058, 0.1);      // handguard
  slab(carbon, 0, 0.115, 0.05, 0.03, 0.035, 0.08);      // sight
  slab(neon, 0, 0.138, 0.05, 0.012, 0.014, 0.06);
  for (const x of [-0.03, 0.03]) slab(neon, x, 0.062, 0.1, 0.008, 0.028, 0.24);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.15, 8), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.062, 0.34);
  body.add(barrel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.062, 0.425);
  body.add(muzzle);

  // Muzzle flash: a flat four-point star facing back to the camera plus a small diamond.
  const star = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.04 : 0.19;
    star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const glow = new THREE.MeshBasicMaterial({
    color: 0xfff1a8, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const flash = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), glow);
  core.scale.z = 2.2;
  flash.add(new THREE.Mesh(new THREE.ShapeGeometry(star), glow), core);
  flash.visible = false;
  muzzle.add(flash);

  let cooldown = 0, flashTime = 0, back = 0, backVel = 0, rise = 0, riseVel = 0, reloadTime = 0;
  const ammo = { mag: MAG, reserve: RESERVE, reloading: false, progress: 0 };

  // Returns true on the frames where a shot leaves the barrel.
  function update(dt, trigger, steady, stride, phase, time, reload) {
    cooldown = Math.max(0, cooldown - dt);
    flashTime = Math.max(0, flashTime - dt);
    if (ammo.reloading) {
      reloadTime += dt;
      if (reloadTime >= RELOAD) {
        ammo.reloading = false;
        ammo.mag = MAG;
      }
    } else if ((reload && ammo.mag < MAG) || (trigger && ammo.mag === 0 && cooldown <= 0)) {
      ammo.reloading = true;
      reloadTime = 0;
    }
    ammo.progress = ammo.reloading ? reloadTime / RELOAD : 0;
    const fired = trigger && cooldown <= 0 && !ammo.reloading && ammo.mag > 0;
    if (fired) {
      ammo.mag--;
      cooldown = INTERVAL;
      flashTime = FLASH;
      backVel += 1.3;
      riseVel += 4.2;
      flash.rotation.z = Math.random() * Math.PI;
    }
    const h = dt / 3;
    for (let i = 0; i < 3; i++) {
      backVel += (-STIFF * back - DAMP * backVel) * h;
      riseVel += (-STIFF * rise - DAMP * riseVel) * h;
      back += backVel * h;
      rise += riseVel * h;
    }
    const sway = 1 - steady * 0.85, move = Math.min(stride, 1.3);
    body.position.x = (Math.sin(phase) * 0.012 * move + Math.sin(time * 1.3) * 0.004) * sway;
    body.position.y = (Math.abs(Math.cos(phase)) * 0.016 * move + Math.sin(time * 2.2) * 0.005) * sway;
    body.position.z = -back;
    const dip = Math.sin(Math.PI * ammo.progress);   // 0 → 1 → 0 across a reload
    body.position.y -= dip * 0.07;
    body.rotation.x = -rise + dip * 0.55;            // negative X lifts the muzzle
    body.rotation.z = dip * 0.7;
    body.rotation.y = Math.sin(phase) * 0.04 * move * sway;
    flash.visible = flashTime > 0;
    flash.scale.setScalar(0.4 + 0.6 * (flashTime / FLASH));
    return fired;
  }

  return { root, muzzle, ammo, update };
}
