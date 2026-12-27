// What a bullet does where it lands: a hole that suits the surface, dust, chips and sparks. Four draw calls, all pooled.
import * as THREE from 'three';
import { loading } from './materials.js';
import { quality } from './quality.js';
import { grain } from './explosion.js';

const HOLES = 72, DUST = 64, CHIPS = 72, SPARKS = 90;
// row in the hole picture, hole size in metres, how much paler than its surface the broken part is, dust colour and amount, chip colour, sparks
const KIND = {
  brick: { pale: 1.9, row: 0, size: 0.36, dust: 0xb98d74, much: 1, chip: 0x9a5c45, sparks: 2 },
  concrete: { row: 0, size: 0.34, dust: 0xc4b59c, much: 1, chip: 0xc0aa84, sparks: 3 },
  metal: { row: 1, size: 0.23, dust: 0x6b6862, much: 0.3, chip: 0, sparks: 14 },
  wood: { pale: 2, row: 2, size: 0.34, dust: 0xb59a74, much: 0.5, chip: 0xb58c58, sparks: 0 },
  sand: { row: 3, size: 0.36, dust: 0xc2ab84, much: 1.15, chip: 0xa88f68, sparks: 0 },
  ground: { pale: 1.8, row: 4, size: 0.46, dust: 0xb5a285, much: 1.5, chip: 0x5d5346, sparks: 1 },
  body: { row: -1, size: 0, dust: 0x8d8574, much: 0.4, chip: 0, sparks: 0 },
};
for (const k of Object.values(KIND)) { k.dust = new THREE.Color(k.dust); k.chip = k.chip ? new THREE.Color(k.chip) : null; }

// Which of those each material is. Anything not named is concrete.
const MADE = {};
for (const [kind, names] of Object.entries({
  brick: 'brick brickold hall ruin', wood: 'plank crate ammo', sand: 'sack hesco canvas tarp cement dirt covered tyre rubber', ground: 'street', body: 'body',
  metal: 'hull char pane camo olive paint gunmetal track burnt glassy ctrBlue ctrRed ctrArmy ctrBlueF ctrRedF ctrArmyF tin rust steel roof girder jerry drumRed drum2 gen comp utility lamps bin aircon fuel can stripes',
})) for (const n of names.split(' ')) MADE[n] = KIND[kind];
// 'brick', 'wood', 'sand', 'ground', 'metal' or 'concrete', from a material's name.
export const surfaceOf = (skin) => { for (const kind in KIND) if (KIND[kind] === MADE[skin]) return kind; return 'concrete'; };

