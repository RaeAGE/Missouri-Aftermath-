// The rigged soldier shared by the player and the bot: clip blending, then code on top
// for what the clips do not have (holding the rifle, aiming, crouch, jump and slide).
// Model: "SWAT" by Quaternius, CC0. +Z is forward and -X is the soldier's right.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { HELD } from './weapon.js';
import { lit } from './materials.js';
import { reach, rotateWorld, setWorldQuaternion } from './ik.js';

const HEIGHT = 1.94, STRETCH = 0.1;   // how far a shoulder may slide to help a reach
const source = new GLTFLoader().loadAsync('./assets/soldier.glb');
const BLADE = 0.6, LYING = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, Math.PI / 2, 'YXZ'));
const EASE = { vx: 0.13, vz: 0.13, drop: 0.07, lean: 0.08, slide: 0.05, air: 0.06, raise: 0.05 };   // seconds to catch up
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
// Butt of a long gun from the right shoulder joint, and the muzzle's dip and turn when lowered.
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const READY = vec(0.1, -0.03, 0.17), AIM = vec(-0.03, -0.03, 0.14), CARRY = { dip: 0.78, turn: 0.93 };
// Hands. Wrist offset, fingers and thumb are in the gun's space, the elbow's pull in the soldier's.
const GRIP = { at: vec(0, -0.01, -0.005), wrist: vec(-0.05, 0.025, -0.115), fingers: vec(0.2, -0.3, 1), thumb: vec(0, 1, 0), elbow: vec(-1, -1.1, -0.45) };
const HANDGUN = { ...GRIP, wrist: vec(-0.05, 0.045, -0.125) };
const WING = { ...GRIP, wrist: vec(-0.065, 0.015, -0.11), fingers: vec(0.6, -0.2, 1), elbow: vec(-1, 0.9, 0.2) };   // elbow out, clear of a rear magazine
const STOCK = { at: vec(0, -0.01, -0.005), wrist: vec(-0.07, 0.015, -0.12), fingers: vec(0.15, -0.25, 1), thumb: vec(0.2, 1, 0), elbow: vec(-1, 0.25, 0.3) };
const GUARD = { at: vec(0, 0, 0), wrist: vec(0.055, -0.035, -0.02), fingers: vec(-1, 0.25, 0.3), thumb: vec(0, 0, 1), elbow: vec(1, -1, 0) };
const CLIPS = { idle: 'Idle_Gun', walk: 'Walk', run: 'Run', back: 'Run_Back', left: 'Run_Left', right: 'Run_Right', hit: 'HitRecieve', death: 'Death' };

export const UNIFORMS = { blue: 0x3f6fae, red: 0xa8423a };

