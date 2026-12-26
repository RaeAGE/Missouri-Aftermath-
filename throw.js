// The throw, shared by the player and the bots: reach for a grenade, pull the pin, wind up, let go, follow through.
// Drives `arm`, which soldier.js lays over whatever else the body is doing.
import * as THREE from 'three';

const DRAW = 0.46, LEAVES = 0.13, WHIP = 0.62;   // seconds: to the wind-up, until it leaves the hand, and the whole swing
const smooth = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
// Where the throwing hand is, in metres from its own shoulder: x towards the chest, y up, z ahead. Then the turn of the chest and its lean.
const DRAWN = [[0, 0.1, -0.34, 0.3, 0, 0], [0.13, 0.05, -0.47, 0.1, -0.05, 0.1], [0.27, 0.2, -0.13, 0.35, 0.05, 0.04], [0.33, 0.17, -0.1, 0.36, 0, 0], [DRAW, -0.2, 0.17, -0.27, -0.62, -0.13]];
const THROWN = [[0, -0.2, 0.17, -0.27, -0.62, -0.13], [0.06, -0.12, 0.42, -0.02, -0.15, -0.02], [LEAVES, 0.02, 0.36, 0.34, 0.3, 0.14], [0.24, 0.2, -0.06, 0.44, 0.52, 0.27], [0.36, 0.28, -0.32, 0.28, 0.42, 0.22], [WHIP, 0.12, -0.3, 0.3, 0, 0]];
function along(keys, t, arm) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1], d = keys[Math.min(keys.length - 1, i + 2)], u = Math.min(1, Math.max(0, (t - b[0]) / (c[0] - b[0])));
  const bend = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
  arm.at.set(bend(1), bend(2), bend(3));
  arm.twist = bend(4);
  arm.lean = bend(5);
}

export function createThrow() {
  // `on`: how far the hand has left the gun. `palm`: where the grenade sits, in the world. `pull`: the other hand helping with the pin.
  const arm = { on: 0, at: new THREE.Vector3(), twist: 0, lean: 0, pull: 0, holding: false, palm: new THREE.Vector3(), turn: new THREE.Quaternion() };
  const toss = { arm, busy: false, held: false, left: false, pinned: false, key: '', start, update, stop };   // key: the button that holds it back
  let time = 0, winding = false, breath = 0;

  function start() { if (toss.busy) return false; toss.busy = winding = true; toss.held = false; time = breath = 0; return true; }
  function stop() { toss.busy = toss.held = toss.left = toss.pinned = arm.holding = false; arm.on = arm.twist = arm.lean = arm.pull = 0; }

  // `hold` keeps it wound up, ready to go. `left` and `pinned` are true for the one frame they happen in.
  function update(dt, hold) {
    toss.left = toss.pinned = false;
    if (!toss.busy) return;
    const before = time;
    time += dt;
    if (winding) {
      toss.pinned = before < 0.29 && time >= 0.29;
      arm.holding = time > 0.13;
      arm.on = smooth(0, 0.13, time);
      arm.pull = smooth(0.15, 0.26, time) * (1 - smooth(0.33, 0.42, time));
      along(DRAWN, Math.min(time, DRAW), arm);
      if (time < DRAW) return;
      toss.held = true;
      breath += dt;
      arm.at.y += Math.sin(breath * 2.4) * 0.008;
      if (hold) return;
      winding = toss.held = false;
      time = 0;
      return;
    }
    toss.left = before < LEAVES && time >= LEAVES;
    arm.holding = time < LEAVES;
    arm.on = 1 - smooth(0.36, WHIP, time);
    along(THROWN, time, arm);
    if (time >= WHIP) stop();
  }
  return toss;
}
