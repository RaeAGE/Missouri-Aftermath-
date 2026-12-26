// The photographed morning sky, the sun with its moving shadow map, hall lamps and sunbeams.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { HALL } from './arena.js';
import { FOCUS, loading } from './materials.js';

const SUN = new THREE.Vector3(-0.74, 0.62, 0.27).normalize();   // assets/arena/sun.webp was baked with this
const TURN = (0.6036 - 0.5) * Math.PI * 2 - Math.atan2(SUN.z, SUN.x);   // lines the photo's sun up with it
const REACH = 22, MAP = 1024;

export function createSky(scene, renderer) {
  const sun = new THREE.DirectionalLight(0xffe2b4, 4.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(MAP, MAP);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 1, far: 110 });
  scene.add(sun, sun.target);
  for (const z of [8.5, -8.5]) {
    const lamp = new THREE.PointLight(0xffd9a0, 26, 14, 2);
    lamp.position.set(20, 4.6, z);
    scene.add(lamp);
  }
  scene.fog = new THREE.FogExp2(0xc9c0ae, 0.0042);
  scene.environmentIntensity = 1.5;
  scene.backgroundIntensity = 1.15;
  scene.environmentRotation.y = scene.backgroundRotation.y = TURN;

  const ready = Promise.all([
    new RGBELoader(loading).loadAsync('./assets/arena/sky.hdr'), new THREE.TextureLoader(loading).loadAsync('./assets/arena/sky.jpg'),
  ]).then(([day, picture]) => {
    const { toHalfFloat, fromHalfFloat } = THREE.DataUtils, px = day.image.data;
    for (let i = 0; i < px.length; i++) if (i % 4 !== 3 && fromHalfFloat(px[i]) > 6) px[i] = toHalfFloat(6);   // the lamp above is the sun
    day.mapping = picture.mapping = THREE.EquirectangularReflectionMapping;
    picture.colorSpace = THREE.SRGBColorSpace;
    picture.generateMipmaps = false;
    picture.minFilter = THREE.LinearFilter;
    const maker = new THREE.PMREMGenerator(renderer);
    scene.environment = maker.fromEquirectangular(day).texture;
    maker.dispose();
    day.dispose();
    scene.background = picture;
  });

  sunbeams(scene);

  // The shadow map follows the player, in whole texels so edges do not crawl.
  const across = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(), up = new THREE.Vector3().crossVectors(SUN, across);
  const TEXEL = REACH * 2 / MAP, middle = new THREE.Vector3();
  function follow(focus) {
    const a = Math.round(focus.dot(across) / TEXEL) * TEXEL, b = Math.round(focus.dot(up) / TEXEL) * TEXEL;
    middle.copy(SUN).multiplyScalar(focus.dot(SUN)).addScaledVector(across, a).addScaledVector(up, b);
    sun.target.position.copy(middle);
    sun.position.copy(middle).addScaledVector(SUN, 60);
    FOCUS.value.copy(focus);
  }
  return { follow, ready };
}

// Light falling through the hall's skylights: slanted sheets, all in one mesh.
function sunbeams(scene) {
  const pos = [], uv = [], index = [], drop = -HALL.h / SUN.y, dx = SUN.x * drop, dz = SUN.z * drop;
  for (const x of [17.1, 22.65]) for (let z = -15; z < 15; z += 6) for (const o of [-1.1, -0.4, 0.4, 1.1]) {
    const n = pos.length / 3, a = z + 0.4, b = z + 5.6;
    pos.push(x + o, HALL.h, a, x + o, HALL.h, b, x + o + dx, 0, b + dz, x + o + dx, 0, a + dz);
    uv.push(0, 1, 1, 1, 1, 0, 0, 0);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  scene.add(new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { float a = smoothstep(0.0, 0.5, vUv.y) * smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x); gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * a * 0.05, 1.0); }',
  })));
}
