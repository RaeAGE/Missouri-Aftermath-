import * as THREE from 'three';
import { createControls } from './controls.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';
import { createEffects } from './effects.js';
import { createHud } from './hud.js';
import { createSettings } from './settings.js';
import { createBots } from './bots.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
const world = createWorld(scene);
const effects = createEffects(scene);
const bot = createBots(scene, world);
const hud = createHud({ onReload: effects.reloadSound });

const BOT_DAMAGE = 10, ROUND_BREAK = 2.5;
let you = 0, them = 0, roundBreak = 0;
hud.score(0, 0);

// Called for every bot bullet.
function botShot(from, to, hitPlayer, hitWall, normal, distance) {
  effects.tracer(from, to, true);
  effects.shot(Math.max(0.08, 0.45 - distance * 0.012));
  if (hitWall) effects.impact(to, normal);
  if (!hitPlayer || roundBreak > 0) return;
  hud.hurt();
  if (player.health.damage(BOT_DAMAGE)) endRound(false);
}

function endRound(won) {
  if (won) you++;
  else them++;
  roundBreak = ROUND_BREAK;
  hud.score(you, them, won ? 'ENEMY DOWN' : 'YOU WERE ELIMINATED');
}

// Both duellists back to opposite ends.
function newRound() {
  const spawn = world.spawns.player;
  player.reset(spawn.x, spawn.z, Math.PI);
  yaw = spawn.yaw;
  pitch = 0.1;
  bot.reset();
  hud.score(you, them);
}

const controls = createControls(canvas);
const input = controls.state;
const settings = createSettings(document.getElementById('settings'), (v) => controls.setDeadzone(v.deadzone));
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
newRound();

function update(dt) {
  const paused = settings.update(input, dt);
  const game = paused || player.health.hp <= 0 ? idle : input;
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
  const fov = 65 - aim * 15 + player.getState().slideAmount * 10;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  if (player.hasFired()) shoot();

  // Small, fast-decaying camera shake, applied after aiming so it never moves the shot.
  shake *= Math.exp(-18 * dt);
  clock += dt;
  camera.rotateX(Math.sin(clock * 71) * shake * 0.009);
  camera.rotateY(Math.sin(clock * 53) * shake * 0.006);

  effects.update(dt);
  if (!paused) {   // the duel, regeneration and round timer pause with the menu
    bot.update(dt, player.group.position, player.getState().crouchAmount, botShot, player.health);
    player.health.update(dt);
    if (roundBreak > 0 && (roundBreak -= dt) <= 0) newRound();
  }
  hud.health(player.health);
  hud.stamina(player.getState());
  world.update(dt, player.group.position);
}

// Find what the crosshair covers, then trace from the muzzle so nearby cover still blocks shots.
function shoot() {
  rayDir.subVectors(aimPoint, camera.position).normalize();
  // Start level with the player, so nothing between camera and character is hit.
  const skip = Math.max(0, rayStart.subVectors(player.group.position, camera.position).dot(rayDir));
  rayStart.copy(camera.position).addScaledVector(rayDir, skip);
  const sight = world.raycast(rayStart, rayDir, RANGE, normal);
  hitPoint.copy(rayStart).addScaledVector(rayDir, bot.raycast(rayStart, rayDir, sight));

  player.muzzle.getWorldPosition(muzzlePoint);
  rayDir.subVectors(hitPoint, muzzlePoint);
  const reach = rayDir.length() + 0.05;
  rayDir.normalize();
  const wall = world.raycast(muzzlePoint, rayDir, reach, normal);
  const distance = bot.raycast(muzzlePoint, rayDir, wall);
  const hit = distance < wall ? bot.damage() : null;
  if (distance < reach) hitPoint.copy(muzzlePoint).addScaledVector(rayDir, distance);
  if (hit) {
    effects.impact(hitPoint, normal.copy(rayDir).negate(), false);
    effects.popup(hitPoint, hit.head);
    effects.hitSound(hit.head);
    hud.marker(hit.head);
    if (hit.killed && roundBreak <= 0) endRound(true);
  } else if (distance < reach) effects.impact(hitPoint, normal);
  effects.tracer(muzzlePoint, hitPoint);
  effects.shot();
  shake = Math.min(1, shake + (input.LT > 0.5 ? 0.45 : 0.7));
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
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
  last = now;
  controls.update();
  update(dt);
  renderer.render(scene, camera);
  hud.debug(now, input);
  controls.endFrame();
}
requestAnimationFrame(frame);
