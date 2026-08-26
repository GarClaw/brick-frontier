// BRICK FRONTIER — rideable speeder bike.
// Mount with E when near, dismount with E again. ×2.25 speed, banking, hover,
// engine dust, camera bob. One 3-mesh draw call (hull + engine + seat).
import * as THREE from '../lib/three.module.js';

export function initSpeeder(ctx) {
  // --- geometry / materials ---
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x2a5e8e, roughness: 0.3, metalness: 0.4 });
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x6b8cae, roughness: 0.35 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x3fa7ff, emissive: 0x3fa7ff, emissiveIntensity: 2.5, roughness: 0.2,
  });

  const bike = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.52, 2.6, 8, 1, true),
    hullMat
  );
  hull.rotation.z = Math.PI / 2;
  const engine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.85, 10),
    engineMat
  );
  engine.rotation.z = Math.PI / 2; engine.position.set(-1.45, 0, 0);
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.15, 0.55),
    seatMat
  );
  seat.position.set(0.1, 0.55, 0);
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.88, 10), glowMat);
  glow.rotation.z = Math.PI / 2; glow.position.set(-1.5, 0, 0);
  bike.add(hull, engine, seat, glow);
  bike.scale.set(0.95, 0.95, 0.95);
  bike.visible = true; // parked and visible when not riding

  const bikeCollider = {
    min: new THREE.Vector3(-1.0, 0, -0.55),
    max: new THREE.Vector3(0.8, 0.9, 0.55),
  };

  // --- spawn on world at rest ---
  bike.position.set(4, 0.7, 11.5); // parked by the south trail, visible from player spawn
  bike.rotation.y = 0.8;
  ctx.scene.add(bike);

  // --- state ---
  const S = { riding: false, mountTimer: 0 };
  ctx.speeder = S;

  // --- interactable ---
  ctx.interactables.push({
    pos: new THREE.Vector3().copy(bike.position).setY(1),
    radius: 2.4,
    label: 'Mount speeder',
    onUse() {
      if (S.riding) return;
      S.riding = true;
      ctx.player.riding = true; // engine hands over horizontal velocity control
      S.eWasDown = true;        // this same press must not trigger instant dismount
      bike.visible = false;
      ctx.hud.msg('Speeder engaged — W/S throttle, Shift afterburner, E dismount', 2600);
      ctx.audio.pluck && ctx.audio.pluck(850);
      ctx.fireAchievement && ctx.fireAchievement('firstRide', 'First Ride!');
    },
  });

  // --- per-frame ---
  ctx.onFrame((dt) => {
    if (!S.riding) {
      // idle hover while parked
      bike.position.y = 0.7 + Math.sin(ctx.clock.elapsedTime * 1.4) * 0.05;
      bike.rotation.y = bike.rotation.y + dt * 0.02;
      return;
    }

    // --- controls ---
    const k = ctx.player.keys;
    // Accept both main-arrow and numpad-arrow codes; the engine listener aliases
    // Numpad4/6/2/8 → ArrowLeft/Right/Down/Up, but we check both here so the
    // speeder steers correctly even if the aliasing layer misses on some keyboard/OS.
    const fwd = (k.KeyW || k.ArrowUp || k['Numpad8'] ? 1 : 0) - (k.KeyS || k.ArrowDown || k['Numpad2'] ? 1 : 0);
    let strafe = (k.KeyD || k.ArrowRight || k['Numpad6'] ? 1 : 0) - (k.KeyA || k.ArrowLeft || k['Numpad4'] ? 1 : 0);
    const sprint = k.ShiftLeft || k.ShiftRight;
    const ups = ctx.player.upgrades || {};
    const base = 14.5;
    // Boost Tank: stronger multiplier + it's what lets you outrun the wurm
    const boost = sprint ? (ups.boostTank ? 2.75 : 2.25) : 1;

    // steering: mouse-look always works; in dirMode A/D AND ←/→ also steer
    const prevYaw = S.lastYaw === undefined ? ctx.player.yaw : S.lastYaw;
    let yaw = ctx.player.yaw;
    if (ctx.player.dirMode && strafe) {
      // consume the lateral key as a turn — no sideways sliding, ever.
      // Sign matches mouse-look: decreasing yaw = turning right.
      yaw -= strafe * dt * 2.2;
      ctx.player.yaw = yaw;
      strafe = 0;
    }
    const yawRate = (yaw - prevYaw) / Math.max(dt, 1e-4);
    S.lastYaw = yaw;
    const turn = THREE.MathUtils.clamp(yawRate / 3, -1, 1);

    // velocity in bike local space
    const sin = Math.sin(ctx.player.yaw), cos = Math.cos(ctx.player.yaw);
    const vx = (-sin * fwd + cos * strafe) * base * boost;
    const vz = (-cos * fwd - sin * strafe) * base * boost;
    ctx.player.vel.x = vx; ctx.player.vel.z = vz;

    // terrain-follow hover
    const anchor = ctx.player.pos;
    bike.position.lerp(anchor.clone().setY(0.68), 8 * dt);
    bike.rotation.y = THREE.MathUtils.lerp(bike.rotation.y, ctx.player.yaw + (turn * 0.35), 0.12);
    bike.rotation.z = THREE.MathUtils.lerp(bike.rotation.z, -turn * 0.18, 0.08);

    // camera bob + banking feel
    const moving = Math.abs(vx) + Math.abs(vz) > 1;
    if (moving) {
      const bob = ctx.clock.elapsedTime * 18;
      ctx.camera.position.y = ctx.player.height + 0.06 + Math.sin(bob) * 0.07;
      ctx.camera.rotation.z = bike.rotation.z * 0.6;
    } else {
      ctx.camera.rotation.z = THREE.MathUtils.lerp(ctx.camera.rotation.z, 0, 4 * dt);
    }

    // engine dust
    if (moving && ctx.fx && Math.random() < 0.55) {
      ctx.fx.sprintDust(bike.position.clone().setY(0.15));
    }

    // Neon Trail: glowing ribbon behind the bike at speed
    if (!S.trail) {
      const tGeo = new THREE.CylinderGeometry(0.09, 0.09, 1, 6);
      tGeo.computeBoundingSphere();
      S.trail = [];
      for (let i = 0; i < 10; i++) {
        const tm = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({
          color: 0x35e0ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        tm.visible = false;
        ctx.scene.add(tm);
        S.trail.push({ m: tm, x: 0, y: 0, z: 0, life: 0 });
      }
    }
    for (const p of S.trail) {
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      p.m.material.opacity = Math.min(0.55, p.life) * 0.8;
      p.m.scale.y = Math.max(0.2, p.life * 3);
    }
    if (ups.neonTrail && moving && (!S.trailAcc || S.trailAcc <= 0)) {
      S.trailAcc = 0.05;
      const p = S.trail.find(q => q.life <= 0) || S.trail[0];
      p.x = bike.position.x; p.y = 0.25; p.z = bike.position.z;
      p.life = 0.7; p.dirX = -Math.sin(ctx.player.yaw); p.dirZ = -Math.cos(ctx.player.yaw);
      const m = p.m;
      m.visible = true;
      m.position.set(p.x + p.dirX * 0.5, p.y, p.z + p.dirZ * 0.5);
      m.rotation.x = Math.PI / 2;
      m.rotation.z = Math.atan2(p.dirX, p.dirZ);
    }
    S.trailAcc = (S.trailAcc || 0) - dt;

    // dismount — edge-triggered E
    if (k.KeyE && !S.eWasDown) {
      S.riding = false;
      ctx.player.riding = false;
      bike.visible = true;
      bike.position.copy(ctx.player.pos.clone().setY(0.7)).add(
        new THREE.Vector3(1.2, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ctx.player.yaw)
      );
      bike.rotation.y = ctx.player.yaw;
      bike.rotation.z = 0;
      S.lastYaw = undefined;
      ctx.camera.rotation.z = 0;
      ctx.player.vel.set(0, 0, 0);
      ctx.hud.msg('Speeder docked', 1400);
      // hide neon trail on dismount
      if (S.trail) for (const p of S.trail) { p.life = 0; p.m.visible = false; }
      ctx.audio.pluck && ctx.audio.pluck(620);
    }
    S.eWasDown = !!k.KeyE;
  });
}