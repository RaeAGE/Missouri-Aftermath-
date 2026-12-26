// Loads the soldiers and builds one: model near and far, uniform colour, skeleton, moves and hands.
// Models and most moves: Microsoft Rocketbox, MIT. +Z is forward and -X is the soldier's right.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { lit, loading } from './materials.js';

const DIR = './assets/soldiers/', NAMES = ['male_01', 'female_01', 'male_03', 'male_04'];
export const LOOKS = NAMES.length;
export const UNIFORMS = { blue: 0x5a88dc, red: 0xd8493d };
const loader = new GLTFLoader(loading), pictures = new THREE.TextureLoader(loading);
const models = NAMES.map((name) => loader.loadAsync(`${DIR}${name}.glb`)), moves = loader.loadAsync(`${DIR}moves.glb`);
const paints = {};

function picture(name, colour) {
  if (paints[name]) return paints[name];
  const t = pictures.load(`${DIR}${name}.webp`);
  t.flipY = false;
  t.anisotropy = 4;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  return (paints[name] = t);
}

// Cloth is stored grey; the mask says how much of the team's colour each part takes.
function cloth(name, tint) {
  const material = lit(new THREE.MeshStandardMaterial({ map: picture(`${name}_a`, true), normalMap: picture(`${name}_n`), roughness: 0.82 }));
  material.normalScale.set(1, -1);
  const mask = { value: picture(`${name}_m`) }, arena = material.onBeforeCompile;
  material.onBeforeCompile = (s) => {
    arena(s);
    Object.assign(s.uniforms, { uMask: mask, uTeam: tint });
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D uMask; uniform vec3 uTeam;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), uTeam * 1.25, texture2D(uMask, vMapUv).r);');
  };
  material.customProgramCacheKey = () => 'soldier';
  return material;
}

const vec = () => new THREE.Vector3();
const bx = vec(), by = vec(), bz = vec(), matrix = new THREE.Matrix4();
// Orientation of a hand from where its fingers and thumb side point.
export function basis(fingers, thumb, out = new THREE.Quaternion()) {
  by.copy(fingers).normalize();
  bx.copy(thumb).addScaledVector(by, -thumb.dot(by)).normalize();
  bz.crossVectors(bx, by);
  return out.setFromRotationMatrix(matrix.makeBasis(bx, by, bz));
}

export async function createRig(look) {
  const name = NAMES[look % LOOKS], [source, { animations }] = await Promise.all([models[look % LOOKS], moves]);
  const model = clone(source.scene), tint = { value: new THREE.Color(UNIFORMS.blue) }, material = cloth(name, tint);
  const near = model.getObjectByName('near'), far = model.getObjectByName('far');
  for (const mesh of [near, far]) {
    mesh.material = material;
    mesh.castShadow = mesh.receiveShadow = true;
    // One generous sphere in place of the resting pose's, so lying down or leaping never clips out.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2);
  }
  far.castShadow = far.visible = false;
  model.updateMatrixWorld(true);

  const bone = (key) => model.getObjectByName(`Bip01${key ? `_${key}` : ''}`);
  const a = vec(), b = vec();
  const side = (s) => {
    const part = {
      upperArm: bone(`${s}_UpperArm`), lowerArm: bone(`${s}_Forearm`), wrist: bone(`${s}_Hand`),
      upperLeg: bone(`${s}_Thigh`), lowerLeg: bone(`${s}_Calf`), foot: bone(`${s}_Foot`),
      grasp: basis(bone(`${s}_Finger2`).position, a.subVectors(bone(`${s}_Finger1`).position, bone(`${s}_Finger4`).position)).invert(),
    };
    part.length = part.upperArm.getWorldPosition(a).distanceTo(part.lowerArm.getWorldPosition(b)) + b.distanceTo(part.wrist.getWorldPosition(a));
    return part;
  };
  const bones = { body: bone(''), abdomen: bone('Spine'), waist: bone('Spine1'), chest: bone('Spine2'), head: bone('Head'), right: side('R'), left: side('L') };

  // Hands closed around a gun; the right forefinger stays straighter, on the trigger.
  const fists = [], bend = new THREE.Quaternion(), hinge = new THREE.Vector3(0, 0, 1);
  for (const s of ['R', 'L']) for (const finger of [0, 1, 2, 3, 4]) for (const joint of ['', 1, 2]) {
    const part = bone(`${s}_Finger${finger}${joint}`), pointing = s === 'R' && finger === 1;
    const curl = finger === 0 ? 0.25 : pointing ? (joint === '' ? 0.35 : 0.5) : joint === '' ? 0.75 : 0.95;
    fists.push({ bone: part, q: part.quaternion.clone().multiply(bend.setFromAxisAngle(hinge, curl)) });
  }

  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const clip of animations) actions[clip.name] = mixer.clipAction(clip).setEffectiveWeight(clip.name === 'idle' ? 1 : 0).play();

  // Bones the code bends. Their clip pose is put back before the mixer runs again.
  const { right, left } = bones, bent = [bones.body, bones.abdomen, bones.waist, bones.chest, bones.head, ...fists.map((f) => f.bone)];
  for (const s of [right, left]) bent.push(s.upperArm, s.lowerArm, s.wrist, s.upperLeg, s.lowerLeg, s.foot);
  const saved = bent.map((part) => ({ b: part, q: part.quaternion.clone(), p: part.position.clone() }));
  return { model, near, far, material, tint, bones, mixer, actions, fists, saved, reach: bones.body.position.y / REFERENCE };
}
const REFERENCE = 0.924;   // hip height of the soldier the moves were made on
