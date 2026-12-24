// Procedural canvas textures, painted once at startup. No external files.
import * as THREE from 'three';
import { HALF, BOXES } from './arena.js';

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function canvas(size, seed, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size, seeded(seed));
  return c;
}

function texture(c, colour = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Soft blotches and specks; wrapped at the edges so the texture tiles.
function grime(g, n, rand, count, shade, radius) {
  for (let i = 0; i < count; i++) {
    const x = rand() * n, y = rand() * n, r = radius * (0.3 + rand());
    g.fillStyle = `rgba(${shade},${0.02 + rand() * 0.05})`;
    for (const ox of [-n, 0, n]) {
      for (const oy of [-n, 0, n]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill(); }
    }
  }
}

function paintFloor(g, n, rand) {
  const px = n / (HALF * 2), at = (v) => (v + HALF) * px;
  g.fillStyle = '#85847e'; g.fillRect(0, 0, n, n);
  grime(g, n, rand, 260, '30,28,24', 34);
  grime(g, n, rand, 1400, '220,218,205', 3);
  g.strokeStyle = 'rgba(30,28,26,0.35)'; g.lineWidth = 2;   // slab joints
  for (let v = -HALF; v <= HALF; v += 5) {
    g.beginPath(); g.moveTo(at(v), 0); g.lineTo(at(v), n); g.moveTo(0, at(v)); g.lineTo(n, at(v)); g.stroke();
  }
  g.lineWidth = 1.2;
  for (let i = 0; i < 46; i++) {   // cracks
    let x = rand() * n, y = rand() * n, a = rand() * 7;
    g.beginPath(); g.moveTo(x, y);
    for (let j = 0; j < 9; j++) {
      a += (rand() - 0.5) * 1.4;
      g.lineTo(x += Math.cos(a) * 11, y += Math.sin(a) * 11);
    }
    g.stroke();
  }
  // Lane edges, centre line and spawn zones.
  g.lineWidth = px * 0.18; g.strokeStyle = 'rgba(232,190,60,0.75)'; g.setLineDash([px * 1.4, px * 0.8]);
  for (const x of [-7, 7]) { g.beginPath(); g.moveTo(at(x), at(-13)); g.lineTo(at(x), at(13)); g.stroke(); }
  g.strokeStyle = 'rgba(235,232,220,0.55)';
  g.beginPath(); g.moveTo(at(-22), at(0)); g.lineTo(at(22), at(0)); g.stroke();
  g.setLineDash([]);
  for (const [z, shade] of [[19.75, '40,200,255'], [-19.75, '255,90,40']]) {
    g.fillStyle = `rgba(${shade},0.16)`; g.fillRect(at(-5), at(z - 2.75), 10 * px, 5.5 * px);
    g.strokeStyle = `rgba(${shade},0.9)`; g.strokeRect(at(-5), at(z - 2.75), 10 * px, 5.5 * px);
  }
  // Baked contact shading under everything that stands on the floor.
  g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = px * 0.8; g.shadowOffsetX = n * 2;
  g.fillStyle = '#000';
  for (const b of BOXES) if (b.y === 0) g.fillRect(at(b.x - b.w / 2) - n * 2, at(b.z - b.d / 2), b.w * px, b.d * px);
}

function paintWall(g, n, rand) {
  g.fillStyle = '#9b9a93'; g.fillRect(0, 0, n, n);
  grime(g, n, rand, 90, '35,32,28', 20);
  grime(g, n, rand, 500, '225,222,210', 2);
  for (let i = 0; i < 40; i++) {   // rain streaks
    const x = rand() * (n - 6), h = 20 + rand() * n * 0.7;
    const fade = g.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(40,34,26,0.35)'); fade.addColorStop(1, 'rgba(40,34,26,0)');
    g.fillStyle = fade; g.fillRect(x, 0, 1 + rand() * 5, h);
  }
  g.fillStyle = 'rgba(30,28,26,0.4)'; g.fillRect(0, 0, 3, n);
  for (const x of [n * 0.25, n * 0.75]) {
    for (const y of [n * 0.25, n * 0.75]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  }
}

// White-based, so each container takes its own instance colour.
function paintMetal(g, n, rand) {
  g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, n, n);
  for (let x = 0; x < n; x += 32) {
    g.fillStyle = '#f4f4f4'; g.fillRect(x, 0, 10, n);
    g.fillStyle = '#8f8f8f'; g.fillRect(x + 18, 0, 8, n);
  }
  grime(g, n, rand, 130, '90,45,20', 9);
  g.fillStyle = '#707070'; g.fillRect(0, 0, n, 9); g.fillRect(0, n - 9, n, 9);
}

function paintRibs(g, n) {
  g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
  for (let x = 0; x < n; x += 32) {
    g.fillStyle = '#ffffff'; g.fillRect(x, 0, 12, n);
    g.fillStyle = '#202020'; g.fillRect(x + 18, 0, 8, n);
  }
}

function paintWood(g, n, rand) {
  g.fillStyle = '#9a6f43'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(60,36,16,0.3)' : 'rgba(215,170,115,0.25)';
    g.fillRect(rand() * n, rand() * n, 1 + rand() * 2, 12 + rand() * 50);
  }
  g.fillStyle = 'rgba(35,20,8,0.7)';
  for (let x = 0; x < n; x += n / 4) g.fillRect(x, 0, 3, n);
  g.strokeStyle = '#6b4a2a'; g.lineWidth = 26; g.strokeRect(13, 13, n - 26, n - 26);
  g.lineWidth = 18; g.beginPath(); g.moveTo(20, n - 20); g.lineTo(n - 20, 20); g.stroke();
  g.fillStyle = '#2b2b2b';
  for (const x of [14, n - 14]) for (const y of [14, n - 14]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
}

export function createTextures() {
  const wall = canvas(256, 7, paintWall), wood = canvas(256, 13, paintWood);
  return {
    floor: texture(canvas(1024, 3, paintFloor)),
    wall: texture(wall), wallBump: texture(wall, false),
    metal: texture(canvas(256, 11, paintMetal)), ribs: texture(canvas(256, 1, paintRibs), false),
    wood: texture(wood), woodBump: texture(wood, false),
  };
}
