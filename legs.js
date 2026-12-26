// How a bot gets around: routes over the path nodes, acceleration, and sliding along cover.
import { trainFloor } from './train.js';

const ACCEL = 14, FALL = 30;

// `out` is the brain's output; its `speed` and `face` are filled in here.
export function createLegs(world, nav, out) {
  const path = new Int16Array(nav.nodes.length), goal = { x: 0, z: 0, y: 0 };
  let count = 0, step = 0, stuckTime = 0, stuckX = 0, stuckZ = 0, turn = 1, vx = 0, vz = 0, vy = 0;
  const legs = { goal, moved: false, scraped: false, goTo, move, follow, settle, reset, lastLeg: () => step >= count };

  // Route to a point: along the nodes, then straight to the spot itself.
  function goTo(pos, x, z, y = 0) {
    goal.x = x;
    goal.z = z;
    goal.y = y;
    count = Math.abs(pos.y - y) < 0.3 && nav.walkable(pos.x, pos.z, x, z, y) ? 0 : nav.route(pos.x, pos.z, pos.y, nav.nearest(x, z, y), path);
    step = 0;
    stuckTime = 0;
  }

  // Accelerates towards a point. Running into cover slides along its face instead.
  function move(pos, x, z, dt, speed) {
    const dx = x - pos.x, dz = z - pos.z, length = Math.hypot(dx, dz);
    if (length < 0.2) return false;
    const ux = dx / length, uz = dz / length, top = Math.min(speed, length * 9 + 1);
    const k = 1 - Math.exp(-ACCEL * dt), fromX = pos.x, fromZ = pos.z;
    vx += (ux * top - vx) * k;
    vz += (uz * top - vz) * k;
    const stride = Math.hypot(vx, vz) * dt;
    const wantX = pos.x + vx * dt, wantZ = pos.z + vz * dt;
    legs.moved = true;
    pos.x = wantX;
    pos.z = wantZ;
    world.collide(pos);
    const nx = pos.x - wantX, nz = pos.z - wantZ, push = Math.hypot(nx, nz);
    legs.scraped = push > stride * 0.3;
    if (legs.scraped) {
      const along = -nz * ux + nx * uz;
      const way = Math.abs(along) > push * 0.15 ? Math.sign(along) : turn;
      pos.x += -nz / push * way * stride;
      pos.z += nx / push * way * stride;
      world.collide(pos);
    }
    if (dt > 0) {
      vx = (pos.x - fromX) / dt;
      vz = (pos.z - fromZ) / dt;
      const over = Math.hypot(vx, vz) / speed;   // being pushed off cover adds no speed
      if (over > 1) { vx /= over; vz /= over; }
    }
    out.speed = Math.hypot(vx, vz);
    return true;
  }

  // Walks the current route; returns false once the goal is reached.
  function follow(pos, dt, speed) {
    let x = goal.x, z = goal.z;
    if (step < count) {
      const node = nav.nodes[path[step]];
      if (Math.hypot(node.x - pos.x, node.z - pos.z) < 0.6) step++;
      else { x = node.x; z = node.z; }
    }
    if (!move(pos, x, z, dt, speed)) return step < count;
    out.face = Math.atan2(x - pos.x, z - pos.z);
    if ((stuckTime += dt) > 0.7) {   // barely moved: switch sides and plan again
      if (Math.hypot(pos.x - stuckX, pos.z - stuckZ) < 0.5) { turn = -turn; goTo(pos, goal.x, goal.z, goal.y); }
      stuckX = pos.x;
      stuckZ = pos.z;
      stuckTime = 0;
    }
    return true;
  }

  // Floors: stick to ramps and train plates, fall off edges.
  function settle(pos, dt) {
    if (!legs.moved) vx = vz = 0;
    const floor = world.collide(pos);
    if (pos.y > floor + 0.4) { vy -= FALL * dt; pos.y = Math.max(floor, pos.y + vy * dt); }
    else { pos.y = Math.max(floor, trainFloor(pos.x, pos.z)); vy = 0; }
  }

  function reset(x, z) {
    count = step = 0;
    goal.x = x;
    goal.z = z;
    goal.y = 0;
    vx = vz = vy = stuckTime = 0;
  }
  return legs;
}
