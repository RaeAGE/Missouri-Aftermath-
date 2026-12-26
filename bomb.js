// Bomb mode. A helicopter drops the bomb, either team grabs it and plants it at the other's base. Once planted
// it blows after FUSE seconds (held while someone works on it) unless it is defused, and a defused bomb stays where it is for anyone to grab. Three explosions win.
import * as THREE from 'three';
import { DROPS, SITES } from './arena.js';
import { createBackpack, SWING } from './backpack.js';
import { createExplosion } from './explosion.js';
import { createHelicopter } from './helicopter.js';
import { createSquad } from './squad.js';

export const PLANT = 3.5, DEFUSE = 8, FUSE = 30;
const REACH = 1.35, KILL = 10, HURT = 19, AFTER = 7;
const other = (team) => (team === 'blue' ? 'red' : 'blue');

// `on` is told: say(text, seconds), sound(name, position, volume), boom(position), win(team).
export function createBomb(scene, world, match, on) {
  const heli = createHelicopter(scene), pack = createBackpack(scene), fire = createExplosion(scene), squad = createSquad(world, match);
  const at = pack.bag.position, seenAt = new THREE.Vector3(), eye = new THREE.Vector3();
  const bomb = { phase: 'off', carrier: null, owner: null, worker: null, busy: false, progress: 0, left: 0, at, seenAt, pings: 0, site: null, ready: Promise.all([heli.ready, pack.ready]), start, stop, update, downed, canWork, heli, fire };
  let time = 0, grab = -1, orders = 0, ping = 0, blink = 0, lastDrop = -1, dust = 0, usedBy = null, defuser = null, rest = 0;
  const stoodAt = new THREE.Vector3();

  const soldier = (f) => (f.bot ? f.bot.soldier : match.player.soldier);
  const floorAt = (x, z, y) => world.collide(eye.set(x, y, z));

  function start() {
    stop();
    let pick;
    do pick = Math.random() * DROPS.length | 0; while (pick === lastDrop);
    lastDrop = pick;
    const [x, z] = DROPS[pick];
    heli.call(x, z);
    at.set(x, 0, z);
    bomb.phase = 'fly';
    time = 0;
    const { blue, red } = match.score;
    on.say(blue === 2 && red === 2 ? 'FINAL ROUND. NEXT BOMB WINS' : 'THE BOMB IS INBOUND', 4);
  }
  function stop() {
    if (bomb.carrier) pack.rise(soldier(bomb.carrier));
    if (bomb.worker) pack.rise(soldier(bomb.worker));
    Object.assign(bomb, { phase: 'off', carrier: null, owner: null, worker: null, busy: false, progress: 0, left: 0, site: null });
    grab = -1;
    defuser = null;
    rest = 0;
    heli.stop(); pack.hide(); fire.clear(); pack.show(null, false);
    world.burn('', false);
    for (const team of ['blue', 'red']) for (const f of match.everyone[team]) f.bot?.assign();
  }

  // Someone went down: a carrier drops the bag, a worker lets go.
  function downed(f) {
    if (f === bomb.worker) release();
    if (f !== bomb.carrier) return;
    pack.rise(soldier(f));
    bomb.carrier = null;
    grab = -1;
    bomb.phase = 'loose';
    pack.toss(floorAt(f.position.x, f.position.z, f.position.y));
    bomb.busy = false;
    on.say(f === match.you ? '' : `${f.name.toUpperCase()} DROPPED THE BOMB`, 2.5);
  }
  function release() {
    if (!bomb.worker) return;
    pack.rise(soldier(bomb.worker));
    if (bomb.phase === 'carried') pack.state.mode = 'worn';
    bomb.worker = null;
    bomb.busy = false;
    bomb.progress = 0;
  }

  function take(f) {
    bomb.phase = 'carried';
    bomb.carrier = f;
    grab = 0;
    bomb.owner = null;
    seenAt.copy(f.position);
    ping = 0;
    on.sound('grab', at, 0.8);
    on.say(f === match.you ? 'YOU HAVE THE BOMB. TAKE IT TO THEIR BASE' : `${f.name.toUpperCase()} HAS THE BOMB`, 3);
  }

  const inside = (f, site, r = site.r) => Math.hypot(f.position.x - site.x, f.position.z - site.z) < r && f.position.y < 0.6;
  // What this fighter could do right here: 'plant', 'defuse' or nothing.
  function canWork(f) {
    if (f.health.hp <= 0 || match.over) return '';
    if (bomb.phase === 'carried' && bomb.carrier === f && grab < 0 && inside(f, SITES[other(f.team)])) return 'plant';
    if (bomb.phase === 'planted' && bomb.owner !== f.team && (!bomb.worker || bomb.worker === f) && Math.hypot(f.position.x - at.x, f.position.z - at.z) < 1.9) return 'defuse';
    return '';
  }

  // One frame of planting or defusing by `f`.
  function work(f, job, dt) {
    if (bomb.worker !== f) { release(); bomb.worker = f; bomb.progress = 0; usedBy = job; time = 0; }
    bomb.busy = true;
    time += dt;
    const long = job === 'plant' ? PLANT : DEFUSE;
    bomb.progress = Math.min(1, time / long);
    if (job === 'plant') pack.plant(soldier(f), time, 0);
    else pack.work(soldier(f), time);
    if (bomb.progress < 1) return;
    const { team } = f;
    if (job === 'plant') {
      const face = pack.bag.rotation.y;
      release();
      pack.lie(at.x, 0, at.z, face);
      Object.assign(bomb, { phase: 'planted', owner: team, carrier: null, left: FUSE, site: other(team) });
      blink = 0;
      on.sound('armed', at, 1);
      on.say(team === match.you.team ? 'BOMB PLANTED. DEFEND IT' : 'THEY PLANTED THE BOMB. DEFUSE IT', 3.5);
    } else {
      // It stays exactly where it was planted until someone picks it up; whoever defused it has to move first.
      release();
      pack.show(null, false);
      pack.lie(at.x, at.y, at.z, pack.bag.rotation.y);
      Object.assign(bomb, { phase: 'loose', owner: null, site: null, left: 0 });
      defuser = f;
      stoodAt.copy(f.position);
      rest = 1;
      on.sound('defused', at, 1);
      on.say(f === match.you ? 'DEFUSED. PICK IT UP AND TAKE IT TO THEIR BASE' : `${f.name.toUpperCase()} DEFUSED THE BOMB. GRAB IT`, 3.5);
    }
  }

  function explode() {
    const { owner } = bomb, x = at.x, z = at.z;
    release();
    pack.hide();
    fire.blast(x, 0.1, z);
    world.burn(bomb.site, true);
    bomb.phase = 'over';
    time = 0;
    on.boom(at);
    for (const team of ['blue', 'red']) for (const f of match.everyone[team]) {
      const d = Math.hypot(f.position.x - x, f.position.z - z);
      if (f.health.hp > 0 && d < HURT) match.hurt(f, d < KILL ? 999 : 90 * (1 - (d - KILL) / (HURT - KILL)), owner);
      f.bot?.assign();
    }
    match.score[owner]++;
    on.win(owner);
  }

  // `using`: the player is holding the plant / defuse button. Returns true while that keeps them still.
  function update(dt, using, camera) {
    const { you } = match;
    fire.update(dt, camera.position);
    if (heli.update(dt)) { bomb.phase = 'fall'; pack.release(heli.door(), 0); on.sound('chute', at, 0.8); }
    if (bomb.phase === 'fly' && heli.flying()) at.copy(heli.drop);   // shown on the ground until it is out of the door
    if (heli.hovering() && (dust -= dt) <= 0) {   // rotor wash
      dust = 0.07;
      const a = Math.random() * 6.28;
      fire.puff(heli.drop.x + Math.cos(a) * 3, 0.3, heli.drop.z + Math.sin(a) * 3, { vx: Math.cos(a) * 9, vz: Math.sin(a) * 9, size: 1.6, grow: 2.6, life: 1.6, dense: 0.17, shade: 1.2, drag: 1.4 });
    }
    if (pack.update(dt) === 'land') { bomb.phase = 'loose'; on.sound('grab', at, 0.9); on.say('THE BOMB IS DOWN. GET IT', 3); }
    pack.detail(at.distanceTo(camera.position));
    if (bomb.phase === 'over') { time += dt; if (time > AFTER && !match.over) match.round(); return false; }
    if (bomb.phase === 'off') return false;

    if ((orders -= dt) <= 0) { orders = 0.35; squad.direct(bomb); }

    if (defuser && defuser.position.distanceToSquared(stoodAt) > 0.04) defuser = null;
    rest -= dt;
    if (bomb.phase === 'loose' && pack.state.mode === 'still' && rest <= 0) {
      let best = null, nearest = REACH;
      for (const team of ['blue', 'red']) for (const f of match.everyone[team]) {
        const d = Math.hypot(f.position.x - at.x, f.position.z - at.z);
        if (f !== defuser && f.health.hp > 0 && d < nearest && Math.abs(f.position.y - at.y) < 1.4) { nearest = d; best = f; }
      }
      if (best) take(best);
    }

    let still = false;
    const { carrier } = bomb;
    if (bomb.phase === 'carried') {
      if (grab >= 0) {   // picking it up: feet planted until it is off the ground
        grab += dt;
        still = carrier === you && grab < 0.55;
        bomb.busy = grab < 0.55;
        if (pack.swing(soldier(carrier), grab)) { grab = -1; pack.wear(true); }
      } else if (!bomb.worker) pack.ride(soldier(carrier));
      if ((ping -= dt) <= 0) { ping = 2.5; bomb.pings++; seenAt.copy(carrier.position); }
    }
    // Hands on the bomb: the player by button, bots whenever they are in place.
    const mine = using && !still ? canWork(you) : '';
    let worked = false;
    if (mine) { work(you, mine, dt); worked = still = true; }
    else for (const team of ['blue', 'red']) for (const f of match.everyone[team]) {
      if (worked || !f.bot || (bomb.worker && bomb.worker !== f && bomb.worker.bot)) continue;
      const job = canWork(f);
      if (!job || (job === 'plant' ? !inside(f, SITES[other(f.team)], 3.4) : f.away > 1.9)) continue;
      work(f, job, dt);
      if (bomb.worker === f) f.bot.assign(at.x, at.z, 0, true, true, 1.5);
      worked = true;
    }
    if (!worked && bomb.worker) release();

    if (bomb.phase === 'planted') {
      if (!bomb.worker) bomb.left -= dt;   // the fuse holds while someone is defusing
      const gap = 0.12 + 0.88 * Math.max(0, bomb.left / FUSE);
      if ((blink -= dt) <= 0) { blink = gap; on.sound('beep', at, 0.8); }
      pack.show(bomb.left, blink > gap - 0.1);
      if (bomb.left <= 0) explode();
    }
    return still;
  }
  return bomb;
}
