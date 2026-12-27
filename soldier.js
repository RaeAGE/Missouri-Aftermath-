// The rigged soldier shared by the player and the bot: clip blending, then code on top
// for what the clips do not have (holding the rifle, aiming, crouch). Slide and jump clips are timed by stunts.js.
import * as THREE from 'three';
import { HELD } from './weapon.js';
import { basis, createRig } from './rig.js';
import { shade } from './contact.js';
import { createStunts } from './stunts.js';
import { reach, rotateWorld, setWorldQuaternion } from './ik.js';

const STRETCH = 0.1;   // how far a shoulder may slide to help a reach
const BLADE = 0.6, LYING = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, Math.PI / 2, 'YXZ'));
const EASE = { vx: 0.13, vz: 0.13, drop: 0.07, lean: 0.08, raise: 0.05 };   // seconds to catch up
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
// Butt of a long gun from the right shoulder joint, and the muzzle's dip and turn when lowered.
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const READY = vec(0.1, -0.03, 0.17), AIM = vec(0.01, 0.05, 0.13), CARRY = { dip: 0.78, turn: 0.93 };
// Hands. Wrist offset, fingers and thumb are in the gun's space, the elbow's pull in the soldier's.
const GRIP = { at: vec(0, -0.01, -0.005), wrist: vec(-0.043, 0.038, -0.056), fingers: vec(0.2, -0.3, 1), thumb: vec(0, 1, 0), elbow: vec(-1, -1.1, -0.45) };
const HANDGUN = { ...GRIP, wrist: vec(-0.045, 0.035, -0.075) };
const WING = { ...GRIP, wrist: vec(-0.05, 0.036, -0.056), fingers: vec(0.35, -0.25, 1), elbow: vec(-1, -0.25, -0.1) };   // elbow out to the side, clear of a rear magazine
const STOCK = { at: vec(0, -0.01, -0.005), wrist: vec(-0.052, 0.032, -0.07), fingers: vec(0.15, -0.25, 1), thumb: vec(0.2, 1, 0), elbow: vec(-1, -0.7, -0.2) };
const FORE = { at: vec(0, 0, 0), wrist: vec(0.055, -0.035, -0.02), fingers: vec(-1, 0.25, 0.3), thumb: vec(0, 0, 1), elbow: vec(1, -1, 0) };
const mirror = ({ at, wrist, fingers, thumb, elbow }) => ({ at: at.clone(), wrist: wrist.clone().setX(-wrist.x), fingers: fingers.clone().setX(-fingers.x), thumb: thumb.clone().setX(-thumb.x), elbow: elbow.clone().setX(-elbow.x) });
// The same grips for the gun on the left shoulder.
const LEFT = new Map([GRIP, HANDGUN, WING, STOCK].map((how) => [how, mirror(how)])), FAR = mirror(FORE);

