// What a grenade does when it goes off: the frag's flash, sparks, dirt and dust, and the flashbang's white crack.
import * as THREE from 'three';
import { burnMark } from './explosion.js';
import { quality } from './quality.js';

const SPARKS = 110, CLODS = 36, MARKS = 6;

// `fire` is explosion.js, whose clouds and lamp this shares.
export function createBurst(scene, fire) {
  const any = (a) => (Math.random() - 0.5) * 2 * a;
  // ---- Sparks: hot streaks that fall and skip.
  const sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }), SPARKS);
  sparks.setColorAt(0, new THREE.Color());
  const clods = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x4a4136, roughness: 1 }), CLODS);
  for (const m of [sparks, clods]) { m.frustumCulled = m.visible = false; scene.add(m); }
  sparks.renderOrder = 6;
  const bit = () => ({ life: 0, full: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), wide: 0, white: 0 });
  const hot = Array.from({ length: SPARKS }, bit), dirt = Array.from({ length: CLODS }, bit);
  let nextHot = 0, nextDirt = 0;
  // ---- The flash itself, a star facing the camera, and the ground lit up around it.
  const star = starMap(), flashes = Array.from({ length: 4 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: star, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    s.visible = false;
    s.renderOrder = 7;
    scene.add(s);
    return { s, life: 0, full: 1, size: 1 };
  });
  let nextFlash = 0;
  // ---- Scorches: the oldest gives way.
  const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), burnt = burnMark(), marks = Array.from({ length: MARKS }, () => {
    const mesh = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: burnt, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    mesh.visible = false;
    mesh.renderOrder = 2;
    scene.add(mesh);
    return mesh;
  });
  let nextMark = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), scale = new THREE.Vector3(), way = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), tint = new THREE.Color();

  function flash(x, y, z, size, life, color) {
    const f = flashes[nextFlash++ % flashes.length];
    f.s.position.set(x, y, z);
    f.s.material.color.setHex(color);
    f.s.material.rotation = Math.random() * 6;
    Object.assign(f, { life, full: life, size });
  }
  function spray(x, y, z, count, fast, white, up) {
    for (let i = 0; i < count; i++) {
      const s = hot[nextHot++ % SPARKS], a = Math.random() * 6.28, lift = Math.random() ** 0.8 * up, out = fast * (0.35 + Math.random() * 0.65);
      s.p.set(x, y, z);
      s.v.set(Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift)).multiplyScalar(out);
      Object.assign(s, { life: 0.35 + Math.random() * 0.75, wide: 0.012 + Math.random() * 0.016, white });
      s.full = s.life;
    }
  }
  function scorch(x, y, z, size) {
    const k = marks[nextMark++ % MARKS];
    k.position.set(x, y + 0.03 + (nextMark % 5) * 0.002, z);
    k.rotation.y = Math.random() * 6;
    k.scale.setScalar(size);
    k.material.opacity = 0.92;
    k.visible = true;
  }

  // `ground`: height of the floor just below, or null when it went off in the air.
  function frag(x, y, z, ground) {
    const few = quality.lean, puff = fire.puff, low = ground !== null, base = low ? ground : y;
    flash(x, y + 0.5, z, 7.5, 0.11, 0xffe2b0);
    fire.glare(x, y + 1.2, z, 430);
    spray(x, y + 0.15, z, few ? 40 : 75, 26, 0, 1.35);
    // A quick hot heart, gone in a third of a second.
    for (let i = 0; i < (few ? 6 : 10); i++) { const a = Math.random() * 6.28, o = 2 + Math.random() * 5; puff(x + any(0.2), y + 0.35, z + any(0.2), { vx: Math.cos(a) * o, vz: Math.sin(a) * o, vy: 1 + Math.random() * 7, size: 0.8 + Math.random() * 0.6, grow: 4.2, heat: 1.6, cool: 4.6, life: 0.8 + Math.random() * 0.5, dense: 0.95, shade: 0.42, drag: 4.5, rise: 1.5 }, true); }
    // Black-brown smoke punched upwards, then dust racing out along the ground.
    for (let i = 0; i < (few ? 7 : 13); i++) { const a = Math.random() * 6.28, o = Math.random() * 2.6; puff(x + any(0.4), y + 0.5, z + any(0.4), { vx: Math.cos(a) * o, vz: Math.sin(a) * o, vy: 3 + Math.random() * 6.5, size: 0.9 + Math.random() * 0.7, grow: 2.1, heat: 0.5, cool: 7, life: 1.9 + Math.random() * 1.7, dense: 0.88, shade: 0.4 + Math.random() * 0.2, drag: 2.4, rise: 0.7 }, true); }
    if (!low) return;
    const n = few ? 10 : 18;
    for (let i = 0; i < n; i++) { const a = (i + Math.random()) / n * 6.28, o = 9 + Math.random() * 7; puff(x + Math.cos(a) * 0.5, base + 0.25, z + Math.sin(a) * 0.5, { vx: Math.cos(a) * o, vz: Math.sin(a) * o, vy: 0.7, size: 0.8, grow: 2.3, life: 1.1 + Math.random() * 1.2, dense: 0.42, shade: 0.62, drag: 3.6 }, true); }
    // Jets of dirt straight up out of the hole.
    for (let i = 0; i < (few ? 4 : 8); i++) { const a = Math.random() * 6.28, o = 1.5 + Math.random() * 3; puff(x, base + 0.3, z, { vx: Math.cos(a) * o, vz: Math.sin(a) * o, vy: 8 + Math.random() * 6, size: 0.45, grow: 1.5, life: 1 + Math.random() * 0.6, dense: 0.8, shade: 0.62, drag: 2.2, rise: -7 }, true); }
    for (let i = 0; i < (few ? 14 : 26); i++) {
      const s = dirt[nextDirt++ % CLODS], a = Math.random() * 6.28, o = 1 + Math.random() * 6;
      s.p.set(x, base + 0.15, z);
      s.v.set(Math.cos(a) * o, 4 + Math.random() * 7.5, Math.sin(a) * o);
      Object.assign(s, { life: 2.2, full: 2.2, wide: 0.02 + Math.random() ** 2 * 0.06, white: Math.random() * 9 });
    }
    scorch(x, base, z, 1.5 + Math.random() * 0.4);
  }

  function bang(x, y, z, ground) {
    flash(x, y + 0.25, z, 15, 0.16, 0xffffff);
    flash(x, y + 0.25, z, 5, 0.3, 0xdfe9ff);
    fire.glare(x, y + 1, z, 1700, 0xe8f0ff);
    spray(x, y + 0.1, z, quality.lean ? 30 : 55, 17, 1, 1.5);
    for (let i = 0; i < (quality.lean ? 6 : 11); i++) { const a = Math.random() * 6.28, o = 1.5 + Math.random() * 4; fire.puff(x, y + 0.25, z, { vx: Math.cos(a) * o, vz: Math.sin(a) * o, vy: 0.6 + Math.random() * 2.6, size: 0.6, grow: 1.7, life: 1.6 + Math.random() * 1.4, dense: 0.55, shade: 0.95, drag: 3, rise: 0.4 }, true); }
    if (ground !== null) scorch(x, ground, z, 0.55);
  }

  function clear() { for (const s of [...hot, ...dirt]) s.life = 0; for (const f of flashes) { f.life = 0; f.s.visible = false; } for (const k of marks) k.visible = false; sparks.visible = clods.visible = false; }

  function update(dt) {
    for (const f of flashes) {
      if (f.life <= 0) { f.s.visible = false; continue; }
      const t = f.life / f.full;
      f.s.visible = true;
      f.s.scale.setScalar(f.size * (0.75 + (1 - t) * 0.5));
      f.s.material.opacity = t * t * (3 - 2 * t);
      f.life -= dt;
    }
    let live = 0;
    for (let i = 0; i < SPARKS; i++) {
      const s = hot[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      s.v.y -= 16 * dt;
      s.v.multiplyScalar(1 - Math.min(1, 1.7 * dt));
      s.p.addScaledVector(s.v, dt);
      if (s.p.y < 0.02 && s.v.y < 0) { s.p.y = 0.02; s.v.y *= -0.35; s.v.x *= 0.6; s.v.z *= 0.6; }
      const t = Math.max(0, s.life / s.full), fast = s.v.length();
      q.setFromUnitVectors(Z, way.copy(s.v).divideScalar(fast || 1));
      sparks.setMatrixAt(live, m.compose(s.p, q, scale.set(s.wide * (0.4 + t), s.wide * (0.4 + t), Math.min(0.9, fast * 0.028) + 0.02)));
      sparks.setColorAt(live++, s.white ? tint.setRGB(2.2 * t + 0.2, 2.2 * t + 0.1, 2.4 * t) : tint.setRGB(2.4 * t + 0.25, 1.5 * t * t + 0.05, 0.55 * t * t * t));
    }
    sparks.visible = live > 0;
    sparks.count = live;
    if (live) sparks.instanceMatrix.needsUpdate = sparks.instanceColor.needsUpdate = true;
    live = 0;
    for (let i = 0; i < CLODS; i++) {
      const s = dirt[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      s.v.y -= 17 * dt;
      s.p.addScaledVector(s.v, dt);
      if (s.p.y < 0.03 && s.v.y < 0) { s.p.y = 0.03; s.v.multiplyScalar(0.35); s.v.y = Math.abs(s.v.y) > 0.6 ? Math.abs(s.v.y) : 0; }
      q.setFromAxisAngle(way.set(0.6, 0.5, 0.62), s.white + s.p.y * 5);
      clods.setMatrixAt(live++, m.compose(s.p, q, scale.setScalar(s.wide * Math.min(1, s.life * 3))));
    }
    clods.visible = live > 0;
    clods.count = live;
    if (live) clods.instanceMatrix.needsUpdate = true;
  }
  return { frag, bang, update, clear };
}

// A white-hot middle with uneven rays.
function starMap() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 256;
  g.translate(128, 128);
  g.globalCompositeOperation = 'lighter';
  const fade = g.createRadialGradient(0, 0, 0, 0, 0, 128);
  for (const [at, a] of [[0, 1], [0.12, 0.95], [0.3, 0.42], [0.6, 0.1], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = fade;
  g.fillRect(-128, -128, 256, 256);
  for (let i = 0; i < 22; i++) {
    const a = Math.random() * 6.28, l = 60 + Math.random() * 66, w = 2 + Math.random() * 6, ray = g.createLinearGradient(0, 0, l, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0.7)'); ray.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.rotate(a); g.fillStyle = ray; g.beginPath(); g.moveTo(0, -w); g.lineTo(l, 0); g.lineTo(0, w); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
