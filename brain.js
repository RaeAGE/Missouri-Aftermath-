// The duel bot's decisions and movement: patrol, gunfight, peek, fall back to heal and push.
import * as THREE from 'three';
import { createNav } from './nav.js';
import { createCover } from './cover.js';

export const PATROL = 0, ENGAGE = 1, COVER = 2, DOWN = 3, PUSH = 4;
const THINK = 0.1, SIGHT = 45, REACTION = 0.18, MEMORY = 1.2, GRACE = 1;
// Matched to the player: walk and strafe 5.5, sprint 9.
const RUN = 8, SPRINT = 9, STRAFE = 5.5, SLIDE = 13, ACCEL = 14;
const LANES = [0, 1, 0, -1];   // mid, right flank, mid, left flank

const between = (a, b) => a + Math.random() * (b - a);

export function createBrain(world, health) {
  const nav = createNav(world), cover = createCover(world);
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3();
  const seen = new THREE.Vector3();
  const path = new Int16Array(nav.nodes.length);
  const hide = { x: 0, z: 0 }, peek = { x: 0, z: 0 }, goal = { x: 0, z: 0 };
  let count = 0, step = 0, lane = 0, think = 0, grace = 0;
  let lost = 0, strafeTime = 0, halt = 0, dipTime = 0, coverTime = 0, coverWait = 0, moveWait = 0;
  let peeking = 0, peekStep = 0, peekOut = false, quiet = 0, pushWait = 0, lastHp = health.maxHp;
  let stuckTime = 0, stuckX = 0, stuckZ = 0, turn = 1, flankLeg = 0;
  let vx = 0, vz = 0, moved = false, scraped = false, slideTime = 0, opening = true;

  // What bots.js reads each frame.
  const out = { state: PATROL, sees: false, face: 0, speed: 0, crouch: false, shots: 0, wait: 0, strafe: 1 };

  function sight(from, x, y, z) {
    dir.set(x, y, z).sub(from);
    const distance = dir.length();
    return world.raycast(from, dir.normalize(), distance, normal) >= distance;
  }

  // Route to a point: along the nodes, then straight to the spot itself.
  function goTo(pos, x, z) {
    goal.x = x;
    goal.z = z;
    count = nav.walkable(pos.x, pos.z, x, z) ? 0 : nav.route(pos.x, pos.z, nav.nearest(x, z), path);
    step = 0;
    stuckTime = 0;
  }

  // Accelerates towards a point. Running into cover slides along its face instead.
  function move(pos, x, z, dt, speed) {
    const dx = x - pos.x, dz = z - pos.z, length = Math.hypot(dx, dz);
    if (length < 0.2) return false;
    const ux = dx / length, uz = dz / length, top = Math.min(speed, length * 9 + 1);
    const k = 1 - Math.exp(-ACCEL * dt), fromX = pos.x, fromZ = pos.z;
    vx += (ux * top - vx) * k;
    vz += (uz * top - vz) * k;
    const stride = Math.hypot(vx, vz) * dt;
    const wantX = pos.x + vx * dt, wantZ = pos.z + vz * dt;
    moved = true;
    pos.x = wantX;
    pos.z = wantZ;
    world.collide(pos);
    const nx = pos.x - wantX, nz = pos.z - wantZ, push = Math.hypot(nx, nz);
    scraped = push > stride * 0.3;
    if (scraped) {
      const along = -nz * ux + nx * uz;
      const way = Math.abs(along) > push * 0.15 ? Math.sign(along) : turn;
      pos.x += -nz / push * way * stride;
      pos.z += nx / push * way * stride;
      world.collide(pos);
    }
    if (dt > 0) {
      vx = (pos.x - fromX) / dt;
      vz = (pos.z - fromZ) / dt;
      const over = Math.hypot(vx, vz) / speed;   // being pushed off cover adds no speed
      if (over > 1) { vx /= over; vz /= over; }
    }
    out.speed = Math.hypot(vx, vz);
    return true;
  }

  // Walks the current route; returns false once the goal is reached.
  function follow(pos, dt, speed) {
    let x = goal.x, z = goal.z;
    if (step < count) {
      const node = nav.nodes[path[step]];
      if (Math.hypot(node.x - pos.x, node.z - pos.z) < 0.6) step++;
      else { x = node.x; z = node.z; }
    }
    if (!move(pos, x, z, dt, speed)) return step < count;
    out.face = Math.atan2(x - pos.x, z - pos.z);
    if ((stuckTime += dt) > 0.7) {   // barely moved: switch sides and plan again
      if (Math.hypot(pos.x - stuckX, pos.z - stuckZ) < 0.5) { turn = -turn; goTo(pos, goal.x, goal.z); }
      stuckX = pos.x;
      stuckZ = pos.z;
      stuckTime = 0;
    }
    return true;
  }

  function patrol(pos, player) {
    const x = LANES[lane++ % LANES.length] * between(11, 14);
    goTo(pos, x, THREE.MathUtils.clamp(player.z + between(-9, 9), -16, 16));
  }

  function engage(wait) {
    out.state = ENGAGE;
    out.wait = wait;
    out.shots = 0;
    opening = false;
    lost = peeking = quiet = slideTime = 0;
  }

  function takeCover(pos, player, avoidX, avoidZ) {
    if (!cover.find(pos, player, 18, avoidX, avoidZ)) return false;
    out.state = COVER;
    out.shots = 0;
    coverTime = 0;
    moveWait = 1.2;
    hide.x = cover.out.x;
    hide.z = cover.out.z;
    goTo(pos, hide.x, hide.z);
    return true;
  }

  // A committed flank: out through a side lane first, then in on the player.
  function push(pos) {
    out.state = PUSH;
    out.shots = 0;
    flankLeg = 1;
    pushWait = 8;
    const side = Math.abs(pos.x) > 4 ? Math.sign(pos.x) : Math.random() < 0.5 ? -1 : 1;
    goTo(pos, side * 12.5, THREE.MathUtils.clamp(seen.z, -14, 14));
  }

  // Line of sight and state changes, ten times a second.
  function decide(pos, player, chest, ammo, foe) {
    eye.set(pos.x, pos.y + (out.crouch ? 1.2 : 1.65), pos.z);
    const distance = Math.hypot(player.x - pos.x, player.z - pos.z);
    out.sees = distance < SIGHT && (sight(eye, player.x, chest, player.z) || sight(eye, player.x, chest + 0.5, player.z));
    if (out.sees && lost > 0.4) out.wait = Math.max(out.wait, REACTION);   // fresh sight takes a moment
    if (out.sees) { seen.copy(player); lost = 0; }
    else lost += THINK;

    const hit = health.hp < lastHp;
    lastHp = health.hp;
    quiet = hit ? 0 : quiet + THINK;
    coverWait -= THINK;
    moveWait -= THINK;
    pushWait -= THINK;
    const weak = foe.hp < 40;
    const healing = !out.sees && lost > 0.8 && foe.hp < 75;
    const dry = ammo.reloading || ammo.mag <= ammo.size * 0.25;

    if (out.state !== COVER && !(weak && health.hp > 35) &&
      ((hit && (coverWait <= 0 || health.hp < 55)) || (health.hp < 55 && health.timeSinceDamage < 3) || (dry && out.state !== PATROL)) &&
      takeCover(pos, player)) return;

    if (out.state === PATROL) {
      // Round start: sprint to cover before looking for a fight.
      if (opening && grace <= 0 && !out.sees) {
        opening = false;
        if (takeCover(pos, player)) return;
      }
      if (grace <= 0 && (out.sees || health.timeSinceDamage < 0.3)) {
        seen.copy(player);
        engage(out.sees ? REACTION : 0.5);
      }
    } else if (out.state === ENGAGE) {
      if (pushWait <= 0 && health.hp > 55 && (healing || (weak && !out.sees) || (quiet > 5 && distance > 9))) push(pos);
      else if (lost > MEMORY) {
        push(pos);   // hunt them down a side lane, never straight at them
      } else if (peeking <= 0 && distance > 7 && Math.random() < 0.05 && cover.find(pos, player, 4.5)) {
        hide.x = cover.out.x;
        hide.z = cover.out.z;
        peek.x = cover.out.peekX;
        peek.z = cover.out.peekZ;
        peeking = between(3, 5);
        peekOut = true;
        peekStep = 0.8;
      }
    } else if (out.state === PUSH) {
      if (out.sees && (distance < 16 || !flankLeg)) engage(REACTION);
    } else if (coverTime > 0.6) {
      const arrived = step >= count && Math.hypot(hide.x - pos.x, hide.z - pos.z) < 0.6;
      if (out.sees && (distance < 8 || (opening && distance < 24))) { coverWait = 3; engage(REACTION); }
      else if (out.sees && arrived && moveWait <= 0) takeCover(pos, player, hide.x, hide.z);   // flanked
      else if (!ammo.reloading && (arrived || coverTime > 4) && (health.hp >= 76 || weak || coverTime > 14)) {
        coverWait = 3;
        if (weak || (pushWait <= 0 && Math.random() < 0.5)) push(pos);
        else {
          engage(0.2);
          lost = MEMORY - 0.8;   // re-peek, or move on if there is nothing to see
        }
      }
    }
  }

  // Unpredictable strafing with crouch dips, or jiggle-peeking a corner.
  function fight(pos, dt, player, foe) {
    const px = player.x - pos.x, pz = player.z - pos.z, length = Math.hypot(px, pz) || 1;
    out.face = Math.atan2(px, pz);
    out.wait -= dt;
    if (out.wait <= 0 && out.sees && out.shots === 0) {
      out.shots = 3 + ((Math.random() * 3) | 0);
      halt = Math.max(halt, 0.1);   // counter-strafe into the burst
    }
    if ((dipTime -= dt) <= 0) {
      out.crouch = !out.crouch && Math.random() < 0.4;
      dipTime = out.crouch ? between(0.18, 0.4) : between(0.5, 1.3);
    }
    if (peeking > 0) {
      peeking -= dt;
      if ((peekStep -= dt) <= 0) {
        peekOut = !peekOut;
        peekStep = peekOut ? between(0.4, 0.8) : between(0.2, 0.45);
        if (peekOut && Math.random() < 0.4) slideTime = 0.4;   // slide-peek
      }
      slideTime -= dt;
      if (slideTime > 0) out.crouch = true;
      if (!peekOut) lost = Math.min(lost, MEMORY * 0.5);   // hiding on purpose
      move(pos, peekOut ? peek.x : hide.x, peekOut ? peek.z : hide.z, dt, slideTime > 0 ? SLIDE : STRAFE);
      return;
    }
    if ((strafeTime -= dt) <= 0) {
      strafeTime = between(0.18, 0.55);
      out.strafe = Math.random() < 0.85 ? -out.strafe : out.strafe;
      if (Math.random() < 0.3) halt = between(0.1, 0.25);
    }
    if ((halt -= dt) > 0) return;   // planted: momentum is dropped at once
    const speed = out.crouch ? STRAFE * 0.55 : STRAFE;
    const close = length < 4.5 ? -0.7 : foe.hp < 40 && length > 6 ? 1.1 : length > 15 ? 0.6 : 0;
    const x = pos.x, z = pos.z;
    scraped = false;
    move(pos, x + (-pz * out.strafe + px * close) / length * 2, z + (px * out.strafe + pz * close) / length * 2, dt, speed);
    if (scraped) {   // hit cover: go the other way
      out.strafe = -out.strafe;
      strafeTime = between(0.3, 0.6);
    }
  }

  function update(dt, pos, player, chest, ammo, foe) {
    grace -= dt;
    out.speed = 0;
    moved = false;
    if ((think -= dt) <= 0) {
      think += THINK;
      decide(pos, player, chest, ammo, foe);
    }
    if (out.state === ENGAGE) fight(pos, dt, player, foe);
    else if (out.state === COVER) {
      coverTime += dt;
      // Hurt and nearly there: slide the last stretch.
      const sliding = health.hp < 76 && step >= count && Math.hypot(hide.x - pos.x, hide.z - pos.z) < 3.5;
      const running = follow(pos, dt, sliding ? SLIDE : SPRINT);
      out.crouch = sliding || !running;
      if (!running) out.face = Math.atan2(player.x - pos.x, player.z - pos.z);
    } else if (out.state === PUSH) {
      out.crouch = false;
      if (!follow(pos, dt, SPRINT)) {
        if (flankLeg) { flankLeg = 0; goTo(pos, seen.x, seen.z); }
        else out.state = PATROL;
      }
    } else {
      out.crouch = false;
      if (grace <= 0 && !follow(pos, dt, RUN)) patrol(pos, player);
    }
    if (!moved) vx = vz = 0;
    pos.y = world.collide(pos);
  }

  function reset() {
    Object.assign(out, { state: PATROL, sees: false, face: world.spawns.bot.z > 0 ? Math.PI : 0, speed: 0, crouch: false, shots: 0, wait: 0 });
    count = step = 0;
    goal.x = world.spawns.bot.x;
    goal.z = world.spawns.bot.z;
    lane = (Math.random() * LANES.length) | 0;
    grace = GRACE;
    think = lost = strafeTime = halt = dipTime = coverTime = coverWait = moveWait = peeking = quiet = stuckTime = 0;
    pushWait = 4;
    vx = vz = slideTime = 0;
    opening = true;
    lastHp = health.maxHp;
  }

  return { out, update, reset, burstPause: () => between(0.3, 0.65) };
}
