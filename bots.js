// The duel bot: body, hitboxes, health, pose and shooting. Decisions live in brain.js.
import * as THREE from 'three';
import { createAgent, HIP_Y } from './agent.js';
import { createWeapon } from './weapon.js';
import { createHealth } from './health.js';
import { createBrain, ENGAGE, DOWN } from './brain.js';

const BODY_DAMAGE = 34, HEAD_DAMAGE = 100, SPREAD = 0.031, DUCK = 0.6, LEAD = 0.1;

const lerp = (a, b, t) => a + (b - a) * t;

export function createBots(scene, world) {
  const bodyBox = new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.24), new THREE.Vector3(0.3, 1.56, 0.24));
  const headSphere = new THREE.Sphere(new THREE.Vector3(0, 1.76, 0), 0.2);
  const ray = new THREE.Ray(), point = new THREE.Vector3(), inverse = new THREE.Matrix4();
  const aim = new THREE.Vector3(), dir = new THREE.Vector3();
  // Where the player was, how they are moving, and where the bot's sights are.
  const last = new THREE.Vector3(), motion = new THREE.Vector3(), tracked = new THREE.Vector3();
  let tracking = false;
  const muzzle = new THREE.Vector3(), end = new THREE.Vector3(), normal = new THREE.Vector3();
  const chain = new THREE.Quaternion(), aimQuat = new THREE.Quaternion(), aimEuler = new THREE.Euler();

  const model = createAgent({ jacket: 0x4a2723, pants: 0x33282a, trim: 0xff4a1f });
  const weapon = createWeapon();
  weapon.root.position.set(0, -0.262, 0.004);
  weapon.root.scale.setScalar(1.45);
  model.arms[0].elbow.add(weapon.root);
  const { group } = model;
  group.rotation.order = 'YXZ';   // turn first, then fall backwards
  scene.add(group);

  const health = createHealth();
  const brain = createBrain(world, health);
  const mind = brain.out;
  let fall = 0, flash = 0, raise = 0, duck = 0, phase = 0, time = 0;

  function reset() {
    const { x, z } = world.spawns.bot;
    weapon.ammo.mag = 30;
    weapon.ammo.reloading = false;
    group.position.set(x, 0, z);
    group.rotation.set(0, 0, 0);
    health.reset();
    brain.reset();
    fall = flash = raise = duck = 0;
    tracking = false;
    model.contact.visible = true;
  }
  reset();

  let struck = false, struckHead = false;
  const result = { head: false, amount: 0, killed: false };

  function raycast(origin, direction, max) {
    let best = max;
    struck = false;
    if (mind.state === DOWN) return best;
    group.updateMatrixWorld();
    inverse.copy(group.matrixWorld).invert();
    ray.origin.copy(origin);
    ray.direction.copy(direction);
    ray.applyMatrix4(inverse);
    bodyBox.max.y = 1.56 - duck * DUCK;
    headSphere.center.y = 1.76 - duck * DUCK;
    for (let zone = 0; zone < 2; zone++) {
      const hit = zone ? ray.intersectSphere(headSphere, point) : ray.intersectBox(bodyBox, point);
      if (!hit) continue;
      const d = point.distanceTo(ray.origin);
      if (d < best) { best = d; struck = true; struckHead = zone === 1; }
    }
    return best;
  }

  function damage() {
    if (!struck) return null;
    struck = false;
    result.head = struckHead;
    result.amount = struckHead ? HEAD_DAMAGE : BODY_DAMAGE;
    result.killed = health.damage(result.amount);
    flash = 0.1;
    if (result.killed) {
      mind.state = DOWN;
      mind.shots = 0;
      model.contact.visible = false;
    }
    return result;
  }

  function pose(dt, pitch) {
    const { hips, torso, head, arms, legs } = model;
    const [right, left] = arms;
    raise += ((mind.state === ENGAGE ? 1 : 0) - raise) * (1 - Math.exp(-18 * dt));
    duck += ((mind.crouch && mind.state !== DOWN ? 1 : 0) - duck) * (1 - Math.exp(-14 * dt));
    const stride = Math.min(mind.speed / 5.5, 1);
    phase += dt * mind.speed * 1.7;
    const swing = Math.sin(phase);
    hips.position.y = HIP_Y - duck * DUCK + Math.abs(Math.cos(phase)) * 0.05 * stride;
    torso.rotation.set(duck * 0.3, lerp(-0.35, -0.5, raise), 0);
    head.rotation.set(-duck * 0.25, -torso.rotation.y, 0);
    for (let i = 0; i < 2; i++) {
      const leg = legs[i];
      leg.hip.rotation.x = swing * leg.side * 0.75 * stride - duck * 1.35;
      leg.knee.rotation.x = Math.max(0, Math.cos(phase) * leg.side) * 1.1 * stride + duck * 2.35;
    }
    right.shoulder.rotation.set(lerp(-0.15, -0.9 + pitch * 0.8, raise), 0, lerp(-0.25, 0.35, raise));
    right.elbow.rotation.x = lerp(-0.9, -1.2, raise);
    left.shoulder.rotation.set(lerp(swing * 0.5 * stride, -1.5 + pitch * 0.8, raise), 0, lerp(0.08, -0.3, raise));
    left.elbow.rotation.x = lerp(-0.3, 0, raise);
    chain.copy(hips.quaternion).multiply(torso.quaternion).multiply(right.shoulder.quaternion).multiply(right.elbow.quaternion).invert();
    aimQuat.setFromEuler(aimEuler.set(lerp(0.7, pitch, raise), lerp(-0.5, 0, raise), 0));
    weapon.root.quaternion.copy(chain).multiply(aimQuat);
  }

  // Smooth tracking, aimed a little ahead of the player's movement.
  function track(dt, player) {
    if (!tracking) {
      tracking = true;
      last.copy(player);
      tracked.copy(player);
      motion.set(0, 0, 0);
    }
    if (dt <= 0) return;
    aim.subVectors(player, last).divideScalar(dt);
    last.copy(player);
    if (aim.lengthSq() > 900) aim.set(0, 0, 0);   // a respawn, not movement
    motion.lerp(aim, 1 - Math.exp(-10 * dt));
    aim.copy(player).addScaledVector(motion, LEAD);
    tracked.lerp(aim, 1 - Math.exp(-14 * dt));
  }

  // One bullet at the player's chest with random spread: wider while moving, tightest at mid-range.
  function fire(player, chest, halfHeight, onShot) {
    weapon.muzzle.getWorldPosition(muzzle);
    aim.set(tracked.x, chest, tracked.z);
    const range = muzzle.distanceTo(aim), mid = 1 - 0.3 * Math.exp(-(((range - 12) / 7) ** 2));
    const spread = SPREAD * (mind.speed > 1 ? 1.5 : 1) * mid * range;
    const side = (Math.random() - 0.5) * 2 * spread, rise = (Math.random() - 0.5) * 2 * spread;
    dir.subVectors(aim, muzzle).normalize();
    aim.x -= dir.z * side;
    aim.z += dir.x * side;
    aim.y += rise;
    // A hit needs the bullet's line to pass through the player, so sharp direction changes dodge.
    dir.subVectors(aim, muzzle).setY(0).normalize();
    const miss = Math.abs((player.x - muzzle.x) * dir.z - (player.z - muzzle.z) * dir.x);
    const onTarget = miss < 0.33 && Math.abs(rise) < halfHeight;
    dir.subVectors(aim, muzzle);
    const reach = dir.length() + (onTarget ? 0 : 8);
    dir.normalize();
    const wall = world.raycast(muzzle, dir, reach, normal);
    const blocked = wall < reach;
    end.copy(muzzle).addScaledVector(dir, wall);
    onShot(muzzle, end, onTarget && !blocked, blocked, normal, muzzle.distanceTo(player));
  }

  function update(dt, player, crouch, onShot, foe) {
    time += dt;
    flash = Math.max(0, flash - dt);
    for (let j = 0; j < model.cloth.length; j++) model.cloth[j].emissive.setHex(flash > 0 ? 0x777777 : 0);
    const chest = player.y + 1.2 - crouch * 0.4, halfHeight = 0.6 - crouch * 0.25;
    track(dt, player);

    if (mind.state === DOWN) {
      mind.speed = 0;
      fall = Math.min(1, fall + dt * 2.4);
    } else {
      health.update(dt);
      brain.update(dt, group.position, player, chest, weapon.ammo, foe);
      const turn = Math.atan2(Math.sin(mind.face - group.rotation.y), Math.cos(mind.face - group.rotation.y));
      group.rotation.y += turn * (1 - Math.exp(-16 * dt));
    }
    group.rotation.x = -Math.PI / 2 * fall * fall;

    const flat = Math.hypot(player.x - group.position.x, player.z - group.position.z);
    const height = group.position.y + 1.4 - duck * DUCK;
    pose(dt, mind.state === ENGAGE ? Math.atan2(height - chest, flat) : 0);

    const trigger = mind.state === ENGAGE && mind.shots > 0 && raise > 0.8;
    // The bot reloads as soon as a lull finds its magazine low.
    if (weapon.update(dt, trigger, 1, 0, 0, time, (mind.state !== ENGAGE && weapon.ammo.mag < 20) || weapon.ammo.mag === 0)) {
      fire(player, chest, halfHeight, onShot);
      if (mind.shots > 0 && --mind.shots === 0) mind.wait = brain.burstPause();
    }
  }

  return { raycast, damage, update, reset, health };
}
