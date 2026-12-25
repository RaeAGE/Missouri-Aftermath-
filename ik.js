// Small world-space bone helpers: two-bone IK and turning a bone about a world axis.
import * as THREE from 'three';

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const dir = new THREE.Vector3(), bend = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
const turn = new THREE.Quaternion(), world = new THREE.Quaternion(), parent = new THREE.Quaternion();

// Applies a world-space rotation to a bone, then refreshes it and its children.
export function rotateWorld(bone, rotation) {
  bone.getWorldQuaternion(world);
  bone.parent.getWorldQuaternion(parent).invert();
  bone.quaternion.copy(parent).multiply(rotation).multiply(world);
  bone.updateWorldMatrix(false, true);
}

export function setWorldQuaternion(bone, rotation) {
  bone.parent.getWorldQuaternion(parent).invert();
  bone.quaternion.copy(parent).multiply(rotation);
  bone.updateWorldMatrix(false, true);
}

function point(bone, child, target) {
  bone.getWorldPosition(a);
  child.getWorldPosition(b);
  from.subVectors(b, a).normalize();
  to.subVectors(target, a).normalize();
  rotateWorld(bone, turn.setFromUnitVectors(from, to));
}

const knee = new THREE.Vector3();
// Bends `upper` and `lower` so `end` reaches `target`, with the middle joint toward `pole`.
export function reach(upper, lower, end, target, pole) {
  upper.getWorldPosition(a);
  lower.getWorldPosition(b);
  end.getWorldPosition(c);
  const la = a.distanceTo(b), lb = b.distanceTo(c);
  dir.subVectors(target, a);
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(la - lb) + 0.001, la + lb - 0.001);
  dir.normalize();
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  const cos = (la * la + d * d - lb * lb) / (2 * la * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  knee.copy(a).addScaledVector(dir, la * cos).addScaledVector(bend, la * sin);
  point(upper, lower, knee);
  point(lower, end, target);
}
