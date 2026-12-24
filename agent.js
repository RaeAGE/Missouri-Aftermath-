// Procedural tactical agent, shared by the player and the duel bot.
import * as THREE from 'three';

export const HIP_Y = 0.93;

export function createAgent(colors = {}) {
  // Paints are only recipes: each joint's parts are later merged by surface.
  const team = colors.trim ?? 0x28d8ff;
  const mat = (color, surface = 'fabric') => ({ color: new THREE.Color(color), surface });
  const skin = mat(0xd99a75), hair = mat(0x1d2233), lips = mat(0xa8555c);
  const jacket = mat(colors.jacket ?? 0x2b4060), pants = mat(colors.pants ?? 0x454f5b), shirt = mat(0x2a3140);
  const webbing = mat(0x222831), glove = mat(0x15181e);
  const armor = mat(0x4a5666, 'armor'), dark = mat(0x222a35, 'armor'), steel = mat(0x8d99a8, 'armor');
  const paint = mat(team, 'armor'), visor = mat(0x0a1018, 'armor'), glow = mat(team, 'glow');
  const surfaces = {
    fabric: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
    armor: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.3 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };

  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.IcosahedronGeometry(1, 2);
  const bevel = chamfered();   // unit box with cut edges, so armor catches the light
  const tube = (top, bottom, length) => new THREE.CylinderGeometry(top, bottom, length, 10);
  const lathe = (profile, start = 0, length = Math.PI * 2) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 14, start, length);

  function part(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  }
  const orb = (parent, material, x, y, z, rx, ry = rx, rz = rx) => part(parent, ball, material, x, y, z, rx, ry, rz);
  const slab = (parent, material, x, y, z, w, h, d) => part(parent, box, material, x, y, z, w, h, d);
  const plate = (parent, material, x, y, z, w, h, d) => part(parent, bevel, material, x, y, z, w, h, d);
  function pivot(parent, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  const group = new THREE.Group();
  const hips = pivot(group, 0, HIP_Y, 0);
  // Pelvis and belt rig.
  orb(hips, pants, 0, -0.005, 0, 0.152, 0.11, 0.108);
  part(hips, tube(0.13, 0.148, 0.065), webbing, 0, 0.075, 0, 1, 1, 0.74);
  plate(hips, steel, 0, 0.075, 0.112, 0.06, 0.042, 0.02);
  for (const x of [-0.105, 0.105]) plate(hips, dark, x, 0.045, 0.092, 0.055, 0.085, 0.045);
  plate(hips, webbing, -0.152, 0.035, -0.02, 0.05, 0.1, 0.085);
  plate(hips, webbing, 0.035, 0.05, -0.115, 0.13, 0.085, 0.055);

  // Torso: narrow waist flaring to the shoulders.
  const torso = pivot(hips, 0, 0.12, 0);
  part(torso, lathe([[0.14, -0.04], [0.128, 0.08], [0.142, 0.22], [0.165, 0.36], [0.162, 0.45], [0.105, 0.51], [0.045, 0.535]]), shirt, 0, 0, 0, 1, 1, 0.71);
  part(torso, lathe([[0.138, 0.2], [0.178, 0.34], [0.188, 0.45], [0.13, 0.52], [0.068, 0.55]], 0.4, Math.PI * 2 - 0.8), jacket, 0, 0, 0, 1, 1, 0.68);
  part(torso, lathe([[0.072, 0.52], [0.088, 0.595]], 0.7, Math.PI * 2 - 1.4), jacket, 0, 0, 0, 1, 1, 0.85);
  part(torso, tube(0.045, 0.054, 0.11), skin, 0, 0.555, 0);
  for (const x of [-0.11, 0.11]) orb(torso, jacket, x, 0.455, 0, 0.09, 0.062, 0.086);    // trapezius to shoulder
  // Plate carrier with cummerbund, straps and magazine pouches.
  plate(torso, armor, 0, 0.345, 0.112, 0.235, 0.215, 0.065);
  plate(torso, dark, 0, 0.445, 0.128, 0.15, 0.06, 0.035);
  plate(torso, armor, 0, 0.33, -0.118, 0.235, 0.25, 0.055);
  part(torso, tube(0.142, 0.13, 0.095), webbing, 0, 0.215, 0, 1, 1, 0.76);
  for (const x of [-0.098, 0.098]) plate(torso, webbing, x, 0.485, -0.002, 0.05, 0.04, 0.25);
  for (const x of [-0.074, 0, 0.074]) {
    plate(torso, dark, x, 0.222, 0.138, 0.064, 0.11, 0.042);
    slab(torso, steel, x, 0.285, 0.14, 0.044, 0.028, 0.026);                             // magazine tops
    slab(torso, webbing, x, 0.245, 0.161, 0.05, 0.016, 0.006);
  }
  slab(torso, glow, -0.062, 0.405, 0.147, 0.068, 0.02, 0.006);
  plate(torso, paint, 0.066, 0.405, 0.146, 0.052, 0.032, 0.01);
  // Radio pack with a whip antenna that sways.
  plate(torso, dark, 0, 0.31, -0.19, 0.18, 0.23, 0.095);
  plate(torso, armor, 0.04, 0.35, -0.246, 0.075, 0.1, 0.03);
  plate(torso, webbing, -0.052, 0.27, -0.244, 0.06, 0.12, 0.028);
  slab(torso, glow, 0, 0.415, -0.239, 0.13, 0.016, 0.006);
  const lock = pivot(torso, -0.066, 0.42, -0.2);
  part(lock, tube(0.012, 0.016, 0.05), dark, 0, 0.02, 0);
  part(lock, tube(0.0035, 0.006, 0.32), steel, 0, 0.2, 0);
  orb(lock, glow, 0, 0.365, 0, 0.008);

  // Head: face, helmet, visor, NVG mount and headset.
  const head = pivot(torso, 0, 0.6, 0);
  orb(head, skin, 0, 0.12, 0, 0.112, 0.138, 0.12);
  orb(head, skin, 0, 0.09, 0.117, 0.013, 0.021, 0.016);
  slab(head, lips, 0, 0.05, 0.106, 0.044, 0.012, 0.014);
  part(head, new THREE.SphereGeometry(0.152, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), armor, 0, 0.165, -0.006, 1, 1.02, 1.1).rotation.x = -0.1;
  orb(head, dark, 0, 0.135, -0.055, 0.132, 0.108, 0.098);
  plate(head, dark, 0, 0.198, 0.148, 0.19, 0.028, 0.048);                                // brim
  plate(head, steel, 0, 0.245, 0.15, 0.052, 0.058, 0.026);                               // NVG mount
  slab(head, visor, 0, 0.222, 0.166, 0.02, 0.03, 0.012);
  plate(head, visor, 0, 0.146, 0.116, 0.208, 0.064, 0.042);
  slab(head, glow, 0, 0.167, 0.14, 0.168, 0.009, 0.005);
  slab(head, paint, 0, 0.317, -0.025, 0.038, 0.016, 0.16);
  for (const x of [-1, 1]) {
    plate(head, dark, x * 0.151, 0.176, 0.005, 0.02, 0.032, 0.17);                       // side rails
    orb(head, webbing, x * 0.132, 0.11, -0.004, 0.036, 0.052, 0.048);                    // ear cups
    slab(head, glow, x * 0.17, 0.11, -0.004, 0.004, 0.03, 0.012);
    slab(head, webbing, x * 0.11, 0.055, 0.035, 0.012, 0.11, 0.016);                     // chin strap
  }
  slab(head, dark, 0.105, 0.062, 0.075, 0.012, 0.012, 0.085).rotation.y = -0.6;          // mic boom
  orb(head, webbing, 0.072, 0.056, 0.116, 0.016);
  orb(head, hair, 0, 0.07, -0.105, 0.05, 0.055, 0.045);                                  // bun

  function arm(side) {
    const shoulder = pivot(torso, side * 0.222, 0.45, 0);
    orb(shoulder, jacket, 0, -0.005, 0, 0.063);
    orb(shoulder, armor, side * 0.02, 0.022, 0, 0.082, 0.056, 0.092);
    plate(shoulder, dark, side * 0.072, -0.035, 0, 0.035, 0.085, 0.105);
    slab(shoulder, glow, side * 0.093, -0.035, 0, 0.004, 0.016, 0.07);
    part(shoulder, tube(0.056, 0.042, 0.27), jacket, 0, -0.135, 0);
    part(shoulder, tube(0.053, 0.053, 0.022), webbing, 0, -0.14, 0);
    const elbow = pivot(shoulder, 0, -0.27, 0);
    orb(elbow, dark, 0, 0, -0.008, 0.047);
    part(elbow, tube(0.043, 0.037, 0.19), jacket, 0, -0.095, 0);
    part(elbow, tube(0.052, 0.04, 0.125), armor, 0, -0.13, 0);                           // gauntlet
    plate(elbow, paint, side * 0.047, -0.115, 0, 0.012, 0.075, 0.035);
    part(elbow, tube(0.036, 0.034, 0.035), webbing, 0, -0.21, 0);
    plate(elbow, glove, 0, -0.262, 0.002, 0.058, 0.075, 0.068);                          // hand around the grip
    plate(elbow, glove, 0, -0.262, 0.04, 0.052, 0.058, 0.03);
    plate(elbow, armor, side * 0.032, -0.25, 0.002, 0.012, 0.045, 0.055);
    return { shoulder, elbow, side };
  }
  function leg(side) {
    const hip = pivot(hips, side * 0.092, 0, 0);
    part(hip, tube(0.086, 0.058, 0.43), pants, 0, -0.215, 0);
    plate(hip, pants, side * 0.062, -0.2, 0, 0.045, 0.13, 0.095);                        // cargo pocket
    if (side < 0) {                                                                      // drop holster
      part(hip, tube(0.081, 0.078, 0.028), webbing, 0, -0.15, 0);
      part(hip, tube(0.074, 0.07, 0.028), webbing, 0, -0.27, 0);
      plate(hip, dark, -0.093, -0.19, 0.005, 0.042, 0.15, 0.08);
      slab(hip, steel, -0.096, -0.1, -0.012, 0.028, 0.05, 0.04);
    }
    const knee = pivot(hip, 0, -0.43, 0);
    orb(knee, pants, 0, 0, 0, 0.059);
    plate(knee, armor, 0, 0.002, 0.058, 0.102, 0.11, 0.052);                             // knee cap
    plate(knee, paint, 0, 0.012, 0.086, 0.052, 0.02, 0.01);
    part(knee, tube(0.06, 0.046, 0.25), pants, 0, -0.125, 0);
    plate(knee, dark, 0, -0.17, 0.047, 0.082, 0.2, 0.036);                               // shin guard
    slab(knee, glow, 0, -0.12, 0.067, 0.036, 0.008, 0.004);
    part(knee, tube(0.066, 0.06, 0.2), glove, 0, -0.34, 0);
    part(knee, tube(0.072, 0.072, 0.022), webbing, 0, -0.265, 0);
    plate(knee, glove, 0, -0.438, 0.04, 0.125, 0.085, 0.215);
    plate(knee, armor, 0, -0.45, 0.13, 0.118, 0.055, 0.07);                              // toe cap
    slab(knee, dark, 0, -0.482, 0.046, 0.136, 0.018, 0.246);                             // sole
    for (let i = 0; i < 5; i++) slab(knee, visor, 0, -0.494, -0.05 + i * 0.048, 0.14, 0.012, 0.026);
    return { hip, knee, side };
  }

  const arms = [arm(-1), arm(1)], legs = [leg(-1), leg(1)];
  mergeParts(group, surfaces);

  // Contact shadow that grounds the figure.
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: shade(), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.015;
  group.add(contact);

  return {
    group, hips, torso, head, lock, arms, legs, contact,
    cloth: [surfaces.fabric, surfaces.armor],   // for hit flashes
  };
}

