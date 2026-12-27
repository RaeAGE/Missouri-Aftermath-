// Frag, smoke and flash: what everyone carries (one frag, and two flashes or two smokes), throwing them, what they do when they go off, and when bots use theirs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SITES } from './arena.js';
import { createBurst } from './burst.js';
import { GRAVITY, SPEED, createArc, fly, launch, struckAt } from './flight.js';
import { surfaceOf } from './hits.js';
import { loading, lit, texture } from './materials.js';
import { movers } from './shadows.js';
import { createSmokescreen } from './smokescreen.js';

export const NADES = [
  { id: 'frag', name: 'FRAG', carry: 1, fuse: 3, color: 0xff8a5c, reach: 6 },
  { id: 'smoke', name: 'SMOKE', carry: 2, fuse: 1.9, color: 0xe6e6e0, reach: 4.6 },
  { id: 'flash', name: 'FLASHBANG', carry: 2, fuse: 1.7, color: 0xbfe0ff, reach: 5 },
];
// Frag: certain death inside KILL metres, nothing past HURT. Flash: how far it reaches.
const KILL = 3, HURT = 9.5, MOST = 140, DAZZLE = 26, POOL = 12;
const other = (team) => (team === 'blue' ? 'red' : 'blue');

// `on` is told: sound(name, position, volume), boom(kind, position), blind(seconds), dealt(position, amount, killed).
export function createGrenades(scene, world, match, player, fire, on) {
  const smoke = createSmokescreen(scene, world, world.toSun), burst = createBurst(scene, fire), arc = createArc(scene, world);
  world.veil = smoke.veil;
  const skin = lit(new THREE.MeshStandardMaterial({ map: texture('paint_o'), normalMap: texture('paint_n'), vertexColors: true, roughness: 0.55, metalness: 0.25 }));
  skin.map = null;
  const item = () => { const make = () => { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), skin); mesh.visible = false; mesh.castShadow = true; scene.add(mesh); movers.push(mesh); return mesh; }; return { body: make(), lever: make(), state: '', kind: 0, by: null, toss: null, p: new THREE.Vector3(), v: new THREE.Vector3(), off: new THREE.Vector3(), lp: new THREE.Vector3(), lv: new THREE.Vector3(), age: 0, bounced: 0, rolling: 0, last: 0, warned: false }; };
  const items = Array.from({ length: POOL }, item), shapes = {};
  const ready = new GLTFLoader(loading).loadAsync('./assets/grenades/grenades.glb').then(({ scene: kit }) => { kit.traverse((o) => { if (o.isMesh) shapes[o.name] = o.geometry; }); });
  // What each fighter has left: { frag, extra, kind }, `kind` being the smoke or flash they chose.
  const kits = new Map(), kit = (f) => kits.get(f) ?? refill(f);
  const grenades = { gear: 2, mine: null, items, ready, input, update, refill, clear, choose, danger: null, short: () => kit(match.you).frag < NADES[0].carry || kit(match.you).extra < NADES[grenades.gear].carry };
  const from = new THREE.Vector3(), speed = new THREE.Vector3(), point = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3(), eye = new THREE.Vector3(), turn = new THREE.Quaternion(), axis = new THREE.Vector3(0.8, 0.25, 0.5).normalize();
  let think = 2, quiet = { blue: 6, red: 6 };

  // Everyone starts each life with a full set. Bots choose at random.
  function refill(f = match.you) {
    const k = kits.get(f) ?? {};
    kits.set(f, k);
    k.kind = f === match.you ? grenades.gear : Math.random() < 0.4 ? 1 : 2;
    k.frag = NADES[0].carry;
    k.extra = NADES[k.kind].carry;
    if (f === match.you) grenades.mine = k;
    return k;
  }
  // `gear` from the main screen: 'smoke' or 'flash'.
  function choose(gear) { grenades.gear = gear === 'smoke' ? 1 : 2; refill(); }
  function clear() { for (const t of items) drop(t); smoke.clear(); burst.clear(); arc.hide(); quiet = { blue: 7, red: 7 }; }
  function drop(t) { t.state = ''; t.body.visible = t.lever.visible = false; }

  // Into someone's hand, and tied to their throw until it leaves.
  function hold(f, toss, kind) {
    if (!toss.start()) return false;
    const t = items.find((q) => !q.state) ?? items[0], { id } = NADES[kind];
    Object.assign(t, { state: 'hand', kind, by: f, toss, age: 0, bounced: 0, rolling: 0, last: 0, warned: false });
    if (shapes[id]) { t.body.geometry = shapes[id]; t.lever.geometry = shapes[`${id}_lever`]; }
    t.body.visible = t.lever.visible = false;
    return true;
  }

  // The player's buttons, read before the player moves.
  function input(pad) {
    if ((!pad.nadePressed && !pad.tacPressed) || player.thrower.busy || player.ammo.reloading || player.health.hp <= 0) return;
    const k = kit(match.you), slot = pad.nadePressed ? 'frag' : 'extra';
    if (!k[slot]) { on.sound('click', null, 0.35); return; }
    player.thrower.key = pad.nadePressed ? 'nade' : 'tac';
    if (hold(match.you, player.thrower, slot === 'frag' ? 0 : k.kind)) k[slot]--;
  }

  // Where a throw starts: beside the head, or at it when a wall is in the way.
  function start(f, yaw, left, out) {
    const { x, y, z } = f.position, side = left ? -1 : 1;
    eye.set(x, y + 1.66 - (f.crouch || 0) * 0.4, z);
    dir.set(Math.cos(yaw) * 0.2 * side - Math.sin(yaw) * 0.32, 0.06, -Math.sin(yaw) * 0.2 * side - Math.cos(yaw) * 0.32);
    const long = dir.length();
    dir.divideScalar(long);
    return out.copy(eye).addScaledVector(dir, Math.max(0, Math.min(long, world.raycast(eye, dir, long + 0.1, normal) - 0.1)));
  }

  function release(t, at, v) {
    t.off.copy(t.body.position).sub(at);
    t.p.copy(at);
    t.v.copy(v);
    t.state = 'air';
    t.age = 0;
    t.lp.copy(t.body.position);
    t.lv.copy(v).multiplyScalar(0.22).add(point.set(Math.random() - 0.5, 2.4, Math.random() - 0.5));
    on.sound('toss', at, 0.7);
  }

  // How much of someone a point can see: feet, chest and head, a third each.
  function exposed(p, f) {
    let n = 0;
    for (const h of [0.35, 1.05, 1.6]) {
      dir.set(f.position.x - p.x, f.position.y + h * (1 - (f.crouch || 0) * 0.3) - p.y - 0.12, f.position.z - p.z);
      const long = dir.length();
      eye.set(p.x, p.y + 0.12, p.z);
      if (world.raycast(eye, dir.divideScalar(long || 1), long, normal) >= long - 0.05) n++;
    }
    return n / 3;
  }

  // What it sounds like depends on what it is and what it lands on. Never the same recording twice in a row.
  function knock(t, hit) {
    const made = surfaceOf(world.skinAt(t.p, struckAt)), can = t.kind > 0;
    const set = made === 'metal' ? 'nade_metal' : made === 'sand' || made === 'wood' ? 'nade_soft' : can ? 'can_hard' : 'nade_hard', many = set.endsWith('hard') ? 4 : 2;
    t.last = 1 + (t.last + Math.floor(Math.random() * (many - 1))) % many;
    on.sound(set + t.last, t.p, Math.min(1.15, 0.14 + hit * 0.1), (can && set[0] === 'n' ? 1.18 : 1) * (0.95 + Math.random() * 0.1));
  }

  function goOff(t) {
    const { p, by } = t, { id } = NADES[t.kind];
    eye.copy(p).y += 0.1;
    const down = world.raycast(eye, dir.set(0, -1, 0), 1.3, normal), ground = down < 1.3 ? eye.y - down : null;
    drop(t);
    if (id === 'smoke') { smoke.release(p.x, p.y, p.z); on.sound('hiss', p, 1.3); return; }
    if (id === 'frag') {
      burst.frag(p.x, p.y, p.z, ground);
      smoke.tear(p.x, p.y, p.z, 4.6);
      on.boom('frag', p);
      for (const team of ['blue', 'red']) for (const f of match.everyone[team]) {
        if (f.team === by.team && f !== by) continue;   // friends are safe, the thrower is not
        const d = Math.hypot(f.position.x - p.x, f.position.y + 0.9 - p.y, f.position.z - p.z);
        if (d > HURT || f.health.hp <= 0) continue;
        const seen = exposed(p, f);
        if (!seen) continue;
        const amount = MOST * (d < KILL ? 1 : (1 - (d - KILL) / (HURT - KILL)) ** 1.25) * (0.4 + 0.6 * seen);
        const before = f.health.hp, killed = match.blast(f, amount, by, FRAG);
        if (by === match.you && f !== by && f.health.hp < before) on.dealt(f.position, Math.round(Math.min(amount, before)), killed);
      }
      return;
    }
    burst.bang(p.x, p.y, p.z, ground);
    on.boom('flash', p);
    for (const team of ['blue', 'red']) for (const f of match.everyone[team]) {
      if ((f.team === by.team && f !== by) || f.health.hp <= 0) continue;
      eye.set(f.position.x, f.position.y + 1.65 - (f.crouch || 0) * 0.4, f.position.z);
      dir.set(p.x - eye.x, p.y + 0.15 - eye.y, p.z - eye.z);
      const d = dir.length();
      if (d > DAZZLE || world.raycast(eye, dir.divideScalar(d || 1), d, normal) < d - 0.1) continue;
      const yaw = f.bot ? f.bot.soldier.group.rotation.y : grenades.yaw + Math.PI, facing = dir.x * Math.sin(yaw) + dir.z * Math.cos(yaw);
      const strength = Math.min(1, 1.3 - d / DAZZLE) * (facing > 0.35 ? 1 : facing > -0.2 ? 0.62 : 0.3) * (smoke.veil(eye.x, eye.y, eye.z, p.x, p.y, p.z) ? 0.3 : 1);
      if (f.bot) f.bot.blind(0.8 + strength * 3.4); else on.blind(strength);
    }
  }
  const FRAG = { name: 'FRAG' };

  // ---- Bots: now and then one lobs something at an enemy who has gone to ground, or covers the bomb carrier with smoke.
  const trial = new THREE.Vector3(), trialV = new THREE.Vector3();
  function solve(f, x, y, z) {   // a lob that lands close to a spot, or false
    const yaw = Math.atan2(f.position.x - x, f.position.z - z);
    start(f, yaw, false, from);
    const flat = Math.hypot(x - from.x, z - from.z), drop_ = from.y - y;
    for (const up of [0.62, 0.85]) {
      const c = Math.cos(up), v = Math.sqrt(GRAVITY * flat * flat / (2 * c * c * (flat * Math.tan(up) + drop_)));
      if (!(v < SPEED * 1.1)) continue;
      speed.set((x - from.x) / flat * v * c, v * Math.sin(up), (z - from.z) / flat * v * c);
      trial.copy(from); trialV.copy(speed);
      let hit = 0;
      for (let i = 0; i < 70 && !hit; i++) hit = fly(world, trial, trialV, 0.04);
      if (Math.hypot(trial.x - x, trial.z - z) < 3.6 && Math.abs(trial.y - y) < 1.6) return true;
    }
    return false;
  }
  function plan() {
    for (const team of ['blue', 'red']) {
      if (quiet[team] > 0) continue;
      const side = match.everyone[team], f = side[Math.random() * side.length | 0], { bomb } = match;
      if (!f?.bot || f.health.hp <= 0 || !f.bot.free()) continue;
      const k = kit(f);
      let kind = -1, x = 0, z = 0, y = 0;
      const lead = match.mode === 'bomb' && bomb.phase === 'carried' ? bomb.carrier : null, goal = SITES[other(team)];
      if (lead && lead.team === team && lead !== f && Math.hypot(lead.position.x - goal.x, lead.position.z - goal.z) < 24 && k.kind === 1 && k.extra && Math.random() < 0.8) {
        kind = 1; x = goal.x * 0.7 + lead.position.x * 0.3; z = goal.z * 0.7 + lead.position.z * 0.3;
      } else if (f.foe && f.foe.health.hp > 0 && f.bot.hunting()) {
        kind = k.frag && (k.kind === 1 || !k.extra || Math.random() < 0.6) ? 0 : k.kind === 2 && k.extra ? 2 : -1;
        ({ x, y, z } = f.foe.position);
        x += (Math.random() - 0.5) * 3; z += (Math.random() - 0.5) * 3;
      }
      const far = Math.hypot(x - f.position.x, z - f.position.z);
      if (kind < 0 || far < 9 || far > 25 || (kind === 0 && side.some((a) => Math.hypot(a.position.x - x, a.position.z - z) < 6 && a === match.you)) || !solve(f, x, y, z)) continue;
      if (!hold(f, f.bot.thrower, kind)) continue;
      k[kind ? 'extra' : 'frag']--;
      const t = items.find((q) => q.toss === f.bot.thrower && q.state === 'hand');
      t.lv.copy(speed);
      f.bot.turnTo(Math.atan2(speed.x, speed.z));
      quiet[team] = kind === 1 ? 14 : 8 + Math.random() * 9;
    }
  }

  // `look`: along the crosshair. `yaw`: the camera's.
  function update(dt, look, yaw, camera) {
    grenades.yaw = yaw;
    quiet.blue -= dt; quiet.red -= dt;
    if ((think -= dt) <= 0) { think = 0.45; if (!match.over) plan(); }
    grenades.danger = null;
    let worst = 11, aiming = false;
    for (const t of items) {
      if (!t.state) continue;
      const mine = t.by === match.you, { id, fuse } = NADES[t.kind];
      if (t.state === 'hand') {
        const { arm, busy, left, pinned } = t.toss;
        if (!busy || t.by.health.hp <= 0) { drop(t); t.toss.stop(); continue; }
        t.body.visible = arm.holding;
        t.lever.visible = arm.holding;
        t.body.position.copy(arm.palm); t.body.quaternion.copy(arm.turn);
        t.lever.position.copy(arm.palm); t.lever.quaternion.copy(arm.turn);
        if (pinned) on.sound('pin2', t.by.position, mine ? 0.9 : 0.6);
        if (mine && t.toss.held) {
          aiming = true;
          arc.show(start(t.by, yaw, player.getState().left, from), launch(look, speed), NADES[t.kind].color, NADES[t.kind].reach, camera.position);
        }
        if (left) {
          t.body.visible = t.lever.visible = true;
          if (mine) release(t, start(t.by, yaw, player.getState().left, from), launch(look, speed));
          else { speed.copy(t.lv); release(t, start(t.by, Math.atan2(-speed.x, -speed.z), false, from), speed); }
        }
        continue;
      }
      t.age += dt;
      const hit = fly(world, t.p, t.v, dt), fast = t.v.length();
      if (hit) { if (t.bounced++ < 7) knock(t, hit); if (id === 'frag' && !t.warned) { t.warned = true; for (const f of match.everyone[other(t.by.team)]) if (f.bot && f.health.hp > 0 && Math.random() < 0.6 && Math.hypot(f.position.x - t.p.x, f.position.z - t.p.z) < 8) f.bot.dodge(t.p.x, t.p.z); } }
      // Settled into a roll: one long recording that dies away as it slows.
      if (t.bounced && t.rolling >= 0) {
        t.rolling = !hit && Math.abs(t.v.y) < 0.5 && fast > 0.8 ? t.rolling + dt : 0;
        if (t.rolling > 0.05) { t.rolling = -1; on.sound(t.kind ? 'can_roll' : 'nade_roll', t.p, Math.min(0.6, 0.16 + fast * 0.09), 0.92 + Math.min(0.2, fast * 0.03)); }
      }
      t.off.multiplyScalar(Math.exp(-11 * dt));
      t.body.position.copy(t.p).add(t.off);
      t.body.quaternion.premultiply(turn.setFromAxisAngle(axis, Math.min(16, fast * 1.4) * dt));
      if (t.age < 1.3) { t.lv.y -= GRAVITY * dt; t.lp.addScaledVector(t.lv, dt); t.lever.position.copy(t.lp); t.lever.quaternion.premultiply(turn.setFromAxisAngle(axis, 17 * dt)); t.lever.visible = t.lp.y > 0; } else t.lever.visible = false;
      if (id === 'frag' && (mine || t.by.team !== match.team)) { const d = t.p.distanceTo(match.you.position); if (d < worst) { worst = d; grenades.danger = t; } }
      if (t.age >= fuse) goOff(t);
    }
    if (!aiming) arc.hide();
    burst.update(dt);
    smoke.update(dt, camera);
  }
  return grenades;
}
