// Pooled tracers and damage numbers. What a bullet does where it lands is in hits.js.
import * as THREE from 'three';
import { createHits } from './hits.js';

const TRACERS = 32;
const SPEED = 280;   // metres a second: slower than a real bullet, so the eye can just catch it

export function createEffects(scene, world) {
  const hits = createHits(scene, world);
  // Bullets: thin hot streaks, white at the nose and fading to nothing at the tail. As with real
  // tracer rounds only one in three burns bright; enemy fire is a shade redder.
  const streak = streakShape(), glowing = streakMap();
  const burn = (color, opacity) => new THREE.MeshBasicMaterial({
    map: glowing, color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
  });
  const ours = [burn(0xffffff, 1), burn(0xffffff, 0.55)], theirs = [burn(0xffc9a8, 1), burn(0xffc9a8, 0.55)];
  const tracers = Array.from({ length: TRACERS }, () => {
    const mesh = new THREE.Mesh(streak, ours[0]);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, from: new THREE.Vector3(), dir: new THREE.Vector3(), length: 0, travelled: 0, width: 0 };
  });

  const Z = new THREE.Vector3(0, 0, 1);
  let nextTracer = 0;

  function tracer(from, to, hostile = false) {
    const bright = nextTracer % 3 === 0, t = tracers[nextTracer++ % TRACERS];
    t.mesh.material = (hostile ? theirs : ours)[bright ? 0 : 1];
    t.width = bright ? 0.1 : 0.06;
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

  // `mark`: off for soldiers, who only give off a little dust.
  const impact = (point, normal, mark = true) => hits.strike(point, normal, mark ? world.skinAt(point, normal) : 'body');

  function update(dt) {
    for (let i = 0; i < TRACERS; i++) {
      const t = tracers[i];
      if (!t.length) continue;
      const tail = Math.min(t.travelled, t.length);
      t.travelled += SPEED * dt;
      const head = Math.min(t.travelled, t.length), len = head - tail;
      t.mesh.visible = len > 0.01;
      if (!t.mesh.visible) { t.length = 0; continue; }
      t.mesh.position.copy(t.from).addScaledVector(t.dir, tail + len / 2);
      t.mesh.scale.set(t.width, t.width, len);
    }
    for (let i = 0; i < popups.length; i++) {
      const p = popups[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.sprite.position.y += 0.8 * dt;
      p.sprite.material.opacity = Math.min(1, p.life * 3);
      p.sprite.visible = p.life > 0;
    }
    hits.update(dt);
  }

  return { tracer, impact, popup, update };
}

// Two crossed strips along +Z, one unit long.
function streakShape() {
  const g = new THREE.BufferGeometry(), pos = [], uv = [], index = [];
  for (const [x, y] of [[0.5, 0], [0, 0.5]]) {
    const n = pos.length / 3;
    pos.push(-x, -y, -0.5, x, y, -0.5, x, y, 0.5, -x, -y, 0.5);
    uv.push(0, 0, 0, 1, 1, 1, 1, 0);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

// The glow along a streak: clear tail on the left, white-hot nose on the right, soft edges.
function streakMap() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 16;
  const pen = c.getContext('2d'), image = pen.createImageData(128, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 128; x++) {
    const along = x / 127, edge = 1 - Math.abs(y - 7.5) / 8, i = (y * 128 + x) * 4;
    const heat = along * edge;   // orange, then yellow, then white
    image.data[i] = 255;
    image.data[i + 1] = Math.min(255, 120 + 260 * heat);
    image.data[i + 2] = Math.min(255, 30 + 330 * heat ** 2);
    image.data[i + 3] = 255 * along ** 1.4 * edge ** 1.3 * Math.min(1, (1 - along) * 16);
  }
  pen.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
