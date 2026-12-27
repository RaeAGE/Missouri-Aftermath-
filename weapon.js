// A held gun: model, fire rate, magazine, recoil spring, muzzle flash and sway.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GUNS } from './guns.js';
import { createFlash } from './flash.js';
import { lit } from './materials.js';
import { movers } from './shadows.js';

const STIFF = 420, DAMP = 30;
export const HELD = 1.45;                      // scale the soldier gives `root`
const shapes = new Map();
const loaded = new GLTFLoader().loadAsync('./assets/guns.glb').then(({ scene }) => {
  scene.traverse((o) => { if (o.isMesh) { shapes.set(o.name, o); [o.material].flat().forEach((m) => lit(m)); } });
});

// `mine`: the player's, whose muzzle flash lights the scene and whose spare ammo runs out.
export function createWeapon(mine = true) {
  // `root` is aimed by the soldier; `body` moves inside it for recoil and sway. +Z is forward.
  const root = new THREE.Group(), body = new THREE.Group(), muzzle = new THREE.Object3D();
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
  mesh.castShadow = true;
  movers.push(mesh);
  mesh.visible = false;
  root.add(body);
  body.add(mesh, muzzle);
  const flash = createFlash(muzzle, mine);
  const hold = { y: 0, z: 0, short: false };   // where the left hand goes, in root space
  const ammo = { mag: 0, size: 0, reserve: 0, full: 0, reloading: false, progress: 0, seconds: 1 };
  const weapon = { root, muzzle, ammo, hold, gun: null, setGun, refill, resupply, update };

  let cooldown = 0, back = 0, backVel = 0, rise = 0, riseVel = 0, reloadTime = 0;

  function show() {
    const shape = shapes.get(weapon.gun.model);
    if (!shape) return;
    const scale = weapon.gun.unit / HELD, box = shape.geometry.boundingBox;
    mesh.geometry = shape.geometry;
    mesh.material = shape.material;
    mesh.scale.setScalar(scale);
    mesh.visible = true;
    // `sink`: how far the model sits down into the hand, in its own units.
    const sink = weapon.gun.sink ?? 0;
    mesh.position.y = -sink * scale;
    muzzle.position.set(0, (shape.userData.muzzle - sink) * scale, box.max.z * scale);
  }

  function setGun(gun) {
    weapon.gun = gun;
    flash.setGun(gun);
    const scale = gun.unit / HELD;
    hold.y = gun.hold[0] * scale;
    hold.z = gun.hold[1] * scale;
    hold.short = !!gun.short;
    ammo.size = gun.mag;
    ammo.full = gun.spare;
    ammo.seconds = gun.reload;
    refill();
    show();
  }

  // Spare ammo back to full. An empty gun is loaded at the next pull of the trigger.
  function resupply() { ammo.reserve = ammo.full; }

  function refill() {
    resupply();
    ammo.mag = ammo.size;
    ammo.reloading = false;
    cooldown = 0;
  }

  // Returns true on the frames where a shot leaves the barrel.
  function update(dt, trigger, steady, stride, phase, time, reload) {
    const { gun } = weapon;
    cooldown = Math.max(-dt, cooldown - dt);   // the overshoot is kept, so fast guns stay on tempo
    if (ammo.reloading) {
      reloadTime += dt;
      if (reloadTime >= gun.reload) {
        ammo.reloading = false;
        const load = mine ? Math.min(ammo.size - ammo.mag, ammo.reserve) : ammo.size - ammo.mag;
        ammo.mag += load;
        if (mine) ammo.reserve -= load;
      }
    } else if (ammo.reserve > 0 && ((reload && ammo.mag < ammo.size) || (trigger && ammo.mag === 0 && cooldown <= 0))) {
      ammo.reloading = true;
      reloadTime = 0;
    }
    ammo.progress = ammo.reloading ? reloadTime / gun.reload : 0;
    const fired = trigger && cooldown <= 0 && !ammo.reloading && ammo.mag > 0;
    if (fired) {
      ammo.mag--;
      cooldown += 1 / gun.rate;
      backVel += 1.3 * gun.kick;
      riseVel += 4.2 * gun.kick;
      flash.fire();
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
    flash.update(dt);
    return fired;
  }

  setGun(GUNS[0]);
  loaded.then(show);
  return weapon;
}
