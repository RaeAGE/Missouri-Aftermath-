import * as THREE from 'three';
import { createControls } from './controls.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';
import { createEffects } from './effects.js';
import { createHud } from './hud.js';
import { createSettings } from './settings.js';
import { createMatch, GOAL } from './match.js';
import { createSounds } from './sounds.js';
import { createMenu } from './menu.js';
import { loading } from './materials.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
const world = createWorld(scene, renderer);
const effects = createEffects(scene);
const sounds = createSounds();
const hud = createHud({ onReload: sounds.reload });

const waiting = document.getElementById('loading');
loading.onProgress = (url, done, total) => waiting.style.setProperty('--done', `${Math.round(done / Math.max(total, 60) * 100)}%`);

const controls = createControls(canvas);
const input = controls.state;
const settings = createSettings(document.getElementById('settings'), (v) => controls.setDeadzone(v.deadzone), () => menu.show());
// What the game sees while the menu is open: nothing held.
const idle = {
  mode: 'gamepad', moveX: 0, moveY: 0, lookX: 0, lookY: 0, lookDX: 0, lookDY: 0, LT: 0, RT: 0,
  B: false, L3: false, jumpPressed: false, slideTap: false, reloadPressed: false,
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
const match = createMatch(scene, world, player, {
  shot(from, to, gun, team, wall) {
    effects.tracer(from, to, team !== match.team);
    const distance = from.distanceTo(player.group.position);
    if (distance < 60) sounds.shot(gun, Math.max(1, distance));
    if (wall && to.distanceToSquared(camera.position) < 900) effects.impact(to, wall);
  },
  playerHurt: () => hud.hurt(),
  playerDown(by) { killer = by.name; },
  kill: (by, victim, gun, head) => { if (!menu.isOpen()) hud.feed(by, victim, gun, head); },
  score: (score, { team }) => hud.score(score[team], score[team === 'blue' ? 'red' : 'blue']),
  over(team) { result = team === match.team ? 'VICTORY' : 'DEFEAT'; },
  restart(spot) {
    player.reset(spot.x, spot.z, spot.yaw + Math.PI);
    yaw = spot.yaw;
    pitch = 0.1;
  },
});
let killer = '', result = '';

const menu = createMenu(document.getElementById('menu'), {
  onMove: sounds.click,
  onTest: () => { testFire = true; },
  onChange({ team, gun }) {
    document.body.classList.toggle('red', team === 'red');
    player.setUniform(team);
    player.setGun(gun);
    hud.gunName(gun.name);
    match.start(team, false);
    yaw = Math.PI;   // sun behind the camera
  },
  onStart({ team }) {
    match.start(team);
    goalTime = 4;
    try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* needs a click first */ }
  },
});
let goalTime = 0;
let testFire = false, walked = 0, enemyWalked = 0;
menu.show();

// Behind the main screen: the soldier takes aim, seen from the front right.
function showroom(dt) {
  idle.LT = 1;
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
  world.update(dt, player.group.position);
}

function update(dt) {
  const starting = menu.update(input, dt);
  if (menu.isOpen()) { showroom(dt); return; }
  const paused = settings.update(input, dt);
  if (menu.isOpen()) return;   // left through the settings menu
  const game = paused || starting || player.health.hp <= 0 ? idle : input;
  idle.mode = input.mode;
  const { look: stickSpeed, mouse: mouseSpeed, ads, invertY } = settings.values;
  const sensitivity = 1 - aim * (1 - ads), flip = invertY ? -1 : 1;
  yaw -= (game.lookX * 2.8 * stickSpeed * dt + game.lookDX * 0.0025 * mouseSpeed) * sensitivity;
  const tip = game.lookY * 1.8 * stickSpeed * dt + game.lookDY * 0.0022 * mouseSpeed;
  pitch = THREE.MathUtils.clamp(pitch + tip * flip * sensitivity, -0.6, 1.2);
  player.update(dt, game, yaw, pitch);

  hud.ammo(player.ammo);

  // Over-the-shoulder camera: behind and right; LT glides closer and narrows the view.
  aim += ((player.ammo.reloading ? 0 : game.LT) - aim) * (1 - Math.exp(-12 * dt));
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  right.set(-forward.z, 0, forward.x);
  look.set(forward.x * Math.cos(pitch), -Math.sin(pitch), forward.z * Math.cos(pitch));
  head.copy(player.group.position);
  head.y += 1.7 - player.getState().crouchAmount * 0.4 - player.getState().slideAmount * 0.55;
  // Walls pull the camera in: first the shoulder offset, then the distance behind.
  const shoulder = 0.8 - aim * 0.15;
  pivot.copy(head).addScaledVector(right, Math.max(0, world.raycast(head, right, shoulder + 0.2, normal) - 0.2));
  rayDir.copy(look).negate();
  const back = Math.max(0.3, world.raycast(pivot, rayDir, 4.45 - aim * 2.2, normal) - 0.25);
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

  // Small, fast-decaying camera shake, applied after aiming so it never moves the shot.
  shake *= Math.exp(-18 * dt);
  clock += dt;
  camera.rotateX(Math.sin(clock * 71) * shake * 0.009);
  camera.rotateY(Math.sin(clock * 53) * shake * 0.006);

  effects.update(dt);
  if (!paused) {   // the match, regeneration and respawn clock pause with the menu
    match.update(dt, player.getState().crouchAmount);
    player.health.update(dt);
    goalTime -= dt;
    const left = Math.ceil(match.you.down);
    hud.banner(match.over ? result : left > 0 ? `${killer} GOT YOU. BACK IN ${left}` : goalTime > 0 ? `FIRST TEAM TO ${GOAL}` : '');
  }
  footsteps(dt, paused);
  hud.health(player.health);
  hud.stamina(player.getState());
  world.update(dt, player.group.position);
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
    if (loud > 0.04) sounds.footstep(loud);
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

// Resolution steps down a notch when the frame rate keeps missing 60, never up again mid-session.
let ready = false, sharpness = 1, slow = 0, counted = 0;
function pace(gap) {
  if (gap > 200) return;   // a pause, not a slow frame
  counted++;
  if (gap > 20) slow++;
  if (counted < 120) return;
  if (slow > 30 && sharpness > 0.55) { sharpness -= 0.12; resize(); }
  counted = slow = 0;
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * sharpness);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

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
  renderer.render(scene, camera);
  hud.debug(now, input);
  controls.endFrame();
}
requestAnimationFrame(frame);

// The arena has to be on screen before anyone can start.

world.ready.then(() => renderer.compileAsync(scene, camera)).then(() => {
  ready = true;
  waiting.style.opacity = 0;
  setTimeout(() => waiting.remove(), 500);
});