export function createSoldier(weapon) {
  const group = new THREE.Group();
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: shade(), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.015;
  weapon.root.scale.setScalar(HELD);
  group.add(contact, weapon.root);
  // What the owner wants the body to do; filled in every frame, then animate() is called.
  const wanted = { vx: 0, vz: 0, drop: 0, lean: 0, slide: 0, air: 0, raise: 0, pitch: 0, fall: 0, hit: 0 };
  // What the body is doing: the same values, eased with no sudden starts or stops.
  const pose = { ...wanted }, rate = { ...wanted }, EASED = Object.keys(EASE);

  const cloth = [], jacket = new THREE.Color(UNIFORMS.blue);
  let rig = null, phase = 0, time = 0, flinch = 0;

  source.then((gltf) => { rig = build(gltf); });

  function build(gltf) {
    const model = clone(gltf.scene), painted = new Map();
    model.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      let material = painted.get(mesh.material);
      if (!material) {
        material = lit(mesh.material.clone());
        material.metalness = 0.05;
        material.roughness = 0.75;
        if (material.name === 'Swat') {
          material.color = jacket;   // shared, so setUniform() recolours it
        }
        if (material.name === 'Swat_Black') material.color.set(0x34383f);
        painted.set(mesh.material, material);
        cloth.push(material);
      }
      mesh.material = material;
    });
    model.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(model);
    model.scale.multiplyScalar(HEIGHT / (size.max.y - size.min.y));
    group.add(model);

    const bone = (name) => model.getObjectByName(name);
    const side = (s) => ({
      upperArm: bone('UpperArm' + s), lowerArm: bone('LowerArm' + s), wrist: bone('Wrist' + s),
      upperLeg: bone('UpperLeg' + s), lowerLeg: bone('LowerLeg' + s), ankle: bone(`LowerLeg${s}_end`), foot: bone('Foot' + s),
      grasp: basis(knuckle(bone, 'Middle', s, vec()), knuckle(bone, 'Index', s, vec()).sub(knuckle(bone, 'Pinky', s, v))).invert(),
    });
    const bones = { body: bone('Body'), abdomen: bone('Abdomen'), chest: bone('Torso'), neck: bone('Neck'), head: bone('Head'), right: side('R'), left: side('L') };

    for (const s of [bones.right, bones.left]) {
      s.length = s.upperArm.getWorldPosition(v).distanceTo(s.lowerArm.getWorldPosition(target)) + target.distanceTo(s.wrist.getWorldPosition(v));
    }

    const mixer = new THREE.AnimationMixer(model), actions = {};
    for (const [key, name] of Object.entries(CLIPS)) {
      const clip = gltf.animations.find((c) => c.name.endsWith('|' + name));
      actions[key] = mixer.clipAction(clip);
      actions[key].setEffectiveWeight(key === 'idle' ? 1 : 0).play();
    }
    // The cycles start on different feet, so each is shifted until its left foot lifts with the run's.
    const shift = {};
    for (const key of ['walk', 'run', 'back', 'left', 'right']) shift[key] = 1 + beat(actions[key].getClip()) - beat(actions.run.getClip());
    // Closed hands, borrowed from the run cycle.
    const fists = [];
    for (const track of actions.run.getClip().tracks) {
      const [name, property] = track.name.split('.');
      if (property === 'quaternion' && /^(Index|Middle|Ring|Pinky|Thumb)/.test(name)) {
        fists.push({ bone: bone(name), q: new THREE.Quaternion().fromArray(track.values) });
      }
    }
    // Bones the code bends. Their clip pose is put back before the mixer runs again.
    const { right, left } = bones;
    const bent = [bones.body, bones.abdomen, bones.chest, bones.neck, bones.head, ...fists.map((f) => f.bone)];
    for (const s of [right, left]) bent.push(s.upperArm, s.lowerArm, s.wrist, s.upperLeg, s.lowerLeg, s.foot);
    const saved = bent.map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone() }));
    return { bones, mixer, actions, fists, saved, shift };
  }

  const q = new THREE.Quaternion(), facing = new THREE.Quaternion(), gunQuat = new THREE.Quaternion(), euler = new THREE.Euler();
  const across = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const target = new THREE.Vector3(), pole = new THREE.Vector3(), v = new THREE.Vector3();
  const rightJoint = new THREE.Vector3(), leftJoint = new THREE.Vector3(), middle = new THREE.Vector3(), slack = new THREE.Vector3();
  const low = new THREE.Vector3(), high = new THREE.Vector3(), sideways = new THREE.Vector3(1, 0, 0);
  const tilt = new THREE.Quaternion(), thigh = new THREE.Quaternion(), shin = new THREE.Quaternion(), palm = new THREE.Quaternion();
  const dropFrom = new THREE.Vector3(), dropTurn = new THREE.Quaternion();
  const fingers = new THREE.Vector3(), thumb = new THREE.Vector3();

  function set(action, weight, at) {
    action.setEffectiveWeight(weight);
    action.time = at * action.getClip().duration;
  }

  // Weights every clip; all the running cycles share one phase so they blend cleanly.
  function locomotion(dt) {
    const { actions, shift } = rig;
    const speed = Math.hypot(pose.vx, pose.vz), moving = clamp01(speed / 2) * (1 - pose.slide) * (1 - pose.air);
    flinch += (pose.hit * lerp(0.6, 0.25, moving) - flinch) * (1 - Math.exp(-22 * dt));
    const run = clamp01((speed - 2.4) / 1.2);
    const f = Math.max(0, pose.vz), b = Math.max(0, -pose.vz), l = Math.max(0, pose.vx), r = Math.max(0, -pose.vx);
    const sum = f + b + l + r || 1;
    phase = (phase + dt * speed / (lerp(1.85, 2.6, run) + Math.max(0, speed - 5.5) * 0.22)) % 1;   // stride length, matched so planted feet grip
    const dead = clamp01(pose.fall * 4), hit = flinch * (1 - dead), live = (1 - dead) * (1 - hit);
    set(actions.idle, (1 - moving) * live, (time / actions.idle.getClip().duration) % 1);
    set(actions.walk, moving * f / sum * (1 - run) * live, (phase + shift.walk) % 1);
    set(actions.run, moving * f / sum * run * live, (phase + shift.run) % 1);
    set(actions.back, moving * b / sum * live, (phase + shift.back) % 1);
    set(actions.left, moving * l / sum * live, (phase + shift.left) % 1);
    set(actions.right, moving * r / sum * live, (phase + shift.right) % 1);
    set(actions.hit, hit, clamp01(1 - pose.hit) * 0.99);
    set(actions.death, dead, Math.min(0.999, pose.fall));
    rig.mixer.update(0);
  }

  function turn(bone, axis, angle) {
    if (angle) rotateWorld(bone, q.setFromAxisAngle(axis, angle));
  }

  // A critically damped spring per value.
  function settle(dt) {
    pose.pitch = wanted.pitch;
    pose.fall = wanted.fall ? Math.min(wanted.fall, pose.fall + dt * 0.95) : 0;   // the clip's own pace
    pose.hit = wanted.hit;
    for (let i = 0; i < EASED.length; i++) {
      const key = EASED[i], pull = 2 / EASE[key], x = pull * dt, fade = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const gap = pose[key] - wanted[key], step = (rate[key] + pull * gap) * dt;
      rate[key] = (rate[key] - pull * step) * fade;
      pose[key] = wanted[key] + (gap + step) * fade;
    }
  }

  function animate(dt) {
    time += dt;
    settle(dt);
    if (!rig) return;
    const { bones, saved, fists } = rig;
    for (let i = 0; i < saved.length; i++) { saved[i].b.quaternion.copy(saved[i].q); saved[i].b.position.copy(saved[i].p); }
    locomotion(dt);
    for (let i = 0; i < saved.length; i++) { saved[i].q.copy(saved[i].b.quaternion); saved[i].p.copy(saved[i].b.position); }

    const alive = 1 - clamp01(pose.fall * 4);
    group.updateWorldMatrix(true, true);
    group.getWorldQuaternion(facing);
    across.set(1, 0, 0).applyQuaternion(facing);

    // Hips down (crouch, slide), then the back leans and twists into the aim.
    const drop = pose.drop * alive;
    if (drop > 0.001) {
      bones.body.getWorldPosition(v);
      v.y -= drop;
      bones.body.position.copy(bones.body.parent.worldToLocal(v));
      bones.body.updateWorldMatrix(false, true);
    }
    const aim = pose.raise * alive;
    turn(bones.abdomen, across, pose.lean * alive + pose.pitch * aim * 0.45);
    // Long guns are shot side-on, left shoulder leading; handguns square to the target.
    const blade = weapon.hold.short ? 0 : BLADE * aim;
    // The clips swing the shoulders about; hold them near the stance so both hands can reach.
    shoulders(bones);
    const swing = Math.atan2(rightJoint.z - leftJoint.z, leftJoint.x - rightJoint.x);
    const twist = -blade - swing * lerp(0.7, 1, aim) * alive;
    turn(bones.chest, up, twist);
    turn(bones.neck, up, -twist * 0.5);
    turn(bones.head, up, -twist * 0.5);
    turn(bones.neck, across, -pose.lean * alive * 0.7);
    legs(bones, alive);
    if (alive > 0) {
      for (let i = 0; i < fists.length; i++) fists[i].bone.quaternion.slerp(fists[i].q, alive);
      holdRifle(bones);
      dropFrom.copy(weapon.root.position);
      dropTurn.copy(weapon.root.quaternion);
    }
    if (pose.fall > 0) dropRifle();
  }

  // Feet follow the clip, except in the air and in a slide; knees bend to suit the hips.
  function legs(bones, alive) {
    const slide = pose.slide * alive, air = pose.air * alive;
    // Eases in over the first few centimetres, so the knees never snap to the solved pose.
    const weight = clamp01(Math.max(pose.drop * alive * 12, slide * 4, air * 4));
    if (weight <= 0) return;
    pole.set(0, 0, 1).applyQuaternion(facing);
    for (let i = 0; i < 2; i++) {
      const leg = i ? bones.left : bones.right;
      leg.foot.getWorldPosition(v);
      group.worldToLocal(v);
      v.y += air * (i ? 0.22 : 0.4);
      v.z += air * (i ? -0.15 : 0.12);
      // The right leg leads the slide; the left folds underneath.
      v.set(lerp(v.x, i ? 0.2 : -0.14, slide), lerp(v.y, 0.12, slide), lerp(v.z, i ? 0.2 : 0.95, slide));
      group.localToWorld(v);
      target.copy(v);
      leg.foot.position.copy(leg.foot.parent.worldToLocal(v));
      leg.foot.updateWorldMatrix(false, true);
      thigh.copy(leg.upperLeg.quaternion);
      shin.copy(leg.lowerLeg.quaternion);
      reach(leg.upperLeg, leg.lowerLeg, leg.ankle, target, pole);
      if (weight < 1) {
        leg.upperLeg.quaternion.slerp(thigh, 1 - weight);
        leg.lowerLeg.quaternion.slerp(shin, 1 - weight);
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
    tilt.setFromAxisAngle(sideways, pose.lean);
    const { root } = weapon, body = root.children[0];
    if (hold.short) {
      middle.addVectors(rightJoint, leftJoint).multiplyScalar(0.5);
      low.set(-0.03, -0.22 + pose.drop * 0.2 * (1 - pose.slide), 0.31).applyQuaternion(tilt);
      high.set(-0.03, -0.05 - Math.sin(pose.pitch) * 0.34, 0.36 * Math.cos(pose.pitch));
      root.position.copy(middle).add(low.lerp(high, r));
      root.quaternion.setFromEuler(euler.set(lerp(0.75 + Math.min(0, pose.lean), pose.pitch, r), lerp(0.25, 0, r), 0, 'YXZ'));
    } else {
      const back = Math.max(gun.back * gun.unit, 0.17);
      low.copy(READY);
      low.z += Math.max(0, -pose.lean) * 0.08 + reload * 0.04;
      low.applyQuaternion(tilt);
      high.copy(AIM).applyQuaternion(tilt);
      high.z += Math.max(0, -pose.lean) * 0.08;
      high.y += Math.max(0, -pose.lean) * 0.05;
      root.quaternion.setFromEuler(euler.set(lerp(CARRY.dip + Math.min(0, pose.lean) * 0.85 - Math.max(0, pose.lean) * 0.2, pose.pitch, r), lerp(CARRY.turn, 0, r), 0, 'YXZ'));
      root.position.copy(rightJoint).add(low.lerp(high, r)).add(v.set(0, -0.03, back).applyQuaternion(root.quaternion));
    }
    // Reloading rolls the gun towards the left hand, which drops to the magazine and back.
    body.rotation.x -= reload * 0.35;
    body.rotation.z -= reload * 0.3;
    // The shoulders already carry the bob and sway, so the gun's own (which skipped on speed changes) is dropped.
    body.position.x = body.position.y = body.rotation.y = 0;
    body.updateWorldMatrix(true, false);
    body.getWorldQuaternion(gunQuat);
    // Right hand: behind a pistol grip, or wrapped around a straight stock from its right side.
    hand(bones.right, body, hold.short ? HANDGUN : gun.stock ? STOCK : gun.wing ? WING : GRIP);
    GUARD.at.set(0, hold.y - reload * 0.1, lerp(hold.z, 0.06, reload));
    hand(bones.left, body, GUARD);
  }

  function hand(s, gun, how) {
    const free = clamp01(pose.fall * 4);   // letting go
    thigh.copy(s.upperArm.quaternion);
    shin.copy(s.lowerArm.quaternion);
    palm.copy(s.wrist.quaternion);
    gun.localToWorld(target.copy(how.at));
    target.add(v.copy(how.wrist).applyQuaternion(gunQuat));
    // A long reach rolls the shoulder forward rather than leaving the hand short of the gun.
    s.upperArm.getWorldPosition(v);
    const far = v.distanceTo(target) - s.length * 0.96;
    if (far > 0) {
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

  function flash(on) {
    for (let i = 0; i < cloth.length; i++) cloth[i].emissive.setHex(on ? 0x777777 : 0);
  }

  const setUniform = (team) => { jacket.setHex(UNIFORMS[team]); };

  return { group, contact, pose: wanted, animate, flash, setUniform };
}

// Where in its cycle (0 to 1) a clip lifts the left foot highest.
function beat(clip) {
  const { times, values } = clip.tracks.find((t) => t.name === 'FootL.position');
  let s = 0, c = 0;
  for (let i = 0; i < times.length - 1; i++) {
    const a = times[i] / clip.duration * Math.PI * 2;
    s += values[i * 3 + 1] * Math.sin(a);
    c += values[i * 3 + 1] * Math.cos(a);
  }
  return Math.atan2(s, c) / (Math.PI * 2);
}

// Where a finger meets the palm, seen from the wrist. (All the first finger bones start at the
// same point in this rig, so only the second ones tell the fingers apart.)
function knuckle(bone, finger, side, out) {
  const base = bone(finger + 1 + side);
  return out.copy(bone(finger + 2 + side).position).applyQuaternion(base.quaternion).add(base.position);
}

const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), matrix = new THREE.Matrix4();
// Orientation of a hand from where its fingers and thumb point.
function basis(fingers, thumb, out = new THREE.Quaternion()) {
  by.copy(fingers).normalize();
  bx.copy(thumb).addScaledVector(by, -thumb.dot(by)).normalize();
  bz.crossVectors(bx, by);
  return out.setFromRotationMatrix(matrix.makeBasis(bx, by, bz));
}

function shade() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'), fade = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  fade.addColorStop(0, 'rgba(0,0,0,0.72)');
  fade.addColorStop(0.45, 'rgba(0,0,0,0.45)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
