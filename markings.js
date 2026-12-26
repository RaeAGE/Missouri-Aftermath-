import * as THREE from 'three';

// Painted lines, arrows, hazard boxes and tyre marks, worn away in places. One texture for the yard.
export function createMarkings(anisotropy) {
  const S = 24, c = document.createElement('canvas');
  c.width = 62 * S; c.height = 90 * S;
  const g = c.getContext('2d');
  g.scale(S, S);
  g.translate(31, 45);
  let seed = 9;
  const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const line = (colour, width, ...pts) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](x, z)); g.stroke(); };
  function hazard(x, z, w, d, colour = '#d8a21c') {
    g.save();
    g.beginPath(); g.rect(x - w / 2, z - d / 2, w, d); g.clip();
    for (let k = -w - d; k < w + d; k += 0.9) line(colour, 0.32, [x + k - d, z + d], [x + k + d, z - d]);
    g.restore();
    g.strokeStyle = colour; g.lineWidth = 0.14; g.strokeRect(x - w / 2, z - d / 2, w, d);
  }
  const arrow = (x, z, dir, colour) => {
    g.fillStyle = colour;
    g.beginPath();
    for (const [a, b] of [[0, -1.5], [0.8, -0.2], [0.28, -0.2], [0.28, 1.5], [-0.28, 1.5], [-0.28, -0.2], [-0.8, -0.2]]) g.lineTo(x + a, z + b * dir);
    g.fill();
  };
  const word = (text, x, z, turn, size, colour) => {
    g.save(); g.translate(x, z); g.rotate(turn); g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 ${size}px "Arial Narrow", Impact, sans-serif`; g.fillText(text, 0, 0); g.restore();
  };
  // Tyre tracks and oil first, so paint sits over them.
  for (const [x, w] of [[-19, 1.7], [6, 1.5], [20.5, 1.6]]) for (const s of [-1, 1]) {
    g.globalAlpha = 0.16;
    g.strokeStyle = '#0c0b0a'; g.lineWidth = 0.42; g.beginPath();
    for (let z = -43; z <= 43; z += 1) g.lineTo(x + s * w / 2 + Math.sin(z * 0.13 + x) * 0.8, z);
    g.stroke();
  }
  for (let i = 0; i < 90; i++) {
    const x = dice() * 58 - 29, z = dice() * 86 - 43, r = 0.3 + dice() * 1.5, f = g.createRadialGradient(x, z, 0, x, z, r);
    f.addColorStop(0, `rgba(14,12,10,${0.12 + dice() * 0.3})`); f.addColorStop(1, 'rgba(14,12,10,0)');
    g.globalAlpha = 1; g.fillStyle = f; g.fillRect(x - r, z - r, r * 2, r * 2);
  }
  g.globalAlpha = 0.85;
  const yellow = '#d8a21c', white = '#dcd8cd';
  for (const x of [-25, -13.1]) line(yellow, 0.16, [x, -30], [x, 30]);
  hazard(-23.4, 0, 3.2, 6); hazard(-14.9, 0, 3, 6);
  hazard(-3.4, 0, 5.6, 4.6); hazard(7, 0, 7, 4.6);
  hazard(14.15, 0, 2.2, 3); hazard(25.75, 0, 2, 3);
  for (const [s, team, name] of [[1, '#2f7fd0', 'BLUE'], [-1, '#c8402c', 'RED']]) {
    g.setLineDash([2, 1.4]); line(white, 0.16, [-19, s * 5.6], [-19, s * 29]); g.setLineDash([]);
    line(team, 0.3, [-24.6, s * 33.6], [-23, s * 33.6]); line(team, 0.3, [-11, s * 33.6], [29.6, s * 33.6]);
    line(team, 0.12, [-24.6, s * 34.1], [-23, s * 34.1]); line(team, 0.12, [-11, s * 34.1], [29.6, s * 34.1]);
    word(name, 0, s * 38, s > 0 ? 0 : Math.PI, 5.4, team);
    word('R1', -19.4, s * 28.6, s > 0 ? 0 : Math.PI, 2.6, white); word('M2', -7.4, s * 27, s > 0 ? 0 : Math.PI, 2.4, white); word('G3', 24.8, s * 29.4, s > 0 ? 0 : Math.PI, 2.6, white);
    arrow(-16.4, s * 25, s, white); arrow(6.4, s * 16, s, white); arrow(-5.6, s * 13.6, s, yellow); arrow(20, s * 19.4, s, white);
    hazard(19.95, s * 18.1, 4.8, 1.4); hazard(9.9, s * 12.2, 1.3, 3.3);
    hazard(-8.4, s * 12.7, 2.2, 1);
    line(white, 0.12, [12.6, s * 2.4], [12.6, s * 15.4], [27.4, s * 15.4], [27.4, s * 2.4]);
    for (let k = 0; k < 4; k++) line(white, 0.12, [21 + k * 2.8, s * 35.4], [21 + k * 2.8, s * 41.6]);
  }
  // Wear.
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 5200; i++) {
    g.globalAlpha = 0.25 + dice() * 0.6;
    const r = 0.03 + dice() ** 4 * 0.5;
    g.beginPath(); g.ellipse(dice() * 62 - 31, dice() * 90 - 45, r, r * (0.4 + dice()), dice() * 3, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}
