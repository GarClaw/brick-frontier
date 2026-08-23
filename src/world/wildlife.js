// BRICK FRONTIER — distant dune kites: tiny circling silhouettes for a living sky.
// One LineSegments draw call; deliberately distant and subtle.
import * as THREE from '../lib/three.module.js';

export function initWildlife(ctx) {
  const birds = [
    { x: -18, z: -27, r: 8, y: 14, speed: 0.32, phase: 0.1 },
    { x: -18, z: -27, r: 11, y: 17, speed: 0.25, phase: 2.2 },
    { x: 24, z: -18, r: 9, y: 12, speed: 0.37, phase: 4.3 },
    { x: 24, z: -18, r: 13, y: 16, speed: 0.22, phase: 1.5 },
  ];
  // Two 3D line segments per bird: a small flapping V silhouette.
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(birds.length * 12), 3));
  const flock = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x3a2832, transparent: true, opacity: 0.58 }));
  flock.frustumCulled = false;
  ctx.scene.add(flock);
  ctx.onFrame((dt, t) => {
    const a = geo.attributes.position.array;
    birds.forEach((b, i) => {
      const q = t * b.speed + b.phase;
      const x = b.x + Math.cos(q) * b.r, z = b.z + Math.sin(q) * b.r;
      const y = b.y + Math.sin(q * 1.7) * 1.1;
      const wing = 0.35 + Math.sin(t * 6 + i) * 0.17;
      const p = i * 12;
      a[p] = x - wing; a[p + 1] = y + wing * 0.45; a[p + 2] = z;
      a[p + 3] = x; a[p + 4] = y; a[p + 5] = z;
      a[p + 6] = x; a[p + 7] = y; a[p + 8] = z;
      a[p + 9] = x + wing; a[p + 10] = y + wing * 0.45; a[p + 11] = z;
    });
    geo.attributes.position.needsUpdate = true;
  });
}