// `look` picks one of a side's four people.
export function createSoldier(weapon, look = 0, side = 'blue') {
  const group = new THREE.Group();
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: shade(), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.015;
  weapon.root.scale.setScalar(HELD);
  group.add(contact, weapon.root);
  // What the owner wants the body to do; filled in every frame, then animate() is called.
  const wanted = { vx: 0, vz: 0, drop: 0, lean: 0, raise: 0, pitch: 0, fall: 0, hit: 0, side: 0, peek: 0 };
  // What the body is doing: the same values, eased with no sudden starts or stops.
  const pose = { ...wanted }, rate = { ...wanted }, EASED = Object.keys(EASE);

  // Work done with the left hand (grabbing, planting): how far down and forward to bend, and where the hand goes.
  const act = { drop: 0, lean: 0, reach: 0, at: new THREE.Vector3(), shield: false };   // shield: hand over the eyes

  // The arm throwing a grenade, from throw.js; set by the owner. Always the one that works the trigger.
  const stunts = createStunts(), { clips } = stunts;
  let slide = 0, air = 0, prop = 0;   // how much of each is showing; prop: left hand off the gun and on the ground
  const idleArm = { on: 0 }, self = { arm: null }, loose = new THREE.Quaternion();

  let rig = null, team = '', phase = 0, time = 0, flinch = 0;

  const wardrobe = {};   // the rigs made so far, by side
  setUniform(side);

  const q = new THREE.Quaternion(), facing = new THREE.Quaternion(), gunQuat = new THREE.Quaternion(), euler = new THREE.Euler();
  const hold = () => weapon.hold.short, ahead = new THREE.Vector3(), across = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const target = new THREE.Vector3(), pole = new THREE.Vector3(), v = new THREE.Vector3();
  const rightJoint = new THREE.Vector3(), leftJoint = new THREE.Vector3(), middle = new THREE.Vector3(), slack = new THREE.Vector3();
  const low = new THREE.Vector3(), high = new THREE.Vector3(), sideways = new THREE.Vector3(1, 0, 0);
  const tilt = new THREE.Quaternion(), stance = [new THREE.Quaternion(), new THREE.Quaternion()], soles = [new THREE.Vector3(), new THREE.Vector3()], thigh = new THREE.Quaternion(), shin = new THREE.Quaternion(), palm = new THREE.Quaternion();
  // What each hand is doing right now, part way between trigger and fore-end while the gun changes sides.
  const hands = [mirror(GRIP), mirror(FORE)];
  let over = 0, flip = 1, arc = 0;   // 0 right to 1 left; the same as 1 to -1; and 0, 1, 0 over the change
  const dropFrom = new THREE.Vector3(), dropTurn = new THREE.Quaternion();
  const frame = new THREE.Matrix4(), fingers = new THREE.Vector3(), thumb = new THREE.Vector3();

  function set(action, weight, at) {
    action.setEffectiveWeight(weight);
    action.time = at * action.getClip().duration;
  }

  // Weights every clip; all the cycles start on the same foot and share one phase, so they blend cleanly.
  function locomotion(dt) {
    const { actions } = rig, speed = Math.hypot(pose.vx, pose.vz), moving = steps();
    flinch += (pose.hit * lerp(0.6, 0.25, moving) - flinch) * (1 - Math.exp(-22 * dt));
    const jog = clamp01((speed - 1.8) / 1.2), run = clamp01((speed - 4) / 2.2);
    const f = Math.max(0, pose.vz), b = Math.max(0, -pose.vz), l = Math.max(0, pose.vx), r = Math.max(0, -pose.vx);
    const sum = f + b + l + r || 1, ahead = f / sum;
    // Metres covered by one cycle, so planted feet grip: longer strides at speed, short ones backwards and sideways.
    const stride = lerp(2.5, lerp(lerp(1.6, 2.4, jog), 3.6, run) + Math.max(0, speed - 6) * 0.35, ahead);
    phase = (phase + dt * speed / stride) % 1;
    const dead = clamp01(pose.fall * 4), hit = flinch * (1 - dead), stunt = (1 - dead) * (1 - hit * 0.5);
    let rest = 1;
    for (const key in clips) {
      const { weight, at } = clips[key];
      rest -= weight;
      set(actions[key], weight * stunt, 0);
      actions[key].time = at;
    }
    const live = (1 - dead) * (1 - hit) * Math.max(0, rest), go = moving * live;
    set(actions.idle, (1 - moving) * live, (time / actions.idle.getClip().duration) % 1);
    set(actions.walk, go * ahead * (1 - jog), phase);
    set(actions.jog, go * ahead * jog * (1 - run), phase);
    set(actions.run, go * ahead * jog * run, phase);
    set(actions.back, go * b / sum, phase);
    set(actions.left, go * l / sum, phase);
    set(actions.right, go * r / sum, phase);
    set(actions.hit, hit * (rest + (1 - rest) * 0.5), clamp01(1 - pose.hit) * 0.99);
    set(actions.death, dead, Math.min(0.999, pose.fall));
    rig.mixer.update(0);
  }
  const steps = () => clamp01(Math.hypot(pose.vx, pose.vz) / 1.6) * (1 - slide) * (1 - air);

  function turn(bone, axis, angle) {
    if (angle) rotateWorld(bone, q.setFromAxisAngle(axis, angle));
  }

  // A critically damped spring per value.
  function settle(dt) {
    pose.pitch = wanted.pitch;
    pose.fall = wanted.fall ? Math.min(wanted.fall, pose.fall + dt * 0.95) : 0;   // the clip's own pace
    pose.hit = wanted.hit;
    pose.peek = wanted.peek;
    pose.side = wanted.side * (1 - act.reach);   // the left hand is needed for the bomb
    over = pose.side;
    flip = 1 - 2 * over;
    arc = 4 * over * (1 - over);
    for (let i = 0; i < EASED.length; i++) {
      const key = EASED[i], pull = 2 / EASE[key], x = pull * dt, fade = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const gap = pose[key] - wanted[key], step = (rate[key] + pull * gap) * dt;
      rate[key] = (rate[key] - pull * step) * fade;
      pose[key] = wanted[key] + (gap + step) * fade;
    }
  }

  // `near`: the full model with a shadow; off for distant soldiers.
  function animate(dt, near = true) {
    time += dt;
    settle(dt);
    slide = clips.slide.weight + clips.rise.weight;
    air = clips.jump.weight + clips.leap.weight;
    const lying = weapon.ammo.reloading || self.arm?.on ? 0 : clips.slide.weight * clamp01(clips.slide.at * 10 - 2) + clips.rise.weight * clamp01(2.4 - clips.rise.at * 10);
    prop += (lying * (1 - pose.raise) * (1 - over) - prop) * (1 - Math.exp(-22 * dt));
    pose.drop = Math.max(pose.drop, act.drop);
    pose.lean = Math.max(pose.lean, act.lean);
    if (!rig) return;
    if (rig.near.visible !== near) {
      rig.near.visible = near;
      rig.far.visible = !near;
    }
    const { bones, saved, fists } = rig;
    for (let i = 0; i < saved.length; i++) { saved[i].b.quaternion.copy(saved[i].q); saved[i].b.position.copy(saved[i].p); }
    locomotion(dt);
    for (let i = 0; i < saved.length; i++) { saved[i].q.copy(saved[i].b.quaternion); saved[i].p.copy(saved[i].b.position); }

    const alive = 1 - clamp01(pose.fall * 4);
    group.updateWorldMatrix(true, true);
    group.getWorldQuaternion(facing);
    across.set(1, 0, 0).applyQuaternion(facing);

    // Hips down (crouch, slide), then the back leans and twists into the aim.
    // A braced stance when aiming on the spot.
    bones.body.position.y *= rig.reach;
    bones.body.updateWorldMatrix(false, true);
    const still = (1 - steps()) * (1 - slide) * (1 - air) * alive, brace = still * Math.max(pose.raise, pose.drop * 1.5, (self.arm?.on ?? 0) * 0.9);
    plant(bones);
    const drop = pose.drop * alive + brace * 0.05 + slide * 0.05 * alive;   // pouches press into the ground
    const out = pose.peek * alive;
    if (drop > 0.001 || out) {
      bones.body.getWorldPosition(v).addScaledVector(across, out * 0.17);
      v.y -= drop;
      bones.body.position.copy(bones.body.parent.worldToLocal(v));
      bones.body.updateWorldMatrix(false, true);
    }
    const aim = pose.raise * alive;
    const arm = self.arm ?? idleArm, cast = arm.on * alive;
    turn(bones.abdomen, across, (cast ? arm.lean : 0) + pose.lean * alive + pose.pitch * aim * 0.45 + brace * 0.1);
    if (out) turn(bones.abdomen, ahead.set(0, 0, 1).applyQuaternion(facing), out * -0.42);
    // Long guns are shot side-on, left shoulder leading; handguns square to the target.
    const blade = weapon.hold.short ? 0 : BLADE * aim * flip;
    // The clips swing the shoulders about; hold them near the stance so both hands can reach.
    shoulders(bones);
    const swing = Math.atan2(rightJoint.z - leftJoint.z, leftJoint.x - rightJoint.x);
    const twist = -blade - swing * lerp(0.7, 1, aim) * (1 - slide * (1 - aim)) * alive + (cast ? arm.twist * flip * alive : 0);
    turn(bones.waist, up, twist * 0.5);
    turn(bones.chest, up, twist * 0.5);
    turn(bones.head, up, -twist);
    turn(bones.head, across, -(pose.lean * 0.7 + brace * 0.1) * alive);
    if (aim) turn(bones.head, ahead.set(0, 0, 1).applyQuaternion(facing), aim * (hold() ? 0 : 0.16) * flip + pose.peek * 0.22);   // cheek to the stock
    legs(bones, alive, brace);
    if (alive > 0) {
      for (let i = 0; i < fists.length; i++) fists[i].bone.quaternion.slerp(fists[i].q, i < 15 ? alive : alive * (1 - prop));
      holdRifle(bones);
      dropFrom.copy(weapon.root.position);
      dropTurn.copy(weapon.root.quaternion);
    }
    if (pose.fall > 0) dropRifle();
  }

  // Where the clip puts the feet, noted before the hips move.
  function plant(bones) {
    for (let i = 0; i < 2; i++) {
      const { foot } = i ? bones.left : bones.right;
      group.worldToLocal(foot.getWorldPosition(soles[i]));
      foot.getWorldQuaternion(stance[i]);
    }
  }

  // Feet follow the clip, except braced; knees bend to suit the hips.
  function legs(bones, alive, brace) {
    // Eases in over the first few centimetres, so the knees never snap to the solved pose.
    const weight = clamp01(Math.max(pose.drop * alive * 12, brace * 4, Math.abs(pose.peek) * 4));
    if (weight <= 0) return;
    for (let i = 0; i < 2; i++) {
      const leg = i ? bones.left : bones.right;
      v.copy(soles[i]);
      // The foot under the trigger hand stands back; changing shoulders is a small step.
      const front = i ? 1 - over : over;
      v.x += brace * (i ? 1 : -1) * lerp(0.09, 0.05, front);
      v.z += brace * lerp(-0.17, 0.2, front);
      v.y += brace * arc * 0.05;
      group.localToWorld(v);
      target.copy(v);
      thigh.copy(leg.upperLeg.quaternion);
      shin.copy(leg.lowerLeg.quaternion);
      palm.copy(leg.foot.quaternion);
      pole.set(i ? 0.18 : -0.3, 0, 1).applyQuaternion(facing);
      reach(leg.upperLeg, leg.lowerLeg, leg.foot, target, pole);
      setWorldQuaternion(leg.foot, stance[i]);   // soles stay flat
      if (weight < 1) {
        leg.upperLeg.quaternion.slerp(thigh, 1 - weight);
        leg.lowerLeg.quaternion.slerp(shin, 1 - weight);
        leg.foot.quaternion.slerp(palm, 1 - weight);
        leg.upperLeg.updateWorldMatrix(false, true);
      }
    }
  }

  function shoulders(bones) {
    group.worldToLocal(bones.right.upperArm.getWorldPosition(rightJoint));
    group.worldToLocal(bones.left.upperArm.getWorldPosition(leftJoint));
  }

  // The gun hangs off the shoulders, so it breathes, bobs, leans and crouches with the body and
  // stays outside it. A stock's butt sits on the chest when ready and in the shoulder when aiming.
  function holdRifle(bones) {
    const { gun, hold } = weapon, r = pose.raise, reload = Math.sin(Math.PI * weapon.ammo.progress);
    shoulders(bones);
    const lean = lerp(pose.lean, -0.65, slide);   // lying back in a slide, the gun comes with the chest
    tilt.setFromAxisAngle(sideways, lean);
    const { root } = weapon, body = root.children[0], arm = self.arm ?? idleArm, cast = arm.on;
    if (hold.short) {
      middle.addVectors(rightJoint, leftJoint).multiplyScalar(0.5);
      low.set(-0.03 * flip, -0.22 + pose.drop * 0.2, 0.31).applyQuaternion(tilt);
      high.set(-0.03 * flip, -0.05 - Math.sin(pose.pitch) * 0.34, 0.36 * Math.cos(pose.pitch));
      root.position.copy(middle).add(low.lerp(high, r));
      root.quaternion.setFromEuler(euler.set(lerp(0.75 + Math.min(0, lean), pose.pitch, r), lerp(0.25 * flip, 0, r), 0, 'YXZ'));
    } else {
      const back = Math.max(gun.back * gun.unit, 0.17);
      low.copy(READY).setX(READY.x * flip);
      low.z += Math.max(0, -lean) * 0.08 + reload * 0.04;
      low.applyQuaternion(tilt);
      high.copy(AIM).setX(AIM.x * flip).applyQuaternion(tilt);
      high.z += Math.max(0, -lean) * 0.08;
      high.y += Math.max(0, -lean) * 0.05;
      root.quaternion.setFromEuler(euler.set(lerp(CARRY.dip + Math.min(0, lean) * 0.85 - Math.max(0, lean) * 0.2, pose.pitch, r), lerp(CARRY.turn * flip, 0, r), 0, 'YXZ'));
      root.position.lerpVectors(rightJoint, leftJoint, over).add(low.lerp(high, r)).add(v.set(0, -0.03, back).applyQuaternion(root.quaternion));
    }
    // Changing shoulders: out from the chest, muzzle a little up and the gun canted as it crosses.
    // A throw leaves the gun hanging in the other hand, down and to that side.
    if (cast) { root.position.x += cast * 0.1 * flip; root.position.y -= cast * 0.1; root.position.z += cast * 0.03; }
    root.position.z += arc * 0.1;
    root.position.y -= arc * 0.03;
    body.rotation.x -= arc * 0.22;
    // Reloading rolls the gun towards the left hand, which drops to the magazine and back.
    body.rotation.x -= reload * 0.35;
    body.rotation.z = (body.rotation.z - reload * 0.3) * flip;
    // The shoulders already carry the bob and sway, so the gun's own (which skipped on speed changes) is dropped.
    body.position.x = body.position.y = body.rotation.y = 0;
    body.updateWorldMatrix(true, false);
    body.getWorldQuaternion(gunQuat);
    // Right hand: behind a pistol grip, or wrapped around a straight stock from its right side.
    // On the left shoulder the two trade places: the front hand comes back first, then the other goes forward.
    const grip = hold.short ? HANDGUN : gun.stock ? STOCK : gun.wing ? WING : GRIP;
    FORE.at.set(0, hold.y - reload * 0.1, lerp(hold.z, 0.06, reload));
    FAR.at.copy(FORE.at);
    const free = over < 0.5 ? bones.right : bones.left;   // the throwing hand
    if (cast) loose.copy(free.wrist.quaternion);
    hand(bones.right, body, trade(hands[0], grip, FAR, clamp01(over * 1.6 - 0.6), -1));
    hand(bones.left, body, trade(hands[1], FORE, LEFT.get(grip), clamp01(over * 1.6), 1), prop);
    if (cast) throwArm(free, arm, cast);
    if (act.reach > 0.01) {
      const { upperArm, lowerArm, wrist } = bones.left;
      thigh.copy(upperArm.quaternion);
      shin.copy(lowerArm.quaternion);
      palm.copy(wrist.quaternion);
      reach(upperArm, lowerArm, wrist, act.at, pole.set(1, act.shield ? 0.5 : 0.1, act.shield ? 0.4 : -0.3).applyQuaternion(facing));
      upperArm.quaternion.slerp(thigh, 1 - act.reach);
      lowerArm.quaternion.slerp(shin, 1 - act.reach);
      if (act.shield) setWorldQuaternion(wrist, basis(fingers.set(-1, 0.12, -0.12).applyQuaternion(facing), thumb.set(0, -1, 0.1).applyQuaternion(facing), q).multiply(bones.left.grasp));
      wrist.quaternion.slerp(palm, 1 - act.reach);
      upperArm.updateWorldMatrix(false, true);
    }
  }

  // Swings the arm to where throw.js wants the hand, and says where that leaves the grenade.
  function throwArm(s, arm, cast) {
    thigh.copy(s.upperArm.quaternion);
    shin.copy(s.lowerArm.quaternion);
    palm.copy(s.wrist.quaternion);
    target.copy(over < 0.5 ? rightJoint : leftJoint).add(v.set(arm.at.x * flip, arm.at.y, arm.at.z));
    group.localToWorld(target);
    reach(s.upperArm, s.lowerArm, s.wrist, target, pole.set(-flip, -0.45, -0.35).applyQuaternion(facing));
    s.wrist.quaternion.copy(loose);
    s.upperArm.quaternion.slerp(thigh, 1 - cast);
    s.lowerArm.quaternion.slerp(shin, 1 - cast);
    s.wrist.quaternion.slerp(palm, 1 - cast);
    s.upperArm.updateWorldMatrix(false, true);
    // In the curl of the fingers, standing up out of the fist.
    s.wrist.getWorldQuaternion(q).multiply(tilt.copy(s.grasp).invert());
    v.set(0, 0.085, 0.045 * -flip).applyQuaternion(q);
    s.wrist.getWorldPosition(arm.palm).add(v);
    arm.turn.copy(q).multiply(tilt.setFromAxisAngle(ahead.set(0, 0, 1), -Math.PI / 2));
    // The other hand comes off the gun to pull the pin.
    if (arm.pull < 0.01) return;
    const o = s === rig.bones.right ? rig.bones.left : rig.bones.right;
    thigh.copy(o.upperArm.quaternion); shin.copy(o.lowerArm.quaternion); palm.copy(o.wrist.quaternion);
    target.copy(arm.palm).add(v.set(0.07 * flip, 0.03, 0.02).applyQuaternion(facing));
    reach(o.upperArm, o.lowerArm, o.wrist, target, pole.set(flip, -0.8, 0).applyQuaternion(facing));
    const k = 1 - arm.pull * cast;
    o.upperArm.quaternion.slerp(thigh, k); o.lowerArm.quaternion.slerp(shin, k); o.wrist.quaternion.slerp(palm, k);
    o.upperArm.updateWorldMatrix(false, true);
  }

  // Where a pack sits: between the shoulder blades, square to the shoulders and the spine. False until loaded.
  function back(position, rotation) {
    if (!rig) return false;
    const { chest, head, left, right } = rig.bones;
    chest.getWorldPosition(position);
    ahead.subVectors(left.upperArm.getWorldPosition(v), right.upperArm.getWorldPosition(slack)).normalize();
    high.subVectors(head.getWorldPosition(low), position).addScaledVector(ahead, -high.dot(ahead)).normalize();
    low.crossVectors(ahead, high).normalize();
    high.crossVectors(low, ahead);
    rotation.setFromRotationMatrix(frame.makeBasis(ahead, high, low));
    return true;
  }

  // Part way from one hold to another, swinging out to its own side so the hands never pass through the gun.
  function trade(out, a, b, t, way) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    const e = t * t * (3 - 2 * t), wide = Math.sin(Math.PI * t);
    for (const key in out) out[key].lerpVectors(a[key], b[key], e);
    out.wrist.x += way * wide * 0.07;
    out.wrist.y -= wide * 0.05;
    return out;
  }

  function hand(s, gun, how, off = 0) {
    const free = Math.max(off, clamp01(pose.fall * 4));   // letting go
    thigh.copy(s.upperArm.quaternion);
    shin.copy(s.lowerArm.quaternion);
    palm.copy(s.wrist.quaternion);
    gun.localToWorld(target.copy(how.at));
    target.add(v.copy(how.wrist).applyQuaternion(gunQuat));
    // A long reach rolls the shoulder forward rather than leaving the hand short of the gun.
    s.upperArm.getWorldPosition(v);
    const far = v.distanceTo(target) - s.length * 0.96;
    if (far > 0 && free < 0.5) {
      v.add(slack.subVectors(target, v).setLength(Math.min(STRETCH, far)));
      s.upperArm.position.copy(s.upperArm.parent.worldToLocal(v));
      s.upperArm.updateWorldMatrix(false, true);
    }
    reach(s.upperArm, s.lowerArm, s.wrist, target, pole.copy(how.elbow).applyQuaternion(facing));
    fingers.copy(how.fingers).applyQuaternion(gunQuat);
    thumb.copy(how.thumb).applyQuaternion(gunQuat);
    setWorldQuaternion(s.wrist, basis(fingers, thumb, q).multiply(s.grasp));
    if (!free) return;
    s.upperArm.quaternion.slerp(thigh, free);
    s.lowerArm.quaternion.slerp(shin, free);
    s.wrist.quaternion.slerp(palm, free);
  }

  // The gun falls out of the hands and comes to rest on its side, clear of the body.
  function dropRifle() {
    const t = Math.min(1, pose.fall / 0.8);
    weapon.root.position.set(lerp(dropFrom.x, -0.5, t), lerp(dropFrom.y, 0.05, t * t), lerp(dropFrom.z, 0.3, t));
    weapon.root.quaternion.copy(dropTurn).slerp(LYING, t);
  }

  function flash(on) { rig?.material.emissive.setHex(on ? 0x555555 : 0); }

  function setUniform(to) {
    if (team === to) return;
    team = to;
    (wardrobe[to] ??= createRig(to, look)).then((made) => {
      if (team !== to || rig === made) return;   // changed sides again meanwhile
      rig?.model.removeFromParent();
      if (rig) rig.model.visible = false;
      rig = made;
      rig.model.visible = true;
      group.add(rig.model);
    });
  }

  Object.assign(self, { group, contact, pose: wanted, animate, flash, setUniform, act, back, stunts });
  return self;
}
