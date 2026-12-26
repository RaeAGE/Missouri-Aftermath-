// Ultra's finishing passes: soft shade where surfaces meet, and a glow around bright light. Only loaded in that mode.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function createPost(renderer, scene, camera) {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const shade = new GTAOPass(scene, camera, 1, 1);
  shade.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1, scale: 1.1, samples: 12 });
  shade.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  shade.blendIntensity = 0.85;
  // Glass, smoke, light beams and paint must not count as solid.
  shade.overrideVisibility = function overrideVisibility() {
    const cache = this._visibilityCache;
    scene.traverse((o) => { cache.set(o, o.visible); if (o.isMesh && (o.material.transparent || o.material.isShaderMaterial)) o.visible = false; });
  };
  const glow = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.4, 2.1);
  for (const pass of [new RenderPass(scene, camera), shade, glow, new OutputPass()]) composer.addPass(pass);
  return {
    render: () => composer.render(),
    setSize(w, h) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); },
    dispose() { composer.dispose(); shade.dispose(); glow.dispose(); },
  };
}
