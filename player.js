// Stylized tactical agent: procedural model, Fortnite-style movement and pose animation.
import * as THREE from 'three';
import { createWeapon } from './weapon.js';

const SPEED = { walk: 5.5, sprint: 9, crouch: 2.8, aim: 3.5 };
const JUMP_VELOCITY = 9.8, GRAVITY_UP = 28, GRAVITY_DOWN = 40;
const COYOTE = 0.1, BUFFER = 0.12, HIP_Y = 0.93;
const SLIDE_TIME = 0.7, SLIDE_SPEED = 13, SLIDE_COOLDOWN = 1;

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);   // frame-rate independent smoothing

function buildModel() {
  // Matte, flat-shaded paint: low segment counts give crisp angular planes.
  const mat = (color, roughness = 0.85, extra) => new THREE.MeshStandardMaterial({ color, roughness, flatShading: true, ...extra });
  const skin = mat(0xd99a75, 0.75), hair = mat(0x1d2233, 0.6), streak = mat(0x2fd4c4, 0.6);
  const jacket = mat(0x2c3a4f, 0.8, { side: THREE.DoubleSide }), accent = mat(0xff4d5a, 0.7), shirt = mat(0x14171f);
  const pants = mat(0x4a5158, 0.92), armor = mat(0x232830, 0.7), boot = mat(0x171a20, 0.65);
  const trim = mat(0xe8e4da, 0.8), lips = mat(0xa8555c, 0.7);

  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const tube = (top, bottom, length) => new THREE.CylinderGeometry(top, bottom, length, 7);
  const lathe = (profile, start = 0, length = Math.PI * 2) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 10, start, length);

  function part(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const orb = (parent, material, x, y, z, rx, ry = rx, rz = rx) => part(parent, ball, material, x, y, z, rx, ry, rz);
  const slab = (parent, material, x, y, z, w, h, d) => part(parent, box, material, x, y, z, w, h, d);
  function pivot(parent, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  const group = new THREE.Group();
  const hips = pivot(group, 0, HIP_Y, 0);
  orb(hips, pants, 0, 0, 0, 0.18, 0.13, 0.13);
  part(hips, tube(0.156, 0.174, 0.06), armor, 0, 0.09, 0, 1, 1, 0.74);
  slab(hips, accent, 0, 0.09, 0.128, 0.065, 0.045, 0.018);
  for (const x of [-0.12, 0.12]) slab(hips, boot, x, 0.065, 0.11, 0.055, 0.08, 0.045);

  const torso = pivot(hips, 0, 0.12, 0);
  part(torso, lathe([[0.152, -0.03], [0.122, 0.1], [0.14, 0.24], [0.168, 0.35], [0.16, 0.44], [0.11, 0.5], [0.04, 0.53]]), shirt, 0, 0, 0, 1, 1, 0.68);
  // Cropped jacket, open down the front (the lathe seam faces +Z), with a high collar.
  part(torso, lathe([[0.155, 0.17], [0.166, 0.24], [0.19, 0.35], [0.19, 0.46], [0.135, 0.52], [0.07, 0.55]], 0.45, Math.PI * 2 - 0.9), jacket, 0, 0, 0, 1, 1, 0.74);
  part(torso, lathe([[0.075, 0.52], [0.092, 0.6]], 0.7, Math.PI * 2 - 1.4), jacket, 0, 0, 0, 1, 1, 0.85);
  part(torso, tube(0.048, 0.056, 0.11), skin, 0, 0.555, 0);
  slab(torso, armor, 0, 0.25, 0.1, 0.17, 0.09, 0.045);                 // chest rig
  slab(torso, accent, -0.095, 0.39, 0.128, 0.055, 0.028, 0.012);       // team patch
  slab(torso, armor, 0, 0.34, -0.14, 0.19, 0.2, 0.06);                 // back plate
  slab(torso, accent, 0, 0.4, -0.174, 0.12, 0.025, 0.012);

  const head = pivot(torso, 0, 0.6, 0);
  orb(head, skin, 0, 0.125, 0, 0.126, 0.148, 0.13);
  for (const x of [-0.045, 0.045]) {
    slab(head, boot, x, 0.133, 0.122, 0.032, 0.017, 0.012);
    slab(head, hair, x, 0.168, 0.123, 0.048, 0.012, 0.014).rotation.z = Math.sign(x) * 0.14;
  }
  orb(head, skin, 0, 0.095, 0.127, 0.014, 0.022, 0.018);
  slab(head, lips, 0, 0.052, 0.114, 0.046, 0.013, 0.014);
  // Asymmetric bob: angular cap, swept fringe, longer left side with a teal streak.
  part(head, new THREE.SphereGeometry(0.152, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.145, -0.008).rotation.x = -0.4;
  orb(head, hair, 0, 0.13, -0.048, 0.146, 0.135, 0.11);
  slab(head, hair, 0.035, 0.228, 0.105, 0.17, 0.045, 0.05).rotation.z = -0.3;
  slab(head, hair, 0.128, 0.13, -0.01, 0.035, 0.12, 0.13);
  slab(head, armor, 0.149, 0.115, 0.025, 0.018, 0.05, 0.04);           // earpiece
  const lock = pivot(head, -0.128, 0.19, 0);
  slab(lock, hair, 0, -0.095, 0, 0.042, 0.21, 0.13);
  slab(lock, streak, -0.024, -0.11, 0.035, 0.01, 0.17, 0.028);

  function arm(side) {
    const shoulder = pivot(torso, side * 0.222, 0.45, 0);
    orb(shoulder, jacket, 0, 0, 0, 0.074);
    slab(shoulder, accent, side * 0.062, -0.07, 0, 0.018, 0.045, 0.085);
    part(shoulder, tube(0.064, 0.048, 0.27), jacket, 0, -0.135, 0);
    const elbow = pivot(shoulder, 0, -0.27, 0);
    orb(elbow, armor, 0, 0, 0, 0.052);
    part(elbow, tube(0.052, 0.042, 0.17), jacket, 0, -0.085, 0);
    part(elbow, tube(0.047, 0.042, 0.06), armor, 0, -0.165, 0);
    part(elbow, tube(0.032, 0.028, 0.04), skin, 0, -0.205, 0);
    orb(elbow, boot, 0, -0.248, 0.004, 0.038, 0.045, 0.044);           // fingerless glove
    orb(elbow, skin, 0, -0.29, 0.008, 0.026, 0.032, 0.03);
    return { shoulder, elbow, side };
  }
  function leg(side) {
    const hip = pivot(hips, side * 0.095, 0, 0);
    part(hip, tube(0.092, 0.064, 0.43), pants, 0, -0.215, 0);
    if (side < 0) {                                                    // thigh pouch and strap
      part(hip, tube(0.084, 0.082, 0.035), boot, 0, -0.17, 0);
      slab(hip, armor, -0.088, -0.19, 0, 0.05, 0.13, 0.095);
      slab(hip, accent, -0.116, -0.15, 0, 0.008, 0.02, 0.07);
    } else slab(hip, armor, 0.075, -0.25, 0, 0.022, 0.12, 0.08);
    const knee = pivot(hip, 0, -0.43, 0);
    orb(knee, pants, 0, 0, 0, 0.065);
    slab(knee, armor, 0, -0.005, 0.058, 0.095, 0.11, 0.035);           // knee pad
    part(knee, tube(0.065, 0.053, 0.25), pants, 0, -0.125, 0);
    part(knee, tube(0.082, 0.072, 0.22), boot, 0, -0.34, 0);
    part(knee, tube(0.087, 0.087, 0.03), accent, 0, -0.245, 0);
    slab(knee, boot, 0, -0.435, 0.045, 0.14, 0.08, 0.24);
    slab(knee, trim, 0, -0.481, 0.05, 0.15, 0.034, 0.26);
    return { hip, knee, side };
  }

  return { group, hips, torso, head, lock, arms: [arm(-1), arm(1)], legs: [leg(-1), leg(1)] };
}

// `collide(position)` may push the position out of walls; it returns the floor height there.
export function createPlayer({ collide } = {}) {
  const model = buildModel();
  const { group, hips, torso, head, lock, arms, legs } = model;
  group.rotation.y = Math.PI;

  // Rifle in the right hand (side -1, as the character faces +Z).
  const weapon = createWeapon();
  weapon.root.position.set(0, -0.262, 0.004);
  weapon.root.scale.setScalar(1.45);
  arms[0].elbow.add(weapon.root);
  const aimQuat = new THREE.Quaternion(), chain = new THREE.Quaternion(), aimEuler = new THREE.Euler();
  let combat = 0, raise = 0, fired = false;

  const state = {
    grounded: true, crouching: false, sprinting: false, aiming: false,
    speed: 0, velY: 0, crouchAmount: 0, sliding: false, slideAmount: 0,
  };
  const velocity = new THREE.Vector3();
  const wish = new THREE.Vector3();
  const slideDir = new THREE.Vector3();
  let slideTime = 0, slideWait = 0;
  let coyote = 0, buffer = 0, phase = 0, time = 0, air = 0, crouchWasDown = false;

  function move(dt, input, cameraYaw) {
    const crouchDown = input.B;
    if (crouchDown && !crouchWasDown && !state.sliding && !input.slideTap) state.crouching = !state.crouching;
    crouchWasDown = crouchDown;

    const sin = Math.sin(cameraYaw), cos = Math.cos(cameraYaw);
    // Forward is (-sin, -cos); right is (cos, -sin).
    wish.set(cos * input.moveX - sin * input.moveY, 0, -sin * input.moveX - cos * input.moveY);
    const pushing = wish.lengthSq() > 0.01;

    slideWait -= dt;
    if (input.slideTap && state.grounded && !state.sliding && slideWait <= 0 && (pushing || state.speed > 2.5)) {
      slideDir.copy(pushing ? wish : velocity).setY(0).normalize();
      state.sliding = true;
      slideTime = 0;
    }

    const reloading = weapon.ammo.reloading;
    state.aiming = input.LT > 0.5 && !reloading;
    const firing = input.RT > 0.4 && !reloading;
    combat = reloading ? 0 : firing || state.aiming ? 0.7 : Math.max(0, combat - dt);
    // Shift is hold-to-sprint; L3 is a stick click, so on a pad it latches until you stop.
    const latched = state.sprinting && input.mode === 'gamepad' && !state.crouching;
    state.sprinting = pushing && !state.sliding && !state.aiming && !firing && (input.L3 || latched);
    if (state.sprinting) state.crouching = false;

    const max = state.crouching ? SPEED.crouch : state.aiming ? SPEED.aim : state.sprinting ? SPEED.sprint : SPEED.walk;
    const k = ease(state.grounded ? 14 : 4, dt);
    velocity.x += (wish.x * max - velocity.x) * k;
    velocity.z += (wish.z * max - velocity.z) * k;
    if (state.sliding) {
      // Burst, then ease down to crouch speed.
      slideTime += dt;
      const left = Math.max(0, 1 - slideTime / SLIDE_TIME);
      const speed = SPEED.crouch + (SLIDE_SPEED - SPEED.crouch) * left * Math.sqrt(left);
      velocity.x = slideDir.x * speed;
      velocity.z = slideDir.z * speed;
      state.crouching = true;
      if (left <= 0) {
        state.sliding = state.crouching = false;   // stand straight back up
        slideWait = SLIDE_COOLDOWN;
      }
    }
    group.position.x += velocity.x * dt;
    group.position.z += velocity.z * dt;

    // Turn to face travel, or stay locked to the camera while aiming.
    const facing = state.aiming || combat > 0;
    if (facing || pushing) {
      const want = facing ? cameraYaw + Math.PI : Math.atan2(wish.x, wish.z);
      const diff = Math.atan2(Math.sin(want - group.rotation.y), Math.cos(want - group.rotation.y));
      group.rotation.y += diff * ease(facing ? 22 : 13, dt);
    }

    state.velY -= (state.velY > 0 ? GRAVITY_UP : GRAVITY_DOWN) * dt;
    group.position.y += state.velY * dt;
    const floor = collide ? collide(group.position) : 0;
    state.grounded = group.position.y <= floor && state.velY <= 0;
    if (state.grounded) {
      group.position.y = floor;
      state.velY = 0;
    }
    coyote = state.grounded ? COYOTE : coyote - dt;
    buffer = input.jumpPressed ? BUFFER : buffer - dt;
    if (buffer > 0 && coyote > 0) {
      state.velY = JUMP_VELOCITY;
      state.grounded = state.crouching = false;
      coyote = buffer = 0;
      if (state.sliding) slideWait = SLIDE_COOLDOWN;
      state.sliding = false;
    }
    state.speed = Math.hypot(velocity.x, velocity.z);
  }

  function animate(dt) {
    time += dt;
    state.crouchAmount += ((state.crouching ? 1 : 0) - state.crouchAmount) * ease(14, dt);
    air += ((state.grounded ? 0 : 1) - air) * ease(16, dt);
    const c = state.crouchAmount;
    state.slideAmount += ((state.sliding ? 1 : 0) - state.slideAmount) * ease(18, dt);
    const sl = state.slideAmount;
    hips.rotation.set(-0.38 * sl, 0, 0.16 * sl);   // lean back with a slight tilt
    const stride = Math.min(state.speed / SPEED.walk, 1.35) * (1 - sl);
    const backwards = velocity.x * Math.sin(group.rotation.y) + velocity.z * Math.cos(group.rotation.y) < -0.5;
    phase += dt * state.speed * (state.crouching ? 2.8 : 1.9) * (backwards ? -1 : 1);
    const swing = Math.sin(phase);
    const breathe = Math.sin(time * 2.2) * (1 - Math.min(stride, 1));

    hips.position.y = HIP_Y - c * 0.29 - sl * 0.2 + Math.abs(Math.cos(phase)) * 0.05 * stride * (1 - air) + breathe * 0.006;
    torso.rotation.x = c * 0.4 + stride * (state.sprinting ? 0.22 : 0.06);
    torso.rotation.y = lerp(-0.35 + swing * 0.05 * stride, -0.5, raise);   // left shoulder forward
    head.rotation.y = -torso.rotation.y;
    torso.scale.y = 1 + breathe * 0.012;
    head.rotation.x = -torso.rotation.x * 0.7;
    lock.rotation.x = stride * 0.22 + air * 0.2 + Math.sin(phase * 2) * 0.06 * stride;
    lock.rotation.z = -air * 0.2 + swing * 0.06 * stride + breathe * 0.015;

    for (let i = 0; i < 2; i++) {
      const leg = legs[i];
      const s = swing * leg.side;
      let hipX = s * 0.75 * stride * (1 - c * 0.5);
      let kneeX = Math.max(0, Math.cos(phase) * leg.side) * 1.1 * stride;
      hipX = lerp(hipX, hipX - 0.9, c);
      kneeX = lerp(kneeX, kneeX + 1.7, c);
      leg.hip.rotation.x = lerp(hipX, leg.side < 0 ? -0.8 : -0.15, air);
      leg.knee.rotation.x = lerp(kneeX, leg.side < 0 ? 1.3 : 0.7, air);
      // Slide: one leg leads, the other folds underneath.
      leg.hip.rotation.x = lerp(leg.hip.rotation.x, leg.side < 0 ? -1.15 : -0.55, sl);
      leg.knee.rotation.x = lerp(leg.knee.rotation.x, leg.side < 0 ? 0.35 : 1.9, sl);

      const arm = arms[i];
      arm.shoulder.rotation.x = lerp(-s * 0.75 * stride, -0.5, air);
      arm.shoulder.rotation.z = arm.side * lerp(0.08 + breathe * 0.02, 0.75, air);
      arm.elbow.rotation.x = -0.15 - stride * (state.sprinting ? 1.1 : 0.45) - c * 0.6;
    }
  }

  // Low-ready by default (muzzle down at her side), raised to the shoulder to aim or fire.
  function hold(dt, input, pitch) {
    raise += ((combat > 0 ? 1 : 0) - raise) * ease(18, dt);
    const [right, left] = arms;
    const look = pitch * raise;
    // Running adds a light bob to both arms; it fades out as the rifle comes up.
    const bob = Math.sin(phase * 2) * 0.06 * Math.min(state.speed / SPEED.walk, 1.3) * (1 - raise) * (1 - air);
    // Low-ready is carried in the right hand at her side; the left swings, then joins to aim.
    right.shoulder.rotation.x = lerp(-0.15 + bob, -0.9 + look * 0.8, raise);
    right.shoulder.rotation.z = lerp(-0.25, 0.35, raise);
    right.elbow.rotation.x = lerp(-0.9, -1.2, raise);
    left.shoulder.rotation.x = lerp(left.shoulder.rotation.x * 0.6, -1.5 + look * 0.8, raise);
    left.shoulder.rotation.z = lerp(left.shoulder.rotation.z, -0.3, raise);
    left.elbow.rotation.x = lerp(left.elbow.rotation.x, 0, raise);

    fired = weapon.update(dt, input.RT > 0.4 && raise > 0.6, state.aiming ? 1 : 0,
      state.grounded ? state.speed / SPEED.walk : 0, phase, time, input.reloadPressed);

    // Cancel the arm and torso rotations so the barrel stays true.
    chain.copy(hips.quaternion).multiply(torso.quaternion).multiply(right.shoulder.quaternion).multiply(right.elbow.quaternion).invert();
    aimQuat.setFromEuler(aimEuler.set(lerp(0.7, pitch, raise), -0.5 * (1 - raise), 0));
    weapon.root.quaternion.copy(chain).multiply(aimQuat);
  }

  function update(dt, input, cameraYaw, cameraPitch = 0) {
    move(dt, input, cameraYaw);
    animate(dt);
    hold(dt, input, cameraPitch);
  }

  return { group, update, getState: () => state, muzzle: weapon.muzzle, ammo: weapon.ammo, hasFired: () => fired };
}
