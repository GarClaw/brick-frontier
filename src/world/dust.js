// BRICK FRONTIER — dust motes: drifting sand particles that catch the golden-hour
// light. A single THREE.Points cloud that follows the player and wraps in a local
// box, so motes are always around you wherever you wander. Cheap: 1 draw call.
import * as THREE from '../lib/three.module.js';

const COUNT = 260;
const BOX = 30;      // half-width of the local mote volume (x/z)
const Y_MIN = -1.4, Y_MAX = 3.2;

export function initDust(ctx) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(COUNT * 3);
  const phase = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() * 2 - 1) * BOX;
    pos[i * 3 + 1] = Y_MIN + Math.random() * (Y_MAX - Y_MIN);
    pos[i * 3 + 2] = (Math.random() * 2 - 1) * BOX;
    phase[i] = Math.random() * 6.28;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffd9a0, size: 0.055, transparent: true, opacity: 0.5,
    depthWrite: false, sizeAttenuation: true,
  });
  const cloud = new THREE.Points(geo, mat);
  cloud.frustumCulled = false;
  ctx.scene.add(cloud);

  const WIND_X = 0.55, WIND_Z = 0.18; // slow desert drift, world units/sec
  let t = 0;
  ctx.onFrame((dt) => {
    t += dt;
    const p = ctx.player.pos;
    cloud.position.set(p.x, 0, p.z);
    const arr = geo.attributes.position.array;
    for (let i = 0; i < COUNT; i++) {
      let x = arr[i * 3] + WIND_X * dt;
      let z = arr[i * 3 + 2] + WIND_Z * dt;
      let y = arr[i * 3 + 1] + Math.sin(t * 0.9 + phase[i]) * dt * 0.12;
      if (x > BOX) x -= BOX * 2; else if (x < -BOX) x += BOX * 2;
      if (z > BOX) z -= BOX * 2; else if (z < -BOX) z += BOX * 2;
      if (y > Y_MAX) y = Y_MIN; else if (y < Y_MIN) y = Y_MAX;
      arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
    }
    geo.attributes.position.needsUpdate = true;
  });
}
