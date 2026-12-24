// Enemy bots: patrol, engage and go down. Same raycast()/damage() shape as targets.js.
import * as THREE from 'three';
import { createAgent, HIP_Y } from './agent.js';
import { createWeapon } from './weapon.js';

const HEALTH = 100, BODY_DAMAGE = 34, HEAD_DAMAGE = 100, RESPAWN = 3;
const RANGE = 30, THINK = 0.125, GRACE = 3, REACTION = 1.5, MEMORY = 1.2;
const BURST = 3, SPREAD = 0.05, WALK = 1.8, STRAFE = 1.5;
const PATROL = 0, ENGAGE = 1, DOWN = 2;

// [x, z] waypoints: beside the orange block, the yellow tower, and behind the pink wall.
const ROUTES = [
  [[9, -10], [3.5, -11]],
  [[-10, -12], [-5, -12.5]],
  [[-6, -20], [0, -21], [6, -20]],
];

const lerp = (a, b, t) => a + (b - a) * t;
const between = (a, b) => a + Math.random() * (b - a);

export function createBots(scene, world) {
  const bodyBox = new THREE.Box3(new THREE.Vector3(-0.28, 0, -0.22), new THREE.Vector3(0.28, 1.58, 0.22));
  const headSphere = new THREE.Sphere(new THREE.Vector3(0, 1.76, 0), 0.2);
  const ray = new THREE.Ray(), point = new THREE.Vector3(), inverse = new THREE.Matrix4();
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), dir = new THREE.Vector3();
  const muzzle = new THREE.Vector3(), end = new THREE.Vector3(), normal = new THREE.Vector3();
  const chain = new THREE.Quaternion(), aimQuat = new THREE.Quaternion(), aimEuler = new THREE.Euler();

  const bots = ROUTES.map((route, index) => {
    const model = createAgent({ jacket: 0x8e2a1e, accent: 0xff9a1f, streak: 0xff5a1f, pants: 0x3b2a28 });
    const weapon = createWeapon();
    weapon.root.position.set(0, -0.262, 0.004);
    weapon.root.scale.setScalar(1.45);
    model.arms[0].elbow.add(weapon.root);
    // No bot shadows: it keeps the draw calls down on console.
    model.group.traverse((o) => { o.castShadow = false; });
    model.group.rotation.order = 'YXZ';   // turn first, then fall backwards
    scene.add(model.group);
    return { model, weapon, route, index };
  });

  function spawn(bot) {
    const [x, z] = bot.route[0];
    bot.model.group.position.set(x, 0, z);
    bot.model.group.rotation.set(0, Math.atan2(-x, -z), 0);
    Object.assign(bot, {
      state: PATROL, health: HEALTH, next: 1, down: 0, fall: 0, flash: 0, raise: 0, phase: 0,
      time: bot.index, think: bot.index * THINK / bots.length, sees: false, lost: 0,
      wait: REACTION, shots: 0, strafe: 1, strafeTime: 0, legTime: 0, moving: 0,
    });
  }

  let grace = GRACE;
  function reset() {
    grace = GRACE;
    bots.forEach(spawn);
  }
  reset();

  let struck = null, struckHead = false;
  const result = { head: false, amount: 0, killed: false };

  function raycast(origin, direction, max) {
    let best = max;
    struck = null;
    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      if (bot.state === DOWN) continue;
      bot.model.group.updateMatrixWorld();
      inverse.copy(bot.model.group.matrixWorld).invert();
      ray.origin.copy(origin);
      ray.direction.copy(direction);
      ray.applyMatrix4(inverse);
      for (let zone = 0; zone < 2; zone++) {
        const hit = zone ? ray.intersectSphere(headSphere, point) : ray.intersectBox(bodyBox, point);
        if (!hit) continue;
        const d = point.distanceTo(ray.origin);
        if (d < best) { best = d; struck = bot; struckHead = zone === 1; }
      }
    }
    return best;
  }

  function damage() {
    if (!struck) return null;
    result.head = struckHead;
    result.amount = struckHead ? HEAD_DAMAGE : BODY_DAMAGE;
    struck.health -= result.amount;
    struck.flash = 0.12;
    result.killed = struck.health <= 0;
    if (result.killed) {
      struck.state = DOWN;
      struck.down = RESPAWN;
    } else if (struck.state === PATROL) {
      struck.state = ENGAGE;   // shot from anywhere: turn and fight
      struck.lost = 0;
      struck.wait = 0.6;
    }
    struck = null;
    return result;
  }

  // Line of sight and state changes, about 8 times a second.
  function think(bot, player, chest) {
    const pos = bot.model.group.position;
    eye.set(pos.x, pos.y + 1.6, pos.z);
    dir.set(player.x, chest, player.z).sub(eye);
    const distance = dir.length();
    bot.sees = distance < RANGE && world.raycast(eye, dir.normalize(), distance, normal) >= distance;
    if (bot.sees) {
      bot.lost = 0;
      if (bot.state === PATROL && grace <= 0) {
        bot.state = ENGAGE;
        bot.wait = REACTION;
      }
    } else if (bot.state === ENGAGE && (bot.lost += THINK) > MEMORY) {
      bot.state = PATROL;
      bot.shots = 0;
    }
  }

  // Returns the yaw to face while moving the bot for its current state.
  function steer(bot, dt, player) {
    const pos = bot.model.group.position;
    let dx, dz, speed, face;
    if (bot.state === ENGAGE) {
      const px = player.x - pos.x, pz = player.z - pos.z, len = Math.hypot(px, pz) || 1;
      if ((bot.strafeTime -= dt) <= 0) {
        bot.strafe = -bot.strafe;
        bot.strafeTime = between(1, 2.2);
      }
      dx = -pz / len * bot.strafe;
      dz = px / len * bot.strafe;
      speed = STRAFE;
      face = Math.atan2(px, pz);
    } else {
      const [wx, wz] = bot.route[bot.next];
      const len = Math.hypot(wx - pos.x, wz - pos.z);
      bot.legTime += dt;
      if (len < 0.4 || bot.legTime > 8) {   // arrived, or stuck on something
        bot.next = (bot.next + 1) % bot.route.length;
        bot.legTime = 0;
      }
      dx = (wx - pos.x) / (len || 1);
      dz = (wz - pos.z) / (len || 1);
      speed = WALK;
      face = Math.atan2(dx, dz);
    }
    pos.x += dx * speed * dt;
    pos.z += dz * speed * dt;
    pos.y = world.collide(pos);
    bot.moving = speed;
    return face;
  }

  function pose(bot, dt, pitch) {
    const { hips, torso, head, arms, legs } = bot.model;
    const [right, left] = arms;
    bot.raise += ((bot.state === ENGAGE ? 1 : 0) - bot.raise) * (1 - Math.exp(-10 * dt));
    const r = bot.raise, stride = bot.moving / 5.5;
    bot.phase += dt * bot.moving * 2.4;
    const swing = Math.sin(bot.phase);
    hips.position.y = HIP_Y + Math.abs(Math.cos(bot.phase)) * 0.05 * stride;
    torso.rotation.y = lerp(-0.35, -0.5, r);
    head.rotation.y = -torso.rotation.y;
    for (let i = 0; i < 2; i++) {
      const leg = legs[i];
      leg.hip.rotation.x = swing * leg.side * 0.75 * stride;
      leg.knee.rotation.x = Math.max(0, Math.cos(bot.phase) * leg.side) * 1.1 * stride;
    }
    right.shoulder.rotation.set(lerp(-0.15, -0.9 + pitch * 0.8, r), 0, lerp(-0.25, 0.35, r));
    right.elbow.rotation.x = lerp(-0.9, -1.2, r);
    left.shoulder.rotation.set(lerp(swing * 0.5 * stride, -1.5 + pitch * 0.8, r), 0, lerp(0.08, -0.3, r));
    left.elbow.rotation.x = lerp(-0.3, 0, r);
    chain.copy(torso.quaternion).multiply(right.shoulder.quaternion).multiply(right.elbow.quaternion).invert();
    aimQuat.setFromEuler(aimEuler.set(lerp(0.7, pitch, r), lerp(-0.5, 0, r), 0));
    bot.weapon.root.quaternion.copy(chain).multiply(aimQuat);
  }

  // One bullet at the player's chest with random spread.
  function fire(bot, player, chest, halfHeight, onShot) {
    bot.weapon.muzzle.getWorldPosition(muzzle);
    aim.set(player.x, chest, player.z);
    const spread = SPREAD * muzzle.distanceTo(aim);
    const side = (Math.random() - 0.5) * 2 * spread, rise = (Math.random() - 0.5) * 2 * spread;
    dir.subVectors(aim, muzzle).normalize();
    aim.x -= dir.z * side;
    aim.z += dir.x * side;
    aim.y += rise;
    const onTarget = Math.abs(side) < 0.32 && Math.abs(rise) < halfHeight;
    dir.subVectors(aim, muzzle);
    const reach = dir.length() + (onTarget ? 0 : 8);
    dir.normalize();
    const wall = world.raycast(muzzle, dir, reach, normal);
    const blocked = wall < reach;
    end.copy(muzzle).addScaledVector(dir, wall);
    onShot(muzzle, end, onTarget && !blocked, blocked, normal, muzzle.distanceTo(player));
  }

  function update(dt, player, crouch, onShot) {
    grace -= dt;
    const chest = player.y + 1.2 - crouch * 0.4, halfHeight = 0.62 - crouch * 0.25;
    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i], group = bot.model.group;
      bot.time += dt;
      bot.moving = 0;
      bot.flash = Math.max(0, bot.flash - dt);
      for (let j = 0; j < bot.model.cloth.length; j++) bot.model.cloth[j].emissive.setHex(bot.flash > 0 ? 0xffffff : 0);

      if (bot.state === DOWN) {
        if ((bot.down -= dt) <= 0) { spawn(bot); continue; }
      } else {
        if ((bot.think -= dt) <= 0) {
          bot.think += THINK;
          think(bot, player, chest);
        }
        const face = steer(bot, dt, player);
        const turn = Math.atan2(Math.sin(face - group.rotation.y), Math.cos(face - group.rotation.y));
        group.rotation.y += turn * (1 - Math.exp(-8 * dt));
      }
      bot.fall = bot.state === DOWN ? Math.min(1, bot.fall + dt * 2.8) : 0;
      group.rotation.x = -Math.PI / 2 * bot.fall * bot.fall;

      const flat = Math.hypot(player.x - group.position.x, player.z - group.position.z);
      const pitch = bot.state === ENGAGE ? Math.atan2(group.position.y + 1.4 - chest, flat) : 0;
      pose(bot, dt, pitch);

      if (bot.state === ENGAGE && (bot.wait -= dt) <= 0 && bot.sees && bot.shots === 0) bot.shots = BURST;
      const trigger = bot.state === ENGAGE && bot.shots > 0 && bot.raise > 0.8;
      if (bot.weapon.update(dt, trigger, 1, 0, 0, bot.time, false)) {
        fire(bot, player, chest, halfHeight, onShot);
        if (bot.state === DOWN) continue;
        if (--bot.shots <= 0) {
          bot.shots = 0;
          bot.wait = between(1.1, 1.9);
        }
        if (grace > 0) return;   // the player just respawned; stop this frame
      }
    }
  }

  return { raycast, damage, update, reset };
}
