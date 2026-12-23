import * as THREE from 'three';
import { createControls } from './controls.js';
import { createPlayer } from './player.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fd3ff);
scene.fog = new THREE.Fog(0x8fd3ff, 45, 110);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);

// Lights: one shadow caster that follows the player.
scene.add(new THREE.HemisphereLight(0xffffff, 0x5a7a4a, 1.6));
const sun = new THREE.DirectionalLight(0xfff2d6, 2.0);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
scene.add(sun, sun.target);
const SUN_OFFSET = new THREE.Vector3(12, 24, 8);

// Procedural grid ground (one tile = 2 m).
const HALF = 50;
function gridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#7ccf5a'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#86da63'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
  g.strokeStyle = '#eaffd8'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(HALF, HALF);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshLambertMaterial({ map: gridTexture() }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Test blocks: [x, z, width, height, depth, colour]
const BLOCKS = [
  [6, -6, 3, 2, 3, 0xff6b5a], [-7, -9, 2, 4, 2, 0xffc93c], [10, 5, 5, 1, 2, 0x5aa9ff],
  [-10, 6, 2, 2, 6, 0xb678ff], [0, -16, 8, 3, 2, 0xff8fc7], [15, -12, 3, 5, 3, 0x35d0ba],
  [-4, 12, 1.5, 0.8, 1.5, 0xff9f43],
];
const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), BLOCKS.length);
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  BLOCKS.forEach(([x, z, w, h, d, c], i) => {
    blocks.setMatrixAt(i, m.compose(p.set(x, h / 2, z), q, s.set(w, h, d)));
    blocks.setColorAt(i, col.set(c));
  });
}
blocks.castShadow = blocks.receiveShadow = true;
scene.add(blocks);

const RADIUS = 0.35;

const controls = createControls(canvas);
const input = controls.state;
let yaw = 0, pitch = 0.15, aim = 0;

// Reused every frame: no allocations in the loop.
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const look = new THREE.Vector3();
const pivot = new THREE.Vector3();
const aimPoint = new THREE.Vector3();

// Push the player out of any block it overlaps; returns the floor height underneath.
function collide(pos) {
  let floor = 0;
  pos.x = THREE.MathUtils.clamp(pos.x, -HALF + 1, HALF - 1);
  pos.z = THREE.MathUtils.clamp(pos.z, -HALF + 1, HALF - 1);
  for (let i = 0; i < BLOCKS.length; i++) {
    const b = BLOCKS[i];
    const hw = b[2] / 2, h = b[3], hd = b[4] / 2;
    const dx = pos.x - b[0], dz = pos.z - b[1];
    const ox = hw + RADIUS - Math.abs(dx), oz = hd + RADIUS - Math.abs(dz);
    if (ox <= 0 || oz <= 0) continue;
    if (pos.y >= h - 0.25) floor = Math.max(floor, h);
    else if (ox < oz) pos.x += dx < 0 ? -ox : ox;
    else pos.z += dz < 0 ? -oz : oz;
  }
  return floor;
}

const player = createPlayer({ collide });
scene.add(player.group);

function update(dt) {
  const sensitivity = 1 - aim * 0.45;
  yaw -= (input.lookX * 2.8 * dt + input.lookDX * 0.0025) * sensitivity;
  pitch = THREE.MathUtils.clamp(pitch + (input.lookY * 1.8 * dt + input.lookDY * 0.0022) * sensitivity, -0.6, 1.2);
  player.update(dt, input, yaw);

  // Over-the-shoulder camera: behind and right; LT glides closer and narrows the view.
  aim += (input.LT - aim) * (1 - Math.exp(-12 * dt));
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  right.set(-forward.z, 0, forward.x);
  look.set(forward.x * Math.cos(pitch), -Math.sin(pitch), forward.z * Math.cos(pitch));
  pivot.copy(player.group.position).addScaledVector(right, 0.8 - aim * 0.15);
  pivot.y += 1.7 - player.getState().crouchAmount * 0.4;
  camera.position.copy(pivot).addScaledVector(look, -(4.2 - aim * 2.2));
  camera.position.y = Math.max(0.3, camera.position.y);
  aimPoint.copy(pivot).addScaledVector(look, 12);
  camera.lookAt(aimPoint);
  const fov = 65 - aim * 15;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  sun.target.position.copy(player.group.position);
  sun.position.copy(player.group.position).add(SUN_OFFSET);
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
