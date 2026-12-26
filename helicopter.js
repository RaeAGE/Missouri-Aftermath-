// The Black Hawk that brings the bomb: flies in, flares, hovers with its door over the drop, banks away.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lit, loading, texture } from './materials.js';
import { onQuality, quality } from './quality.js';
import { movers } from './shadows.js';

const HOVER = 16, FAR = 190, ARRIVE = 6.5, STAY = 2.6, LEAVE = 8, RELEASE = ARRIVE + 0.9;   // metres, seconds
const DOOR = new THREE.Vector3(-1.5, -1.2, 0.95);   // the open side door, in the model's space
const smooth = (t) => t * t * (3 - 2 * t);

export function createHelicopter(scene) {
  const group = new THREE.Group(), rotor = new THREE.Group(), tail = new THREE.Group();
  group.visible = false;
  group.rotation.order = 'YXZ';
  scene.add(group);
  const skins = {
    heli: lit(new THREE.MeshStandardMaterial({ map: texture('./assets/bomb/heli_a', { colour: true }), roughness: 0.62, metalness: 0.15, side: THREE.DoubleSide })),
    heliDark: lit(new THREE.MeshStandardMaterial({ color: 0x25272b, roughness: 0.6, side: THREE.DoubleSide })),
    heliGlass: lit(new THREE.MeshStandardMaterial({ color: 0x0c1418, roughness: 0.06, metalness: 0.5, transparent: true, opacity: 0.78 })),
  };
  // Rotor blur: a faint disc with darker streaks.
  const blur = new THREE.MeshBasicMaterial({ map: disc(), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.5 });
  const levels = [];
  const ready = new GLTFLoader(loading).loadAsync('./assets/bomb/heli.glb').then(({ scene: kit }) => {
    for (const [name, holder, size] of [['body', group, 0], ['rotor', rotor, 8.7], ['tail', tail, 1.5]]) {
      const at = kit.getObjectByName(name);
      if (holder !== group) {
        const mount = new THREE.Group();   // tilted hub; `holder` turns inside it
        mount.position.copy(at.position);
        mount.quaternion.copy(at.quaternion);
        mount.add(holder);
        const fan = new THREE.Mesh(new THREE.CircleGeometry(size, 40).rotateX(-Math.PI / 2), blur);
        mount.add(fan);
        group.add(mount);
      }
      ['_lod2', '_lod1', ''].forEach((level, l) => kit.getObjectByName(name + level).traverse((o) => {
        if (!o.isMesh) return;
        const mesh = new THREE.Mesh(o.geometry, skins[o.material.name]);
        mesh.receiveShadow = false;
        holder.add(mesh);
        if (o.material.name !== 'heliGlass') movers.push(mesh);
        (levels[l] ??= []).push(mesh);
      }));
    }
    detail();
  });
  // One version of the model per graphics mode.
  function detail() { levels.forEach((list, l) => list.forEach((mesh) => { mesh.visible = l === (quality.lean ? 0 : quality.effects ? 2 : 1); })); }
  onQuality(detail);

  const drop = new THREE.Vector3(), hover = new THREE.Vector3(), before = new THREE.Vector3(), door = new THREE.Vector3(), turned = new THREE.Vector3();
  let time = -1, heading = 0, away = 0, released = false, bank = 0, nose = 0;
  // Brings it in over (x, z).
  function call(x, z) {
    heading = Math.random() * Math.PI * 2;
    away = heading + (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.6);
    drop.set(x, 0, z);
    hover.copy(DOOR).applyAxisAngle(up, heading).negate().add(drop).setY(HOVER);
    time = 0;
    released = false;
    bank = nose = 0;
    group.visible = true;
  }
  const up = new THREE.Vector3(0, 1, 0);

  // Returns true on the frame the bag leaves the door.
  function update(dt) {
    if (time < 0) return false;
    time += dt;
    const { position: p } = group;
    let yaw = heading, wantNose = 0.04, wantBank = 0;
    if (time < ARRIVE) {
      const t = time / ARRIVE, left = (1 - t) ** 2.1;
      p.set(hover.x - Math.sin(heading) * FAR * left, HOVER + 30 * (1 - t) ** 1.6, hover.z - Math.cos(heading) * FAR * left);
      wantNose = t < 0.45 ? 0.17 : t < 0.93 ? -0.2 : 0.02;   // nose down to run in, up to slow down
      wantBank = Math.sin(t * 5) * 0.06;
    } else if (time < ARRIVE + STAY) {
      p.copy(hover);
    } else {
      const t = (time - ARRIVE - STAY) / LEAVE, k = smooth(Math.min(1, t * 1.6));
      yaw = heading + (away - heading) * k;
      const gone = t * t * FAR * 1.15;
      p.set(hover.x + Math.sin(yaw) * gone, HOVER + t * t * 34, hover.z + Math.cos(yaw) * gone);
      wantNose = 0.24 * Math.min(1, t * 5);
      wantBank = -(away - heading) * 0.62 * Math.sin(Math.min(1, t * 1.6) * Math.PI);
      if (t >= 1) { stop(); return false; }
    }
    nose += (wantNose - nose) * (1 - Math.exp(-2.4 * dt));
    bank += (wantBank - bank) * (1 - Math.exp(-3 * dt));
    p.y += Math.sin(time * 1.7) * 0.16;
    p.x += Math.sin(time * 1.1) * 0.12;
    group.rotation.set(nose, yaw, bank + Math.sin(time * 1.3) * 0.012);
    rotor.rotation.y -= 27 * dt;
    tail.rotation.y -= 70 * dt;
    if (released || time < RELEASE) return false;
    released = true;
    return true;
  }
  function stop() { time = -1; group.visible = false; }

  return {
    group, call, update, stop, ready, drop,
    flying: () => time >= 0,
    hovering: () => time > ARRIVE * 0.72 && time < ARRIVE + STAY + 1,
    door: () => { group.updateMatrixWorld(); return group.localToWorld(door.copy(DOOR)); },
  };
}

function disc() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.translate(128, 128);
  const fade = g.createRadialGradient(0, 0, 10, 0, 0, 126);
  fade.addColorStop(0, 'rgba(20,22,25,0.5)'); fade.addColorStop(0.5, 'rgba(20,22,25,0.26)'); fade.addColorStop(0.93, 'rgba(24,26,30,0.2)'); fade.addColorStop(0.97, 'rgba(120,110,80,0.22)'); fade.addColorStop(1, 'rgba(24,26,30,0)');
  g.fillStyle = fade;
  g.beginPath(); g.arc(0, 0, 126, 0, 7); g.fill();
  return new THREE.CanvasTexture(c);
}
