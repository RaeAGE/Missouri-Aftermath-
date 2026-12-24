// Finds the far side of nearby cover, and the edge to peek from. No per-call allocations.
import * as THREE from 'three';
import { BOXES } from './arena.js';

const GAP = 0.6, TALL = 1.3;

export function createCover(world) {
  const boxes = BOXES.filter((b) => b.y === 0 && b.h >= TALL && b.kind !== 'wall' && b.kind !== 'post');
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), normal = new THREE.Vector3();
  const spot = new THREE.Vector3();
  // x/z: where to hide. peekX/peekZ: a step out past the nearest corner.
  const out = { x: 0, z: 0, peekX: 0, peekZ: 0, found: false };

  function visible(player, x, y, z) {
    eye.set(player.x, player.y + 1.55, player.z);
    dir.set(x, y, z).sub(eye);
    const distance = dir.length();
    return world.raycast(eye, dir.normalize(), distance, normal) >= distance;
  }

  // Best cover within `reach` of `pos`, skipping anything close to (avoidX, avoidZ).
  function find(pos, player, reach, avoidX = 99, avoidZ = 99) {
    let best = Infinity;
    out.found = false;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const dx = b.x - player.x, dz = b.z - player.z;
      const alongX = Math.abs(dx) > Math.abs(dz);       // which face points away from the player
      const side = Math.sign(alongX ? dx : dz) || 1;
      const half = (alongX ? b.d : b.w) / 2;            // half the width of that face
      const slide = THREE.MathUtils.clamp(alongX ? pos.z - b.z : pos.x - b.x, -half + 0.35, half - 0.35);
      const x = alongX ? b.x + side * (b.w / 2 + GAP) : b.x + slide;
      const z = alongX ? b.z + slide : b.z + side * (b.d / 2 + GAP);
      const near = Math.hypot(x - pos.x, z - pos.z);
      const score = near - Math.min(Math.hypot(x - player.x, z - player.z), 16) * 0.25;
      if (near > reach || score >= best || Math.abs(x) > 22 || Math.abs(z) > 22) continue;
      if (Math.hypot(x - avoidX, z - avoidZ) < 2) continue;
      spot.set(x, 0, z);
      world.collide(spot);
      if (Math.hypot(spot.x - x, spot.z - z) > 0.05 || visible(player, x, 1.15, z)) continue;
      best = score;
      out.found = true;
      out.x = x;
      out.z = z;
      // Peek past whichever end of the face opens a view of the player.
      const centre = alongX ? b.z : b.x, first = Math.sign(slide) || 1;
      for (let k = 0; k < 2; k++) {
        const end = centre + (k ? -first : first) * (half + 0.55);
        out.peekX = alongX ? x : end;
        out.peekZ = alongX ? end : z;
        if (visible(player, out.peekX, 1.6, out.peekZ)) break;
      }
    }
    return out.found;
  }

  return { out, find };
}
