import * as THREE from 'three';
import { createControls } from './controls.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';
import { createEffects } from './effects.js';
import { createTargets } from './targets.js';
import { createSettings } from './settings.js';
import { createBots } from './bots.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
const world = createWorld(scene);
const effects = createEffects(scene);
const targets = createTargets(scene);
const bots = createBots(scene, world);

// Player health, damage flash and hit marker.
const healthEl = document.getElementById('health');
const healthBar = document.getElementById('health-bar'), healthText = document.getElementById('health-text');
const hurtEl = document.getElementById('hurt'), markerEl = document.getElementById('marker');
const MAX_HP = 100, BOT_DAMAGE = 8, REGEN_DELAY = 4, REGEN = 25;
let hp = MAX_HP, shownHp = -1, calm = 0;

// Restarts a CSS animation; only called on hits.
function flash(el, className) {
  el.className = '';
  void el.offsetWidth;
  el.className = className;
}

function updateHealth(dt) {
  calm += dt;
  if (calm > REGEN_DELAY) hp = Math.min(MAX_HP, hp + REGEN * dt);
  const whole = Math.ceil(hp);
  if (whole === shownHp) return;
  shownHp = whole;
  healthText.textContent = whole;
  healthBar.style.transform = `scaleX(${whole / MAX_HP})`;
  healthEl.classList.toggle('low', whole <= 30);
}

// Called for every bot bullet.
function botShot(from, to, hitPlayer, hitWall, normal, distance) {
  effects.tracer(from, to, true);
  effects.shot(Math.max(0.08, 0.45 - distance * 0.012));
  if (hitWall) effects.impact(to, normal);
  if (!hitPlayer) return;
  hp -= BOT_DAMAGE;
  calm = 0;
  flash(hurtEl, 'on');
  if (hp <= 0) respawn();
}

// Out of health: back to the start, and the bots stand down for a moment.
function respawn() {
  hp = MAX_HP;
  player.group.position.set(0, 0, 0);
  player.group.rotation.y = Math.PI;
  yaw = 0;
  pitch = 0.15;
  bots.reset();
}

// Ammo readout: the page is touched only when something changes.
const ammoEl = document.getElementById('ammo');
const magEl = document.getElementById('ammo-mag'), reserveEl = document.getElementById('ammo-reserve');
let shownMag = -1, shownReload = false;
function updateAmmo() {
  const { mag, reserve, reloading } = player.ammo;
  if (mag !== shownMag) {
    shownMag = mag;
    magEl.textContent = mag;
    reserveEl.textContent = `/ ${reserve}`;
    ammoEl.classList.toggle('low', mag < 6);
  }
  if (reloading !== shownReload) {
    shownReload = reloading;
    ammoEl.classList.toggle('reloading', reloading);
    if (reloading) effects.reloadSound();
  }
}

// Range score, rewritten only when a shot is fired.
const scoreEl = document.getElementById('score');
let hits = 0, headshots = 0, streak = 0, score = 0;
function showScore() {
  scoreEl.textContent = `Hits ${hits} · Headshots ${headshots}\nStreak ${streak} · Score ${score}`;
}
showScore();

const controls = createControls(canvas);
const input = controls.state;
const settings = createSettings(document.getElementById('settings'), (v) => controls.setDeadzone(v.deadzone));
// What the game sees while the menu is open: nothing held.
const idle = {
  mode: 'gamepad', moveX: 0, moveY: 0, lookX: 0, lookY: 0, lookDX: 0, lookDY: 0, LT: 0, RT: 0,
  B: false, L3: false, jumpPressed: false, slideTap: false, reloadPressed: false,
};
let yaw = 0, pitch = 0.15, aim = 0, shake = 0, clock = 0;
const RANGE = 120;

// Reused every frame: no allocations in the loop.
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const look = new THREE.Vector3();
const pivot = new THREE.Vector3();
const aimPoint = new THREE.Vector3();
const rayDir = new THREE.Vector3(), rayStart = new THREE.Vector3(), hitPoint = new THREE.Vector3();
const muzzlePoint = new THREE.Vector3(), normal = new THREE.Vector3();

const player = createPlayer({ collide: world.collide });
scene.add(player.group);

