// Pooled tracers, sparks and impact marks, plus damage numbers.
import * as THREE from 'three';

const TRACERS = 32, SPARKS = 64, DECALS = 32, PER_HIT = 8;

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

  // Damage pop-ups: each sprite owns a canvas that is redrawn on a hit. Size is constant on screen.
  const popups = Array.from({ length: 8 }, () => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const pen = c.getContext('2d'), map = new THREE.CanvasTexture(c);
    pen.font = 'bold 42px system-ui, sans-serif';
    pen.textAlign = 'center'; pen.textBaseline = 'middle';
    pen.lineWidth = 7; pen.strokeStyle = '#101622';
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map, sizeAttenuation: false, depthTest: false, transparent: true, toneMapped: false,
    }));
    sprite.scale.set(0.2, 0.05, 1);
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, pen, map, life: 0 };
  });
  let nextPopup = 0;

  function popup(point, head, amount) {
    const p = popups[nextPopup++ % popups.length];
    p.pen.clearRect(0, 0, 256, 64);
    p.pen.strokeText(amount, 128, 32);
    p.pen.fillStyle = head ? '#ffd23d' : '#ffffff';
    p.pen.fillText(amount, 128, 32);
    p.map.needsUpdate = true;
    p.sprite.position.copy(point);
    p.sprite.position.y += 0.25;
    p.sprite.visible = true;
    p.life = 0.7;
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

  return { tracer, impact, popup, update };
}
