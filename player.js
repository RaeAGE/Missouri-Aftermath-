// Stylized low-poly woman: procedural model, Fortnite-style movement and pose animation.
import * as THREE from 'three';

const SPEED = { walk: 5.5, sprint: 9, crouch: 2.8, aim: 3.5 };
const JUMP_VELOCITY = 9.8, GRAVITY_UP = 28, GRAVITY_DOWN = 40;
const COYOTE = 0.1, BUFFER = 0.12, HIP_Y = 0.93;

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);   // frame-rate independent smoothing

function buildModel() {
  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  const skin = mat(0xf0b992), hair = mat(0x8a4b22), jacket = mat(0xc8323c), shirt = mat(0xf4f1e8);
  const jeans = mat(0x34578c), boots = mat(0x4a2f1f), dark = mat(0x2b1d16);

  function box(parent, material, w, h, d, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function pivot(parent, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  const group = new THREE.Group();
  const hips = pivot(group, 0, HIP_Y, 0);
  box(hips, jeans, 0.36, 0.18, 0.22, 0, 0.02, 0);
  box(hips, dark, 0.37, 0.05, 0.23, 0, 0.11, 0);

  const torso = pivot(hips, 0, 0.12, 0);
  box(torso, shirt, 0.3, 0.2, 0.2, 0, 0.1, 0);
  box(torso, jacket, 0.42, 0.34, 0.25, 0, 0.34, 0);
  box(torso, shirt, 0.1, 0.3, 0.02, 0, 0.34, 0.127);
  box(torso, skin, 0.11, 0.09, 0.11, 0, 0.55, 0);

  const head = pivot(torso, 0, 0.6, 0);
  box(head, skin, 0.27, 0.28, 0.26, 0, 0.13, 0);
  box(head, hair, 0.3, 0.09, 0.29, 0, 0.29, -0.005);
  box(head, hair, 0.3, 0.24, 0.08, 0, 0.16, -0.13);
  box(head, hair, 0.04, 0.2, 0.16, -0.145, 0.16, -0.03);
  box(head, hair, 0.04, 0.2, 0.16, 0.145, 0.16, -0.03);
  for (const x of [-0.065, 0.065]) box(head, dark, 0.045, 0.035, 0.012, x, 0.15, 0.132);
  box(head, jacket, 0.08, 0.02, 0.012, 0, 0.055, 0.132);
  const ponytail = pivot(head, 0, 0.24, -0.17);
  box(ponytail, dark, 0.1, 0.05, 0.08, 0, 0, 0);
  box(ponytail, hair, 0.13, 0.22, 0.11, 0, -0.11, -0.05);
  box(ponytail, hair, 0.09, 0.18, 0.08, 0, -0.29, -0.06);

  function arm(side) {
    const shoulder = pivot(torso, side * 0.27, 0.46, 0);
    box(shoulder, jacket, 0.12, 0.3, 0.14, 0, -0.12, 0);
    const elbow = pivot(shoulder, 0, -0.27, 0);
    box(elbow, jacket, 0.1, 0.2, 0.11, 0, -0.09, 0);
    box(elbow, skin, 0.08, 0.11, 0.09, 0, -0.245, 0);
    return { shoulder, elbow, side };
  }
  function leg(side) {
    const hip = pivot(hips, side * 0.1, 0, 0);
    box(hip, jeans, 0.15, 0.45, 0.17, 0, -0.21, 0);
    const knee = pivot(hip, 0, -0.43, 0);
    box(knee, jeans, 0.13, 0.28, 0.14, 0, -0.13, 0);
    box(knee, boots, 0.16, 0.24, 0.18, 0, -0.37, 0);
    box(knee, boots, 0.16, 0.1, 0.12, 0, -0.44, 0.12);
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
