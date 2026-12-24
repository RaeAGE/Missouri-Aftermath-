// Procedural low-poly agent model, shared by the player and the enemy bots.
import * as THREE from 'three';

export const HIP_Y = 0.93;

export function createAgent(colors = {}) {
  // Matte, flat-shaded paint: low segment counts give crisp angular planes.
  const mat = (color, roughness = 0.85, extra) => new THREE.MeshStandardMaterial({ color, roughness, flatShading: true, ...extra });
  const skin = mat(0xd99a75, 0.75), hair = mat(0x1d2233, 0.6), streak = mat(colors.streak ?? 0x2fd4c4, 0.6);
  const jacket = mat(colors.jacket ?? 0x2c3a4f, 0.8, { side: THREE.DoubleSide }), accent = mat(colors.accent ?? 0xff4d5a, 0.7), shirt = mat(0x14171f);
  const pants = mat(colors.pants ?? 0x4a5158, 0.92), armor = mat(0x232830, 0.7), boot = mat(0x171a20, 0.65);
  const trim = mat(0xe8e4da, 0.8), lips = mat(0xa8555c, 0.7);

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
  slab(torso, armor, 0, 0.25, 0.1, 0.17, 0.09, 0.045);                 // chest rig
  slab(torso, accent, -0.095, 0.39, 0.128, 0.055, 0.028, 0.012);       // team patch
  slab(torso, armor, 0, 0.34, -0.14, 0.19, 0.2, 0.06);                 // back plate
  slab(torso, accent, 0, 0.4, -0.174, 0.12, 0.025, 0.012);

  const head = pivot(torso, 0, 0.6, 0);
  orb(head, skin, 0, 0.125, 0, 0.126, 0.148, 0.13);
  for (const x of [-0.045, 0.045]) {
    slab(head, boot, x, 0.133, 0.122, 0.032, 0.017, 0.012);
    slab(head, hair, x, 0.168, 0.123, 0.048, 0.012, 0.014).rotation.z = Math.sign(x) * 0.14;
  }
  orb(head, skin, 0, 0.095, 0.127, 0.014, 0.022, 0.018);
  slab(head, lips, 0, 0.052, 0.114, 0.046, 0.013, 0.014);
  // Asymmetric bob: angular cap, swept fringe, longer left side with a teal streak.
  part(head, new THREE.SphereGeometry(0.152, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.145, -0.008).rotation.x = -0.4;
  orb(head, hair, 0, 0.13, -0.048, 0.146, 0.135, 0.11);
  slab(head, hair, 0.035, 0.228, 0.105, 0.17, 0.045, 0.05).rotation.z = -0.3;
  slab(head, hair, 0.128, 0.13, -0.01, 0.035, 0.12, 0.13);
  slab(head, armor, 0.149, 0.115, 0.025, 0.018, 0.05, 0.04);           // earpiece
  const lock = pivot(head, -0.128, 0.19, 0);
  slab(lock, hair, 0, -0.095, 0, 0.042, 0.21, 0.13);
  slab(lock, streak, -0.024, -0.11, 0.035, 0.01, 0.17, 0.028);

  function arm(side) {
    const shoulder = pivot(torso, side * 0.222, 0.45, 0);
    orb(shoulder, jacket, 0, 0, 0, 0.074);
    slab(shoulder, accent, side * 0.062, -0.07, 0, 0.018, 0.045, 0.085);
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
    slab(knee, armor, 0, -0.005, 0.058, 0.095, 0.11, 0.035);           // knee pad
    part(knee, tube(0.065, 0.053, 0.25), pants, 0, -0.125, 0);
    part(knee, tube(0.082, 0.072, 0.22), boot, 0, -0.34, 0);
    part(knee, tube(0.087, 0.087, 0.03), accent, 0, -0.245, 0);
    slab(knee, boot, 0, -0.435, 0.045, 0.14, 0.08, 0.24);
    slab(knee, trim, 0, -0.481, 0.05, 0.15, 0.034, 0.26);
    return { hip, knee, side };
  }

  return {
    group, hips, torso, head, lock, arms: [arm(-1), arm(1)], legs: [leg(-1), leg(1)],
    cloth: [jacket, pants, armor],   // for hit flashes
  };
}
