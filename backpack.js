// The bomb backpack: under its parachute, on the ground, being swung on, worn, and armed.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lit, loading, texture } from './materials.js';
import { movers } from './shadows.js';

export const SWING = 1.05;   // seconds from reaching down to wearing it
const SINK = 2.6, FREE = 1.25, HANDLE = 0.57;
const lerp = THREE.MathUtils.lerp, clamp01 = (v) => Math.min(1, Math.max(0, v)), ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

export function createBackpack(scene) {
  const bag = new THREE.Group(), chute = parachute();
  bag.visible = chute.root.visible = false;
  scene.add(bag, chute.root);
  const map = texture('./assets/bomb/fabric_a', { colour: true }), normalMap = texture('./assets/bomb/fabric_n', { channels: 2 });
  const clock = screen(), light = new THREE.MeshBasicMaterial({ color: 0x3a0503 });
  const skins = {
    cloth: lit(new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })),
    bombBox: lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })), bombScreen: clock.material, bombLight: light,
  };
  const parts = {};
  const ready = new GLTFLoader(loading).loadAsync('./assets/bomb/bag.glb').then(({ scene: kit }) => {
    for (const name of ['bag', 'bag_far', 'straps_loose', 'straps_worn']) {
      const holder = parts[name] = new THREE.Group();
      kit.getObjectByName(name).traverse((o) => {
        if (!o.isMesh) return;
        const mesh = new THREE.Mesh(o.geometry, skins[o.material.name]);
        mesh.receiveShadow = true;
        holder.add(mesh);
        if (name === 'bag_far' ? false : o.material.name === 'cloth') movers.push(mesh);
      });
      bag.add(holder);
    }
    wear(false);
  });
  function wear(on) { if (parts.straps_worn) { parts.straps_worn.visible = on; parts.straps_loose.visible = !on; } }

  // Where the bag is on a soldier's back.
  const seat = new THREE.Vector3(), seatTurn = new THREE.Quaternion(), about = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const v = new THREE.Vector3(), side = new THREE.Vector3(), from = new THREE.Vector3(), fromTurn = new THREE.Quaternion(), rest = new THREE.Quaternion(), euler = new THREE.Euler();
  function onBack(soldier) {
    if (!soldier.back(seat, seatTurn)) { seat.copy(soldier.group.position).y += 1.3; seatTurn.copy(soldier.group.quaternion); }
    seat.add(v.set(0, -0.30, -0.225).applyQuaternion(seatTurn));
    seatTurn.multiply(about);
  }

  const state = { mode: 'none', velocity: new THREE.Vector3(), floor: 0, time: 0, spin: 0 };

  // Out of the helicopter's door, falling free until the whole canopy will be clear below the aircraft.
  function release(at, floor) {
    bag.visible = true;
    bag.position.copy(at);
    bag.rotation.set(0.5, Math.random() * 6, 0.3);
    wear(false);
    Object.assign(state, { mode: 'chute', floor, time: 0 });
    state.velocity.set(0, -1, 0);
  }
  function lie(x, y, z, turn = 0) { bag.position.set(x, y, z); bag.rotation.set(0, turn, 0); wear(false); state.mode = 'still'; bag.visible = true; }
  // Off a fallen soldier: a short tumble to the ground.
  function toss(floor) {
    fromTurn.copy(bag.quaternion);
    euler.setFromQuaternion(bag.quaternion, 'YXZ');
    rest.setFromEuler(euler.set(0, euler.y, 0));
    wear(false);
    Object.assign(state, { mode: 'toss', floor, time: 0 });
    state.velocity.set(Math.random() - 0.5, 2, Math.random() - 0.5);
  }

  // The swing, `t` seconds in: kneel and take the handle, lift, sling over the left shoulder. Drives the soldier too.
  function swing(soldier, t) {
    const { act, group } = soldier;
    if (t <= 0.02) { from.copy(bag.position); fromTurn.copy(bag.quaternion); }
    const down = ease(t / 0.26) * (1 - ease((t - 0.36) / 0.42)), lift = ease((t - 0.3) / 0.38), sling = ease((t - 0.52) / 0.46);
    act.drop = 0.5 * down;
    act.lean = 0.62 * down;
    act.reach = ease(t / 0.2) * (1 - ease((t - 0.78) / 0.24));
    if (t < 0.35) {   // square up to it
      const turn = Math.atan2(from.x - group.position.x, from.z - group.position.z) - group.rotation.y;
      group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.2;
    }
    onBack(soldier);
    side.set(1, 0, 0).applyQuaternion(group.quaternion);
    // Up beside the left hip, out past the shoulder, then round onto the back.
    v.copy(group.position).addScaledVector(side, 0.46).add(euler_(group, 0, 0.72, 0.18));
    bag.position.copy(from).lerp(v, lift);
    bag.position.lerp(seat, sling).addScaledVector(side, Math.sin(Math.PI * sling) * 0.24);
    bag.position.y += Math.sin(Math.PI * sling) * 0.3;
    bag.quaternion.copy(fromTurn).slerp(seatTurn, ease((t - 0.34) / 0.6));
    act.at.set(0, HANDLE, -0.04).applyQuaternion(bag.quaternion).add(bag.position);
    if (t > 0.72) wear(true);
    if (t < SWING) return false;
    act.drop = act.lean = act.reach = 0;
    return true;
  }
  const local = new THREE.Vector3();
  const euler_ = (group, x, y, z) => local.set(x, y, z).applyQuaternion(group.quaternion);

  function ride(soldier) {
    onBack(soldier);
    bag.position.copy(seat);
    bag.quaternion.copy(seatTurn);
  }

  // Kneeling over the bomb: off the back and down in front, then the left hand works the timer. `t` in seconds.
  const spot = new THREE.Vector3();
  function plant(soldier, t, floor) {
    const { act, group } = soldier, off = ease(t / 0.75);
    onBack(soldier);
    if (off < 1 || state.mode !== 'still') {
      spot.copy(group.position).add(euler_(group, 0.06, 0, 0.62)).setY(floor);
      side.set(1, 0, 0).applyQuaternion(group.quaternion);
      bag.position.copy(seat).lerp(spot, off).addScaledVector(side, Math.sin(Math.PI * off) * 0.42);
      rest.setFromEuler(euler.set(0, group.rotation.y + Math.PI, 0));
      bag.quaternion.copy(seatTurn).slerp(rest, off);
      wear(off < 0.15);
    }
    work(soldier, t);
  }
  function work(soldier, t) {
    const { act } = soldier, k = ease(t / 0.4);
    act.drop = 0.5 * k;
    act.lean = 0.5 * k;
    act.reach = ease((t - 0.1) / 0.35);
    act.at.set(0.03 + Math.sin(t * 9) * 0.02, 0.36 + Math.sin(t * 13) * 0.015, 0.3).applyQuaternion(bag.quaternion).add(bag.position);
  }
  const rise = (soldier) => { soldier.act.drop = soldier.act.lean = soldier.act.reach = 0; };

  // Falling and settling. Returns 'land' once when it touches down.
  function update(dt) {
    const s = state;
    s.time += dt;
    let event = '';
    if (s.mode === 'chute') {
      const open = ease((s.time - FREE) / 0.9);
      s.velocity.y = lerp(Math.max(-13, s.velocity.y - 12 * dt), -SINK, open);
      bag.position.y += s.velocity.y * dt;
      const swayX = Math.sin(s.time * 1.5) * 0.16 * open, swayZ = Math.cos(s.time * 1.15) * 0.12 * open;
      rest.setFromEuler(euler.set(swayX, s.time * 0.35, swayZ));
      bag.quaternion.slerp(rest, 1 - Math.exp(-4 * dt));
      chute.root.visible = s.time > FREE;
      chute.pose(bag, open, 0, s.time);
      if (bag.position.y <= s.floor) { lie(bag.position.x, s.floor, bag.position.z, bag.rotation.y); s.time = 0; event = 'land'; chute.falling = 1.8; }
    } else if (s.mode === 'toss') {
      s.velocity.y -= 14 * dt;
      bag.position.addScaledVector(s.velocity, dt);
      bag.quaternion.copy(fromTurn).slerp(rest, ease(s.time / 0.45));
      if (bag.position.y <= s.floor && s.velocity.y < 0) { bag.position.y = s.floor; bag.quaternion.copy(rest); s.mode = 'still'; }
    }
    if (chute.falling > 0) {   // the canopy sinks sideways and is gone
      chute.falling -= dt;
      chute.pose(null, 1, 1 - chute.falling / 1.8, s.time, dt);
      if (chute.falling <= 0) chute.root.visible = false;
    }
    return event;
  }

  // Timer face and warning light. `seconds` left, or null while it is not armed.
  function show(seconds, blink) { clock.write(seconds); light.color.setHex(blink ? 0xff2a14 : 0x3a0503); }
  function detail(away) { if (parts.bag) { parts.bag.visible = away < 16; parts.bag_far.visible = away >= 16; } }
  function hide() { bag.visible = chute.root.visible = false; chute.falling = 0; state.mode = 'none'; }

  return { bag, ready, state, release, lie, toss, swing, ride, plant, work, rise, update, show, detail, hide, wear };
}

