// BRICK FRONTIER — quests: Jarrow's lost hydro-wrench.
// State machine: offer → fetch (wrench appears at the wreck) → deliver → done.
// Dialog branching lives in characters.js; this module owns state + the prop.
import * as THREE from '../lib/three.module.js';

export function initQuests(ctx) {
  const S = { stage: 'offer', hasWrench: false, boots: false };
  ctx.quest = S; // dialog + tests read this

  // the lost hydro-wrench, half-buried by the wreck's spilled cargo
  const wrench = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.55, 10),
    new THREE.MeshStandardMaterial({ color: 0xb9c0c9, roughness: 0.25, metalness: 0.75 }));
  shaft.rotation.z = Math.PI / 2;
  const jaw = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.04, 8, 14, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xd7dde4, roughness: 0.2, metalness: 0.8 }));
  jaw.position.x = 0.27; jaw.rotation.y = Math.PI / 2;
  wrench.add(shaft, jaw);
  wrench.position.set(-11.4, 1.05, -12.2); // clear of the wreck's collider box, on open sand
  wrench.visible = false;
  ctx.scene.add(wrench);

  ctx.interactables.push({
    pos: wrench.position.clone(), radius: 2.2, label: 'Take hydro-wrench',
    onUse() {
      if (S.stage !== 'fetch' || S.hasWrench) return;
      S.hasWrench = true; S.stage = 'deliver';
      wrench.visible = false;
      ctx.audio.pluck && ctx.audio.pluck(1400);
      ctx.hud.msg('Hydro-wrench acquired — caked in sand but intact.', 3600);
      ctx.hud.objective('Return the hydro-wrench to Old Jarrow');
    },
  });

  ctx.onFrame((dt, t) => {
    if (!wrench.visible) return;
    wrench.rotation.y += dt * 1.6;
    wrench.position.y = 1.05 + Math.sin(t * 2.1) * 0.07;
  });

  // --- Tetch's buried cache: appears only while his quest is in 'fetch' ---
  const cache = new THREE.Group();
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.6 }));
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.47),
    new THREE.MeshStandardMaterial({ color: 0x3d2f20, roughness: 0.5 }));
  lid.position.y = 0.24;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09),
    new THREE.MeshStandardMaterial({ color: 0x59c8ff, emissive: 0x2a7fa8, emissiveIntensity: 2.2, roughness: 0.2 }));
  gem.position.y = 0.36;
  cache.add(crate, lid, gem);
  cache.position.set(-20, 1.15, -18); // west dunes, past the wreck — open sand
  cache.visible = false;
  ctx.scene.add(cache);

  ctx.interactables.push({
    pos: cache.position.clone(), radius: 2.2, label: 'Dig up cache',
    onUse() {
      if (S.tetchCache !== 'fetch') return;
      S.tetchCache = 'deliver';
      cache.visible = false;
      ctx.audio.pluck && ctx.audio.pluck(1500);
      ctx.hud.msg('Cache dug up — old tech and a fair share of studs.', 3600);
      ctx.hud.objective('Bring the cache to Tetch by the wreck');
    },
  });
  // keep Tetch's stage mirrored into the shared quest state (characters.js writes there)
  ctx._cacheProp = { get visible() { return cache.visible; }, sync() { cache.visible = S.tetchCache === 'fetch'; } };
  ctx.onFrame((dt, t) => {
    if (!cache.visible) return;
    gem.rotation.y += dt * 2.2;
    cache.rotation.y += dt * 0.4;
    cache.position.y = 1.15 + Math.sin(t * 1.8) * 0.06;
  });

  return S;
}
