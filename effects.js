// Pooled tracers, sparks and impact marks, plus the synthesized gunshot.
import * as THREE from 'three';

const TRACERS = 24, SPARKS = 64, DECALS = 32, PER_HIT = 8;

export function createEffects(scene) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0x8ffff0, toneMapped: false });
  const hostileMat = new THREE.MeshBasicMaterial({ color: 0xff5a36, toneMapped: false });
  const tracers = Array.from({ length: TRACERS }, () => {
    const mesh = new THREE.Mesh(box, tracerMat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, from: new THREE.Vector3(), dir: new THREE.Vector3(), length: 0, travelled: 0 };
  });

  function instanced(material, count) {
    const mesh = new THREE.InstancedMesh(box, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }
  const sparkMesh = instanced(new THREE.MeshBasicMaterial({ color: 0xffd36b, toneMapped: false }), SPARKS);
  const decalMesh = instanced(new THREE.MeshBasicMaterial({ color: 0x23201d, polygonOffset: true, polygonOffsetFactor: -2 }), DECALS);
  const position = new THREE.Vector3(), scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion(), flat = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < SPARKS; i++) sparkMesh.setMatrixAt(i, hidden);
  for (let i = 0; i < DECALS; i++) decalMesh.setMatrixAt(i, hidden);

  const pos = new Float32Array(SPARKS * 3), vel = new Float32Array(SPARKS * 3), life = new Float32Array(SPARKS);
  let nextTracer = 0, nextSpark = 0, nextDecal = 0;

  function tracer(from, to, hostile = false) {
    const t = tracers[nextTracer++ % TRACERS];
    t.mesh.material = hostile ? hostileMat : tracerMat;
    t.from.copy(from);
    t.dir.subVectors(to, from);
    t.length = t.dir.length();
    t.dir.normalize();
    t.travelled = 0;
    t.mesh.quaternion.setFromUnitVectors(Z, t.dir);
  }

  // Damage pop-ups: textures are drawn once, sprites are reused, size is constant on screen.
  function label(text, colour) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.font = 'bold 42px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 7; g.strokeStyle = '#101622'; g.strokeText(text, 128, 32);
    g.fillStyle = colour; g.fillText(text, 128, 32);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  const bodyLabel = label('34', '#ffffff'), headLabel = label('HEADSHOT', '#ffd23d');
  const popups = Array.from({ length: 8 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: bodyLabel, sizeAttenuation: false, depthTest: false, transparent: true, toneMapped: false,
    }));
    sprite.scale.set(0.2, 0.05, 1);
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, life: 0 };
  });
  let nextPopup = 0;

  function popup(point, head) {
    const p = popups[nextPopup++ % popups.length];
    p.sprite.material.map = head ? headLabel : bodyLabel;
    p.sprite.position.copy(point);
    p.sprite.position.y += 0.25;
    p.sprite.visible = true;
    p.life = 0.7;
  }

  // Body hits thud; headshots ring with two inharmonic partials.
  function tone(type, from, to, volume, length) {
    const t = audio.currentTime;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.01);
  }

  function hitSound(head) {
    if (!audio || audio.state !== 'running') return;
    if (head) {
      tone('triangle', 2350, 2300, 0.4, 0.35);
      tone('sine', 3730, 3690, 0.2, 0.22);
    } else tone('sine', 420, 140, 0.45, 0.08);
  }

  // Three filtered clicks: magazine out, magazine in, then the slide.
  function reloadSound() {
    unlock();
    if (!audio || audio.state !== 'running') return;
    for (let i = 0; i < 3; i++) {
      const t = audio.currentTime + (i === 0 ? 0.05 : i === 1 ? 0.75 : 1.18);
      const click = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
      click.buffer = noise;
      filter.type = 'bandpass';
      filter.frequency.value = i === 2 ? 2600 : 1500;
      filter.Q.value = 3;
      gain.gain.setValueAtTime(0.7, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === 2 ? 0.11 : 0.05));
      click.connect(filter).connect(gain).connect(out);
      click.start(t);
      click.stop(t + 0.13);
    }
  }

  // `mark` leaves a bullet mark: off for targets, which move.
  function impact(point, normal, mark = true) {
    flat.setFromUnitVectors(Z, normal);
    position.copy(point).addScaledVector(normal, 0.01);
    if (mark) {
      decalMesh.setMatrixAt(nextDecal++ % DECALS, matrix.compose(position, flat, scale.set(0.14, 0.14, 0.008)));
      decalMesh.instanceMatrix.needsUpdate = true;
    }
    for (let n = 0; n < PER_HIT; n++) {
      const i = nextSpark++ % SPARKS, j = i * 3;
      pos[j] = point.x; pos[j + 1] = point.y; pos[j + 2] = point.z;
      vel[j] = normal.x * 3 + (Math.random() - 0.5) * 4;
      vel[j + 1] = normal.y * 3 + Math.random() * 2.5;
      vel[j + 2] = normal.z * 3 + (Math.random() - 0.5) * 4;
      life[i] = 0.18 + Math.random() * 0.14;
    }
  }

  // Web Audio: the context must be started by user input; the noise burst is built once.
  let audio = null, out = null, noise = null;
  function unlock() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audio) {
      audio = new Ctx();
      out = audio.createDynamicsCompressor();
      out.connect(audio.destination);
      noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.14), audio.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  }
  addEventListener('pointerdown', unlock);
  addEventListener('keydown', unlock);

  // Sources are single-use in Web Audio, so each shot makes a few short-lived nodes.
  function shot(volume = 1) {
    unlock();
    if (!audio || audio.state !== 'running') return;
    const t = audio.currentTime;
    const crack = audio.createBufferSource(), crackGain = audio.createGain();
    crack.buffer = noise;
    crack.playbackRate.value = 0.9 + Math.random() * 0.2;
    crackGain.gain.value = 0.35 * volume;
    crack.connect(crackGain).connect(out);
    crack.start(t);
    const thump = audio.createOscillator(), thumpGain = audio.createGain();
    thump.type = 'square';
    thump.frequency.setValueAtTime(190, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    thumpGain.gain.setValueAtTime(0.22 * volume, t);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    thump.connect(thumpGain).connect(out);
    thump.start(t);
    thump.stop(t + 0.11);
  }

  function update(dt) {
    for (let i = 0; i < TRACERS; i++) {
      const t = tracers[i];
      if (!t.length) continue;
      const tail = Math.min(t.travelled, t.length);
      t.travelled += 90 * dt;
      const head = Math.min(t.travelled, t.length), len = head - tail;
      t.mesh.visible = len > 0.01;
      if (!t.mesh.visible) { t.length = 0; continue; }
      t.mesh.position.copy(t.from).addScaledVector(t.dir, tail + len / 2);
      t.mesh.scale.set(0.05, 0.05, len);
    }
    for (let i = 0; i < popups.length; i++) {
      const p = popups[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.sprite.position.y += 0.8 * dt;
      p.sprite.material.opacity = Math.min(1, p.life * 3);
      p.sprite.visible = p.life > 0;
    }
    quat.identity();
    for (let i = 0; i < SPARKS; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const j = i * 3;
      vel[j + 1] -= 14 * dt;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
      const s = Math.max(0, life[i]) * 0.4;
      sparkMesh.setMatrixAt(i, matrix.compose(position.set(pos[j], pos[j + 1], pos[j + 2]), quat, scale.set(s, s, s)));
      sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return { tracer, impact, popup, hitSound, reloadSound, shot, update };
}
