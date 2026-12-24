// The duel bot's decisions and movement: patrol and flank, engage, fall back to heal.
import * as THREE from 'three';
import { createNav } from './nav.js';

export const PATROL = 0, ENGAGE = 1, COVER = 2, DOWN = 3;
const THINK = 0.11, SIGHT = 42, REACTION = 0.55, MEMORY = 1.4, GRACE = 2;
const RUN = 4.2, STRAFE = 3.1, BURST = 4;
const LANES = [0, 1, 0, -1];   // mid, right flank, mid, left flank

const between = (a, b) => a + Math.random() * (b - a);

export function createBrain(world, health) {
  const nav = createNav(world);
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3();
  const seen = new THREE.Vector3();
  const path = new Int16Array(nav.nodes.length);
  let count = 0, step = 0, think = 0, lane = 0, stuck = 0;
  let lost = 0, grace = 0, strafeTime = 0, peekTime = 0, halt = 0, coverTime = 0, coverWait = 0;
  let lastHp = health.maxHp, heavy = 0;

  // What bots.js reads each frame.
  const out = { state: PATROL, sees: false, face: 0, speed: 0, crouch: false, shots: 0, wait: 0, strafe: 1 };

  function blocked(from, x, y, z) {
    dir.set(x, y, z).sub(from);
    const distance = dir.length();
    return world.raycast(from, dir.normalize(), distance, normal) < distance;
  }

  function goTo(pos, node) {
    count = nav.route(pos.x, pos.z, node, path);
    step = 0;
    stuck = 0;
  }

  // Next lane in the rotation, pushing into the player's half.
  function patrol(pos, player) {
    const x = LANES[lane++ % LANES.length] * between(11, 15);
    const z = THREE.MathUtils.clamp(player.z + between(-9, 9), -16, 16);
    let best = 0, bestLength = Infinity;
    for (let i = 0; i < nav.nodes.length; i++) {
      const length = Math.hypot(nav.nodes[i].x - x, nav.nodes[i].z - z);
      if (length < bestLength) { best = i; bestLength = length; }
    }
    goTo(pos, best);
  }

  // The closest node the player cannot see, favouring ones further from them.
  function takeCover(pos, player) {
    eye.set(player.x, player.y + 1.55, player.z);
    let best = -1, bestScore = Infinity;
    for (let i = 0; i < nav.nodes.length; i++) {
      const node = nav.nodes[i], near = Math.hypot(node.x - pos.x, node.z - pos.z);
      if (near > 14 || !blocked(eye, node.x, 1.1, node.z)) continue;
      const score = near - Math.min(Math.hypot(node.x - player.x, node.z - player.z), 14) * 0.35;
      if (score < bestScore) { best = i; bestScore = score; }
    }
    if (best < 0) return;
    out.state = COVER;
    out.shots = 0;
    coverTime = 0;
    goTo(pos, best);
  }

  function engage(wait) {
    out.state = ENGAGE;
    out.wait = wait;
    out.shots = 0;
    lost = 0;
  }

  // Line of sight and state changes, about 9 times a second.
  function decide(pos, player, chest) {
    eye.set(pos.x, pos.y + (out.crouch ? 1.25 : 1.65), pos.z);
    const distance = Math.hypot(player.x - pos.x, player.z - pos.z);
    out.sees = distance < SIGHT && (!blocked(eye, player.x, chest, player.z) || !blocked(eye, player.x, chest + 0.5, player.z));
    if (out.sees) { seen.copy(player); lost = 0; }

    heavy = Math.max(0, heavy - 45 * THINK);
    heavy += Math.max(0, lastHp - health.hp);
    lastHp = health.hp;
    coverWait -= THINK;
    if (out.state !== COVER && coverWait <= 0 && (heavy >= 60 || (health.hp < 40 && health.timeSinceDamage < 1.5))) {
      heavy = 0;
      takeCover(pos, player);
    } else if (out.state === PATROL) {
      if (grace <= 0 && (out.sees || health.timeSinceDamage < 0.3)) {
        seen.copy(player);
        engage(out.sees ? REACTION : 0.8);
      }
    } else if (out.state === ENGAGE) {
      if (!out.sees && (lost += THINK) > MEMORY) {
        out.state = PATROL;   // hunt the last place the player was seen
        out.shots = 0;
        goTo(pos, nav.nearest(seen.x, seen.z));
      }
    } else if (coverTime > 0.5) {
      const rushed = out.sees && distance < 9 && step >= count;
      if (health.hp >= 75 || coverTime > 9 || rushed) {
        coverWait = 4;
        engage(0.35);
        lost = MEMORY - 0.6;   // re-peek, or move on if there is nothing to see
      }
    }
  }

  // Walks the current path; returns false once it is finished.
  function follow(pos, dt, speed) {
    if (step >= count) return false;
    const node = nav.nodes[path[step]];
    const dx = node.x - pos.x, dz = node.z - pos.z, length = Math.hypot(dx, dz);
    if (length < 0.25) { step++; stuck = 0; return true; }
    const move = Math.min(length, speed * dt);
    pos.x += dx / length * move;
    pos.z += dz / length * move;
    out.speed = speed;
    out.face = Math.atan2(dx, dz);
    if ((stuck += dt) > 4) count = 0;
    return true;
  }

  // AD-strafing with sudden stops to shoot straight, and the odd crouch peek.
  function fight(pos, dt, player) {
    const px = player.x - pos.x, pz = player.z - pos.z, length = Math.hypot(px, pz) || 1;
    out.face = Math.atan2(px, pz);
    if ((strafeTime -= dt) <= 0) {
      strafeTime = between(0.25, 0.75);
      out.strafe = -out.strafe;
      if (Math.random() < 0.4) halt = between(0.15, 0.35);
    }
    if ((peekTime -= dt) <= 0) {
      out.crouch = !out.crouch && Math.random() < 0.45;
      peekTime = out.crouch ? between(0.35, 0.8) : between(0.7, 1.8);
    }
    out.wait -= dt;
    if (out.wait <= 0 && out.sees && out.shots === 0) {
      out.shots = BURST;
      halt = Math.max(halt, 0.22);   // counter-strafe into the burst
    }
    if ((halt -= dt) > 0) return;
    const speed = out.crouch ? STRAFE * 0.45 : STRAFE;
    const close = length > 17 ? 0.7 : length < 5 ? -0.7 : 0;
    const x = pos.x + (-pz * out.strafe + px * close) / length * speed * dt;
    const z = pos.z + (px * out.strafe + pz * close) / length * speed * dt;
    pos.x = x;
    pos.z = z;
    world.collide(pos);
    if (Math.hypot(pos.x - x, pos.z - z) > speed * dt * 0.5) {   // ran into cover: go the other way
      out.strafe = -out.strafe;
      strafeTime = between(0.3, 0.7);
    }
    out.speed = speed;
  }

  function update(dt, pos, player, chest) {
    grace -= dt;
    out.speed = 0;
    if ((think -= dt) <= 0) {
      think += THINK;
      decide(pos, player, chest);
    }
    if (out.state === ENGAGE) fight(pos, dt, player);
    else if (out.state === COVER) {
      coverTime += dt;
      out.crouch = !follow(pos, dt, RUN);
      if (out.crouch) out.face = Math.atan2(player.x - pos.x, player.z - pos.z);
    } else {
      out.crouch = false;
      if (grace <= 0 && !follow(pos, dt, RUN)) patrol(pos, player);
    }
    pos.y = world.collide(pos);
  }

  function reset() {
    Object.assign(out, { state: PATROL, sees: false, face: 0, speed: 0, crouch: false, shots: 0, wait: 0 });
    count = step = 0;
    lane = (Math.random() * LANES.length) | 0;
    grace = GRACE;
    think = lost = strafeTime = peekTime = halt = coverTime = coverWait = heavy = 0;
    lastHp = health.maxHp;
  }

  return { out, update, reset, burstPause: () => between(0.55, 1.1) };
}
