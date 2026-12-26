// Leaning out at a corner: aiming with the gun held back by something it could clear, the upper body tips past the edge.
import * as THREE from 'three';

const OUT = 0.45, AHEAD = 1.7;   // metres the gun moves over, and how close the edge must be
const smooth = (t) => t * t * (3 - 2 * t);

// `seen` is where enemies see and shoot at the player: it moves out with the lean.
export function createPeek(world) {
  const gun = new THREE.Vector3(), flat = new THREE.Vector3(), way = new THREE.Vector3(), normal = new THREE.Vector3(), seen = new THREE.Vector3();
  let want = false, amount = 0;
  const clear = (from, dir, length) => world.raycast(from, dir, length, normal) >= length;

  // `side`: 1 with the gun on the right shoulder, -1 on the left. Writes state.peek, + to the soldier's left.
  function update(dt, player, forward, right, aiming) {
    const state = player.getState(), { position } = player.group, side = state.left ? -1 : 1, settled = state.shoulder === (state.left ? 1 : 0);
    flat.copy(forward);
    way.copy(right).multiplyScalar(side);
    gun.copy(position).addScaledVector(way, 0.2);
    gun.y += 1.45 - state.crouchAmount * 0.38;
    want = aiming && settled && state.grounded && !state.sliding && state.speed < 4 && !clear(gun, flat, AHEAD) && clear(gun, way, OUT + 0.12) && clear(gun.addScaledVector(way, OUT), flat, AHEAD);
    amount = THREE.MathUtils.clamp(amount + (want ? dt : -dt) / 0.2, 0, 1);
    state.peek = -side * smooth(amount);
    seen.copy(position).addScaledVector(right, -state.peek * OUT);
  }
  return { update, seen };
}
