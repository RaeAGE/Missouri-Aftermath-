// Pooled tracers, sparks and impact marks, plus the synthesized gunshot.
import * as THREE from 'three';

const TRACERS = 12, SPARKS = 64, DECALS = 32, PER_HIT = 8;

export function createEffects(scene) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0x8ffff0, toneMapped: false });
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

  function tracer(from, to) {
    const t = tracers[nextTracer++ % TRACERS];
    t.from.copy(from);
    t.dir.subVectors(to, from);
    t.length = t.dir.length();
    t.dir.normalize();
    t.travelled = 0;
    t.mesh.quaternion.setFromUnitVectors(Z, t.dir);
  }

  function impact(point, normal) {
    flat.setFromUnitVectors(Z, normal);
    position.copy(point).addScaledVector(normal, 0.01);
    decalMesh.setMatrixAt(nextDecal++ % DECALS, matrix.compose(position, flat, scale.set(0.09, 0.09, 0.008)));
    decalMesh.instanceMatrix.needsUpdate = true;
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
  function shot() {
    unlock();
    if (!audio || audio.state !== 'running') return;
    const t = audio.currentTime;
    const crack = audio.createBufferSource(), crackGain = audio.createGain();
    crack.buffer = noise;
    crack.playbackRate.value = 0.9 + Math.random() * 0.2;
    crackGain.gain.value = 0.35;
    crack.connect(crackGain).connect(out);
    crack.start(t);
    const thump = audio.createOscillator(), thumpGain = audio.createGain();
    thump.type = 'square';
    thump.frequency.setValueAtTime(190, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    thumpGain.gain.setValueAtTime(0.22, t);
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
      t.travelled += 140 * dt;
      const head = Math.min(t.travelled, t.length), len = head - tail;
      t.mesh.visible = len > 0.01;
      if (!t.mesh.visible) { t.length = 0; continue; }
      t.mesh.position.copy(t.from).addScaledVector(t.dir, tail + len / 2);
      t.mesh.scale.set(0.022, 0.022, len);
    }
    quat.identity();
    for (let i = 0; i < SPARKS; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const j = i * 3;
      vel[j + 1] -= 14 * dt;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
      const s = Math.max(0, life[i]) * 0.16;
      sparkMesh.setMatrixAt(i, matrix.compose(position.set(pos[j], pos[j + 1], pos[j + 2]), quat, scale.set(s, s, s)));
      sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return { tracer, impact, shot, update };
}
