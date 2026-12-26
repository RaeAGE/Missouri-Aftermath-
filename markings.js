// What is painted, burnt and scraped onto Misery's streets: worn road lines, tank tracks, scorch marks and craters.
import * as THREE from 'three';
import { MAP, SITES } from './arena.js';

export function createMarkings(anisotropy, detail = 32) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = MAP.w * detail; c.height = MAP.d * detail;
  g.scale(detail, detail);
  g.translate(-MAP.x, -MAP.z);
  let seed = 23;
  const dice = (a = 0, b = 1) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647);
  const line = (colour, width, ...pts) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); for (const [x, z] of pts) g.lineTo(x, z); g.stroke(); };
  const blot = (x, z, r, dark, colour = '16,13,10') => {
    const f = g.createRadialGradient(x, z, 0, x, z, r);
    f.addColorStop(0, `rgba(${colour},${dark})`); f.addColorStop(0.55, `rgba(${colour},${dark * 0.7})`); f.addColorStop(1, `rgba(${colour},0)`);
    g.fillStyle = f; g.fillRect(x - r, z - r, r * 2, r * 2);
  };
  // Dust and soot everywhere, then blast marks with rays.
  for (let i = 0; i < 260; i++) blot(dice(-46, 30), dice(-60, 60), dice(0.5, 2.6), dice(0.08, 0.26), i % 3 ? '20,17,13' : '92,78,60');
  for (const [x, z, r] of [[-16.2, 6.6, 2.6], [-21, 29, 3], [4.4, 12.6, 2.2], [-38, 9.6, 2.8], [14.6, 26.8, 2.4], [-8, 44.4, 2.2], [24.6, 48, 2.6], [-41.4, 27, 2.4], [-5.8, 5, 1.8], [22, 8.4, 2]]) for (const s of [1, -1]) {
    blot(x, s * z, r, 0.36); blot(x, s * z, r * 0.45, 0.36);
    for (let k = 0; k < 26; k++) { const a = dice(0, 6.28), l = r * dice(0.8, 1.7); g.globalAlpha = 0.2; line('#15110d', dice(0.04, 0.16), [x + Math.cos(a) * r * 0.3, s * z + Math.sin(a) * r * 0.3], [x + Math.cos(a) * l, s * z + Math.sin(a) * l]); }
    g.globalAlpha = 1;
  }
  // Tank tracks down the street and through the camp.
  g.globalAlpha = 0.3;
  for (const [x, sway] of [[-19, 0.9], [-34, 0.5]]) for (const o of [-1.45, 1.45]) for (let z = -58; z < 58; z += 0.24) { const at = x + o + Math.sin(z * 0.11 + x) * sway; line('#1c1712', 0.09, [at - 0.28, z], [at + 0.28, z]); }
  g.globalAlpha = 0.7;
  const white = '#b3aea1', yellow = '#c9962a';
  for (const s of [1, -1]) {
    const blue = s > 0, team = blue ? '#2c6fb4' : '#b5402c';
    // Main street: centre dashes, kerb lines, a crossing at the gap between the houses.
    g.setLineDash([2.2, 1.8]); line(yellow, 0.16, [-19, s * 6], [-19, s * 46]); g.setLineDash([]);
    line(white, 0.13, [-23.7, s * 3], [-23.7, s * 46]); line(white, 0.13, [-13.4, s * 3], [-13.4, s * 46]);
    for (let k = 0; k < 8; k++) line(white, 0.55, [-23 + k * 1.25, s * 17.6], [-23 + k * 1.25, s * 19.4]);
    line(white, 0.3, [12.8, s * 29.4], [25, s * 29.4]); g.setLineDash([1.4, 1]); line(white, 0.13, [-9, s * 28.4], [10, s * 28.4]); g.setLineDash([]);
    line(team, 0.3, [-45, s * 49.8], [-24.6, s * 49.8]); line(team, 0.3, [-11, s * 49.8], [29.6, s * 49.8]);
    // The bomb site, sprayed on by hand.
    const { x, z, r } = SITES[blue ? 'blue' : 'red'];
    g.globalAlpha = 1;
    for (const [k, w] of [[0, 0.3], [0.16, 0.14]]) { g.strokeStyle = yellow; g.lineWidth = w; g.beginPath(); for (let a = 0; a < 6.9; a += 0.1) g.lineTo(x + Math.cos(a) * (r - k + Math.sin(a * 3) * 0.09), z + Math.sin(a) * (r - k + Math.cos(a * 4) * 0.08)); g.stroke(); }
    line(yellow, 0.42, [x - 1.4, z - 1.5], [x + 1.5, z + 1.4]); line(yellow, 0.42, [x + 1.4, z - 1.4], [x - 1.5, z + 1.5]);
    g.globalAlpha = 0.8;
  }
  // Wear.
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 24000; i++) {
    g.globalAlpha = dice(0.25, 0.9);
    const r = 0.03 + dice() ** 4 * 0.6;
    g.beginPath(); g.ellipse(dice(0, MAP.w) + MAP.x, dice(0, MAP.d) + MAP.z, r, r * dice(0.3, 1.3), dice(0, 3), 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}
