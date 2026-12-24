// Procedural low-poly agent model, shared by the player and the enemy bots.
import * as THREE from 'three';

export const HIP_Y = 0.93;

export function createAgent(colors = {}) {
  // Paints are only recipes: each joint's parts are later merged by surface.
  const team = colors.trim ?? 0x28d8ff;
  const mat = (color, surface = 'fabric') => ({ color: new THREE.Color(color), surface });
  const skin = mat(0xd99a75), hair = mat(0x1d2233), streak = mat(team, 'glow');
  const jacket = mat(colors.jacket ?? 0x243650), shirt = mat(0x14171f), pants = mat(colors.pants ?? 0x39424c);
  const accent = mat(team, 'glow'), armor = mat(0x2b323c, 'armor'), boot = mat(0x171a20, 'armor');
  const paint = mat(team, 'armor'), visor = mat(0x0b0f16, 'armor'), lips = mat(0xa8555c);
  const flat = { vertexColors: true, flatShading: true };
  const surfaces = {
    fabric: new THREE.MeshStandardMaterial({ ...flat, roughness: 0.95, side: THREE.DoubleSide }),
    armor: new THREE.MeshStandardMaterial({ ...flat, roughness: 0.34, metalness: 0.4 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };

  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const tube = (top, bottom, length) => new THREE.CylinderGeometry(top, bottom, length, 7);
  const lathe = (profile, start = 0, length = Math.PI * 2) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 10, start, length);

  function part(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const orb = (parent, material, x, y, z, rx, ry = rx, rz = rx) => part(parent, ball, material, x, y, z, rx, ry, rz);
  const slab = (parent, material, x, y, z, w, h, d) => part(parent, box, material, x, y, z, w, h, d);
  function pivot(parent, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  const group = new THREE.Group();
  const hips = pivot(group, 0, HIP_Y, 0);
  orb(hips, pants, 0, 0, 0, 0.18, 0.13, 0.13);
  part(hips, tube(0.156, 0.174, 0.06), armor, 0, 0.09, 0, 1, 1, 0.74);
  slab(hips, accent, 0, 0.09, 0.128, 0.065, 0.045, 0.018);
  for (const x of [-0.12, 0.12]) slab(hips, boot, x, 0.065, 0.11, 0.055, 0.08, 0.045);

  const torso = pivot(hips, 0, 0.12, 0);
  part(torso, lathe([[0.152, -0.03], [0.122, 0.1], [0.14, 0.24], [0.168, 0.35], [0.16, 0.44], [0.11, 0.5], [0.04, 0.53]]), shirt, 0, 0, 0, 1, 1, 0.68);
  // Cropped jacket, open down the front (the lathe seam faces +Z), with a high collar.
  part(torso, lathe([[0.155, 0.17], [0.166, 0.24], [0.19, 0.35], [0.19, 0.46], [0.135, 0.52], [0.07, 0.55]], 0.45, Math.PI * 2 - 0.9), jacket, 0, 0, 0, 1, 1, 0.74);
  part(torso, lathe([[0.075, 0.52], [0.092, 0.6]], 0.7, Math.PI * 2 - 1.4), jacket, 0, 0, 0, 1, 1, 0.85);
  part(torso, tube(0.048, 0.056, 0.11), skin, 0, 0.555, 0);
  // Plate carrier: front and back plates, shoulder straps, magazine pouches.
  slab(torso, armor, 0, 0.33, 0.118, 0.25, 0.23, 0.07);
  slab(torso, armor, 0, 0.32, -0.14, 0.25, 0.27, 0.07);
  for (const x of [-0.1, 0.1]) slab(torso, boot, x, 0.485, -0.005, 0.055, 0.035, 0.27);
  for (const x of [-0.072, 0, 0.072]) slab(torso, boot, x, 0.235, 0.165, 0.06, 0.1, 0.04);
  slab(torso, accent, -0.07, 0.405, 0.156, 0.07, 0.022, 0.008);
  slab(torso, accent, 0, 0.41, -0.179, 0.15, 0.028, 0.008);

  const head = pivot(torso, 0, 0.6, 0);
  orb(head, skin, 0, 0.125, 0, 0.126, 0.148, 0.13);
  orb(head, skin, 0, 0.095, 0.127, 0.014, 0.022, 0.018);
  slab(head, lips, 0, 0.052, 0.114, 0.046, 0.013, 0.014);
  // Contoured helmet with a brim, side rails, visor and a glowing team strip.
  part(head, new THREE.SphereGeometry(0.168, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.53), armor, 0, 0.158, -0.006, 1, 1.02, 1.08).rotation.x = -0.12;
  orb(head, armor, 0, 0.13, -0.055, 0.15, 0.12, 0.11);
  slab(head, armor, 0, 0.2, 0.158, 0.2, 0.03, 0.05);
  slab(head, visor, 0, 0.143, 0.128, 0.215, 0.066, 0.038);
  slab(head, accent, 0, 0.162, 0.149, 0.17, 0.012, 0.006);
  slab(head, paint, 0, 0.318, -0.02, 0.045, 0.022, 0.17);
  for (const x of [-0.165, 0.165]) {
    slab(head, boot, x, 0.135, 0, 0.035, 0.085, 0.09);
    slab(head, accent, x * 1.12, 0.14, 0, 0.006, 0.016, 0.05);
  }
  slab(head, boot, 0.09, 0.05, 0.11, 0.09, 0.016, 0.016);              // mic boom
  const lock = pivot(head, 0, 0.09, -0.13);                             // ponytail, sways
  slab(lock, hair, 0, -0.09, -0.02, 0.075, 0.2, 0.06);
  slab(lock, streak, 0, -0.17, -0.052, 0.03, 0.06, 0.008);

  function arm(side) {
    const shoulder = pivot(torso, side * 0.222, 0.45, 0);
    orb(shoulder, jacket, 0, 0, 0, 0.074);
    orb(shoulder, armor, side * 0.025, 0.028, 0, 0.098, 0.066, 0.108);      // shoulder pad
    slab(shoulder, paint, side * 0.105, 0.02, 0, 0.03, 0.035, 0.13);
    slab(shoulder, accent, side * 0.066, -0.085, 0, 0.012, 0.028, 0.085);
    part(shoulder, tube(0.064, 0.048, 0.27), jacket, 0, -0.135, 0);
    const elbow = pivot(shoulder, 0, -0.27, 0);
    orb(elbow, armor, 0, 0, 0, 0.052);
    part(elbow, tube(0.052, 0.042, 0.17), jacket, 0, -0.085, 0);
    part(elbow, tube(0.047, 0.042, 0.06), armor, 0, -0.165, 0);
    part(elbow, tube(0.032, 0.028, 0.04), skin, 0, -0.205, 0);
    orb(elbow, boot, 0, -0.248, 0.004, 0.038, 0.045, 0.044);           // fingerless glove
    orb(elbow, skin, 0, -0.29, 0.008, 0.026, 0.032, 0.03);
    return { shoulder, elbow, side };
  }
  function leg(side) {
    const hip = pivot(hips, side * 0.095, 0, 0);
    part(hip, tube(0.092, 0.064, 0.43), pants, 0, -0.215, 0);
    if (side < 0) {                                                    // thigh pouch and strap
      part(hip, tube(0.084, 0.082, 0.035), boot, 0, -0.17, 0);
      slab(hip, armor, -0.088, -0.19, 0, 0.05, 0.13, 0.095);
      slab(hip, accent, -0.116, -0.15, 0, 0.008, 0.02, 0.07);
    } else slab(hip, armor, 0.075, -0.25, 0, 0.022, 0.12, 0.08);
    const knee = pivot(hip, 0, -0.43, 0);
    orb(knee, pants, 0, 0, 0, 0.065);
    slab(knee, armor, 0, -0.005, 0.064, 0.115, 0.13, 0.055);            // knee pad
    slab(knee, paint, 0, 0.012, 0.094, 0.07, 0.025, 0.01);
    part(knee, tube(0.065, 0.053, 0.25), pants, 0, -0.125, 0);
    part(knee, tube(0.082, 0.072, 0.22), boot, 0, -0.34, 0);
    part(knee, tube(0.087, 0.087, 0.03), accent, 0, -0.245, 0);
    slab(knee, boot, 0, -0.435, 0.045, 0.14, 0.08, 0.24);
    slab(knee, armor, 0, -0.481, 0.05, 0.15, 0.034, 0.26);
    return { hip, knee, side };
  }

  const arms = [arm(-1), arm(1)], legs = [leg(-1), leg(1)];
  mergeParts(group, surfaces);

  // Soft contact shadow that grounds the figure.
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({ map: shade(), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.015;
  group.add(contact);

  return {
    group, hips, torso, head, lock, arms, legs, contact,
    cloth: [surfaces.fabric, surfaces.armor],   // for hit flashes
  };
}

function shade() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), fade = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  fade.addColorStop(0, 'rgba(0,0,0,0.55)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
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
