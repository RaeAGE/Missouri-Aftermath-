// Columns of smoke standing over the town outside the walls. One draw call of soft puffs that always face the camera.
import * as THREE from 'three';

// Where each fire burns: x, z, width at the ground, height, darkness.
const FIRES = [[-78, -30, 7, 62, 0.9], [66, -58, 6, 54, 0.8], [20, 104, 7, 60, 0.85], [-58, 92, 5, 44, 0.7], [80, 30, 5, 48, 0.75]];
const PUFFS = 13;

export function createSmoke(scene) {
  const count = FIRES.length * PUFFS, quad = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.attributes.position = quad.attributes.position;
  geometry.attributes.uv = quad.attributes.uv;
  const base = new Float32Array(count * 4), shape = new Float32Array(count * 3);
  let n = 0;
  for (const [x, z, wide, high, dark] of FIRES) for (let i = 0; i < PUFFS; i++, n++) {
    base.set([x, z, i / PUFFS, (n * 0.618) % 1], n * 4);
    shape.set([wide, high, dark], n * 3);
  }
  geometry.setAttribute('base', new THREE.InstancedBufferAttribute(base, 4));
  geometry.setAttribute('shape', new THREE.InstancedBufferAttribute(shape, 3));
  geometry.instanceCount = count;
  const time = { value: 0 };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 base; attribute vec3 shape; uniform float time; varying vec2 vUv; varying vec4 vLook;
      void main() {
        float t = fract(base.z + time * 0.012), rise = pow(t, 0.8), size = shape.x * (1.0 + 3.4 * t);
        vec3 at = vec3(base.x + rise * rise * shape.y * 0.75 + sin(base.w * 6.28 + t * 5.0) * size * 0.16, rise * shape.y, base.y + rise * rise * shape.y * 0.3);
        vec4 seen = viewMatrix * vec4(at, 1.0);
        float a = base.w * 6.28 + time * 0.05, c = cos(a), s = sin(a);
        seen.xy += mat2(c, s, -s, c) * position.xy * size * 2.0;
        gl_Position = projectionMatrix * seen;
        vUv = uv; vLook = vec4(base.w, t, shape.z, 0.0);
      }`,
    fragmentShader: `varying vec2 vUv; varying vec4 vLook;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 p = vUv - 0.5; float r = length(p) * 2.0;
        if (r > 1.0) discard;
        float puff = cloud(vUv * 4.0 + vLook.x * 40.0) * 0.6 + cloud(vUv * 9.0 + vLook.x * 90.0) * 0.4;
        float a = smoothstep(1.0, 0.15, r + (0.5 - puff) * 0.9) * smoothstep(0.0, 0.08, vLook.y) * (1.0 - smoothstep(0.45, 1.0, vLook.y)) * vLook.z;
        gl_FragColor = vec4(mix(vec3(0.05, 0.045, 0.042), vec3(0.36, 0.34, 0.32), clamp(vLook.y * 0.9 + (puff - 0.5) * 0.35 + p.y * 0.2, 0.0, 1.0)), a * 0.8);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.onBeforeRender = () => { time.value = performance.now() / 1000 % 5000; };
  scene.add(mesh);
}
