import * as THREE from 'three';
import { createControls } from './controls.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';
import { createEffects } from './effects.js';
import { createHud } from './hud.js';
import { createSettings } from './settings.js';
import { createMatch, GOALS } from './match.js';
import { createBomb } from './bomb.js';
import { createBombHud } from './bombhud.js';
import { createSounds } from './sounds.js';
import { createMenu } from './menu.js';
import { loading } from './materials.js';
import { createGraphics } from './graphics.js';
import { createPeek } from './peek.js';
import { createSupply } from './supply.js';
import { createGrenades } from './grenades.js';
import { createNadeHud } from './nadehud.js';
import { createThreats } from './threats.js';

const canvas = document.getElementById('game');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
const { renderer, pace, warm, draw } = createGraphics(canvas, camera, scene);
const world = createWorld(scene, renderer);
const effects = createEffects(scene, world);
const sounds = createSounds();
const hud = createHud({ onReload: (seconds, rounds) => sounds.reload(seconds, menu.pick.gun, rounds) });

const waiting = document.getElementById('loading'), percent = waiting.querySelector('em');
// Never goes backwards as more files are found, and only says 100% once the game is ready to play.
let loadedShare = 0;
function showLoaded(share) {
  loadedShare = Math.max(loadedShare, share);
  waiting.style.setProperty('--done', loadedShare);
  percent.textContent = `${Math.round(loadedShare * 100)}%`;
}
loading.onProgress = (url, done, total) => showLoaded(Math.min(0.99, done / Math.max(total, 60)));

const controls = createControls(canvas);
const input = controls.state;
const settings = createSettings(document.getElementById('settings'), (v) => controls.setDeadzone(v.deadzone), () => menu.show());
// What the game sees while the menu is open: nothing held.
const idle = {
  mode: 'gamepad', moveX: 0, moveY: 0, lookX: 0, lookY: 0, lookDX: 0, lookDY: 0, LT: 0, RT: 0,
  B: false, L3: false, jumpPressed: false, slideTap: false, reloadPressed: false, swapPressed: false,
};
let yaw = 0, pitch = 0.1, aim = 0, shake = 0, clock = 0;
const RANGE = 120;

// Reused every frame: no allocations in the loop.
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const look = new THREE.Vector3();
const pivot = new THREE.Vector3();
const aimPoint = new THREE.Vector3();
const rayDir = new THREE.Vector3(), rayStart = new THREE.Vector3(), hitPoint = new THREE.Vector3();
const muzzlePoint = new THREE.Vector3(), normal = new THREE.Vector3();
const head = new THREE.Vector3();

const player = createPlayer({ collide: world.collide });
scene.add(player.group);