function update(dt) {
  const game = settings.update(input, dt) ? idle : input;
  idle.mode = input.mode;
  const { look: stickSpeed, mouse: mouseSpeed, ads, invertY } = settings.values;
  const sensitivity = 1 - aim * (1 - ads), flip = invertY ? -1 : 1;
  yaw -= (game.lookX * 2.8 * stickSpeed * dt + game.lookDX * 0.0025 * mouseSpeed) * sensitivity;
  const tip = game.lookY * 1.8 * stickSpeed * dt + game.lookDY * 0.0022 * mouseSpeed;
  pitch = THREE.MathUtils.clamp(pitch + tip * flip * sensitivity, -0.6, 1.2);
  player.update(dt, game, yaw, pitch);

  updateAmmo();

  // Over-the-shoulder camera: behind and right; LT glides closer and narrows the view.
  aim += ((player.ammo.reloading ? 0 : game.LT) - aim) * (1 - Math.exp(-12 * dt));
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  right.set(-forward.z, 0, forward.x);
  look.set(forward.x * Math.cos(pitch), -Math.sin(pitch), forward.z * Math.cos(pitch));
  pivot.copy(player.group.position).addScaledVector(right, 0.8 - aim * 0.15);
  pivot.y += 1.7 - player.getState().crouchAmount * 0.4 - player.getState().slideAmount * 0.3;
  camera.position.copy(pivot).addScaledVector(look, -(4.2 - aim * 2.2));
  camera.position.y = Math.max(0.3, camera.position.y);
  aimPoint.copy(pivot).addScaledVector(look, 12);
  camera.lookAt(aimPoint);
  camera.rotateZ(player.getState().slideAmount * 0.035);
  const fov = 65 - aim * 15;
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

  targets.update(dt);
  effects.update(dt);
  if (game !== idle) {   // bots and regeneration pause with the settings menu
    bots.update(dt, player.group.position, player.getState().crouchAmount, botShot);
    updateHealth(dt);
  }
  world.update(dt, player.group.position);
}

// Find what the crosshair covers, then trace from the muzzle so nearby cover still blocks shots.
function shoot() {
  rayDir.subVectors(aimPoint, camera.position).normalize();
  // Start level with the player, so nothing between camera and character is hit.
  const skip = Math.max(0, rayStart.subVectors(player.group.position, camera.position).dot(rayDir));
  rayStart.copy(camera.position).addScaledVector(rayDir, skip);
  const sight = world.raycast(rayStart, rayDir, RANGE, normal);
  hitPoint.copy(rayStart).addScaledVector(rayDir, bots.raycast(rayStart, rayDir, targets.raycast(rayStart, rayDir, sight)));

  player.muzzle.getWorldPosition(muzzlePoint);
  rayDir.subVectors(hitPoint, muzzlePoint);
  const reach = rayDir.length() + 0.05;
  rayDir.normalize();
  const wall = world.raycast(muzzlePoint, rayDir, reach, normal);
  const range = targets.raycast(muzzlePoint, rayDir, wall);
  const distance = bots.raycast(muzzlePoint, rayDir, range);
  // A bot in front of a range target takes the bullet.
  const hit = distance < range ? bots.damage() : targets.damage();
  if (distance < reach) hitPoint.copy(muzzlePoint).addScaledVector(rayDir, distance);
  if (hit) {
    effects.impact(hitPoint, normal.copy(rayDir).negate(), false);
    effects.popup(hitPoint, hit.head);
    effects.hitSound(hit.head);
    flash(markerEl, hit.head ? 'head' : 'body');
    hits++;
    streak++;
    if (hit.head) headshots++;
    score += hit.head ? 25 : 10;
  } else {
    if (distance < reach) effects.impact(hitPoint, normal);
    streak = 0;
  }
  showScore();
  effects.tracer(muzzlePoint, hitPoint);
  effects.shot();
  shake = Math.min(1, shake + (input.LT > 0.5 ? 0.45 : 0.7));
}

// Debug HUD
const debugEl = document.getElementById('debug');
const fpsEl = document.getElementById('hud-fps');
const inputEl = document.getElementById('hud-input');
const buttonsEl = document.getElementById('hud-buttons');
debugEl.addEventListener('click', () => debugEl.classList.toggle('collapsed'));
let frames = 0, hudTime = performance.now();
const SHOWN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'L3', 'R3', 'dpadUp', 'dpadDown', 'dpadLeft', 'dpadRight'];
let seen = 0;   // bitmask, so a quick tap between HUD refreshes still shows

function updateHud(now) {
  frames++;
  for (let i = 0; i < SHOWN.length; i++) if (input[SHOWN[i]]) seen |= 1 << i;
  if (now - hudTime < 250) return;
  fpsEl.textContent = `FPS ${Math.round((frames * 1000) / (now - hudTime))}`;
  inputEl.textContent = `Input: ${input.mode}`;
  const names = SHOWN.filter((_, i) => seen & (1 << i)).join(' ').replace(/dpad/g, 'D-');
  seen = 0;
  const pad = input.pad;
  if (pad) {
    const pressed = pad.buttons.map((b, i) => (b.pressed || b.value > 0.5 ? i : -1)).filter((i) => i >= 0);
    buttonsEl.textContent = `Buttons: ${names || '-'} | Axes ${pad.axes.map((a, i) => `${i}:${a.toFixed(2)}`).join(' ')} | Pressed: ${pressed.join(',') || '-'} | Last: ${input.lastButton < 0 ? '-' : input.lastButton} | ${pad.mapping || 'non-standard'}`;
  } else {
    buttonsEl.textContent = `Buttons: ${names || '-'} | No gamepad detected (press any button)`;
  }
  frames = 0; hudTime = now;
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
  if (input.toggleDebug) debugEl.classList.toggle('collapsed');
  update(dt);
  renderer.render(scene, camera);
  updateHud(now);
  controls.endFrame();
}
requestAnimationFrame(frame);
