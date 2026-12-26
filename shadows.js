// The sun's shadow map. Everything that stands still is drawn into its own map, and only again when the
// player has moved a couple of metres; each frame copies that and adds the soldiers and guns on top.
import * as THREE from 'three';
import { FOCUS, REACH } from './materials.js';
import { onQuality, quality } from './quality.js';

export const movers = [];   // moving meshes that cast shadows
const STEP = 2, BACK = 60;

// `toSun` points at the sun; `still` lists the meshes that never move.
export function createShadows(renderer, sun, toSun, still) {
  const depth = () => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide });
  // Bare lists of meshes that live elsewhere in the scene.
  const list = (children) => Object.assign(new THREE.Scene(), { children, matrixWorldAutoUpdate: false, overrideMaterial: depth() });
  const props = list(still.filter((o) => o.isInstancedMesh)), walls = list(still.filter((o) => !o.isInstancedMesh)), bodies = list([]), guns = list([]);
  const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { from: { value: null } }, depthFunc: THREE.AlwaysDepth, toneMapped: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: '#include <packing>\nuniform sampler2D from; varying vec2 at; void main() { gl_FragColor = texture2D(from, at); gl_FragDepth = unpackRGBAToDepth(gl_FragColor); }',
  }));
  copy.frustumCulled = false;
  const paste = new THREE.Scene();
  paste.add(copy);
  const across = new THREE.Vector3(0, 1, 0).cross(toSun).normalize(), up = new THREE.Vector3().crossVectors(toSun, across), middle = new THREE.Vector3();
  const lens = sun.shadow.camera, flat = new THREE.Camera();
  lens.layers.enableAll();
  renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0xffffff, 1);

  let base = null, stale = true, dirty = true;
  function setup() {
    const { size, reach, fade } = quality.shadow, options = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    base?.dispose();
    sun.shadow.map?.dispose();
    base = new THREE.WebGLRenderTarget(size, size, options);
    sun.shadow.map = new THREE.WebGLRenderTarget(size, size, options);
    sun.shadow.mapSize.set(size, size);
    Object.assign(lens, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 110 });
    lens.updateProjectionMatrix();
    copy.material.uniforms.from.value = base.texture;
    REACH.value.set(fade[0], fade[1]);
    stale = true;
  }
  setup();
  onQuality(setup);

  // True when the mesh and everything it hangs from is showing.
  function showing(mesh) {
    for (let o = mesh; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  function render(focus) {
    FOCUS.value.copy(focus);
    const a = Math.round(focus.dot(across) / STEP) * STEP, b = Math.round(focus.dot(up) / STEP) * STEP, c = Math.round(focus.dot(toSun) / STEP) * STEP;
    middle.copy(toSun).multiplyScalar(c).addScaledVector(across, a).addScaledVector(up, b);
    if (stale || !middle.equals(sun.target.position)) {
      sun.target.position.copy(middle);
      sun.position.copy(middle).addScaledVector(toSun, BACK);
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      renderer.setRenderTarget(base);
      renderer.render(props, lens);
      renderer.autoClear = false;
      renderer.render(walls, lens);
      renderer.autoClear = true;
      stale = false;
      dirty = true;
    }
    bodies.children.length = guns.children.length = 0;
    const { reach } = quality.shadow;
    for (let i = 0; i < movers.length; i++) {
      const mesh = movers[i], at = mesh.matrixWorld.elements;
      if (Math.abs(at[12] - focus.x) < reach && Math.abs(at[14] - focus.z) < reach && showing(mesh)) (mesh.isSkinnedMesh ? bodies : guns).children.push(mesh);
    }
    const moving = bodies.children.length + guns.children.length > 0;
    if (moving || dirty) {
      renderer.setRenderTarget(sun.shadow.map);
      renderer.render(paste, flat);
      renderer.autoClear = false;
      if (bodies.children.length) renderer.render(bodies, lens);
      if (guns.children.length) renderer.render(guns, lens);
      renderer.autoClear = true;
      dirty = moving;
    }
    renderer.setRenderTarget(null);
  }
  return { render };
}
