// One bot soldier: body, hitboxes, health, pose and shooting. Decisions live in brain.js.
import * as THREE from 'three';
import { createSoldier } from './soldier.js';
import { createWeapon } from './weapon.js';
import { createHealth } from './health.js';
import { createBrain, ENGAGE, DOWN } from './brain.js';
import { createThrow } from './throw.js';
import { damageAt } from './guns.js';

const SPREAD = 0.034, DUCK = 0.6, LEAD = 0.1;
const SLIDING = 10.5;   // faster than any run: only a slide

// `mates` is { nav, cover }, shared by all bots; `side` is 1 for blue, -1 for red.
export function createBot(scene, world, mates, side, look = 0) {
  const bodyBox = new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.24), new THREE.Vector3(0.3, 1.56, 0.24));
  const headSphere = new THREE.Sphere(new THREE.Vector3(0, 1.76, 0), 0.2);
  const ray = new THREE.Ray(), point = new THREE.Vector3(), inverse = new THREE.Matrix4(), offset = new THREE.Vector3();
  const aim = new THREE.Vector3(), dir = new THREE.Vector3();
  // Where the player was, how they are moving, and where the bot's sights are.
  const last = new THREE.Vector3(), motion = new THREE.Vector3(), tracked = new THREE.Vector3();
  let tracking = false;
  const muzzle = new THREE.Vector3(), end = new THREE.Vector3(), normal = new THREE.Vector3();
  const was = new THREE.Vector3();

  const weapon = createWeapon(false);
  const model = createSoldier(weapon, look, side > 0 ? 'blue' : 'red');
  const { group, pose } = model, thrower = createThrow();
  model.arm = thrower.arm;
  let throwYaw = 0;
  scene.add(group);

  const health = createHealth();
  const brain = createBrain(world, health, mates.nav, mates.cover, side);
  const mind = brain.out;
  let fall = 0, flash = 0, raise = 0, duck = 0, hit = 0, time = 0, owed = 0, shade = 0, target = null;

  function reset(x, z, lane) {
    model.stunts.clear();
    weapon.refill();
    group.position.set(x, 0, z);
    group.rotation.set(0, side > 0 ? Math.PI : 0, 0);
    health.reset();
    thrower.stop();
    brain.reset(x, z, lane);
    fall = flash = raise = duck = hit = 0;
    was.copy(group.position);
    tracking = false;
    model.contact.visible = true;
  }

  let struck = false, struckHead = false;
  const result = { head: false, amount: 0, killed: false };

  function raycast(origin, direction, max) {
    let best = max;
    struck = false;
    if (mind.state === DOWN) return best;
    // Cheap test first: is the line of fire anywhere near this body?
    offset.copy(group.position).sub(origin);
    offset.y += 0.95;
    const along = offset.dot(direction);
    if (along < -1.2 || along - 1.2 > max || offset.lengthSq() - along * along > 1.44) return best;
    group.updateMatrix();
    inverse.copy(group.matrix).invert();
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

  // Call right after a raycast that hit; `distance` is how far the bullet flew.
  function damage(gun, distance) {
    if (!struck) return null;
    struck = false;
    result.head = struckHead;
    result.amount = damageAt(gun, distance, struckHead);
    result.killed = hurt(result.amount);
    return result;
  }

  // Takes damage from anyone; true when it eliminates this bot.
  function hurt(amount) {
    const killed = health.damage(amount);
    flash = 0.1;
    hit = 1;
    if (killed) {
      mind.state = DOWN;
      mind.shots = 0;
      model.contact.visible = false;
    }
    return killed;
  }

  // `detail`: far-off soldiers are posed on some frames only.
  function animate(dt, pitch, detail, near) {
    raise += ((mind.state === ENGAGE && !thrower.busy && brain.blinded() <= 0 ? 1 : 0) - raise) * (1 - Math.exp(-18 * dt));
    duck += ((mind.crouch && mind.state !== DOWN ? 1 : 0) - duck) * (1 - Math.exp(-14 * dt));
    hit = Math.max(0, hit - dt * 3.5);
    // Travel as seen by the soldier, measured from how far it really moved.
    if (dt > 0) {
      const dx = (group.position.x - was.x) / dt, dz = (group.position.z - was.z) / dt;
      const sin = Math.sin(group.rotation.y), cos = Math.cos(group.rotation.y);
      pose.vx = mind.state === DOWN ? 0 : dx * cos - dz * sin;
      pose.vz = mind.state === DOWN ? 0 : dx * sin + dz * cos;
    }
    was.copy(group.position);
    const { stunts } = model;
    stunts.update(dt, mind.state !== DOWN && mind.speed > SLIDING, 1, true, 0, mind.speed);
    pose.drop = duck * 0.52 * (1 - stunts.slide);
    pose.lean = duck * 0.35 * (1 - stunts.slide);
    pose.raise = raise;
    pose.pitch = pitch;
    pose.fall = fall;
    pose.hit = hit;
    // Dazzled: the left arm goes up over the eyes.
    const { act } = model, hurtEyes = mind.state !== DOWN && brain.blinded() > 0.25;
    if (hurtEyes || shade > 0) {
      shade = Math.max(0, Math.min(1, shade + (hurtEyes ? dt * 6 : -dt * 3.5)));
      act.reach = shade;
      act.shield = shade > 0;
      act.at.set(0.12, 1.7 - duck * 0.52 + Math.sin(time * 7) * 0.012, 0.2 + duck * 0.2).applyQuaternion(group.quaternion).add(group.position);
    }
    owed += dt;
    if (!detail && !thrower.busy) return;
    model.animate(owed, near);
    owed = 0;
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

  // `foe` is a fighter from match.js: { position, crouch, health }.
  function update(dt, foe, onShot, detail = true, near = true) {
    const player = foe.seen ?? foe.position, { crouch } = foe;
    if (foe !== target) {
      target = foe;
      tracking = false;
      brain.retarget();
    }
    time += dt;
    flash = Math.max(0, flash - dt);
    model.flash(flash > 0);
    const chest = player.y + 1.2 - crouch * 0.4, halfHeight = 0.6 - crouch * 0.25;
    track(dt, player);

    if (mind.state === DOWN) {
      mind.speed = 0;
      fall = Math.min(1, fall + dt * 1.6);
    } else {
      health.update(dt);
      brain.update(dt, group.position, player, chest, weapon.ammo, foe.health);
      if (thrower.busy) mind.face = throwYaw;
      const turn = Math.atan2(Math.sin(mind.face - group.rotation.y), Math.cos(mind.face - group.rotation.y));
      group.rotation.y += turn * (1 - Math.exp(-16 * dt));
    }
    thrower.update(dt, false);
    const flat = Math.hypot(player.x - group.position.x, player.z - group.position.z);
    const height = group.position.y + 1.4 - duck * DUCK;
    animate(dt, mind.state === ENGAGE ? Math.atan2(height - chest, flat) : 0, detail, near);

    const trigger = mind.state === ENGAGE && mind.shots > 0 && raise > 0.8 && !thrower.busy;
    // The bot reloads as soon as a lull finds its magazine low.
    if (weapon.update(dt, trigger, 1, 0, 0, time, (mind.state !== ENGAGE && weapon.ammo.mag < weapon.ammo.size * 0.6) || weapon.ammo.mag === 0)) {
      fire(player, chest, halfHeight, onShot);
      if (mind.shots > 0 && --mind.shots === 0) mind.wait = brain.burstPause();
    }
  }

  return {
    raycast, damage, hurt, update, reset, setVisible: (on) => { group.visible = on; }, health, position: group.position, getSpeed: () => mind.speed, getCrouch: () => duck,
    muzzle: weapon.muzzle, weapon, setUniform: model.setUniform, soldier: model, assign: brain.assign,
    thrower, turnTo: (yaw) => { throwYaw = yaw; }, blind: brain.dazzle, dodge: brain.dodge, hunting: brain.hunting,
    free: () => brain.free() && !thrower.busy && !weapon.ammo.reloading,
  };
}