export function createHits(scene, world) {
  const quad = new THREE.PlaneGeometry(1, 1), dynamic = (count, size) => new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
  const pool = (count, sizes, material, order) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    for (const [name, size] of Object.entries(sizes)) g.setAttribute(name, dynamic(count, size));
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };

  // ---- Holes. They darken or brighten what is under them, so they sit in its light and shade.
  const picture = new THREE.TextureLoader(loading).load('./assets/holes.webp');
  picture.anisotropy = 4;
  const holes = pool(HOLES, { at: 4, across: 3, up: 3, cell: 4 }, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
    uniforms: { picture: { value: picture } },
    vertexShader: `attribute vec4 at; attribute vec3 across, up; attribute vec4 cell; varying vec2 vUv; varying float strong;
      void main() {
        vUv = vec2((cell.x + (cell.z > 0.0 ? uv.x : 1.0 - uv.x)) / 4.0, 1.0 - (cell.y + 1.0 - uv.y) / 5.0); strong = cell.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(at.xyz + (across * position.x + up * position.y) * at.w, 1.0);
      }`,
    fragmentShader: `uniform sampler2D picture; varying vec2 vUv; varying float strong;
      void main() {
        vec4 t = texture2D(picture, vUv);
        float m = t.g * t.g * 2.0; m = mix(1.0, m > 1.0 ? pow(m, strong) : m, t.a);
        gl_FragColor = vec4(linearToOutputTexel(vec4(vec3(m), 1.0)).rgb * 0.5, 1.0);
      }`,
  }), 1);
  holes.material.picture = picture;   // where graphics.js looks for what to upload before the first frame
  let nextHole = 0, holesUsed = 0;

  // ---- Dust: soft lumpy puffs, stretched along the way they fly.
  const dust = pool(DUST, { place: 4, tint: 4, turn: 4 }, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { grain: { value: grain(96) }, toSun: { value: world.toSun } },
    vertexShader: `attribute vec4 place, tint, turn; varying vec2 at; varying vec4 vTint; varying vec3 sun; varying float seed, thin; uniform vec3 toSun;
      void main() {
        float c = cos(turn.x), s = sin(turn.x);
        at = position.xy * 2.0; vTint = tint; seed = turn.y; thin = turn.w;
        vec3 l = (viewMatrix * vec4(toSun, 0.0)).xyz; sun = vec3(c * l.x + s * l.y, -s * l.x + c * l.y, l.z);
        vec4 mv = viewMatrix * vec4(place.xyz, 1.0);
        mv.xy += mat2(c, s, -s, c) * (position.xy * vec2(turn.z, 1.0)) * place.w;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D grain; varying vec2 at; varying vec4 vTint; varying vec3 sun; varying float seed, thin;
      void main() {
        float r = length(at); if (r > 1.0) discard;
        vec4 n = texture2D(grain, at * 0.42 + seed);
        float body = smoothstep(1.0, 0.15, r + (0.5 - n.r * 0.55 - n.g * 0.45) * (1.5 + thin * 1.9)) * smoothstep(1.0, 0.6, r) * vTint.a;
        if (body < 0.008) discard;
        vec3 face = normalize(vec3(at + (n.gb - 0.5) * 1.5, sqrt(max(0.05, 1.0 - r * r))));
        gl_FragColor = vec4(vTint.rgb * 0.58 * (0.62 + 0.5 * clamp(dot(face, sun), -0.4, 1.0)), 1.0) * body;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), 5);
  const puffs = Array.from({ length: DUST }, () => ({ life: 0, age: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, grow: 0, thick: 0, r: 0, g: 0, b: 0, turn: 0, seed: 0, drag: 4 }));
  let nextPuff = 0;

  // ---- Sparks: hot streaks as long as they are fast, and the short flash they come from.
  const sparks = pool(SPARKS, { at: 4, go: 4 }, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 at, go; varying vec2 vAt; varying float heat;
      void main() {
        vec4 a = viewMatrix * vec4(at.xyz, 1.0), b = viewMatrix * vec4(at.xyz + go.xyz, 1.0);
        vec2 d = b.xy - a.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
        float w = max(go.w, -a.z * 0.0011);
        vec4 p = mix(a, b, position.x + 0.5);
        p.xy += d * position.x * w + vec2(-d.y, d.x) * position.y * w;
        vAt = position.xy * 2.0; heat = at.w;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying vec2 vAt; varying float heat;
      void main() {
        float a = (1.0 - vAt.y * vAt.y) * smoothstep(-1.0, 0.7, vAt.x) * smoothstep(1.0, 0.8, vAt.x);
        if (heat > 2.0) a = pow(max(0.0, 1.0 - length(vAt)), 2.2);
        float h = min(1.0, heat > 2.0 ? heat - 2.0 : heat);
        gl_FragColor = vec4(mix(vec3(1.0, 0.16, 0.01), vec3(1.0, 0.5, 0.12), h * h) * a * min(1.0, h * 2.2), a * min(1.0, h * 2.2) * 0.75);
        #include <colorspace_fragment>
      }`,
  }), 6);
  const hot = Array.from({ length: SPARKS }, () => ({ life: 0, full: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wide: 0, flash: false }));
  let nextSpark = 0;

  // ---- Chips: little broken lumps that fly, bounce once and lie there a moment.
  const lump = new THREE.IcosahedronGeometry(1, 0), chips = new THREE.InstancedMesh(lump, new THREE.MeshBasicMaterial({ vertexColors: true }), CHIPS);
  const shade = new Float32Array(lump.attributes.position.count * 3);
  for (let i = 0; i < shade.length; i += 9) shade.fill(0.45 + 0.65 * ((i * 7 / 9) % 5) / 4, i, i + 9);
  lump.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  chips.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CHIPS * 3), 3);
  chips.frustumCulled = false; chips.visible = false;
  scene.add(chips);
  const bits = Array.from({ length: CHIPS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, a: 0, b: 0, spin: 0 }));
  let nextChip = 0;

  const n = new THREE.Vector3(), across = new THREE.Vector3(), up = new THREE.Vector3(), spot = new THREE.Vector3(), down = new THREE.Vector3(), other = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), size = new THREE.Vector3(), at0 = new THREE.Vector3(), euler = new THREE.Euler();
  const any = (a) => (Math.random() * 2 - 1) * a;

  // Is there still surface under a corner of the hole? Keeps holes from hanging over an edge.
  function backed(a, b) {
    spot.copy(at0).addScaledVector(across, a).addScaledVector(up, b).addScaledVector(n, 0.05);
    return world.raycast(spot, down, 0.09, other) < 0.09;
  }

  function strike(point, normal, name) {
    const kind = MADE[name] ?? KIND.concrete, lean = quality.lean;
    n.copy(normal).normalize(); at0.copy(point); down.copy(n).negate();
    spot.copy(point).addScaledVector(n, 0.06);
    const lit = world.raycast(spot, world.toSun, 40, other) < 40 ? 0.42 : 1;   // dust in the shade is darker
    if (kind.row >= 0) {
      if (Math.abs(n.y) > 0.9) { const a = Math.random() * 6.28; across.set(Math.cos(a), 0, Math.sin(a)); } else across.set(n.z, 0, -n.x);
      across.addScaledVector(n, -across.dot(n)).normalize(); up.crossVectors(n, across);
      let s = kind.size * (0.85 + Math.random() * 0.35);
      const e = s * 0.36;
      if (!backed(e, 0) || !backed(-e, 0) || !backed(0, e) || !backed(0, -e)) s *= 0.5;
      const i = nextHole++ % HOLES, { at, across: ga, up: gu, cell } = holes.geometry.attributes;
      at.setXYZW(i, point.x + n.x * 0.004, Math.max(point.y + n.y * 0.004, 0.017), point.z + n.z * 0.004, s);
      ga.setXYZ(i, across.x, across.y, across.z); gu.setXYZ(i, up.x, up.y, up.z);
      cell.setXYZW(i, Math.random() * 4 | 0, kind.row, Math.random() < 0.5 ? -1 : 1, kind.pale ?? 1);
      holesUsed = Math.min(HOLES, holesUsed + 1);
      holes.geometry.instanceCount = holesUsed; holes.visible = true;
      at.needsUpdate = ga.needsUpdate = gu.needsUpdate = cell.needsUpdate = true;
    }
    // Dust: one quick jet straight out, then a slower cloud that hangs.
    const much = kind.much, count = lean ? 3 : 6;
    for (let k = 0; k < count; k++) {
      const p = puffs[nextPuff++ % DUST], jet = k % 2 === 0, out = jet ? 2.6 + Math.random() * 2.2 : 0.7 + Math.random() * 0.6;
      const spread = jet ? 1.15 : 0.6;
      p.age = 0; p.life = (jet ? 0.45 : 0.95) * (0.8 + Math.random() * 0.5) * (0.7 + much * 0.3);
      p.x = point.x + n.x * 0.04; p.y = point.y + n.y * 0.04; p.z = point.z + n.z * 0.04;
      p.vx = n.x * out + any(spread); p.vy = n.y * out + any(spread) + 0.25; p.vz = n.z * out + any(spread);
      p.size = (0.05 + 0.04 * much) * (0.6 + Math.random() * 0.8); p.grow = (jet ? 0.34 : 0.5) * (0.5 + 0.5 * much) * (0.7 + Math.random() * 0.6); p.thick = Math.min(0.9, (jet ? 0.95 : 0.6) * (0.4 + 0.6 * much)); p.drag = jet ? 5 : 3;
      p.r = kind.dust.r * lit; p.g = kind.dust.g * lit; p.b = kind.dust.b * lit; p.turn = Math.random() * 6.28; p.seed = Math.random() * 9; p.jet = jet;
    }
    const bright = Math.round(kind.sparks * (lean ? 0.7 : 1));
    if (bright > 4) throwSpark(point, 0, true);
    for (let k = 0; k < bright; k++) throwSpark(point, 1, false);
    if (kind.chip) for (let k = 0, m = lean ? 3 : 6; k < m; k++) {
      const i = nextChip++ % CHIPS, b = bits[i], s = (0.008 + Math.random() ** 2 * 0.02) * (kind === KIND.ground ? 0.9 : 1), thin = kind === KIND.wood;
      b.life = 0.9 + Math.random() * 0.7; b.x = point.x + n.x * 0.03; b.y = point.y + n.y * 0.03; b.z = point.z + n.z * 0.03;
      const out = 1.2 + Math.random() * 3.2;
      b.vx = n.x * out + any(1.4); b.vy = n.y * out + any(1.1) + 1.1; b.vz = n.z * out + any(1.4);
      b.sx = s * (thin ? 2.6 : 1.2); b.sy = s * (thin ? 0.3 : 0.7); b.sz = s * (thin ? 0.4 : 1); b.a = Math.random() * 6; b.b = Math.random() * 6; b.spin = any(18);
      const v = lit * (0.7 + Math.random() * 0.5);
      chips.instanceColor.setXYZ(i, kind.chip.r * v, kind.chip.g * v, kind.chip.b * v);
      chips.instanceColor.needsUpdate = true;
    }
  }
  function throwSpark(point, speed, flash) {
    const s = hot[nextSpark++ % SPARKS], out = 2 + Math.random() * 5;
    s.flash = flash; s.full = s.life = flash ? 0.06 : 0.14 + Math.random() ** 2 * 0.4;
    s.x = point.x + n.x * 0.02; s.y = point.y + n.y * 0.02; s.z = point.z + n.z * 0.02;
    s.vx = (n.x * out + any(3.4)) * speed; s.vy = (n.y * out + any(3) + 0.8) * speed; s.vz = (n.z * out + any(3.4)) * speed;
    s.wide = flash ? 0.34 : 0.007;
  }

  function update(dt) {
    let k = 0;
    const { place, tint, turn } = dust.geometry.attributes;
    for (let i = 0; i < DUST; i++) {
      const p = puffs[i];
      if (p.age >= p.life) continue;
      p.age += dt;
      const t = Math.min(1, p.age / p.life), slow = Math.exp(-p.drag * dt);
      p.vx *= slow; p.vy = p.vy * slow - 0.12 * dt; p.vz *= slow;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const size = p.size + p.grow * Math.sqrt(t);
      place.setXYZW(k, p.x, Math.max(p.y, size * 0.2), p.z, size);
      tint.setXYZW(k, p.r, p.g, p.b, p.thick * Math.min(1, p.age * 40) * (1 - t) ** 1.5);
      turn.setXYZW(k, p.turn, p.seed, 1, p.jet ? 1 : 0.5);
      k++;
    }
    dust.geometry.instanceCount = k;
    if (dust.visible = k > 0) place.needsUpdate = tint.needsUpdate = turn.needsUpdate = true;
    k = 0;
    const { at, go } = sparks.geometry.attributes;
    for (let i = 0; i < SPARKS; i++) {
      const s = hot[i];
      if (s.life <= 0) continue;
      if (!s.flash) {
        s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        if (s.y < 0.01 && s.vy < 0) { s.y = 0.01; s.vy *= -0.35; s.vx *= 0.6; s.vz *= 0.6; }
      }
      const h = s.life / s.full, long = 0.018;
      at.setXYZW(k, s.x, s.y, s.z, s.flash ? 2 + h : Math.min(1, h * 1.3));
      go.setXYZW(k, s.vx * long, s.vy * long, s.vz * long, s.wide);
      s.life -= dt;
      k++;
    }
    sparks.geometry.instanceCount = k;
    if (sparks.visible = k > 0) at.needsUpdate = go.needsUpdate = true;
    k = 0;
    for (let i = 0; i < CHIPS; i++) {
      const b = bits[i];
      if (b.life <= 0) continue;
      b.life -= dt; k++;
      b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.spin * dt; b.b += b.spin * 0.7 * dt;
      if (b.y < b.sy && b.vy < 0) { b.y = b.sy; b.vy *= -0.28; b.vx *= 0.5; b.vz *= 0.5; b.spin *= 0.4; }
      const s = Math.min(1, Math.max(0, b.life) * 5);
      chips.setMatrixAt(i, matrix.compose(spot.set(b.x, b.y, b.z), quat.setFromEuler(euler.set(b.a, b.b, 0)), size.set(b.sx * s, b.sy * s, b.sz * s)));
    }
    chips.visible = k > 0;
    if (k) chips.instanceMatrix.needsUpdate = true;
  }
  for (let i = 0; i < CHIPS; i++) chips.setMatrixAt(i, matrix.makeScale(0, 0, 0));
  return { strike, update };
}
