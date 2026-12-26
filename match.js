// The match, five a side, as bomb mode (rules in bomb.js) or team deathmatch: who fights whom, damage between fighters, respawns and the score.
import { quality } from './quality.js';
import * as THREE from 'three';
import { createBot } from './bots.js';
import { createNav } from './nav.js';
import { createCover } from './cover.js';
import { GUNS, damageAt } from './guns.js';

export const GOALS = { bomb: 3, tdm: 50 };   // explosions, or eliminations
const SIZE = 5, RESPAWN = 4, SHIELD = 1.5, INTERVAL = 8, LOOK = 0.3;
// Bots hit softer than their guns would for you: this much damage a second at most, and never over MAX a shot.
const DPS = 70, MAX = 40;
const NAMES = ['Boone', 'Clay', 'Dallas', 'Everett', 'Gasper', 'Howell', 'Jasper', 'Lamar', 'Marion', 'Nolan'];
const NEAR = 24, SEEN = 60;   // metres an enemy must be from a spawn, and the penalty for one having a view of it
const other = (team) => (team === 'blue' ? 'red' : 'blue');

// `on` is told what happened: shot, playerHurt, playerDown, kill, score, over, restart.
export function createMatch(scene, world, player, on) {
  const mates = { nav: createNav(world), cover: createCover(world) };
  const score = { blue: 0, red: 0 }, eye = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3();
  const match = { score, team: 'blue', mode: 'bomb', player, you: null, over: false, wait: 0, bomb: null };
  const lanes = [1, 0, 2, 0, 1, 2];

  const fighter = (team, slot, bot, name) => ({
    team, slot, bot, name, position: (bot || player.group).position, crouch: 0, health: (bot || player).health,
    foe: null, look: Math.random() * LOOK, down: 0, shield: 0, deaths: 0,
  });
  // The player takes slot 0 of their team, so that team's first bot sits the match out.
  const bots = [], everyone = { blue: [], red: [] };
  ['blue', 'red'].forEach((team, t) => {
    for (let i = 0; i < SIZE; i++) {
      const bot = createBot(scene, world, mates, t ? -1 : 1, i + t);
      bots.push(fighter(team, i, bot, NAMES[t * SIZE + i]));
    }
  });
  const you = match.you = fighter('blue', 0, null, 'You');

  // One small marker floats over each teammate.
  const arrow = new THREE.ConeGeometry(0.11, 0.2, 4).rotateX(Math.PI), tint = new THREE.MeshBasicMaterial({ color: 0x6ec0ff, toneMapped: false });
  const markers = Array.from({ length: SIZE - 1 }, () => {
    const mesh = new THREE.Mesh(arrow, tint);
    scene.add(mesh);
    return mesh;
  });

  // The best place to come back: nobody hostile near or watching, then close to teammates and to home.
  const used = new Map();   // spot → when it was last taken
  let clock = 0, opening = true;
  function safest(f) {
    const spots = world.spawns.all, enemies = everyone[other(f.team)], friends = everyone[f.team], home = f.team === 'blue' ? 1 : -1;
    let best = spots[0], bestScore = -Infinity;
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i];
      let s = spot.z * home * 0.35 + Math.random() * 6, closest = 45, ally = 40;
      if (clock - (used.get(spot) ?? -99) < 3) s -= 80;
      eye.set(spot.x, 1.6, spot.z);
      for (let k = 0; k < enemies.length; k++) {
        const e = enemies[k];
        if (e.health.hp <= 0) continue;
        dir.copy(e.position).sub(eye);
        dir.y += 1.6;
        const distance = dir.length();
        closest = Math.min(closest, distance);
        if (distance < 70 && world.raycast(eye, dir.normalize(), distance, normal) >= distance) s -= SEEN * (1.3 - distance / 100);
      }
      for (let k = 0; k < friends.length; k++) {
        const { health, position } = friends[k];
        if (friends[k] !== f && health.hp > 0) ally = Math.min(ally, Math.hypot(position.x - spot.x, position.z - spot.z));
      }
      // A planted bomb: nobody comes back on top of it, or a whole map away.
      if (match.bomb?.phase === 'planted') { const d = Math.hypot(spot.x - match.bomb.at.x, spot.z - match.bomb.at.z); s -= Math.abs(d - 32) * 1.6 + (d < 20 ? 70 : 0); }
      // The carrier's own side comes back within reach of the push.
      const lead = match.bomb?.carrier;
      if (lead && lead.team === f.team) s = s - spot.z * home * 0.35 - Math.abs(Math.hypot(spot.x - lead.position.x, spot.z - lead.position.z) - 22) * 1.8;
      s += closest * 1.1 - (closest < NEAR ? (NEAR - closest) * 12 : 0) - ally * 0.5;
      if (s > bestScore) { bestScore = s; best = spot; }
    }
    used.set(best, clock);
    return best;
  }

  function spawn(f) {
    f.down = 0;
    f.shield = SHIELD;
    if (f.bot) on.restock(f);
    f.foe = null;
    const spot = opening ? world.spawns[f.team][f.slot] : safest(f);
    if (f.bot) {
      f.bot.weapon.setGun(GUNS[Math.random() * GUNS.length | 0]);
      f.bot.reset(spot.x, spot.z, lanes[(f.slot + f.deaths) % lanes.length]);
    } else on.restart(spot);
  }

  // Sets both teams up around the player's colour and starts from nil.
  // `visible` is off behind the main screen, where only the player's soldier is shown.
  function start(team, visible = true, mode = match.mode) {
    match.mode = mode;
    match.team = you.team = team;
    match.over = false;
    score.blue = score.red = 0;
    everyone.blue.length = everyone.red.length = 0;
    everyone[team].push(you);
    for (const f of bots) {
      const plays = !(f.team === team && f.slot === 0);
      f.bot.setVisible(plays && visible);
      f.deaths = 0;
      if (plays) everyone[f.team].push(f);
    }
    tint.color.set(team === 'blue' ? 0x6ec0ff : 0xff8468);
    you.deaths = 0;
    markers.forEach((m) => { m.visible = false; });
    on.score(score, match);
    round(visible);
  }

  // Everyone back to their base; in bomb mode the helicopter comes again.
  function round(play = true) {
    on.round();
    match.bomb?.stop();
    opening = true;
    everyone.blue.forEach(spawn);
    everyone.red.forEach(spawn);
    opening = false;
    if (match.mode === 'bomb' && play) match.bomb.start();
  }

  // Damage that is nobody's bullet: the bomb.
  const BLAST = { name: 'BOMB' };
  function hurt(f, amount, team) {
    if (f.health.hp <= 0 || !(f.bot ? f.bot.hurt(amount) : f.health.damage(amount))) return;
    f.deaths++;
    f.down = RESPAWN;
    on.kill({ name: 'The bomb', team, bot: true }, f, BLAST, false);
    if (f === you) on.playerDown({ name: 'THE BOMB' });
  }
  // A grenade, by whoever threw it. True when it eliminates.
  function blast(f, amount, by, gun) {
    if (match.over || f.shield > 0 || f.health.hp <= 0) return false;
    if (f === you) on.playerHurt(by, amount);
    if (!(f.bot ? f.bot.hurt(amount) : f.health.damage(amount))) return false;
    downed(f, by, gun, false);
    return true;
  }
  function win(team) {
    if (score[team] >= GOALS[match.mode] && !match.over) {
      match.over = true;
      match.wait = INTERVAL;
      on.over(team);
    }
    on.score(score, match);
  }

  // Closest enemy, strongly preferring one in view and one that teammates are not already on.
  function choose(f) {
    let best = null, bestScore = Infinity;
    const enemies = everyone[other(f.team)], friends = everyone[f.team];
    eye.copy(f.position);
    eye.y += 1.6;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.health.hp <= 0) continue;
      dir.copy(e.position).sub(eye);
      dir.y += 1.2;
      const distance = dir.length();
      let s = distance + (e === f.foe ? -6 : 0);
      if (world.raycast(eye, dir.normalize(), distance, normal) < distance || world.veil(eye.x, eye.y, eye.z, e.position.x, e.position.y + 1.2, e.position.z)) s += 40;
      for (let k = 0; k < friends.length; k++) if (friends[k] !== f && friends[k].foe === e) s += 7;
      if (s < bestScore) { bestScore = s; best = e; }
    }
    if (best) f.foe = best;
  }

  function downed(f, by, gun, head) {
    f.deaths++;
    // Having the bomb buys time: the other side comes back slower while it is carried or ticking.
    const holder = match.mode === 'bomb' ? match.bomb.carrier?.team ?? match.bomb.owner : null;
    f.down = holder && holder !== f.team ? RESPAWN * 2.25 : RESPAWN;
    match.bomb?.downed(f);
    const point = by === f ? other(f.team) : by.team;   // your own grenade is a point for them
    if (match.mode === 'tdm') score[point]++;
    on.kill(by, f, gun, head);
    if (f === you) on.playerDown(by);
    if (match.mode === 'tdm') win(point);
  }

  // A bot's bullet, already traced to where it ends.
  let shooter = null;
  function botShot(from, to, hitFoe, hitWall, wallNormal, distance) {
    const { foe, team } = shooter, { gun } = shooter.bot.weapon;
    on.shot(from, to, gun, team, hitWall ? wallNormal : null, foe === you ? shooter : null);
    if (!hitFoe || match.over || foe.shield > 0 || foe.health.hp <= 0) return;
    const amount = Math.min(MAX, DPS / gun.rate) * damageAt(gun, distance, false) * gun.pellets / gun.damage * (match.mode === 'bomb' && match.bomb.carrier === foe ? 0.6 : 1);   // the pack stops some of it
    if (foe === you) {
      on.playerHurt(shooter, amount);
      if (you.health.damage(amount)) downed(you, shooter, gun, false);
    } else if (foe.bot.hurt(amount)) downed(foe, shooter, gun, false);
  }

  // The player's bullets: distance to the first enemy on the line, then damage() for that one.
  let struck = null;
  function raycast(origin, direction, max) {
    let best = max;
    struck = null;
    const enemies = everyone[other(you.team)];
    for (let i = 0; i < enemies.length; i++) {
      const d = enemies[i].bot.raycast(origin, direction, best);
      if (d < best) { best = d; struck = enemies[i]; }
    }
    return best;
  }
  function damage(gun, distance) {
    const f = struck;
    if (!f || match.over || f.shield > 0) return null;
    const hit = f.bot.damage(gun, distance);
    if (hit?.killed) downed(f, you, gun, hit.head);
    return hit;
  }

  // Bodies do not share a spot.
  function spread(f) {
    for (const team of ['blue', 'red']) for (let i = 0; i < everyone[team].length; i++) {
      const o = everyone[team][i];
      if (o === f || o.health.hp <= 0 || Math.abs(o.position.y - f.position.y) > 1.5) continue;
      const dx = f.position.x - o.position.x, dz = f.position.z - o.position.z, gap = Math.hypot(dx, dz);
      if (gap >= 0.75 || gap < 0.001) continue;
      f.position.x += dx / gap * (0.75 - gap) * 0.5;
      f.position.z += dz / gap * (0.75 - gap) * 0.5;
    }
  }

  let frame = 0;
  function update(dt, crouch) {
    frame++;
    clock += dt;
    you.crouch = crouch;
    if (match.over) match.wait -= dt;   // main.js goes back to the main screen when it runs out
    let mark = 0;
    for (const team of ['blue', 'red']) for (let i = 0; i < everyone[team].length; i++) {
      const f = everyone[team][i];
      f.shield -= dt;
      if (f.down > 0 && (f.down -= dt) <= 0 && !match.over) spawn(f);
      if (!f.bot) continue;
      f.crouch = f.bot.getCrouch();
      if ((f.look -= dt) <= 0 || !f.foe || f.foe.health.hp <= 0) { f.look = LOOK; choose(f); }
      if (!f.foe) continue;
      const away = Math.hypot(f.position.x - you.position.x, f.position.z - you.position.z);
      shooter = f;
      f.bot.update(dt, f.foe, botShot, away < Math.max(22, quality.soldier) || (frame + f.slot) % (away < 45 ? 2 : 3) === 0, away < quality.soldier);
      if (f.health.hp > 0) spread(f);
      if (team !== you.team) continue;
      const m = markers[mark++];
      m.visible = f.health.hp > 0;
      m.position.copy(f.position).y += 2.35 - f.crouch * 0.6;
    }
  }

  // The nearest enemy still standing, for footsteps you can hear coming.
  function nearestEnemy() {
    let best = null, distance = Infinity;
    const enemies = everyone[other(you.team)];
    for (let i = 0; i < enemies.length; i++) {
      const d = enemies[i].position.distanceTo(you.position);
      if (enemies[i].health.hp > 0 && d < distance) { distance = d; best = enemies[i]; }
    }
    return best;
  }

  return Object.assign(match, { start, round, update, raycast, damage, hurt, blast, win, nearestEnemy, everyone });
}
