// Player agent: Fortnite-style movement and pose animation.
import * as THREE from 'three';
import { createWeapon } from './weapon.js';
import { createAgent, HIP_Y } from './agent.js';
import { createHealth } from './health.js';

const SPEED = { walk: 5.5, sprint: 9, crouch: 2.8, aim: 3.5 };
const JUMP_VELOCITY = 9.8, GRAVITY_UP = 28, GRAVITY_DOWN = 40;
const COYOTE = 0.1, BUFFER = 0.12;
const SLIDE_SPEED = 12.5, SLIDE_FLOOR = 4.5, FRICTION = 3.2, SLIDE_TIME = 0.65, SLIDE_COOLDOWN = 0.4;
const SLIDE_ENTRY = SPEED.sprint * 0.85, SLIDE_EXIT = SPEED.walk;   // speeds that start and end a slide
const TAP_WAIT = 0.26;   // just over the double-tap window in controls.js
const DROP = 0.1, RISE = 0.2;   // seconds of the slide spent getting down and back up
const STAMINA = 100, DRAIN = 120, REST = 1.2, RECOVER = 22, READY = 30;

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);   // frame-rate independent smoothing

// `collide(position)` may push the position out of walls; it returns the floor height there.
export function createPlayer({ collide } = {}) {
  const model = createAgent();
  const health = createHealth();
  let fall = 0;
  const { group, hips, torso, head, lock, arms, legs } = model;
  group.rotation.y = Math.PI;
  group.rotation.order = 'YXZ';   // turn first, then fall backwards

  // Rifle in the right hand (side -1, as the character faces +Z).
  const weapon = createWeapon();
  weapon.root.position.set(0, -0.262, 0.004);
  weapon.root.scale.setScalar(1.45);
  arms[0].elbow.add(weapon.root);
  const aimQuat = new THREE.Quaternion(), chain = new THREE.Quaternion(), aimEuler = new THREE.Euler();
  let combat = 0, raise = 0, fired = false;

  const state = {
    grounded: true, crouching: false, sprinting: false, aiming: false,
    speed: 0, velY: 0, crouchAmount: 0, sliding: false, slideAmount: 0, slideKick: 0,
    stamina: STAMINA, winded: false,   // winded: spent and not yet recovered
  };
  const velocity = new THREE.Vector3();
  const wish = new THREE.Vector3();
  const slideDir = new THREE.Vector3();
  let slideTime = 0, slideWait = 0, rest = 0, primed = false, pending = 0, carry = false, slideFrom = 0, slideEnd = 0;
  let coyote = 0, buffer = 0, phase = 0, time = 0, air = 0, crouchWasDown = false;

  function move(dt, input, cameraYaw) {

    const sin = Math.sin(cameraYaw), cos = Math.cos(cameraYaw);
    // Forward is (-sin, -cos); right is (cos, -sin).
    wish.set(cos * input.moveX - sin * input.moveY, 0, -sin * input.moveX - cos * input.moveY);
    const pushing = wish.lengthSq() > 0.01;

    // B / C: a tap toggles crouch at once, except out of a forward sprint, where it
    // waits to see whether a second tap asks for a slide.
    const down = input.B, pressed = down && !crouchWasDown;
    crouchWasDown = down;
    slideWait -= dt;
    if (pressed && !state.sliding) {
      const ready = state.grounded && slideWait <= 0 && state.stamina >= READY;
      if (primed && input.slideTap && ready && input.moveY > 0.5) {
        slideDir.copy(pushing ? wish : velocity).setY(0).normalize();
        state.sliding = true;
        slideTime = 0;
        slideFrom = state.crouchAmount;
        slideEnd = SPEED.sprint;
        primed = carry = false;
      } else if (!primed && ready && !state.crouching && state.speed >= SLIDE_ENTRY && input.moveY > 0.7) {
        primed = true;
        pending = TAP_WAIT;
      } else {
        state.crouching = !state.crouching;
        primed = false;
      }
    }
    if (primed && (pending -= dt) <= 0) {   // no second tap: it was a crouch
      primed = false;
      state.crouching = true;
    }

    const reloading = weapon.ammo.reloading;
    state.aiming = input.LT > 0.5 && !reloading;
    const firing = input.RT > 0.4 && !reloading;
    combat = reloading ? 0 : firing || state.aiming ? 0.7 : Math.max(0, combat - dt);
    // Shift is hold-to-sprint; L3 is a stick click, so on a pad it latches until you stop.
    const latched = state.sprinting && input.mode === 'gamepad' && !state.crouching;
    // Coming out of a slide, holding forward is enough to keep sprinting.
    if (input.moveY <= 0.5 || state.aiming || firing || state.crouching) carry = false;
    state.sprinting = pushing && !state.sliding && !state.aiming && !firing && (input.L3 || latched || carry);
    if (state.sprinting) state.crouching = false;

    const max = state.crouching ? SPEED.crouch : state.aiming ? SPEED.aim : state.sprinting ? SPEED.sprint : SPEED.walk;
    const k = ease(state.grounded ? 14 : 4, dt);
    velocity.x += (wish.x * max - velocity.x) * k;
    velocity.z += (wish.z * max - velocity.z) * k;
    if (state.sliding) {
      // A fixed burst that settles to sprint pace if forward is held, or bleeds off if not.
      slideTime += dt;
      state.stamina = Math.max(0, state.stamina - DRAIN * dt);
      slideEnd += ((input.moveY > 0.5 ? SPEED.sprint : SLIDE_FLOOR) - slideEnd) * ease(8, dt);
      const speed = slideEnd + (SLIDE_SPEED - slideEnd) * Math.exp(-FRICTION * slideTime);
      velocity.x = slideDir.x * speed;
      velocity.z = slideDir.z * speed;
      state.crouching = true;
    }
    // Stamina returns a moment after the slide ends, by release or by running out.
    if (state.sliding) rest = REST;
    else if ((rest -= dt) <= 0) state.stamina = Math.min(STAMINA, state.stamina + RECOVER * dt);
    state.winded = !state.sliding && state.stamina < STAMINA;
    const fromX = group.position.x, fromZ = group.position.z;
    // Small steps at speed, so a fast slide cannot pass through thin cover.
    const steps = Math.max(1, Math.ceil(Math.hypot(velocity.x, velocity.z) * dt / 0.3));
    for (let i = 0; i < steps; i++) {
      group.position.x += velocity.x * dt / steps;
      group.position.z += velocity.z * dt / steps;
      collide?.(group.position);
    }
    // The slide runs its full length unless a wall stops it.
    if (state.sliding) {
      const pace = dt > 0 ? Math.hypot(group.position.x - fromX, group.position.z - fromZ) / dt : SLIDE_SPEED;
      if (slideTime >= SLIDE_TIME || pace < SLIDE_EXIT) {
        state.sliding = state.crouching = false;
        slideWait = SLIDE_COOLDOWN;
        carry = state.sprinting = input.moveY > 0.5 && pace >= SLIDE_EXIT;
      }
    }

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
      primed = false;   // a jump drops any crouch still waiting
    }
    state.speed = Math.hypot(velocity.x, velocity.z);
  }

  function animate(dt) {
    time += dt;
    // The slide poses follow the slide's own clock: drop in, hold, rise.
    if (state.sliding) {
      const drop = smooth(Math.min(1, slideTime / DROP));
      const rise = smooth(THREE.MathUtils.clamp((SLIDE_TIME - slideTime) / RISE, 0, 1));
      state.slideAmount = Math.min(drop, rise);
      state.crouchAmount = Math.max(state.slideAmount, slideFrom * (1 - drop));
      state.slideKick = Math.sin(Math.PI * Math.min(1, slideTime / 0.3));
    } else {
      state.crouchAmount += ((state.crouching ? 1 : 0) - state.crouchAmount) * ease(14, dt);
      state.slideAmount *= 1 - ease(18, dt);
      state.slideKick *= 1 - ease(18, dt);
    }
    air += ((state.grounded ? 0 : 1) - air) * ease(16, dt);
    const c = state.crouchAmount;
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
    // Sliding cants the low-ready rifle in across the body.
    const cant = state.slideAmount * (1 - raise);
    aimQuat.setFromEuler(aimEuler.set(lerp(0.7, pitch, raise) - 0.25 * cant, -0.5 * (1 - raise) + 0.75 * cant, 0.55 * cant));
    weapon.root.quaternion.copy(chain).multiply(aimQuat);
  }

  function update(dt, input, cameraYaw, cameraPitch = 0) {
    move(dt, input, cameraYaw);
    animate(dt);
    hold(dt, input, cameraPitch);
    model.contact.visible = state.grounded && health.hp > 0;
    // Eliminated: tip over backwards.
    fall = health.hp > 0 ? 0 : Math.min(1, fall + dt * 2.4);
    group.rotation.x = -Math.PI / 2 * fall * fall;
  }

  // Back to a spawn point, on full health and a full magazine.
  function reset(x, z, yaw) {
    group.position.set(x, 0, z);
    group.rotation.set(0, yaw, 0);
    velocity.set(0, 0, 0);
    Object.assign(state, {
      grounded: true, crouching: false, sprinting: false, aiming: false,
      speed: 0, velY: 0, crouchAmount: 0, sliding: false, slideAmount: 0, slideKick: 0, stamina: STAMINA, winded: false,
    });
    rest = 0;
    primed = carry = false;
    slideWait = coyote = buffer = combat = raise = fall = 0;
    fired = false;
    weapon.ammo.mag = 30;
    weapon.ammo.reloading = false;
    health.reset();
  }

  return { group, update, reset, health, getState: () => state, muzzle: weapon.muzzle, ammo: weapon.ammo, hasFired: () => fired };
}