// A 1×1×1 box with bevelled edges.
function chamfered() {
  const s = 0.38, c = 0.12, shape = new THREE.Shape();
  [[-s, -s + c], [-s + c, -s], [s - c, -s], [s, -s + c], [s, s - c], [s - c, s], [-s + c, s], [-s, s - c]]
    .forEach(([x, y], i) => shape[i ? 'lineTo' : 'moveTo'](x, y));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.76, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 1 });
  geometry.translate(0, 0, -0.38);
  return geometry;
}

function shade() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'), fade = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  fade.addColorStop(0, 'rgba(0,0,0,0.72)');
  fade.addColorStop(0.45, 'rgba(0,0,0,0.45)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// Bakes each joint's parts into one vertex-coloured mesh per surface, to save draw calls.
function mergeParts(joint, surfaces) {
  const batches = {};
  for (const child of [...joint.children]) {
    if (!child.isMesh) { mergeParts(child, surfaces); continue; }
    child.updateMatrix();
    const source = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    source.applyMatrix4(child.matrix);
    const { color, surface } = child.material;
    const batch = (batches[surface] ??= { position: [], normal: [], color: [] });
    const p = source.attributes.position.array, n = source.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { batch.position.push(p[i]); batch.normal.push(n[i]); }
    for (let i = 0; i < p.length; i += 3) batch.color.push(color.r, color.g, color.b);
    joint.remove(child);
  }
  for (const [surface, batch] of Object.entries(batches)) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(batch)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
    const mesh = new THREE.Mesh(geometry, surfaces[surface]);
    mesh.castShadow = true;
    joint.add(mesh);
  }
}
