// A bot's decisions and movement: patrol, gunfight, peek, fall back to heal and push.
import * as THREE from 'three';
import { DECK, HALF_Z, LANES } from './arena.js';
import { createLegs } from './legs.js';

export const PATROL = 0, ENGAGE = 1, COVER = 2, DOWN = 3, PUSH = 4;
const THINK = 0.1, SIGHT = 80, REACTION = 0.22, MEMORY = 1.2, GRACE = 0.4;
// Matched to the player: walk and strafe 5.5, sprint 9.
const RUN = 8, SPRINT = 9, STRAFE = 5.5, SLIDE = 13;

const between = (a, b) => a + Math.random() * (b - a);

// `nav` and `cover` are shared by every bot; `side` is 1 for blue and -1 for red.
export function createBrain(world, health, nav, cover, side) {
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3();
  const seen = new THREE.Vector3();
  const hide = { x: 0, z: 0 }, peek = { x: 0, z: 0 };
  let lane = 0, think = 0, grace = 0;
  let lost = 0, strafeTime = 0, halt = 0, dipTime = 0, coverTime = 0, coverWait = 0, moveWait = 0;
  let peeking = 0, peekStep = 0, peekOut = false, quiet = 0, pushWait = 0, lastHp = health.maxHp;
  let blind = 0, flee = 0, fleeX = 0, fleeZ = 0;   // dazzled; running from a grenade
  let flankLeg = 0, slideTime = 0, opening = true;
  // What the team wants of this bot (see squad.js). urgent: do not stop to fight. hold: stay still, hands busy.
  const task = { on: false, x: 0, z: 0, y: 0, urgent: false, hold: false, near: 1 };

  // What bots.js reads each frame.
  const out = { state: PATROL, sees: false, face: 0, speed: 0, crouch: false, shots: 0, wait: 0, strafe: 1 };
  const legs = createLegs(world, nav, out), { goTo, move, follow } = legs;

  function sight(from, x, y, z) {
    dir.set(x, y, z).sub(from);
    const distance = dir.length();
    return world.raycast(from, dir.normalize(), distance, normal) >= distance && !world.veil(from.x, from.y, from.z, x, y, z);
  }

  // Heads for a path node near this part of a lane. The middle lane sometimes means the deck above it.
  function advance(pos, z) {
    const high = lane === 1 && Math.abs(z) < 12 && Math.random() < 0.65;
    let best = 0, score = Infinity;
    for (let i = 0; i < nav.nodes.length; i++) {
      const node = nav.nodes[i];
      if ((node.y > 0) !== high) continue;
      const s = Math.abs(node.x - LANES[lane]) * 1.6 + Math.abs(node.z - z) + Math.random() * 6;
      if (s < score) { score = s; best = i; }
    }
    goTo(pos, nav.nodes[best].x, nav.nodes[best].z, nav.nodes[best].y);
  }

  // Up the lane to its choke point first, then on towards the enemy, now and then by another lane.
  function patrol(pos, player) {
    if (task.on) {
      if (Math.hypot(task.x - pos.x, task.z - pos.z) > task.near + 0.4 || Math.abs(task.y - pos.y) > 1.5) goTo(pos, task.x, task.z, task.y);
      else {   // there: keep watch, mostly towards the enemy
        out.crouch = quiet > 3;
        if ((dipTime -= THINK) <= 0) { dipTime = between(0.8, 2.2); out.face = Math.atan2(player.x - pos.x, player.z - pos.z) + between(-1.1, 1.1); }
      }
      return;
    }
    if (opening) { opening = false; advance(pos, side * between(5, 11)); return; }
    if (Math.random() < 0.35) lane = (Math.random() * LANES.length) | 0;
    advance(pos, THREE.MathUtils.clamp(player.z + between(-9, 9), -HALF_Z + 18, HALF_Z - 18));
  }

  function engage(wait) {
    out.state = ENGAGE;
    out.wait = wait;
    out.shots = 0;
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
    if (Math.random() < 0.35) lane = [Math.random() < 0.5 ? 1 : 3, Math.random() < 0.6 ? 0 : 2, 1, 0][lane];   // to a neighbour
    advance(pos, THREE.MathUtils.clamp(seen.z + between(-6, 6), -HALF_Z + 14, HALF_Z - 14));
  }

  function dazzle(seconds) { blind = Math.max(blind, seconds); }
  function dodge(x, z) {
    const dx = at.x - x, dz = at.z - z, long = Math.hypot(dx, dz) || 1;
    if (task.hold || blind > 0) return;
    fleeX = dx / long; fleeZ = dz / long; flee = 1.1;
  }

  // Line of sight and state changes, ten times a second.
  function decide(pos, player, chest, ammo, foe) {
    eye.set(pos.x, pos.y + (out.crouch ? 1.2 : 1.65), pos.z);
    const distance = Math.hypot(player.x - pos.x, player.z - pos.z);
    out.sees = foe.hp > 0 && distance < SIGHT && (sight(eye, player.x, chest, player.z) || sight(eye, player.x, chest + 0.5, player.z));
    if (out.sees && lost > 0.4) out.wait = Math.max(out.wait, REACTION);   // fresh sight takes a moment
    if (out.sees) { seen.copy(player); lost = 0; }
    else lost += THINK;

    const hit = health.hp < lastHp;
    lastHp = health.hp;
    quiet = hit ? 0 : quiet + THINK;
    coverWait -= THINK;
    moveWait -= THINK;
    pushWait -= THINK;
    const weak = foe.hp > 0 && foe.hp < 40;
    const healing = !out.sees && lost > 0.8 && foe.hp < 75;
    if (task.hold) { out.state = PATROL; return; }
    if (task.urgent) {   // fights only what is close or already hitting it, then gets back to the job
      const threat = (out.sees && distance < 15) || (health.timeSinceDamage < 0.5 && out.sees);
      if (out.state === ENGAGE ? lost > 0.4 : out.state !== PATROL) { out.state = PATROL; goTo(pos, task.x, task.z, task.y); }
      else if (out.state === PATROL && grace <= 0 && threat) { seen.copy(player); engage(REACTION); }
      return;
    }
    const dry = ammo.reloading || ammo.mag <= ammo.size * 0.25;

    if (out.state !== COVER && !(weak && health.hp > 35) &&
      ((hit && (coverWait <= 0 || health.hp < 55)) || (health.hp < 55 && health.timeSinceDamage < 3) || (dry && out.state !== PATROL)) &&
      takeCover(pos, player)) return;

    if (out.state === PATROL) {
      if (grace <= 0 && (out.sees || health.timeSinceDamage < 0.3)) {
        seen.copy(player);
        engage(out.sees ? REACTION : 0.5);
      }
    } else if (out.state === ENGAGE) {
      if (pushWait <= 0 && health.hp > 55 && (healing || (weak && !out.sees) || (quiet > 5 && distance > 9))) push(pos);
      else if (lost > MEMORY) {
        if (task.on && Math.random() < 0.6) { out.state = PATROL; goTo(pos, task.x, task.z, task.y); }
        else push(pos);   // hunt them down a side lane, never straight at them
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
      const arrived = legs.lastLeg() && Math.hypot(hide.x - pos.x, hide.z - pos.z) < 0.6;
      if (out.sees && distance < 8) { coverWait = 3; engage(REACTION); }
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
    legs.scraped = false;
    move(pos, x + (-pz * out.strafe + px * close) / length * 2, z + (px * out.strafe + pz * close) / length * 2, dt, speed);
    if (legs.scraped) {   // hit cover: go the other way
      out.strafe = -out.strafe;
      strafeTime = between(0.3, 0.6);
    }
  }

  const at = new THREE.Vector3();   // where the bot was last
  function update(dt, pos, player, chest, ammo, foe) {
    at.copy(pos);
    grace -= dt;
    out.speed = 0;
    legs.moved = false;
    if ((think -= dt) <= 0) {
      think += THINK;
      decide(pos, player, chest, ammo, foe);
    }
    blind -= dt;
    if (blind > 0 && !task.hold) {   // cannot see: ducks and waits it out
      out.sees = false; out.shots = 0; out.crouch = blind < 2.2; lost += dt;
      legs.settle(pos, dt);
      return;
    }
    if ((flee -= dt) > 0) {
      out.crouch = false; out.shots = 0;
      move(pos, pos.x + fleeX * 3, pos.z + fleeZ * 3, dt, SPRINT);
      out.face = Math.atan2(fleeX, fleeZ);
      legs.settle(pos, dt);
      if (flee < dt) goTo(pos, legs.goal.x, legs.goal.z, legs.goal.y);
      return;
    }
    if (out.state === ENGAGE) fight(pos, dt, player, foe);
    else if (out.state === COVER) {
      coverTime += dt;
      // Hurt and nearly there: slide the last stretch.
      const sliding = health.hp < 76 && legs.lastLeg() && Math.hypot(hide.x - pos.x, hide.z - pos.z) < 3.5;
      const running = follow(pos, dt, sliding ? SLIDE : SPRINT);
      out.crouch = sliding || !running;
      if (!running) out.face = Math.atan2(player.x - pos.x, player.z - pos.z);
    } else if (out.state === PUSH) {
      out.crouch = false;
      if (!follow(pos, dt, SPRINT)) {
        if (flankLeg) { flankLeg = 0; goTo(pos, seen.x, seen.z, seen.y > DECK.top / 2 ? DECK.top : 0); }
        else out.state = PATROL;
      }
    } else if (task.hold) out.crouch = true;
    else {
      if (grace <= 0 && !follow(pos, dt, task.urgent ? SPRINT : RUN)) patrol(pos, player);
      if (legs.moved) out.crouch = false;
    }
    legs.settle(pos, dt);
  }

  // Back at a spawn point, bound for one of the lanes.
  function reset(x, z, startLane) {
    at.set(x, 0, z);
    Object.assign(out, { state: PATROL, sees: false, face: side > 0 ? Math.PI : 0, speed: 0, crouch: false, shots: 0, wait: 0 });
    legs.reset(x, z);
    task.on = task.urgent = task.hold = false;
    lane = startLane;
    grace = GRACE;
    think = lost = strafeTime = halt = dipTime = coverTime = coverWait = moveWait = peeking = quiet = 0;
    pushWait = 4;
    blind = flee = 0;
    slideTime = 0;
    opening = true;
    lastHp = health.maxHp;
  }

  // Sets the job, or clears it with no arguments. Bots already on their way only turn if it has moved.
  function assign(x, z, y = 0, urgent = false, hold = false, near = 1) {
    const had = task.on;
    task.on = x !== undefined;
    task.urgent = task.on && urgent;
    task.hold = task.on && hold;
    if (!task.on) return;
    Object.assign(task, { x, z, y, near });
    opening = false;
    if (out.state === PATROL && !hold && (!had || Math.hypot(legs.goal.x - x, legs.goal.z - z) > 1.6 || Math.abs(legs.goal.y - y) > 1)) goTo(at, x, z, y);
  }

  // A new enemy to look at.
  function retarget() {
    Object.assign(out, { sees: false, shots: 0, wait: Math.max(out.wait, REACTION) });
  }

  return {
    out, update, reset, retarget, assign, dazzle, dodge, blinded: () => blind,
    // Free to throw something, and on the trail of someone out of sight.
    free: () => !task.hold && !task.urgent && blind <= 0 && flee <= 0, hunting: () => !out.sees && lost > 0.5 && lost < 7 && out.state !== DOWN && out.state !== PATROL,
    burstPause: () => between(0.3, 0.65),
  };
}
