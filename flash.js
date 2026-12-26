// Muzzle flashes. Each gun gets its own shape, drawn once onto a canvas and then reused:
// a face-on burst, two crossed flames along the barrel, a puff of smoke and a blink of light.
import * as THREE from 'three';

const cache = new Map(), quad = new THREE.PlaneGeometry(1, 1), along = new THREE.PlaneGeometry(1, 1);
along.translate(0.5, 0, 0);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Small repeatable random numbers, so a gun's flash always looks like its own.
function dice(seed) {
  let s = seed * 9301 + 49297;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function spike(g, angle, length, width) {
  g.save();
  g.rotate(angle);
  g.beginPath();
  g.moveTo(0, -width);
  g.quadraticCurveTo(length * 0.35, -width * 0.5, length, 0);
  g.quadraticCurveTo(length * 0.35, width * 0.5, 0, width);
  g.fill();
  g.restore();
}

// A flame leaves the barrel narrow, swells, then tapers to a point.
function tongue(g, angle, length, width) {
  g.save();
  g.rotate(angle);
  g.beginPath();
  g.moveTo(0, -3);
  g.bezierCurveTo(length * 0.2, -width, length * 0.5, -width * 0.7, length, 0);
  g.bezierCurveTo(length * 0.5, width * 0.7, length * 0.2, width, 0, 3);
  g.fill();
  g.restore();
}

// The same colour, deeper: what a flash fades to at its edges.
const ember = (tint) => `#${new THREE.Color(tint).lerp(new THREE.Color(0xff4a08), 0.6).getHexString()}`;

function glow(g, radius, core, mid, tint) {
  const f = g.createRadialGradient(0, 0, 0, 0, 0, radius);
  f.addColorStop(0, '#ffffff');
  f.addColorStop(core * 0.7, '#fff0c4');
  f.addColorStop(mid * 0.75, tint);
  f.addColorStop(0.72, ember(tint));
  f.addColorStop(1, 'rgba(0,0,0,0)');
  return f;
}

function burst(gun) {
  const { style, points, tint } = gun.flash, random = dice(gun.id + 1), [c, g] = canvas(256, 256);
  const colour = `#${tint.toString(16).padStart(6, '0')}`;
  g.translate(128, 128);
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = glow(g, 126, 0.16, 0.42, colour);
  const turn = Math.PI * 2;
  if (style === 'star' || style === 'cross') {
    for (let i = 0; i < points; i++) spike(g, i / points * turn + (style === 'star' ? Math.PI / 4 : 0), 104 + random() * 22, 17 + random() * 6);
    for (let i = 0; i < points; i++) spike(g, (i + 0.5) / points * turn + (style === 'star' ? Math.PI / 4 : 0), 44 + random() * 22, 12);
  } else if (style === 'blast') {
    for (let i = 0; i < points; i++) spike(g, (i + random() * 0.7) / points * turn, 72 + random() * 54, 12 + random() * 14);
  } else if (style === 'flare') {   // a muzzle brake: long jets out to both sides
    for (const a of [0, Math.PI]) {
      spike(g, a, 126, 24);
      spike(g, a + 0.32, 84 + random() * 20, 13);
      spike(g, a - 0.32, 84 + random() * 20, 13);
    }
    spike(g, -Math.PI / 2, 66 + random() * 20, 15);
  } else if (style === 'ring') {   // a revolver also vents around its cylinder
    for (let i = 0; i < points; i++) spike(g, (i + random() * 0.4) / points * turn, 70 + random() * 46, 13);
    g.strokeStyle = colour;
    g.globalAlpha = 0.5;
    g.lineWidth = 9;
    g.beginPath();
    g.arc(0, 0, 58, 0, turn);
    g.stroke();
    g.globalAlpha = 1;
  } else {
    for (let i = 0; i < points; i++) spike(g, (i + random() * 0.5) / points * turn, 56 + random() * 50, 20 + random() * 8);
  }
  g.fillStyle = glow(g, style === 'puff' ? 74 : 58, 0.3, 0.6, colour);
  g.fillRect(-128, -128, 256, 256);
  return texture(c);
}

function flame(gun) {
  const { style, tint } = gun.flash, random = dice(gun.id + 77), [c, g] = canvas(256, 128);
  const colour = `#${tint.toString(16).padStart(6, '0')}`;
  g.translate(0, 64);
  g.globalCompositeOperation = 'lighter';
  const f = g.createLinearGradient(0, 0, 250, 0);
  f.addColorStop(0, '#fff3d0');
  f.addColorStop(0.16, colour);
  f.addColorStop(0.55, ember(tint));
  f.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = f;
  const wide = style === 'blast' ? 0.3 : style === 'flare' ? 0.07 : 0.14;
  g.globalAlpha = 0.6;
  tongue(g, 0, 250, style === 'flare' ? 26 : 42);
  for (let i = 0; i < 5; i++) tongue(g, (random() - 0.5) * 2 * wide, 120 + random() * 110, 13 + random() * 15);
  return texture(c);
}

let smokeMap = null;
function smokePuff() {
  if (smokeMap) return smokeMap;
  const [c, g] = canvas(128, 128), random = dice(5);
  for (let i = 0; i < 16; i++) {
    const x = 64 + (random() - 0.5) * 52, y = 64 + (random() - 0.5) * 52, r = 14 + random() * 22;
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, 'rgba(205,200,192,0.24)');
    f.addColorStop(1, 'rgba(205,200,192,0)');
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
  }
  return (smokeMap = texture(c));
}

