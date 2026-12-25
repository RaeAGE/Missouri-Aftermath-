// The rigged soldier shared by the player and the bot: clip blending, then code on top
// for what the clips do not have (holding the rifle, aiming, crouch, jump and slide).
// Model: "SWAT" by Quaternius, CC0. +Z is forward and -X is the soldier's right.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { HELD } from './weapon.js';
import { reach, rotateWorld, setWorldQuaternion } from './ik.js';

const HEIGHT = 1.94, AIM_Y = 1.45;
const source = new GLTFLoader().loadAsync('./assets/soldier.glb');
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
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
  const pose = { vx: 0, vz: 0, drop: 0, lean: 0, slide: 0, air: 0, raise: 0, pitch: 0, fall: 0, hit: 0 };

  const cloth = [], jacket = new THREE.Color(UNIFORMS.blue);
  let rig = null, phase = 0, time = 0;

  source.then((gltf) => { rig = build(gltf); });

  function build(gltf) {
    const model = clone(gltf.scene), painted = new Map();
    model.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      let material = painted.get(mesh.material);
      if (!material) {
        material = mesh.material.clone();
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
      grasp: basis(bone(`Middle1${s}`).position, bone(`Thumb1${s}`).position).invert(),
    });
    const bones = { body: bone('Body'), abdomen: bone('Abdomen'), chest: bone('Torso'), neck: bone('Neck'), right: side('R'), left: side('L') };

    const mixer = new THREE.AnimationMixer(model), actions = {};
    for (const [key, name] of Object.entries(CLIPS)) {
      const clip = gltf.animations.find((c) => c.name.endsWith('|' + name));
      actions[key] = mixer.clipAction(clip);
      actions[key].setEffectiveWeight(key === 'idle' ? 1 : 0).play();
    }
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
    const bent = [bones.body, bones.abdomen, bones.chest, bones.neck, ...fists.map((f) => f.bone)];
    for (const s of [right, left]) bent.push(s.upperArm, s.lowerArm, s.wrist, s.upperLeg, s.lowerLeg, s.foot);
    const saved = bent.map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone() }));
    return { bones, mixer, actions, fists, saved };
  }

  const q = new THREE.Quaternion(), facing = new THREE.Quaternion(), gunQuat = new THREE.Quaternion(), euler = new THREE.Euler();
  const across = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const target = new THREE.Vector3(), pole = new THREE.Vector3(), v = new THREE.Vector3();
  const fingers = new THREE.Vector3(), thumb = new THREE.Vector3();

  function set(action, weight, at) {
    action.setEffectiveWeight(weight);
    action.time = at * action.getClip().duration;
  }

  // Weights every clip; all the running cycles share one phase so they blend cleanly.
  function locomotion(dt) {
    const { actions } = rig;
    const speed = Math.hypot(pose.vx, pose.vz), moving = clamp01(speed / 1.6) * (1 - pose.slide) * (1 - pose.air);
    const run = clamp01((speed - 2.8) / 2.4);
    const f = Math.max(0, pose.vz), b = Math.max(0, -pose.vz), l = Math.max(0, pose.vx), r = Math.max(0, -pose.vx);
    const sum = f + b + l + r || 1;
    phase = (phase + dt * speed / lerp(2, 3.6, run)) % 1;
    const dead = clamp01(pose.fall * 4), hit = pose.hit * 0.6 * (1 - dead), live = (1 - dead) * (1 - hit);
    set(actions.idle, (1 - moving) * live, (time / actions.idle.getClip().duration) % 1);
    set(actions.walk, moving * f / sum * (1 - run) * live, phase);
    set(actions.run, moving * f / sum * run * live, phase);
    set(actions.back, moving * b / sum * live, phase);
    set(actions.left, moving * l / sum * live, phase);
    set(actions.right, moving * r / sum * live, phase);
    set(actions.hit, hit, clamp01(1 - pose.hit) * 0.99);
    set(actions.death, dead, Math.min(0.999, pose.fall));
    rig.mixer.update(0);
  }

  function turn(bone, axis, angle) {
    if (angle) rotateWorld(bone, q.setFromAxisAngle(axis, angle));
  }

  function animate(dt) {
    time += dt;
    if (!rig) return;
    const { bones, saved, fists } = rig;
    for (let i = 0; i < saved.length; i++) { saved[i].b.quaternion.copy(saved[i].q); saved[i].b.position.copy(saved[i].p); }
    locomotion(dt);
    for (let i = 0; i < saved.length; i++) { saved[i].q.copy(saved[i].b.quaternion); saved[i].p.copy(saved[i].b.position); }

    const alive = 1 - clamp01(pose.fall * 4);
    weapon.root.visible = pose.fall < 0.3;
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
    turn(bones.chest, up, -0.45 * aim);
    turn(bones.neck, up, 0.45 * aim);
    turn(bones.neck, across, -pose.lean * alive * 0.7);
    legs(bones, alive);
    if (alive <= 0) return;

    for (let i = 0; i < fists.length; i++) fists[i].bone.quaternion.copy(fists[i].q);
    holdRifle(bones);
  }

  // Feet follow the clip, except in the air and in a slide; knees bend to suit the hips.
  function legs(bones, alive) {
    const slide = pose.slide * alive, air = pose.air * alive;
    if (pose.drop * alive < 0.005 && slide < 0.01 && air < 0.01) return;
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
      reach(leg.upperLeg, leg.lowerLeg, leg.ankle, target, pole);
    }
  }

  // The rifle is placed first (low-ready to shouldered), then both hands reach for it.
  function holdRifle(bones) {
    const r = pose.raise, cant = pose.slide * (1 - r), bob = Math.sin(phase * Math.PI * 4) * 0.02 * (1 - r);
    const sink = pose.drop + pose.lean * 0.12;
    // Handguns are pushed out at arm's length, on the centre line.
    const out = weapon.hold.short ? r : 0;
    weapon.root.position.set(
      lerp(-0.17, -0.11, r) + out * 0.06,
      lerp(1.15 + bob, AIM_Y - Math.sin(pose.pitch) * 0.2, r) - sink,
      lerp(0.2, 0.2 * Math.cos(pose.pitch), r) + pose.lean * 0.2 + out * 0.22);
    weapon.root.quaternion.setFromEuler(euler.set(
      lerp(0.6, pose.pitch, r) - 0.25 * cant, lerp(0.35, 0, r) + 0.6 * cant, 0.4 * cant));
    const body = weapon.root.children[0];
    body.updateWorldMatrix(true, false);
    body.getWorldQuaternion(gunQuat);
    // Right hand on the grip: fingers forward, thumb up.
    hand(bones.right, body, 0, -0.01, -0.005, -0.015, 0.005, -0.06, 0, -0.3, 1, 0, 1, 0, -1, -0.8, -0.3);
    // Left hand under the handguard: fingers across, thumb forward.
    hand(bones.left, body, 0, weapon.hold.y, weapon.hold.z, 0.055, -0.035, -0.02, -1, 0.25, 0.3, 0, 0, 1, 1, -1, 0);
  }

  // Grip point and wrist offset are in the rifle's space, the elbow pole in the soldier's.
  function hand(s, gun, gx, gy, gz, ox, oy, oz, fx, fy, fz, tx, ty, tz, px, py, pz) {
    gun.localToWorld(target.set(gx, gy, gz));
    target.add(v.set(ox, oy, oz).applyQuaternion(gunQuat));
    reach(s.upperArm, s.lowerArm, s.wrist, target, pole.set(px, py, pz).applyQuaternion(facing));
    fingers.set(fx, fy, fz).applyQuaternion(gunQuat);
    thumb.set(tx, ty, tz).applyQuaternion(gunQuat);
    setWorldQuaternion(s.wrist, basis(fingers, thumb, q).multiply(s.grasp));
  }

  function flash(on) {
    for (let i = 0; i < cloth.length; i++) cloth[i].emissive.setHex(on ? 0x777777 : 0);
  }

  const setUniform = (team) => { jacket.setHex(UNIFORMS[team]); };

  return { group, contact, pose, animate, flash, setUniform };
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
