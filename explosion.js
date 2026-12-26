// The bomb going off: fireball, smoke, shock wave, flying wreckage, fires and a scorched site. Everything pooled;
// Performance mode gets fewer, not smaller, puffs.
import * as THREE from 'three';
import { quality } from './quality.js';

const PUFFS = 130, CHUNKS = 44, TOSUN = new THREE.Vector3(-0.74, 0.62, 0.27).normalize();

export function createExplosion(scene) {
  // ---- Puffs: camera-facing clouds that shade from white-hot through orange to smoke as they cool.
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  const place = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage);   // x, y, z, size
  const look = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage);    // turn, heat, density, shade
  g.setAttribute('place', place);
  g.setAttribute('look', look);
  g.instanceCount = 0;
  const cloud = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { grain: { value: grain() }, toSun: { value: TOSUN } },
    vertexShader: `attribute vec4 place; attribute vec4 look; varying vec2 at; varying vec4 vLook; varying vec3 sunView; varying float high; uniform vec3 toSun;
      void main() {
        float c = cos(look.x), s = sin(look.x);
        at = position.xy * 2.0; vLook = look;
        vec3 sun = (viewMatrix * vec4(toSun, 0.0)).xyz;
        sunView = vec3(c * sun.x + s * sun.y, -s * sun.x + c * sun.y, sun.z);
        vec4 mv = viewMatrix * vec4(place.xyz, 1.0);
        vec2 corner = mat2(c, s, -s, c) * position.xy * place.w;
        mv.xy += corner;
        high = place.y + corner.x * viewMatrix[1][0] + corner.y * viewMatrix[1][1];
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D grain; varying vec2 at; varying vec4 vLook; varying vec3 sunView; varying float high;
      void main() {
        float r = length(at);
        if (r > 1.0) discard;
        vec4 n = texture2D(grain, at * 0.33 + vLook.x * 0.37);
        float lump = n.r * 0.62 + n.g * 0.38;
        float body = smoothstep(0.98, 0.3, r + (0.52 - lump) * 1.15) * smoothstep(1.0, 0.78, r) * vLook.z;
        body *= smoothstep(-0.05, 0.42, high);   // no hard line where it meets the ground
        if (body < 0.01) discard;
        vec3 face = normalize(vec3(at + (n.gb - 0.5) * 1.3, sqrt(max(0.05, 1.0 - r * r))));
        float sun = clamp(dot(face, sunView) * 0.6 + 0.42, 0.0, 1.0);
        vec3 smoke = mix(vec3(0.055, 0.058, 0.066), vec3(0.62, 0.55, 0.46), sun) * vLook.w;
        float heat = clamp(vLook.y * (1.35 - r * 0.75) - (1.0 - lump) * 0.9, 0.0, 1.6);
        vec3 fire = vec3(2.5, 0.52, 0.035) * heat + vec3(2.0, 1.12, 0.3) * smoothstep(0.62, 1.45, heat) * 1.5;
        gl_FragColor = vec4(smoke * body * (1.0 - min(1.0, heat)) + fire * body, body * (1.0 - 0.55 * min(1.0, heat)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  cloud.frustumCulled = false;
  cloud.visible = false;
  cloud.renderOrder = 5;
  scene.add(cloud);

  const puffs = Array.from({ length: PUFFS }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, grow: 0, turn: 0, spin: 0, heat: 0, cool: 1, dense: 1, shade: 1, drag: 1, rise: 0, far: 0 }));
  const order = puffs.map((p) => p), limit = () => (quality.lean ? 62 : PUFFS);
  let nextPuff = 0;
  // Takes a free one; when all are busy, only the blast itself may replace the oldest.
  function puff(x, y, z, o, must = false) {
    const most = limit();
    let p = null;
    for (let i = 0; i < most && !p; i++) { const q = puffs[nextPuff++ % most]; if (q.life <= 0) p = q; }
    if (!p) { if (!must) return; p = puffs[nextPuff++ % most]; }
    Object.assign(p, BASE, o, { x, y, z, age: 0, turn: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.7 });
  }
  const BASE = { life: 1, vx: 0, vy: 0, vz: 0, size: 1, grow: 1, heat: 0, cool: 1, dense: 0.8, shade: 1, drag: 1, rise: 0 };

  // ---- Wreckage: charred lumps that bounce and trail smoke.
  const chunks = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.8, metalness: 0.4, emissive: 0xff4a10, emissiveIntensity: 0 }), CHUNKS);
  chunks.frustumCulled = false;
  chunks.visible = false;
  scene.add(chunks);
  const bits = Array.from({ length: CHUNKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, s: new THREE.Vector3(), smoke: 0 }));
  let flying = 0;

  // ---- Shock wave, ground glow and scorch: flat discs.
  const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const sheet = (map, additive) => {
    const mesh = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    mesh.visible = false;
    mesh.renderOrder = additive ? 4 : 2;
    scene.add(mesh);
    return mesh;
  };
  const wave = sheet(ring([[0.7, 0], [0.88, 0.55], [0.96, 1], [1, 0]], '255,226,180'), true);
  const glow = sheet(ring([[0, 1], [0.35, 0.5], [1, 0]], '255,150,60'), true);
  const scorch = sheet(burnMark(), false);
  const lamp = quality.lean ? null : new THREE.PointLight(0xffa050, 0, 46, 1.6);   // one more light costs too much on a phone
  if (lamp) scene.add(lamp);

  const spot = new THREE.Vector3(), m = new THREE.Matrix4(), turn = new THREE.Quaternion();
  let time = -1, burning = 0, smoulder = 0, flare = 0;
  const any = (a) => (Math.random() - 0.5) * 2 * a;

  function blast(x, y, z) {
    spot.set(x, y, z);
    time = 0;
    burning = 9;
    lamp?.color.setHex(0xffa050);
    const few = quality.lean;
    // Core fireball, then smoke rolling out of it, then dust racing along the ground.
    for (let i = 0; i < (few ? 14 : 26); i++) {
      const a = Math.random() * 6.28, up = Math.random(), out = (1 - up * 0.6) * (4 + Math.random() * 9);
      puff(x + any(0.6), y + 0.8 + Math.random(), z + any(0.6), { vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: 3 + up * 13, size: 2.4 + Math.random() * 1.6, grow: 5.2, heat: 1.6, cool: 0.95 + Math.random() * 0.5, life: 3.2 + Math.random() * 2, dense: 0.95, shade: 0.62, drag: 2.7, rise: 1.6 }, true);
    }
    for (let i = 0; i < (few ? 9 : 20); i++) puff(x + any(1.5), y + 1.5 + Math.random() * 2, z + any(1.5), { vx: any(3), vz: any(3), vy: 6 + Math.random() * 9, size: 3, grow: 2.6, heat: 0.95, cool: 1.5, life: 5 + Math.random() * 3, dense: 0.82, shade: 0.5, drag: 1.5, rise: 2 }, true);
    for (let i = 0; i < (few ? 12 : 24); i++) {
      const a = (i + Math.random()) / (few ? 12 : 24) * 6.28, out = 17 + Math.random() * 9;
      puff(x + Math.cos(a), y + 0.5, z + Math.sin(a), { vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: 0.8, size: 1.8, grow: 4, life: 1.5 + Math.random() * 1.3, dense: 0.5, shade: 1.15, drag: 2.6 }, true);
    }
    flying = 5;
    chunks.visible = true;
    bits.forEach((b, i) => {
      const a = Math.random() * 6.28, out = 4 + Math.random() * 13, s = i < 9 ? 0.18 + Math.random() * 0.22 : 0.05 + Math.random() * 0.1;
      b.p.set(x + any(1), y + 0.8, z + any(1));
      b.v.set(Math.cos(a) * out, 7 + Math.random() * 13, Math.sin(a) * out);
      b.axis.set(any(1), any(1), any(1)).normalize();
      b.spin = 4 + Math.random() * 12;
      b.s.set(s * (0.6 + Math.random()), s * (0.3 + Math.random() * 0.5), s * (0.8 + Math.random()));
      b.smoke = i < (few ? 4 : 9) ? 0.02 : 0;
    });
    for (const [mesh, size] of [[wave, 1], [glow, 15], [scorch, 6.2]]) { mesh.position.set(x, y + 0.045, z); mesh.scale.setScalar(size); mesh.visible = true; }
    scorch.material.opacity = 1;
    scorch.rotation.y = Math.random() * 6;
  }

  function clear() {
    time = -1; burning = flare = 0;
    for (const p of puffs) p.life = 0;
    wave.visible = glow.visible = scorch.visible = chunks.visible = cloud.visible = false;
    flying = 0;
    if (lamp) lamp.intensity = 0;
  }

  function update(dt, eye) {
    if (time >= 0) {
      time += dt;
      const w = time * 34;
      wave.scale.setScalar(1 + w);
      wave.material.opacity = Math.max(0, 0.85 - time * 1.9);
      wave.visible = wave.material.opacity > 0;
      const flicker = burning > 0 ? (0.16 + Math.random() * 0.05) * Math.min(1, burning / 3) : 0;
      glow.material.opacity = Math.max(0.8 * Math.exp(-time * 2.6), flicker);
      glow.visible = glow.material.opacity > 0.01;
      if (lamp) { lamp.position.copy(spot).y += 3; lamp.intensity = 1500 * Math.exp(-time * 3.2) + flicker * 260; }
      if (burning > 0) {
        burning -= dt;
        smoulder -= dt;
        if (time > 0.5 && smoulder <= 0) {
          smoulder = quality.lean ? 0.16 : 0.08;
          const x = spot.x + any(2.6), z = spot.z + any(2.2);
          puff(x, spot.y + 0.2, z, { vy: 1.6 + Math.random() * 1.6, vx: 0.5, size: 0.7 + Math.random() * 0.5, grow: 0.7, heat: 1.25, cool: 1.5, life: 0.9, dense: 0.8, shade: 0.5 });
          if (Math.random() < 0.4) puff(x, spot.y + 1.6, z, { vy: 3, vx: 1.1, size: 1.4, grow: 1.7, life: 3.6, dense: 0.5, shade: 0.42, rise: 0.6 });
        }
      }
    }
    if (flare > 1) { flare *= Math.exp(-13 * dt); if (lamp) lamp.intensity = Math.max(flare, time >= 0 ? lamp.intensity : 0); } else if (flare) { flare = 0; if (time < 0 && lamp) lamp.intensity = 0; }
    if (flying > 0) wreckage(dt);
    let live = 0;
    for (let i = 0; i < PUFFS; i++) {
      const p = puffs[i];
      if (p.life <= 0) { p.far = -1; continue; }
      p.age += dt;
      if (p.age >= p.life) { p.life = 0; p.far = -1; continue; }
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow; p.vz *= slow; p.vy = p.vy * slow + p.rise * dt;
      p.x += p.vx * dt; p.y = Math.max(p.size * 0.16, p.y + p.vy * dt); p.z += p.vz * dt;
      p.size += p.grow * dt * Math.exp(-p.age * 0.9);
      p.turn += p.spin * dt;
      p.far = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2;
      live++;
    }
    cloud.visible = live > 0;
    if (!live) return;
    // Farthest first; nearly in order already, so an insertion sort is quickest.
    for (let i = 1; i < PUFFS; i++) { const p = order[i]; let k = i - 1; while (k >= 0 && order[k].far < p.far) { order[k + 1] = order[k]; k--; } order[k + 1] = p; }
    for (let i = 0; i < live; i++) {
      const p = order[i], t = p.age / p.life, near = Math.min(1, p.far / 9);   // thins right in front of the camera
      place.array[i * 4] = p.x; place.array[i * 4 + 1] = p.y; place.array[i * 4 + 2] = p.z; place.array[i * 4 + 3] = p.size * 1.5;
      look.array[i * 4] = p.turn; look.array[i * 4 + 1] = p.heat * Math.exp(-p.age * p.cool); look.array[i * 4 + 2] = p.dense * Math.min(1, p.age * 14) * (1 - t) ** 0.8 * near; look.array[i * 4 + 3] = p.shade;
    }
    place.needsUpdate = look.needsUpdate = true;
    g.instanceCount = live;
  }

  function wreckage(dt) {
    flying -= dt;
    chunks.material.emissiveIntensity = Math.max(0, flying - 3.2) * 1.4;
    for (let i = 0; i < CHUNKS; i++) {
      const b = bits[i];
      b.v.y -= 18 * dt;
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.08) { b.p.y = 0.08; b.v.multiplyScalar(0.45); b.v.y = Math.abs(b.v.y) > 0.8 ? Math.abs(b.v.y) : 0; b.spin *= 0.4; }
      b.q.multiply(turn.setFromAxisAngle(b.axis, b.spin * dt));
      chunks.setMatrixAt(i, m.compose(b.p, b.q, b.s));
      if (b.smoke && flying > 3 && b.p.y > 0.3 && (b.smoke -= dt) <= 0) { b.smoke = quality.lean ? 0.16 : 0.07; puff(b.p.x, b.p.y, b.p.z, { size: 0.5, grow: 1.3, heat: 0.9, cool: 4, life: 1.1, dense: 0.6, shade: 0.5 }); }
    }
    chunks.instanceMatrix.needsUpdate = true;
  }

  // Lights the scene for a moment, for smaller bangs.
  function glare(x, y, z, power, color = 0xffa050) { if (!lamp) return; flare = power; lamp.color.setHex(color); lamp.position.set(x, y, z); lamp.intensity = power; }

  return { blast, puff, glare, update, clear };
}

// Tiling noise at two sizes, in red and green, with a third in blue.
export function grain(N = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const pen = c.getContext('2d'), image = pen.createImageData(N, N);
  const layer = (cells) => {
    const v = Array.from({ length: cells * cells }, Math.random), s = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const a = x / N * cells, b = y / N * cells, i = a | 0, k = b | 0, fx = s(a - i), fy = s(b - k), at = (p, q) => v[(q % cells) * cells + p % cells];
      return (at(i, k) * (1 - fx) + at(i + 1, k) * fx) * (1 - fy) + (at(i, k + 1) * (1 - fx) + at(i + 1, k + 1) * fx) * fy;
    };
  };
  const mix = [[6, 12, 24], [16, 32, 64], [9, 18, 36]].map((set) => set.map(layer));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    mix.forEach(([a, b, d], k) => { image.data[i + k] = 255 * (a(x, y) * 0.55 + b(x, y) * 0.3 + d(x, y) * 0.15); });
    image.data[i + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function ring(stops, rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), fade = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, a] of stops) fade.addColorStop(at, `rgba(${rgb},${a})`);
  g.fillStyle = fade; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
export function burnMark() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.translate(256, 256);
  const fade = g.createRadialGradient(0, 0, 0, 0, 0, 235);
  fade.addColorStop(0, 'rgba(6,5,5,0.96)'); fade.addColorStop(0.45, 'rgba(10,9,8,0.86)'); fade.addColorStop(1, 'rgba(14,12,10,0)');
  g.fillStyle = fade; g.beginPath(); g.arc(0, 0, 235, 0, 7); g.fill();
  for (let i = 0; i < 130; i++) {   // streaks thrown outwards
    const a = Math.random() * 6.28, r = 90 + Math.random() * 70, l = 40 + Math.random() * 105, w = 2 + Math.random() * 9;
    g.save(); g.rotate(a); g.globalAlpha = 0.15 + Math.random() * 0.4; g.fillStyle = '#0a0807';
    g.beginPath(); g.moveTo(r, -w); g.lineTo(Math.min(250, r + l), 0); g.lineTo(r, w); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
