// WORM CHASE — the Sand Wurm. A segmented dune-swimmer that bursts from the
// sand when you linger in open dunes and chases you down. Escape by sprinting
// or outrunning it on the speeder. It never kills — it shakes you up, steals a
// few studs, and dives away. Pure adrenaline, no combat.
import * as THREE from '../lib/three.module.js';

export function initWurm(ctx) {
  const { scene, player, audio, hud } = ctx;
  const rand = ctx.srand ? ctx.srand(4242) : Math.random;

  // ---- visuals: head + 7 body segments riding humps of sand ----
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.85 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0x6b3f1d, roughness: 0.9 });
  const headGeo = new THREE.ConeGeometry(0.9, 2.2, 10);
  if (!headGeo.boundingSphere) headGeo.computeBoundingSphere();
  const segGeo = new THREE.ConeGeometry(0.75, 1.6, 9);
  if (!segGeo.boundingSphere) segGeo.computeBoundingSphere();
  const finGeo = new THREE.BoxGeometry(1.5, 0.18, 0.55);
  if (!finGeo.boundingSphere) finGeo.computeBoundingSphere();

  const head = new THREE.Mesh(headGeo, mat); head.castShadow = true;
  const fins = [];
  const SEGS = 7;
  for (let i = 0; i < SEGS; i++) {
    const seg = new THREE.Mesh(segGeo, mat);
    const fin = new THREE.Mesh(finGeo, finMat);
    seg.castShadow = true;
    scene.add(seg); scene.add(fin);
    fins.push({ seg, fin });
  }
  scene.add(head);

  const wurm = new THREE.Group(); scene.add(wurm); // logical anchor (not rendered)
  const state = {
    mode: 'idle',        // idle | rising | chasing | diving
    x: 60, z: -60,       // offscreen parking spot
    dirX: 1, dirZ: 0,
    speed: 0,
    timer: 12 + rand() * 10,   // seconds until first attack
    riseT: 0,
    cool: 0,
    stolen: 0,
  };
  window.BRICK_WURM = state; // test hook

  const groundH = (x, z) => {
    // same terrain formula as world.js base disc (approximate is fine)
    const r = Math.hypot(x, z);
    const amp = Math.min(1, Math.max(0, (r - 26) / 20));
    return amp * (Math.sin(x * 0.11) * Math.cos(z * 0.13) * 0.9 + Math.sin(x * 0.31 + z * 0.17) * 0.4) - 0.06;
  };

  function placeSegments(headY, t) {
    head.position.set(state.x, headY, state.z);
    head.rotation.set(Math.atan2(0, 1), Math.atan2(-state.dirZ, state.dirX) + Math.PI / 2, 0);
    for (let i = 0; i < SEGS; i++) {
      const back = (i + 1) * 1.7;
      const sx = state.x - state.dirX * back;
      const sz = state.z - state.dirZ * back;
      const bob = Math.sin(t * 9 - i * 1.1) * 0.35;
      const sy = groundH(sx, sz) + 0.25 + Math.max(0, bob);
      const f = fins[i];
      f.seg.position.set(sx, sy - 0.45, sz);
      f.seg.rotation.y = Math.atan2(-state.dirZ, state.dirX) + Math.PI / 2;
      f.seg.rotation.x = -0.5 - bob * 0.4;
      f.fin.position.set(sx, sy - 0.15, sz);
      f.fin.rotation.z = Math.PI / 2;
      f.fin.rotation.y = Math.atan2(-state.dirZ, state.dirX);
      f.seg.visible = f.fin.visible = true;
    }
  }

  function hideAll() {
    head.visible = false;
    for (const f of fins) { f.seg.visible = false; f.fin.visible = false; }
  }
  hideAll();

  function startAttack() {
    // spawn ~14m from the player, aimed to pass near them
    const px = player.pos.x, pz = player.pos.z;
    const ang = rand() * Math.PI * 2;
    state.x = px + Math.cos(ang) * 16;
    state.z = pz + Math.sin(ang) * 16;
    state.dirX = px - state.x; state.dirZ = pz - state.z;
    const L = Math.hypot(state.dirX, state.dirZ) || 1;
    state.dirX /= L; state.dirZ /= L;
    state.mode = 'rising';
    state.riseT = 0;
    state.stolen = 0;
    audio.blip && audio.blip(70, 40, 0.9, 'sawtooth', 0.22);
    hud.msg('🪱 The sand rumbles…', 2200);
  }

  function endAttack(msg) {
    state.mode = 'diving';
    state.riseT = 0;
    if (msg) hud.msg(msg, 2600);
  }

  let elapsed = 0;
  ctx.onFrame((dt, t) => {
    elapsed += dt;
    const px = player.pos.x, pz = player.pos.z;

    if (state.mode === 'idle') {
      hideAll();
      // only hunt out in the open dunes (away from plaza), not at spawn
      const distFromCenter = Math.hypot(px, pz);
      if (distFromCenter > 34) {
        state.timer -= dt;
        if (state.timer <= 0) { startAttack(); state.timer = 20 + rand() * 14; }
      }
      return;
    }

    const distToPlayer = Math.hypot(px - state.x, pz - state.z);

    if (state.mode === 'rising') {
      state.riseT += dt;
      const k = Math.min(1, state.riseT / 1.1);
      const headY = groundH(state.x, state.z) + 0.4 + k * 2.2;
      head.visible = true;
      placeSegments(headY, elapsed);
      if (k >= 1) { state.mode = 'chasing'; state.speed = 7.2; }
      return;
    }

    if (state.mode === 'chasing') {
      // steer toward player
      let ax = px - state.x, az = pz - state.z;
      const L = Math.hypot(ax, az) || 1;
      ax /= L; az /= L;
      state.dirX += (ax - state.dirX) * dt * 2.2;
      state.dirZ += (az - state.dirZ) * dt * 2.2;
      const dl = Math.hypot(state.dirX, state.dirZ) || 1;
      state.dirX /= dl; state.dirZ /= dl;

      // speeder outruns it; on foot sprint barely keeps ahead
      const targetSpeed = player.riding ? 13.5 : 8.6;
      state.speed += (targetSpeed - state.speed) * dt * 1.4;
      state.x += state.dirX * state.speed * dt;
      state.z += state.dirZ * state.speed * dt;

      const headY = groundH(state.x, state.z) + 0.5 + Math.abs(Math.sin(elapsed * 7)) * 1.4;
      placeSegments(headY, elapsed);

      // close call: rumble + shake when lunging past
      if (distToPlayer < 3.2 && state.cool <= 0) {
        state.cool = 1.4;
        ctx.shake(0.55, 0.4);
        audio.blip && audio.blip(90, 45, 0.35, 'sawtooth', 0.25);
        // steal a few studs on contact
        const take = Math.min(10, Math.floor((ctx.studs.value || 0) * 0.08));
        if (take > 0) {
          state.stolen += take;
          ctx.studs.addRaw(-take);
        }
        hud.msg('🪱 The wurm grazed you! −' + take + ' studs', 2400);
      }
      state.cool -= dt;

      // give up after 22s or when the player reaches safety near buildings
      const safe = Math.hypot(px, pz) < 26;
      if (elapsed % 1 < dt) { /* periodic checks below */ }
      state.riseT += dt;
      if (safe) endAttack('🪱 The wurm burrows away — you reached the outpost.');
      else if (state.riseT > 22) endAttack('🪱 The wurm gave up… this time.');
      return;
    }

    if (state.mode === 'diving') {
      state.riseT += dt;
      const sink = Math.max(0, 1 - state.riseT / 1.2);
      const headY = groundH(state.x, state.z) + 0.4 + sink * 2.0;
      state.x += state.dirX * 9 * dt;
      state.z += state.dirZ * 9 * dt;
      placeSegments(headY, elapsed);
      if (sink <= 0) hideAll();
      if (state.riseT > 1.4) { state.mode = 'idle'; hideAll(); }
    }
  });

  console.log('[wurm] ready — hunts open dunes beyond r=34');
}
