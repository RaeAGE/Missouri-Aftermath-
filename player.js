// Player: Fortnite-style movement, and what the soldier model should be doing.
import * as THREE from 'three';
import { createWeapon } from './weapon.js';
import { createSoldier } from './soldier.js';
import { createThrow } from './throw.js';
import { createHealth } from './health.js';

const SPEED = { walk: 5.5, sprint: 9, crouch: 2.8, aim: 3.5 };
const JUMP_VELOCITY = 9.8, GRAVITY_UP = 28, GRAVITY_DOWN = 40;
const COYOTE = 0.1, BUFFER = 0.12;
const SLIDE_SPEED = 12.5, SLIDE_FLOOR = 4.5, FRICTION = 3.2, SLIDE_TIME = 0.65, SLIDE_COOLDOWN = 0.4;
const SLIDE_ENTRY = SPEED.sprint * 0.85, SLIDE_EXIT = SPEED.walk;   // speeds that start and end a slide
const TAP_WAIT = 0.26;   // just over the double-tap window in controls.js
const DROP = 0.1, RISE = 0.2;   // seconds of the slide spent getting down and back up
const STAMINA = 100, DRAIN = 120, REST = 1.2, RECOVER = 22, READY = 30;

const SWAP = 0.36;   // seconds to change shoulders

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);   // frame-rate independent smoothing

// `collide(position)` may push the position out of walls; it returns the floor height there.
export function createPlayer({ collide } = {}) {
  const weapon = createWeapon();
  const model = createSoldier(weapon);
  const health = createHealth();
  let fall = 0, hit = 0, lastHp = health.hp;
  const { group, pose } = model, thrower = createThrow();
  model.arm = thrower.arm;
  group.rotation.y = Math.PI;
  let combat = 0, raise = 0, fired = false;

  const state = {
    grounded: true, crouching: false, sprinting: false, aiming: false,
    speed: 0, velY: 0, crouchAmount: 0, sliding: false, slideAmount: 0, slideKick: 0,
    stamina: STAMINA, winded: false,   // winded: spent and not yet recovered
    left: false, shoulder: 0,          // gun on the left; how far across it is, 0 right to 1 left
    peek: 0,                           // leaning round a corner, set by peek.js
  };
  const velocity = new THREE.Vector3();
  const wish = new THREE.Vector3();
  const slideDir = new THREE.Vector3();
  let slideTime = 0, slideWait = 0, rest = 0, primed = false, pending = 0, carry = false, slideFrom = 0, slideEnd = 0;
  let coyote = 0, buffer = 0, time = 0, swap = 0, crouchWasDown = false;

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

    const reloading = weapon.ammo.reloading || thrower.busy;   // hands full either way
    state.aiming = input.LT > 0.5 && !reloading;
    const firing = input.RT > 0.4 && !reloading;
    combat = reloading ? 0 : firing || state.aiming ? 0.7 : Math.max(0, combat - dt);
    // Shift is hold-to-sprint; L3 is a stick click, so on a pad it latches until you stop.
    const latched = state.sprinting && input.mode === 'gamepad' && !state.crouching;
    // Coming out of a slide, holding forward is enough to keep sprinting.
    if (input.moveY <= 0.5 || state.aiming || firing || state.crouching) carry = false;
    state.sprinting = pushing && !state.sliding && !state.aiming && !firing && !thrower.busy && (input.L3 || latched || carry);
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
    const facing = state.aiming || combat > 0 || thrower.busy;
    if (facing || pushing) {
      const want = facing ? cameraYaw + Math.PI : Math.atan2(wish.x, wish.z);
      const diff = Math.atan2(Math.sin(want - group.rotation.y), Math.cos(want - group.rotation.y));
      group.rotation.y += diff * ease(facing ? 22 : 13, dt);
    }

    state.velY -= (state.velY > 0 ? GRAVITY_UP : GRAVITY_DOWN) * dt;
    group.position.y += state.velY * dt;
    // Feet that were on the ground stay on it going down a ramp.
    const floor = collide ? collide(group.position) : 0, stick = state.grounded ? 0.35 : 0;
    state.grounded = group.position.y <= floor + stick && state.velY <= 0;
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
    model.stunts.update(dt, state.sliding, SLIDE_TIME - slideTime, state.grounded, state.velY, state.speed);
  }

  // Low-ready by default, raised to the shoulder to aim or fire.
  function hold(dt, input, pitch) {
    if (input.swapPressed && !weapon.ammo.reloading && !thrower.busy) state.left = !state.left;
    swap = THREE.MathUtils.clamp(swap + (state.left ? dt : -dt) / SWAP, 0, 1);
    state.shoulder = smooth(swap);
    const handing = swap > 0.12 && swap < 0.88;   // no hand on the trigger
    thrower.update(dt, input[thrower.key]);
    raise += ((combat > 0 ? 1 : 0) - raise) * ease(18, dt);
    const stride = state.grounded ? state.speed / SPEED.walk : 0;
    fired = weapon.update(dt, input.RT > 0.4 && raise > 0.6 && !handing && !thrower.busy, state.aiming ? 1 : 0,
      stride, time * 9 * Math.min(stride, 1.4), time, input.reloadPressed && !thrower.busy);

    // Travel as seen by the soldier, so it can run backwards and sideways.
    const sin = Math.sin(group.rotation.y), cos = Math.cos(group.rotation.y);
    const c = state.crouchAmount, up = 1 - model.stunts.slide;   // the slide's own clip moves the hips and back
    pose.vx = velocity.x * cos - velocity.z * sin;
    pose.vz = velocity.x * sin + velocity.z * cos;
    pose.drop = c * 0.34 * up;
    pose.lean = (c * 0.35 + (state.sprinting ? 0.12 : 0)) * up;
    pose.raise = raise;
    pose.pitch = pitch;
    pose.fall = fall;
    pose.hit = hit;
    pose.side = state.shoulder;
    pose.peek = state.peek;
    model.animate(dt);
  }

  function update(dt, input, cameraYaw, cameraPitch = 0) {
    // Eliminated: the death animation plays; being hit makes the soldier flinch.
    fall = health.hp > 0 ? 0 : Math.min(1, fall + dt * 1.6);
    hit = health.hp < lastHp ? 1 : Math.max(0, hit - dt * 3.5);
    lastHp = health.hp;
    move(dt, input, cameraYaw);
    animate(dt);
    hold(dt, input, cameraPitch);
    model.contact.visible = state.grounded && health.hp > 0;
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
    thrower.stop();
    model.stunts.clear();
    hit = 0;
    weapon.refill();
    health.reset();
    lastHp = health.hp;
  }

  return {
    group, update, reset, health, getState: () => state, muzzle: weapon.muzzle, ammo: weapon.ammo,
    thrower, hasFired: () => fired, resupply: weapon.resupply, setGun: weapon.setGun, setUniform: model.setUniform, soldier: model,
  };
}