// What the match reports back.
const threats = createThreats(document.getElementById('threats'));
// How far left (-1) or right (1) of the view a spot is.
const side = (spot) => {
  const dx = spot.x - player.group.position.x, dz = spot.z - player.group.position.z;
  return (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / (Math.hypot(dx, dz) + 2) * 0.85;
};
const match = createMatch(scene, world, player, {
  shot(from, to, gun, team, wall, atYou) {
    effects.tracer(from, to, team !== match.team);
    const distance = from.distanceTo(player.group.position);
    if (distance < 60) sounds.shot(gun, Math.max(1, distance), side(from));
    if (atYou) threats.add(atYou, 0);
    if (wall && to.distanceToSquared(camera.position) < 900) effects.impact(to, wall);
  },
  playerHurt(by, amount) { hud.hurt(); threats.add(by, amount); },
  playerDown(by) { killer = by === match.you ? 'YOUR OWN GRENADE' : by.name; },
  restock: (f) => grenades?.refill(f),
  round() { grenades?.clear(); nadeHud?.clear(); },
  kill: (by, victim, gun, head) => { if (!menu.isOpen()) hud.feed(by, victim, gun, head); },
  score: (score, { team }) => hud.score(score[team], score[team === 'blue' ? 'red' : 'blue']),
  over(team) { result = `${team === match.team ? 'VICTORY' : 'DEFEAT'} ${match.score[match.team]}-${match.score[match.team === 'blue' ? 'red' : 'blue']}`; },
  restart(spot) {
    grenades?.refill();
    threats.clear();
    player.reset(spot.x, spot.z, spot.yaw + Math.PI);
    yaw = spot.yaw;
    pitch = 0.1;
  },
});
let grenades = null, nadeHud = null;
let killer = '', result = '', notice = '', noticeTime = 0;
const say = (text, seconds) => { notice = text; noticeTime = seconds; };
const peek = createPeek(world);
match.you.seen = peek.seen;
const bombHud = createBombHud(document.getElementById('bomb'));
const bomb = match.bomb = createBomb(scene, world, match, {
  say,
  sound: (name, at, volume) => sounds.place(name, volume, at.distanceTo(player.group.position), side(at)),
  boom(at) {
    const away = at.distanceTo(player.group.position);
    sounds.place('boom', 2.4, away * 0.35, side(at));
    shake = Math.max(0, 9 - away * 0.09);
    rumble = 1.1;
  },
  win(team) { match.win(team); if (!match.over) say(team === match.team ? 'THEIR BASE IS GONE' : 'THEY BLEW UP YOUR BASE', 5); },
});
let rumble = 0;
const supply = createSupply(bombHud, () => { grenades.refill(); sounds.place('ammo', 0.9, 0, 0); });

nadeHud = createNadeHud(document.getElementById('hud'), bombHud, canvas);
grenades = createGrenades(scene, world, match, player, bomb.fire, {
  sound: (name, at, volume, pitch) => (at ? sounds.place(name, volume, at.distanceTo(player.group.position), side(at), pitch) : sounds.click()),
  boom(kind, at) {
    const away = at.distanceTo(player.group.position), frag = kind === 'frag';
    sounds.place(kind, frag ? 2.2 : 1.9, away * 0.45, side(at));
    shake = Math.max(shake, (frag ? 6 : 2.5) - away * (frag ? 0.24 : 0.2));
    if (away < 20) rumble = Math.max(rumble, frag ? 0.55 : 0.2);
  },
  blind(strength) { nadeHud.dazzle(strength); if (strength > 0.25) sounds.deafen(strength); },
  dealt(at, amount, killed) { effects.popup(aimPoint.copy(at).setY(at.y + 1.8), killed, amount); sounds.hit(false); hud.marker(false); },
});

const menu = createMenu(document.getElementById('menu'), {
  onMove: sounds.click,
  onTest: () => { testFire = true; },
  onChange({ team, gun, gear }) {
    grenades.choose(gear);
    document.body.classList.toggle('red', team === 'red');
    player.setUniform(team);
    player.setGun(gun);
    hud.gunName(gun.name);
    match.start(team, false, menu?.pick.mode);
    yaw = Math.PI;   // sun behind the camera
  },
  onStart({ team, mode }) {
    match.start(team, true, mode);
    if (mode === 'tdm') say(`FIRST TEAM TO ${GOALS.tdm}`, 4);
    try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* needs a click first */ }
  },
});
let busy = false, pulled = false, testFire = false, walked = 0, enemyWalked = 0;
menu.show();

// Room for the camera along rayDir: clear of the models as they look and of the boxes around them.
const open = (from, max) => world.raycast(from, rayDir, world.raycast(from, rayDir, max, normal), normal, true);

// Behind the main screen: the soldier takes aim, seen from the front right.
function showroom(dt) {
  idle.LT = 1;
  player.getState().left = false;
  player.resupply();
  idle.RT = testFire && !player.ammo.reloading ? 1 : 0;
  player.update(dt, idle, yaw, 0);
  if (player.hasFired()) { sounds.shot(menu.pick.gun); testFire = false; }
  if (player.ammo.reloading) testFire = false;
  idle.LT = idle.RT = 0;
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  right.set(-forward.z, 0, forward.x);
  const wide = camera.aspect > 1.2 ? 1 : 0;
  head.copy(player.group.position).addScaledVector(forward, 0.35);
  head.y = 1.25;
  camera.position.copy(head).addScaledVector(right, 2.7).addScaledVector(forward, 1.5);
  camera.position.y = 1.5;
  // Look past the soldier, which slides it clear of the panel on the left.
  look.subVectors(head, camera.position).normalize();
  aimPoint.copy(head).addScaledVector(pivot.set(look.z, 0, -look.x), wide * 0.95);
  camera.lookAt(aimPoint);
  if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
  effects.update(dt);
}

