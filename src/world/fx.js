// BRICK FRONTIER — lightweight pooled particle FX: sparkling stud pickups and
// little sand puffs while sprinting. Two Points draw calls; no allocation in play.
import * as THREE from '../lib/three.module.js';

function pool(scene, count, color, size) {
  const pos = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    color, size, transparent: true, opacity: 0.9, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  points.frustumCulled = false; scene.add(points);
  const life = new Float32Array(count), vel = Array.from({ length: count }, () => new THREE.Vector3());
  let cursor = 0;
  return {
    burst(at, n, spread, rise) {
      for (let k = 0; k < n; k++) {
        const i = cursor++ % count, p = i * 3;
        pos[p] = at.x; pos[p + 1] = at.y; pos[p + 2] = at.z;
        vel[i].set((Math.random() - .5) * spread, Math.random() * rise, (Math.random() - .5) * spread);
        life[i] = 0.55 + Math.random() * 0.35;
      }
      geo.attributes.position.needsUpdate = true;
    },
    update(dt) {
      let changed = false;
      for (let i = 0; i < count; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt; const p = i * 3, v = vel[i];
        pos[p] += v.x * dt; pos[p + 1] += v.y * dt; pos[p + 2] += v.z * dt;
        v.y -= 4.5 * dt;
        if (life[i] <= 0) pos[p + 1] = -9999;
        changed = true;
      }
      if (changed) geo.attributes.position.needsUpdate = true;
    },
  };
}

export function initFx(ctx) {
  const sparkle = pool(ctx.scene, 100, 0xffe470, 0.12);
  const sand = pool(ctx.scene, 90, 0xd9ad76, 0.16);
  ctx.fx = {
    sparkle(at) { sparkle.burst(at, 9, 2.7, 2.8); },
    sprintDust(at) { sand.burst(at, 4, 1.1, 0.9); },
  };
  ctx.onFrame((dt) => { sparkle.update(dt); sand.update(dt); });
}
