// COLLECTION UPDATE — power studs (hidden, 25) + night-only glow crystals.
import * as THREE from '../lib/three.module.js';
// Power studs persist in the world until collected; crystals only spawn/exist
// at night (currentTime < 0.2) and vanish at dawn.
const P = [
  // plaza & rooftops
  [3.2, 1.05, -4.6], [12.4, 0.55, -13.2], [-4.5, 0.5, 8.8], [7.9, 0.5, 10.4],
  [-1.2, 2.35, 3.4],                       // on the awning roof
  // vaporator farm
  [-7.4, 0.5, 1.9], [-9.8, 0.5, 4.6], [-11.5, 0.5, -0.8], [-6.2, 2.9, 3.1],
  // wreck field
  [-8.9, 0.6, -8.2], [-12.8, 1.15, -12.1], [-16.5, 0.5, -15.5], [-14.2, 2.2, -9.9],
  // dunes & edges
  [18.5, 0.6, 12.3], [-19.3, 0.6, 14.8], [22.4, 0.6, -6.5], [-24.0, 0.6, -4.2],
  [0.4, 0.6, 22.7], [-2.8, 0.6, -22.4], [14.9, 0.6, 20.1],
  // far flung
  [27.5, 0.6, 3.3], [-28.2, 0.6, 6.9], [9.6, 0.6, -26.8], [-17.7, 0.6, -23.5],
  [31.0, 0.6, -12.0],
];

// night crystal spots (visible only at night)
const C = [
  [20.8, 0.45, -9.4], [-21.5, 0.45, -12.2], [24.6, 0.45, 8.1], [-26.3, 0.45, 10.6],
  [5.5, 0.45, 26.9], [-9.9, 0.45, -27.3], [29.4, 0.45, -3.7], [12.7, 0.45, 24.2],
];

export function initCollect(ctx) {
  if (new URLSearchParams(location.search).has('no_collect')) return;

  // ---- power studs: chunky golden octahedra with a light halo feel ----
  const pGeo = new THREE.OctahedronGeometry(0.34);
  const pMat = new THREE.MeshStandardMaterial({
    color: 0xffc93a, emissive: 0xa87400, emissiveIntensity: 1.4,
    metalness: 0.65, roughness: 0.22,
  });
  let n = 0;
  for (const [x, y, z] of P) {
    const m = new THREE.Mesh(pGeo, pMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.userData.kind = 'power';
    ctx.studs.spawnCustom(m);
    n++;
  }
  ctx.studs.powerTotalSet(n);

  // ---- night crystals: cyan shards that exist only after dark ----
  const cGeo = new THREE.OctahedronGeometry(0.26);
  const cMat = new THREE.MeshStandardMaterial({
    color: 0x66e0ff, emissive: 0x1f9ecf, emissiveIntensity: 2.6, roughness: 0.15,
  });
  let cn = 0;
  const live = [];
  function makeCrystal(x, z) {
    const g = new THREE.Group();
    const shard = new THREE.Mesh(cGeo, cMat);
    shard.scale.y = 1.8; shard.position.y = 0.42; shard.castShadow = false;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 0.16, 6),
      new THREE.MeshStandardMaterial({ color: 0x2b4a56, roughness: 0.85 }));
    base.position.y = 0.08;
    g.add(shard, base);
    g.position.set(x, 0, z);
    g.userData.kind = 'crystal';
    ctx.studs.spawnCustom(g); // registers with magnet/pickup/counters
    live.push({ g, x, z });
  }
  function isNight() { return typeof ctx.getTime === 'function' ? ctx.getTime() < 0.2 : true; }
  for (const [x, , z] of C) {
    makeCrystal(x, z);
    cn++;
    live[live.length - 1].g.visible = isNight();
  }
  ctx.studs.crystalTotalSet(cn);

  // day/night visibility + gentle shimmer
  let acc = 0;
  ctx.onFrame((dt, t) => {
    const night = isNight();
    for (const c of live) {
      if (c.g.visible !== night) c.g.visible = night;
      if (!night) continue;
      c.g.children[0].rotation.y += dt * 1.2;
      c.g.children[0].position.y = 0.42 + Math.sin(t * 2 + c.x) * 0.06;
    }
    acc += dt;
    if (acc > 1) {
      acc = 0;
      if (night && ctx.studs.crystalTotal && ctx.studs.crystalGot >= ctx.studs.crystalTotal) {
        ctx.fireAchievement('crystalAll', 'Crystal Caveat — every night crystal found!');
      }
      if (!night && ctx.studs.crystalGot > 0) {
        // hint once per session when dawn eats uncollected crystals
        if (!ctx._dawnHinted) { ctx._dawnHinted = true; }
      }
    }
  });
}