// A round canopy of 24 gores, orange and off-white, with its lines.
function parachute() {
  const GORES = 24, RINGS = 7, R = 2.35, root = new THREE.Group(), pos = [], uv = [], colour = [], index = [], lines = [];
  const tones = [new THREE.Color(0xd9561c), new THREE.Color(0xd8d2c0)];
  for (let g = 0; g < GORES; g++) for (let i = 0; i <= RINGS; i++) for (let k = 0; k <= 2; k++) {
    const a = (g + k / 2) / GORES * Math.PI * 2, t = 0.07 + 0.93 * i / RINGS, b = t * 1.62, puff = k === 1 ? 1 + 0.05 * t : 1;
    const r = Math.sin(Math.min(b, 1.62)) * R * puff, y = Math.cos(b) * R * 0.78 * puff - (k === 1 && i === RINGS ? -0.1 : 0);
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    uv.push(k * 1.5, t * 8);
    const c = tones[g % 2], dark = 0.82 + 0.18 * (k === 1);
    colour.push(c.r * dark, c.g * dark, c.b * dark);
    if (i < RINGS && k < 2) { const n = g * (RINGS + 1) * 3 + i * 3 + k; index.push(n, n + 1, n + 3, n + 1, n + 4, n + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Thin cloth lets the sun through, so the shaded side glows a little.
  const cloth = lit(new THREE.MeshStandardMaterial({ map: texture('./assets/bomb/fabric_a', { colour: true }), vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, emissive: 0x4a2a16 }));
  const canopy = new THREE.Mesh(g, cloth);
  movers.push(canopy);
  for (let k = 0; k < GORES; k += 2) { const a = k / GORES * Math.PI * 2; lines.push(Math.cos(a) * R, -0.09, Math.sin(a) * R, 0, -3.5, 0); }
  const strings = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: 0x8d8674 }));
  root.add(canopy, strings);
  const top = new THREE.Vector3();
  function pose(bag, open, gone, time, dt = 0) {
    const breathe = 1 + Math.sin(time * 5) * 0.025;
    if (bag) {
      root.quaternion.copy(bag.quaternion);
      root.position.copy(bag.position).add(top.set(0, 0.5 + 3.5 * (0.45 + 0.55 * open), 0).applyQuaternion(root.quaternion));
      root.scale.set((0.12 + 0.88 * open) * breathe, 0.45 + 0.55 * open, (0.12 + 0.88 * open) * breathe);
      return;
    }
    // The breeze carries it clear of the bag before it is down.
    root.position.y = Math.max(0.3, root.position.y - 3.2 * dt);
    root.position.x += 3.4 * (1 - gone * 0.6) * dt;
    root.position.z += 1.1 * dt;
    root.rotation.z = Math.max(-1.1, root.rotation.z - 1.1 * dt);
    root.scale.set(Math.max(0.1, 1 - gone * 0.55), Math.max(0.06, 1 - gone), Math.max(0.1, 1 - gone * 0.5));
    strings.visible = false;
    if (gone > 0.98) { strings.visible = true; root.rotation.set(0, 0, 0); }
  }
  return { root, pose, falling: 0 };
}

// The red digits, redrawn only when they change.
function screen() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 48;
  const g = c.getContext('2d'), map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 38px ui-monospace, Menlo, Consolas, monospace';
  let shown = '';
  function write(seconds) {
    const text = seconds === null ? '--:--' : `00:${String(Math.max(0, Math.ceil(seconds))).padStart(2, '0')}`;
    if (text === shown) return;
    shown = text;
    g.fillStyle = '#140202'; g.fillRect(0, 0, 128, 48);
    g.fillStyle = '#ff3a22'; g.shadowColor = '#ff2a10'; g.shadowBlur = 7; g.fillText(text, 64, 26); g.shadowBlur = 0;
    map.needsUpdate = true;
  }
  write(null);
  return { material: new THREE.MeshBasicMaterial({ map }), write };
}