function update(dt) {
  const starting = menu.update(input, dt);
  if (menu.isOpen()) { showroom(dt); return; }
  const paused = settings.update(input, dt);
  if (menu.isOpen()) return;   // left through the settings menu
  const game = paused || starting || player.health.hp <= 0 || busy ? idle : input;
  idle.mode = input.mode;
  const { look: stickX, lookY: stickY, mouse: mouseSpeed, ads, invertY } = settings.values;
  const sensitivity = 1 - aim * (1 - ads), flip = invertY ? -1 : 1;
  yaw -= (game.lookX * 2.8 * stickX * dt + game.lookDX * 0.0025 * mouseSpeed) * sensitivity;
  const tip = game.lookY * 1.8 * stickY * dt + game.lookDY * 0.0022 * mouseSpeed;
  pitch = THREE.MathUtils.clamp(pitch + tip * flip * sensitivity, -0.6, 1.2);
  idle.nade = idle.tac = paused;   // opening the settings does not let go of one
  if (!paused) grenades.input(game);
  player.update(dt, game, yaw, pitch);

  hud.ammo(player.ammo);

  // Over-the-shoulder camera: behind and right; LT glides closer and narrows the view.
  aim += ((player.ammo.reloading || player.thrower.busy ? 0 : game.LT) - aim) * (1 - Math.exp(-12 * dt));
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  right.set(-forward.z, 0, forward.x);
  look.set(forward.x * Math.cos(pitch), -Math.sin(pitch), forward.z * Math.cos(pitch));
  head.copy(player.group.position);
  head.y += 1.7 - player.getState().crouchAmount * 0.4 - player.getState().slideAmount * 0.55;
  peek.update(dt, player, forward, right, game.LT > 0.5 && !player.ammo.reloading && !player.thrower.busy);
  // Walls pull the camera in: first the shoulder offset, then the distance behind.
  // It changes sides with the gun.
  const across = (0.8 - aim * 0.15) * (1 - 2 * player.getState().shoulder), out = Math.abs(across);
  rayDir.copy(right).multiplyScalar(across < 0 ? -1 : 1);
  pivot.copy(head).addScaledVector(rayDir, Math.max(0, open(head, out + 0.2) - 0.2));
  rayDir.copy(look).negate();
  const back = Math.max(0.3, open(pivot, 4.45 - aim * 2.2) - 0.25);
  camera.position.copy(pivot).addScaledVector(rayDir, back);
  camera.position.y = Math.max(0.3, camera.position.y);
  aimPoint.copy(pivot).addScaledVector(look, 12);
  aimPoint.y -= player.getState().slideKick * 0.4;   // dip on entry; shots still follow the crosshair
  camera.lookAt(aimPoint);
  camera.rotateZ(player.getState().slideAmount * 0.055);
  const { gun } = menu.pick;
  const fov = 65 - aim * gun.zoom + player.getState().slideAmount * 10;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // Hip fire opens the cone; aiming closes it. The ring on screen is that cone.
  const cone = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(gun.hip, gun.ads, Math.min(1, aim * 1.04)));
  hud.spread(Math.tan(cone) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * canvas.clientHeight / 2);
  if (player.hasFired()) shoot(gun, cone);
  // Nothing left to fire: a dry click for each pull.
  const pull = game.RT > 0.4;
  if (pull && !pulled && !player.ammo.mag && !player.ammo.reserve) sounds.click();
  pulled = pull;

  // Small, fast-decaying camera shake, applied after aiming so it never moves the shot.
  rumble -= dt;
  shake *= Math.exp(-(rumble > 0 ? 2.6 : 18) * dt);
  clock += dt;
  camera.rotateX(Math.sin(clock * 71) * shake * 0.009);
  camera.rotateY(Math.sin(clock * 53) * shake * 0.006);

  effects.update(dt);
  if (!paused) {   // the match, regeneration and respawn clock pause with the menu
    match.update(dt, player.getState().crouchAmount);
    if (match.over && match.wait <= 0) { sounds.fly(0, 0); menu.show(); return; }   // the match is done
    player.health.update(dt);
    grenades.update(dt, look, yaw, camera);
    busy = bomb.update(dt, input.use && !starting, camera);
    noticeTime -= dt;
    const left = Math.ceil(match.you.down);
    hud.banner(match.over ? `${result}. MAIN MENU IN ${Math.ceil(match.wait)}` : left > 0 ? `${killer} GOT YOU. BACK IN ${left}` : noticeTime > 0 ? notice : '');
  }
  bombHud.update(bomb, match, camera, canvas.clientWidth, canvas.clientHeight, input.mode === 'gamepad');
  supply.update(paused ? 0 : dt, player, camera, !busy && !match.over, grenades.short());
  nadeHud.update(paused ? 0 : dt, grenades, camera, canvas.clientWidth, canvas.clientHeight, match.you);
  const { heli } = bomb, reach = heli.flying() && !paused ? heli.group.position.distanceTo(camera.position) : 999;
  sounds.fly(Math.max(0, 0.85 / (1 + (reach / 30) ** 2) - 0.02), side(heli.group.position));
  footsteps(dt, paused);
  threats.update(dt, player.group.position, yaw);
  hud.health(player.health);
  hud.stamina(player.getState());
}

