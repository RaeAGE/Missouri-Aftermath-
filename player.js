// Stylized woman: procedural model, Fortnite-style movement and pose animation.
import * as THREE from 'three';

const SPEED = { walk: 5.5, sprint: 9, crouch: 2.8, aim: 3.5 };
const JUMP_VELOCITY = 9.8, GRAVITY_UP = 28, GRAVITY_DOWN = 40;
const COYOTE = 0.1, BUFFER = 0.12, HIP_Y = 0.93;

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);   // frame-rate independent smoothing

function buildModel() {
  // Roughness contrast: matte cotton and denim against satin leather and hair.
  const mat = (color, roughness, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const skin = mat(0xeeb28c, 0.65), hair = mat(0x8a4a20, 0.42), jacket = mat(0xb92f3b, 0.4, { side: THREE.DoubleSide });
  const tank = mat(0xf5f1e6, 0.9), jeans = mat(0x35598f, 0.92), leather = mat(0x5a3521, 0.48);
  const dark = mat(0x24170f, 0.6), lips = mat(0xc4606a, 0.45), gold = mat(0xe0b24a, 0.3, { metalness: 0.45 });

  const ball = new THREE.SphereGeometry(1, 16, 12);
  const tube = (top, bottom, length) => new THREE.CylinderGeometry(top, bottom, length, 12);
  const lathe = (profile, start = 0, length = Math.PI * 2) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 20, start, length);

  function part(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const orb = (parent, material, x, y, z, rx, ry = rx, rz = rx) => part(parent, ball, material, x, y, z, rx, ry, rz);
  function pivot(parent, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  const group = new THREE.Group();
  const hips = pivot(group, 0, HIP_Y, 0);
  orb(hips, jeans, 0, 0, 0, 0.175, 0.125, 0.125);
  part(hips, tube(0.152, 0.17, 0.055), leather, 0, 0.09, 0, 1, 1, 0.72);
  part(hips, new THREE.BoxGeometry(0.06, 0.045, 0.015), gold, 0, 0.09, 0.12);

  const torso = pivot(hips, 0, 0.12, 0);
  part(torso, lathe([[0.152, -0.03], [0.122, 0.1], [0.14, 0.24], [0.168, 0.35], [0.16, 0.44], [0.11, 0.5], [0.04, 0.53]]), tank, 0, 0, 0, 1, 1, 0.68);
  // Cropped jacket, open down the front (the lathe seam faces +Z).
  part(torso, lathe([[0.15, 0.15], [0.158, 0.23], [0.184, 0.35], [0.182, 0.45], [0.13, 0.51], [0.065, 0.545]], 0.55, Math.PI * 2 - 1.1), jacket, 0, 0, 0, 1, 1, 0.72);
  part(torso, tube(0.048, 0.056, 0.11), skin, 0, 0.555, 0);

  const head = pivot(torso, 0, 0.6, 0);
  orb(head, skin, 0, 0.125, 0, 0.128, 0.148, 0.132);
  for (const x of [-0.047, 0.047]) {
    orb(head, dark, x, 0.135, 0.123, 0.017, 0.013, 0.008);
    part(head, new THREE.BoxGeometry(0.045, 0.01, 0.012), hair, x, 0.17, 0.124);
  }
  orb(head, skin, 0, 0.1, 0.13, 0.015, 0.022, 0.018);
  orb(head, lips, 0, 0.055, 0.118, 0.033, 0.012, 0.012);
  // Sculpted hair: tilted crown cap, back volume, side locks and a swept fringe.
  part(head, new THREE.SphereGeometry(0.148, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.145, -0.005).rotation.x = -0.45;
  orb(head, hair, 0, 0.135, -0.045, 0.138, 0.13, 0.115);
  const lock = new THREE.CapsuleGeometry(0.024, 0.12, 4, 8);
  for (const side of [-1, 1]) part(head, lock, hair, side * 0.128, 0.11, 0.025).rotation.z = side * 0.08;
  orb(head, hair, 0.045, 0.238, 0.09, 0.095, 0.035, 0.05).rotation.z = -0.3;

  const ponytail = pivot(head, 0, 0.225, -0.14);
  part(ponytail, new THREE.TorusGeometry(0.038, 0.016, 8, 14), jacket, 0, 0, -0.02);
  const tail = lathe([[0.001, -0.42], [0.028, -0.36], [0.062, -0.24], [0.072, -0.13], [0.05, -0.03], [0.001, 0.025]]);
  part(ponytail, tail, hair, 0, -0.01, -0.055, 1, 1, 0.75).rotation.x = 0.12;

  function arm(side) {
    const shoulder = pivot(torso, side * 0.222, 0.45, 0);
    orb(shoulder, jacket, 0, 0, 0, 0.07);
    part(shoulder, tube(0.064, 0.048, 0.27), jacket, 0, -0.135, 0);
    const elbow = pivot(shoulder, 0, -0.27, 0);
    orb(elbow, jacket, 0, 0, 0, 0.049);
    part(elbow, tube(0.049, 0.04, 0.17), jacket, 0, -0.085, 0);
    part(elbow, tube(0.044, 0.044, 0.03), leather, 0, -0.175, 0);
    part(elbow, tube(0.034, 0.028, 0.05), skin, 0, -0.205, 0);
    orb(elbow, skin, 0, -0.262, 0.004, 0.032, 0.055, 0.04);
    return { shoulder, elbow, side };
  }
  function leg(side) {
    const hip = pivot(hips, side * 0.095, 0, 0);
    part(hip, tube(0.09, 0.062, 0.43), jeans, 0, -0.215, 0);
    const knee = pivot(hip, 0, -0.43, 0);
    orb(knee, jeans, 0, 0, 0, 0.063);
    part(knee, tube(0.063, 0.05, 0.25), jeans, 0, -0.125, 0);
    part(knee, tube(0.074, 0.06, 0.22), leather, 0, -0.345, 0);
    part(knee, tube(0.082, 0.082, 0.035), dark, 0, -0.245, 0);
    orb(knee, leather, 0, -0.437, 0.05, 0.072, 0.055, 0.135);
    part(knee, new THREE.BoxGeometry(0.13, 0.03, 0.24), dark, 0, -0.482, 0.045);
    return { hip, knee, side };
  }

  return { group, hips, torso, head, ponytail, arms: [arm(-1), arm(1)], legs: [leg(-1), leg(1)] };
}

// `collide(position)` may push the position out of walls; it returns the floor height there.
export function createPlayer({ collide } = {}) {
  const model = buildModel();
  const { group, hips, torso, head, ponytail, arms, legs } = model;
  group.rotation.y = Math.PI;

  const state = {
    grounded: true, crouching: false, sprinting: false, aiming: false,
    speed: 0, velY: 0, crouchAmount: 0,
  };
  const velocity = new THREE.Vector3();
  const wish = new THREE.Vector3();
  let coyote = 0, buffer = 0, phase = 0, time = 0, air = 0, crouchWasDown = false;

  function move(dt, input, cameraYaw) {
    const crouchDown = input.B || input.R3;
    if (crouchDown && !crouchWasDown) state.crouching = !state.crouching;
    crouchWasDown = crouchDown;

    const sin = Math.sin(cameraYaw), cos = Math.cos(cameraYaw);
    // Forward is (-sin, -cos); right is (cos, -sin).
    wish.set(cos * input.moveX - sin * input.moveY, 0, -sin * input.moveX - cos * input.moveY);
    const pushing = wish.lengthSq() > 0.01;

    state.aiming = input.LT > 0.5;
    // Shift is hold-to-sprint; L3 is a stick click, so on a pad it latches until you stop.
    const latched = state.sprinting && input.mode === 'gamepad' && !state.crouching;
    state.sprinting = pushing && !state.aiming && (input.L3 || latched);
    if (state.sprinting) state.crouching = false;

    const max = state.crouching ? SPEED.crouch : state.aiming ? SPEED.aim : state.sprinting ? SPEED.sprint : SPEED.walk;
    const k = ease(state.grounded ? 14 : 4, dt);
    velocity.x += (wish.x * max - velocity.x) * k;
    velocity.z += (wish.z * max - velocity.z) * k;
    group.position.x += velocity.x * dt;
    group.position.z += velocity.z * dt;

    // Turn to face travel, or stay locked to the camera while aiming.
    if (state.aiming || pushing) {
      const want = state.aiming ? cameraYaw + Math.PI : Math.atan2(wish.x, wish.z);
      const diff = Math.atan2(Math.sin(want - group.rotation.y), Math.cos(want - group.rotation.y));
      group.rotation.y += diff * ease(state.aiming ? 22 : 13, dt);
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
    }
    state.speed = Math.hypot(velocity.x, velocity.z);
  }

  function animate(dt) {
    time += dt;
    state.crouchAmount += ((state.crouching ? 1 : 0) - state.crouchAmount) * ease(14, dt);
    air += ((state.grounded ? 0 : 1) - air) * ease(16, dt);
    const c = state.crouchAmount;
    const stride = Math.min(state.speed / SPEED.walk, 1.35);
    const backwards = velocity.x * Math.sin(group.rotation.y) + velocity.z * Math.cos(group.rotation.y) < -0.5;
    phase += dt * state.speed * (state.crouching ? 2.8 : 1.9) * (backwards ? -1 : 1);
    const swing = Math.sin(phase);
    const breathe = Math.sin(time * 2.2) * (1 - Math.min(stride, 1));

    hips.position.y = HIP_Y - c * 0.29 + Math.abs(Math.cos(phase)) * 0.05 * stride * (1 - air) + breathe * 0.006;
    torso.rotation.x = c * 0.4 + stride * (state.sprinting ? 0.22 : 0.06);
    torso.rotation.y = swing * 0.1 * stride;
    torso.scale.y = 1 + breathe * 0.012;
    head.rotation.x = -torso.rotation.x * 0.7;
    ponytail.rotation.x = 0.15 + stride * 0.5 + air * 0.4 + Math.sin(phase * 2) * 0.12 * stride;
    ponytail.rotation.z = swing * 0.2 * stride + breathe * 0.03;

    for (let i = 0; i < 2; i++) {
      const leg = legs[i];
      const s = swing * leg.side;
      let hipX = s * 0.75 * stride * (1 - c * 0.5);
      let kneeX = Math.max(0, Math.cos(phase) * leg.side) * 1.1 * stride;
      hipX = lerp(hipX, hipX - 0.9, c);
      kneeX = lerp(kneeX, kneeX + 1.7, c);
      leg.hip.rotation.x = lerp(hipX, leg.side < 0 ? -0.8 : -0.15, air);
      leg.knee.rotation.x = lerp(kneeX, leg.side < 0 ? 1.3 : 0.7, air);

      const arm = arms[i];
      arm.shoulder.rotation.x = lerp(-s * 0.75 * stride, -0.5, air);
      arm.shoulder.rotation.z = arm.side * lerp(0.08 + breathe * 0.02, 0.75, air);
      arm.elbow.rotation.x = -0.15 - stride * (state.sprinting ? 1.1 : 0.45) - c * 0.6;
    }
  }

  function update(dt, input, cameraYaw) {
    move(dt, input, cameraYaw);
    animate(dt);
  }

  return { group, update, getState: () => state };
}