export function createFlash(parent, lamp = true) {
  const paint = () => new THREE.MeshBasicMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const face = new THREE.Mesh(quad, paint()), jet = paint();
  const sides = [new THREE.Mesh(along, jet), new THREE.Mesh(along, jet)];
  for (const [i, mesh] of sides.entries()) {
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(i * Math.PI / 2, -Math.PI / 2, 0);   // runs along +Z, down the barrel
  }
  const smoke = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokePuff(), transparent: true, depthWrite: false, opacity: 0 }));
  // Always in the scene at zero, because adding a light later would rebuild every material.
  const light = lamp ? new THREE.PointLight(0xffc37a, 0, 9, 2) : null;
  light?.position.set(0, 0, 0.3);
  const fire = new THREE.Group();
  fire.add(face, ...sides);
  fire.visible = smoke.visible = false;
  parent.add(fire, smoke);
  if (light) parent.add(light);
  let look = null, left = 0, haze = 0, roll = 0, big = 1;

  function setGun(gun) {
    if (!cache.has(gun.id)) cache.set(gun.id, { face: burst(gun), side: flame(gun) });
    const maps = cache.get(gun.id), first = !face.material.map;
    look = gun.flash;
    face.material.map = maps.face;
    jet.map = maps.side;
    if (first) face.material.needsUpdate = jet.needsUpdate = true;
    light?.color.setHex(look.tint);
    left = haze = 0;
  }

  function fireOnce() {
    left = look.time;
    haze = look.smoke ? 0.45 : 0;
    big = 0.85 + Math.random() * 0.3;
    // Flares stay level, like the brake they come out of; the rest land at any angle.
    roll = look.style === 'flare' ? (Math.random() - 0.5) * 0.2 : Math.random() * Math.PI * 2;
  }

  function update(dt) {
    const k = Math.max(0, left / look.time);
    fire.visible = left > 0;
    if (light) light.intensity = 8 * k * look.size / 0.3;
    if (fire.visible) {
      const s = look.size * big * (0.6 + 0.4 * k);
      face.scale.setScalar(s * 2);
      face.rotation.z = roll;
      for (let i = 0; i < 2; i++) sides[i].scale.set(look.length * big * (1.25 - 0.45 * k), s * 0.95, 1);
      face.material.opacity = 0.35 + 0.65 * k;
      jet.opacity = face.material.opacity * 0.75;
    }
    left -= dt;
    smoke.visible = haze > 0;
    if (smoke.visible) {
      const age = 1 - haze / 0.45;
      smoke.position.set(0, age * 0.12, 0.12 + age * 0.22);
      smoke.scale.setScalar((0.16 + age * 0.42) * look.size * 2.4);
      smoke.material.opacity = 0.55 * look.smoke * (1 - age);
      haze -= dt;
    }
  }

  return { setGun, fire: fireOnce, update };
}