// One step per stride. The nearest enemy's are quieter with distance, so you can hear them coming.
function footsteps(dt, paused) {
  const { grounded, sliding, speed, crouching } = player.getState();
  if (grounded && !sliding && speed > 1) walked += speed * dt;
  if (walked > 2.4) { walked = 0; sounds.footstep(crouching ? 0.12 : 0.32); }
  const enemy = paused ? null : match.nearestEnemy();
  if (enemy) enemyWalked += enemy.bot.getSpeed() * dt;
  if (enemyWalked > 2.4) {
    enemyWalked = 0;
    const loud = 0.6 - enemy.position.distanceTo(player.group.position) * 0.03;
    if (loud > 0.04) sounds.footstep(loud, side(enemy.position));
  }
}

// Each pellet: a random line inside the cone from the camera, then a trace from the muzzle to
// what that line covers, so nearby cover still blocks shots.
const sightLine = new THREE.Vector3(), across = new THREE.Vector3(), upward = new THREE.Vector3(), hitAt = new THREE.Vector3();
function shoot(gun, cone) {
  sightLine.subVectors(aimPoint, camera.position).normalize();
  across.set(-sightLine.z, 0, sightLine.x).normalize();
  upward.crossVectors(across, sightLine);
  // Start level with the player, so nothing between camera and character is hit.
  const skip = Math.max(0, rayStart.subVectors(player.group.position, camera.position).dot(sightLine));
  rayStart.copy(camera.position).addScaledVector(sightLine, skip);
  player.muzzle.getWorldPosition(muzzlePoint);
  let total = 0, headshot = false, wallAt = 0;
  for (let i = 0; i < gun.pellets; i++) {
    const angle = Math.random() * Math.PI * 2, off = Math.tan(cone) * Math.sqrt(Math.random());
    rayDir.copy(sightLine).addScaledVector(across, Math.cos(angle) * off).addScaledVector(upward, Math.sin(angle) * off).normalize();
    const sight = world.raycast(rayStart, rayDir, RANGE, normal);
    hitPoint.copy(rayStart).addScaledVector(rayDir, match.raycast(rayStart, rayDir, sight));
    rayDir.subVectors(hitPoint, muzzlePoint);
    const reach = rayDir.length() + 0.05;
    rayDir.normalize();
    const wall = world.raycast(muzzlePoint, rayDir, reach, normal);
    const distance = match.raycast(muzzlePoint, rayDir, wall), touched = distance < wall;
    const hit = touched ? match.damage(gun, distance) : null;
    if (distance < reach) hitPoint.copy(muzzlePoint).addScaledVector(rayDir, distance);
    if (hit) {
      total += hit.amount;
      headshot ||= hit.head;
      hitAt.copy(hitPoint);
      effects.impact(hitPoint, normal.copy(rayDir).negate(), false);
    } else if (distance < reach && !touched) {
      effects.impact(hitPoint, normal);
      wallAt = distance;
    }
    effects.tracer(muzzlePoint, hitPoint);
  }
  sounds.shot(gun);
  if (total) {
    effects.popup(hitAt, headshot, Math.round(total));
    sounds.hit(headshot);
    hud.marker(headshot);
  } else if (wallAt) sounds.wall(wallAt);
  shake = Math.min(1.6, shake + (input.LT > 0.5 ? 0.45 : 0.7) * gun.kick);
}

const soundHint = document.getElementById('sound-hint');
let ready = false;

// Capped at 60 fps, so 120 Hz+ screens do the same work as a console.
const STEP = 1000 / 60;
let next = performance.now(), last = next;
function frame(now) {
  requestAnimationFrame(frame);
  if (now < next - 2) return;
  next = Math.max(next + STEP, now);
  const dt = Math.min((now - last) / 1000, 0.05);
  if (ready) pace(now - last);
  last = now;
  controls.update();
  if (!ready) return;
  update(dt);
  world.prepare(camera, player.group.position);
  draw();
  hud.debug(now, input);
  // Shown from the player's first input until the browser lets sound through.
  if (input.lastButton >= 0 || !menu.isOpen()) soundHint.hidden = !sounds.blocked();
  controls.endFrame();
}
requestAnimationFrame(frame);

// The arena has to be on screen before anyone can start.

Promise.all([world.ready, bomb.ready, grenades.ready]).then(warm).then(() => {
  ready = true;
  showLoaded(1);
  waiting.style.opacity = 0;
  setTimeout(() => waiting.remove(), 500);
});
