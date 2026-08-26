// BRICK FRONTIER — characters: procedural minifigures with true LEGO anatomy,
// printed faces, idle life, interactions that burst studs. Orchestrator-built.
import * as THREE from '../lib/three.module.js';

function mat(color, rough = 0.22) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05, envMapIntensity: 1.15 });
}
const M_YELLOW = mat(0xffcf40, 0.25);

// ---- face printing: canvas texture wrapped on head cylinder ----
function faceTexture(style) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffcf40'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#1a1a1a';
  const cx = 128;
  // eyes (big, bold — must read at distance)
  g.beginPath(); g.ellipse(cx - 27, 50, 11, 14, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(cx + 27, 50, 11, 14, 0, 0, 7); g.fill();
  // pupils glint
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(cx - 31, 45, 3.2, 0, 7); g.fill();
  g.beginPath(); g.arc(cx + 23, 45, 3.2, 0, 7); g.fill();
  g.fillStyle = '#1a1a1a';
  // mouth per style
  g.lineWidth = 8; g.strokeStyle = '#1a1a1a'; g.lineCap = 'round';
  if (style === 'grumpy') {
    g.beginPath(); g.moveTo(cx - 18, 92); g.quadraticCurveTo(cx, 78, cx + 18, 92); g.stroke();
    g.beginPath(); g.moveTo(cx - 34, 38); g.lineTo(cx - 16, 42); g.stroke();   // brows down
    g.beginPath(); g.moveTo(cx + 34, 38); g.lineTo(cx + 16, 42); g.stroke();
  } else if (style === 'wise') {
    g.beginPath(); g.moveTo(cx - 16, 88); g.quadraticCurveTo(cx, 98, cx + 16, 88); g.stroke();
  } else {
    g.beginPath(); g.moveTo(cx - 18, 84); g.quadraticCurveTo(cx, 100, cx + 18, 84); g.stroke();
  }
  if (style === 'beard') {
    g.fillStyle = '#8a7a66';
    g.beginPath(); g.ellipse(cx, 104, 30, 20, 0, 0, Math.PI); g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
// wrap a face canvas twice around the head so the face is visible from any yaw
function faceMaterial(style) {
  const src = document.createElement('canvas'); src.width = 256; src.height = 128;
  const s = src.getContext('2d');
  // reuse faceTexture's drawing by rendering it once then copying
  const base = faceTexture(style).image;
  s.drawImage(base, 0, 0);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffcf40'; g.fillRect(0, 0, 512, 128);
  g.drawImage(src, 0, 0);    // copy 1
  g.drawImage(src, 256, 0);  // copy 2 — face on both front and back
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28 });
}

// ---- printed torso front: trapezoid shape w/ canvas print (straps/pockets/stitching) ----
function torsoFront(opts = {}) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 320;
  const g = cv.getContext('2d');
  const base = opts.base || '#8a6a45';
  const accent = opts.accent || '#3d2f20';
  g.fillStyle = base; g.fillRect(0, 0, 256, 320);
  // subtle fabric shading
  const grad = g.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, 'rgba(255,255,255,0.10)');
  grad.addColorStop(1, 'rgba(0,0,0,0.14)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 320);
  if (opts.print === 'suspenders') {
    g.fillStyle = accent;
    g.save(); g.translate(128, 160); g.rotate(-0.18); g.fillRect(-104, -150, 26, 300); g.restore();
    g.save(); g.translate(128, 160); g.rotate(0.14); g.fillRect(58, -150, 26, 300); g.restore();
    g.fillStyle = '#c9c2b4';
    g.beginPath(); g.arc(96, 60, 9, 0, 7); g.fill();
    g.beginPath(); g.arc(196, 74, 9, 0, 7); g.fill();
  } else if (opts.print === 'zipper') {
    g.strokeStyle = accent; g.lineWidth = 7;
    g.beginPath(); g.moveTo(128, 24); g.lineTo(128, 250); g.stroke();
    g.fillStyle = accent;
    g.fillRect(38, 210, 76, 64);   // left pocket
    g.fillRect(142, 210, 76, 64);  // right pocket
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3;
    g.strokeRect(44, 216, 64, 52); g.strokeRect(148, 216, 64, 52);
    g.fillStyle = '#e8e3d8'; g.fillRect(120, 240, 16, 22); // zipper pull
  } else { // robe
    g.strokeStyle = accent; g.lineWidth = 10;
    g.beginPath(); g.moveTo(70, 0); g.lineTo(118, 320); g.stroke();
    g.beginPath(); g.moveTo(186, 0); g.lineTo(138, 320); g.stroke();
    g.fillStyle = accent; g.font = 'bold 40px serif'; g.textAlign = 'center';
    g.fillText('◈', 128, 90);
  }
  // stitch border
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 4; g.setLineDash([8, 6]);
  g.strokeRect(6, 6, 244, 308);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  // trapezoid matching the flattened 4-seg torso front (top narrower)
  const shape = new THREE.Shape();
  shape.moveTo(-0.146, 0.27);
  shape.lineTo(0.146, 0.27);
  shape.lineTo(0.213, -0.27);
  shape.lineTo(-0.213, -0.27);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34 });
  return new THREE.Mesh(geo, m);
}

// ---- minifig builder ----
// accept either a Material or a plain hex number for any color option
function toMat(v, fallback) {
  if (v && v.isMaterial) return v;
  return mat(typeof v === 'number' ? v : fallback);
}
function minifig(opts = {}) {
  const g = new THREE.Group();
  const torsoMat = toMat(opts.torso, 0x0055bf);
  const legMat = toMat(opts.legs, 0x33383d);
  const armMat = opts.arms !== undefined ? toMat(opts.arms) : torsoMat;
  const headMat = faceMaterial(opts.face || 'smile');

  // legs: chunky legs + protruding feet (feet sell the minifig silhouette)
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.38, 0.34), legMat);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.38, 0.34), legMat);
  legL.position.set(-0.12, 0.29, 0);
  legR.position.set(0.12, 0.29, 0);
  const footL = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.09, 0.44), legMat);
  const footR = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.09, 0.44), legMat);
  footL.position.set(-0.12, 0.055, 0.04);
  footR.position.set(0.12, 0.055, 0.04);
  // hip split line
  const hip = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.35), legMat);
  hip.position.y = 0.5;
  // torso: TRUE trapezoid prism — group wraps child so depth-flatten applies after rotation
  const torsoG = new THREE.Group(); torsoG.name = 'torso';
  const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.30, 0.54, 4, 1), torsoMat);
  torsoMesh.rotation.y = Math.PI / 4;
  torsoG.add(torsoMesh);
  torsoG.scale.z = 0.60;                 // flatten front-back AFTER the 45° twist
  torsoG.position.y = 0.80;
  // printed torso front — canvas trapezoid print sitting proud of the surface
  if (opts.print) {
    const front = torsoFront(opts.print);
    front.position.set(0, 0, 0.128);
    torsoG.add(front);
    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.03), torsoMat);
    backPlate.position.set(0, 0, -0.115);
    torsoG.add(backPlate);
  } else {
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.03),
      new THREE.MeshStandardMaterial({ color: opts.chestColor || 0xf4f4f4, roughness: 0.35 }));
    chest.position.set(0, 0.06, 0.115);
    torsoG.add(chest);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.04),
      new THREE.MeshStandardMaterial({ color: opts.beltColor || 0x2b2b2b, roughness: 0.5 }));
    strap.position.set(0.07, -0.02, 0.116);
    torsoG.add(strap);
  }
  // belt band (in ROOT group so it isn't flattened — wraps the silhouette)
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.09, 0.27),
    new THREE.MeshStandardMaterial({ color: opts.beltColor || 0x2b2b2b, roughness: 0.5 }));
  belt.position.y = 0.565;
  // arms + C-hands
  function arm(side) {
    const a = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.22, 4, 8), armMat);
    upper.position.y = -0.13;
    const hand = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.03, 10, 16, Math.PI * 1.5), M_YELLOW);
    hand.position.y = -0.32; hand.rotation.x = Math.PI / 2; hand.rotation.z = Math.PI * 0.75;
    a.add(upper, hand);
    a.position.set(side * 0.27, 1.0, 0);
    a.rotation.z = side * -0.16;
    a.rotation.x = -0.22; // slight forward angle so C-hands read from the front
    return a;
  }
  const armL = arm(-1), armR = arm(1);
  // head + neck stud — seated ON the torso top (numeric check: head.min <= torso.max)
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.26, 20), headMat);
  head.rotation.y = Math.PI;
  head.position.y = 1.195;
  const neckStud = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12), M_YELLOW);
  neckStud.position.y = 1.10;
  g.add(legL, legR, footL, footR, hip, torsoG, belt, armL, armR, head, neckStud);

  // hats / hair
  let hat = null;
  if (opts.hat === 'brim') {
    hat = new THREE.Group();
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.12, 14), opts.hatColor ? mat(opts.hatColor) : mat(0x7b5d41));
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.025, 18), opts.hatColor ? mat(opts.hatColor) : mat(0x7b5d41));
    crown.position.y = 0.08; hat.add(crown, brim); hat.position.y = 1.33;
  } else if (opts.hat === 'cap') {
    hat = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), opts.hatColor ? mat(opts.hatColor) : mat(0xe87b1e));
    const peak = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.14), opts.hatColor ? mat(opts.hatColor) : mat(0xe87b1e));
    peak.position.set(0, 0.01, 0.17);
    hat.add(dome, peak); hat.position.y = 1.31;
  } else if (opts.hat === 'hood') {
    hat = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.34, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: opts.hatColor || 0xa08150, roughness: 0.55, side: THREE.DoubleSide }));
    hat.position.y = 1.3; hat.rotation.y = 0.4;
  } else if (opts.hat === 'hair') {
    hat = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      new THREE.MeshStandardMaterial({ color: opts.hatColor || 0x4a3320, roughness: 0.5 }));
    hat.position.y = 1.27;
  }
  if (hat) g.add(hat);

  // named parts for connectivity debugging (world-space AABB checks)
  head.name = 'head';
  legL.name = 'legL'; legR.name = 'legR'; hip.name = 'hip';

  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, head, armL, armR };
}

// world-space AABB helper for connectivity verification
export function partBox(root, name) {
  let box = null;
  root.traverse(o => {
    if (o.name === name) {
      box = new THREE.Box3().setFromObject(o);
    }
  });
  return box;
}

// ---- droid variants ----
// R6-WAN style (existing)
function r6wan() {
  const g = new THREE.Group();
  const bodyMat = mat(0xdfe4ea, 0.35), trimMat = mat(0x0055bf, 0.3);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.72, 16), bodyMat);
  body.position.y = 0.56;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.09, 16), trimMat);
  band.position.y = 0.74;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.235, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat);
  dome.position.y = 0.94;
  const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), mat(0x1b1b1b));
  eye.rotation.x = Math.PI / 2; eye.position.set(0, 1.0, 0.2);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshStandardMaterial({ color: 0x59c8ff, emissive: 0x2a7fa8, emissiveIntensity: 1.4, roughness: 0.2 }));
  lens.position.set(0, 1.0, 0.225);
  const feet = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.16, 14), legTrim());
  feet.position.y = 0.1;
  function legTrim() { return mat(0x33383d, 0.4); }
  g.add(body, band, dome, eye, lens, feet);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, head: dome, armL: null, armR: null };
}

// mouse droid — small cylindrical body with single eye and blinking light
function mouseDroid(opts = {}) {
  const g = new THREE.Group();
  const bodyColor = opts.color || 0x7a8a96;
  const lightColor = opts.lightColor || 0x3fa7ff;
  const bodyMat = mat(bodyColor, 0.4);
  const trimMat = mat(0x4a5566, 0.35);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.38, 12), bodyMat);
  body.position.y = 0.3;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 12), bodyMat);
  head.position.y = 0.65;
  const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.015, 8, 16), trimMat);
  eyeRing.rotation.x = Math.PI / 2; eyeRing.position.set(0, 0.68, 0.11);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1b1b1b }));
  lens.position.set(0, 0.68, 0.13);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: lightColor, emissive: lightColor, emissiveIntensity: 2.2, roughness: 0.2 }));
  light.position.set(0, 0.82, 0.02);
  const wheelL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), mat(0x1b1b1b));
  wheelL.rotation.z = Math.PI / 2; wheelL.position.set(-0.14, 0.12, 0.12);
  const wheelR = wheelL.clone(); wheelR.position.x = 0.14;
  g.add(body, head, eyeRing, lens, light, wheelL, wheelR);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, head, armL: null, armR: null, light };
}

// ---------------- cast + behavior ----------------
export function spawnCharacters(ctx) {
  const CAST = [
    { pos: [-9, 0, -1], yaw: 1.2, kind: 'fig',
      opts: { torso: 0x8a6a45, arms: 0xa98653, legs: 0x5c4a33, face: 'grumpy', hat: 'brim', hatColor: 0x6e5236,
        print: { base: '#8a6a45', accent: '#3d2f20', print: 'suspenders' } },
      name: 'Old Jarrow the moisture farmer',
      quote: '"Vaporators are coughing dust again. Third sandstorm this moon."',
      studs: 6,
      dialog(ctx) {
        const q = ctx.quest || {};
        if (q.stage === 'offer') {
          q.stage = 'fetch';
          ctx.hud.objective("Find Old Jarrow's hydro-wrench at the wreck");
          return { text: '"Bless you, builder! My hydro-wrench slipped into the sand by the wrecked speeder, southwest past the plaza. Fetch it and I\'ll make it worth your while."', studs: 0 };
        }
        if (q.stage === 'fetch') return { text: '"The wreck lies southwest — follow the golden trail over the dunes and look near the spilled crates."', studs: 0 };
        if (q.stage === 'deliver') {
          q.stage = 'done';
          ctx.hud.objective('Trade studs for Speeder Boots at Pella\'s');
          ctx.fireAchievement && ctx.fireAchievement('wrenchDone', 'Fixer-Upper — wrench quest complete!');
          return { text: '"My wrench! You\'re a marvel, builder. Here — vaporator money well spent."', studs: 60 };
        }
        return { text: '"She runs smoother than she has in years. Frontier feels almost tame today."', studs: 0 };
      } },
    { pos: [5.5, 0, 4], yaw: -2.2, kind: 'fig',
      opts: { torso: 0x2f6fb2, arms: 0xffcf40, legs: 0x2e3a52, face: 'smile', hat: 'cap', hatColor: 0xe87b1e,
        print: { base: '#2f6fb2', accent: '#17324f', print: 'zipper' } },
      name: 'Pella, speeder mechanic',
      quote: '"Bring me ten gold studs and I\'ll trade you parts for the old wreck. Deal?"',
      studs: 8,
      dialog(ctx) {
        const q = ctx.quest || {};
        const ups = ctx.upgrades || {};
        // --- Speeder Boots (original) ---
        if (!q.boots) {
          if ((ctx.studs.value || 0) >= 150) {
            if (ctx.studs.spend(150)) {
              q.boots = true;
              ctx.player.speedMul = 1.45;
              ctx.hud.objective('Speeder Boots equipped — Shift to feel them');
              ctx.shake && ctx.shake(0.25, 0.3);
              return { text: '"Speeder Boots, fresh off the old wreck\'s repulsors! One-fifty, as advertised. Go on — try a sprint."', studs: 0 };
            }
            return { text: '"Huh — counter says short. Come back with the full one-fifty."', studs: 0 };
          }
          return { text: '"Speeder Boots for 150 studs — repulsor-assisted, barely legal. Bring the coin and they\'re yours. The wreck field and mystery boxes pay out best."', studs: 0 };
        }
        // --- Upgrade: Boost Tank — longer afterburner + wurm insurance ---
        if (!ups.boostTank) {
          if ((ctx.studs.value || 0) >= 200) {
            if (ctx.studs.spend(200)) {
              ups.boostTank = true;
              if (ctx.fireAchievement) ctx.fireAchievement('boostTank', 'Boost Tank installed!');
              return { text: '"Boost Tank\'s in — bigger afterburner, and that wurm out in the dunes will never catch you. 200 studs, well spent."', studs: 0 };
            }
          }
          return { text: '"Next up: a Boost Tank for the speeder — 200 studs. Longer burn, and it outruns the dune wurm like it\'s standing still."', studs: 0 };
        }
        // --- Upgrade: Neon Trail ---
        if (!ups.neonTrail) {
          if ((ctx.studs.value || 0) >= 120) {
            if (ctx.studs.spend(120)) {
              ups.neonTrail = true;
              if (ctx.fireAchievement) ctx.fireAchievement('neonTrail', 'Neon Trail unlocked!');
              return { text: '"Neon Trail? Tasteful. Illegal in three systems. Yours for 120 — watch the glow when you open her up."', studs: 0 };
            }
          }
          return { text: '"Last one I\'ve got: a Neon Trail kit, 120 studs. Pure style. The crystals won\'t collect themselves though."', studs: 0 };
        }
        return { text: '"That\'s the whole catalog, builder — boots, boost tank, neon trail. You\'re fully kitted. Race the wurm for fun now."', studs: 0 };
      } },
    { pos: [-2, 0, -9], yaw: 0.4, kind: 'droid',
      opts: {},
      name: 'R6-WAN, courier astromech',
      quote: '"Boop-beep-whistle! (Translation: I know a shortcut through the buttes.)"',
      studs: 10, droid: true },
    { pos: [11, 0, 9], yaw: -2.6, kind: 'fig',
      opts: { torso: 0xa08150, arms: 0xc9ab7c, legs: 0x6e5a3a, face: 'wise', hat: 'hood', hatColor: 0xc9ab7c },
      name: 'A hooded wanderer',
      quote: '"The frontier beyond the buttes hums, little builder. Listen at dusk."',
      studs: 12 },
    { pos: [-14, 0, -6], yaw: 0.9, kind: 'fig',
      opts: { torso: 0x923a2c, arms: 0xffcf40, legs: 0x33383d, face: 'smile', hat: 'hair', hatColor: 0x3d2b1a,
        print: { base: '#923a2c', accent: '#f5cd2f', print: 'robe' } },
      name: 'Zik, frontier scout',
      quote: '"Mapped every butte from here to the wreck field. Watch for sandcrawlers at noon."',
      studs: 7 },
    { pos: [-10.5, 0, -12], yaw: -1.0, kind: 'fig',
      opts: { torso: 0xe88c36, arms: 0xc99644, legs: 0x4a3a2a, face: 'smile', hat: 'hood', hatColor: 0x6e5236,
        print: { base: '#e88c36', accent: '#3d2f20', print: 'suspenders' } },
      name: 'Tetch, scrap scavenger',
      quote: '"Found a cache map in the wreckage — split it with me and we both eat well."',
      studs: 5,
      dialog(ctx) {
        const q = ctx.quest || {};
        if (q.tetchCache === 'offer' || !q.tetchCache) {
          q.tetchCache = 'fetch';
          ctx._cacheProp && ctx._cacheProp.sync();
          ctx.hud.objective("Dig up Tetch's cache in the west dunes");
          return { text: '"Buried my cache out west, past the wreck — a crate with a blue gleam, floating marker. Bring it back and we split 50/50."', studs: 0 };
        }
        if (q.tetchCache === 'fetch') return { text: '"West dunes, past the wreck. Look for the blue gleam over the sand."', studs: 0 };
        if (q.tetchCache === 'deliver') {
          q.tetchCache = 'done';
          ctx.hud.objective('Trade studs for Speeder Boots at Pella\'s — or just explore');
          return { text: '"Ha! Never doubted you, builder. Your half, as promised."', studs: 40 };
        }
        return { text: '"Sand\'s shifting. Good hunting, builder."', studs: 0 };
      } },
    { pos: [3, 0, -4], yaw: 0, kind: 'droid',
      opts: { color: 0x7a8a96, lightColor: 0x3fa7ff },
      name: 'Scamper, patrol mouse droid',
      quote: '"Beep-chirr! (Scanning sector... all clear.)"',
      studs: 3, droid: true,
      patrol: [{ x: 3, z: -4 }, { x: 6, z: -2 }, { x: 5, z: 4 }, { x: 1, z: 6 }, { x: -3, z: 3 }, { x: -2, z: -1 }],
      dialog(ctx) {
        return { text: '"Beep-whirr! (Sector secure. Would you like a crumb?)"', studs: 1 };
      } },
  ];

  const rig = [];
  // push an NPC position out of any solid it intersects (radius r, height h)
  function depenetrate(p, colliders, r = 0.55, h = 1.7) {
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (const c of colliders) {
        if (p.y + h <= c.min.y || p.y >= c.max.y - 0.04) continue;
        const cx = Math.max(c.min.x, Math.min(p.x, c.max.x));
        const cz = Math.max(c.min.z, Math.min(p.z, c.max.z));
        const dx = p.x - cx, dz = p.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          p.x += dx / d * (r - d); p.z += dz / d * (r - d);
        } else {
          // center inside the box: escape along the shallowest face
          const exL = p.x - c.min.x + r, exR = c.max.x - p.x + r;
          const ezB = p.z - c.min.z + r, ezF = c.max.z - p.z + r;
          const m = Math.min(exL, exR, ezB, ezF);
          if (m === exL) p.x = c.min.x - r; else if (m === exR) p.x = c.max.x + r;
          else if (m === ezB) p.z = c.min.z - r; else p.z = c.max.z + r;
        }
        moved = true;
      }
      if (!moved) break;
    }
  }
  for (const c of CAST) {
    let built;
    if (c.kind === 'droid') {
      built = c.opts && c.opts.color ? mouseDroid(c.opts) : r6wan();
    } else {
      built = minifig(c.opts);
    }
    built.group.position.set(...c.pos);
    depenetrate(built.group.position, ctx.colliders, 0.7);
    built.group.rotation.y = c.yaw;
    ctx.scene.add(built.group);
    ctx.npcs.push(built.group);
    rig.push({ built, cfg: c, phase: Math.random() * 6.28, waveAt: 4 + Math.random() * 8, waveT: -1, patrolIdx: 0, patrolT: 0 });

    ctx.interactables.push({
      pos: built.group.position.clone().setY(1),
      radius: 2.7,
      label: 'Talk',
      onUse: () => {
        // quest-aware dialog replaces the static quote when the NPC has one
        let text = c.quote, reward = c.studs;
        if (c.dialog) {
          const r = c.dialog(ctx);
          if (r && r.text) text = r.text;
          if (r && r.studs !== undefined) reward = r.studs;
        }
        ctx.hud.msg(text, 4200);
        ctx.audio.pluck && ctx.audio.pluck(c.kind === 'droid' ? 900 : 1200);
        const n = reward;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          ctx.studs.spawn(new THREE.Vector3(
            built.group.position.x + Math.cos(a) * 0.5,
            1.9 + Math.sin(i * 1.7) * 0.3,
            built.group.position.z + Math.sin(a) * 0.5,
          ), i % 3 === 0 ? 'gold' : 'silver');
        }
        try { ctx.shake && ctx.shake(0.15, 0.2); } catch (e) {}
        // cache side-quest hook
        if (c.onCacheFound) c.onCacheFound(ctx);
      },
    });
  }

  // idle life + patrol
  ctx.onFrame((dt, t) => {
    const pp = ctx.player.pos;
    for (const r of rig) {
      const { built, cfg, phase } = r;
      const g = built.group;
      const distSq = (pp.x - g.position.x) ** 2 + (pp.z - g.position.z) ** 2;
      if (!cfg.droid) {
        g.rotation.z = Math.sin(t * 0.8 + phase) * 0.022;
        g.position.y = cfg.pos[1] + Math.abs(Math.sin(t * 1.6 + phase)) * 0.008;
      } else {
        // R6-WAN scans; mouse droid patrols
        if (cfg.patrol && cfg.patrol.length) {
          // mouse droid patrol along its waypoints
          r.patrolT += dt;
          if (r.patrolT >= 0.12) {
            r.patrolT = 0;
            const target = cfg.patrol[r.patrolIdx];
            const dx = target.x - g.position.x, dz = target.z - g.position.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < 0.25) {
              r.patrolIdx = (r.patrolIdx + 1) % cfg.patrol.length;
            } else {
              const desiredYaw = Math.atan2(dx, dz);
              g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, desiredYaw, Math.min(1, dt * 2));
              const move = Math.min(2.8 * dt, Math.sqrt(d2));
              g.position.x += Math.sin(g.rotation.y) * move;
              g.position.z += Math.cos(g.rotation.y) * move;
              // blink light
              if (built.light) built.light.visible = (t * 10) % 2 < 1;
            }
          }
        } else {
          g.rotation.y = cfg.yaw + Math.sin(t * 0.5 + phase) * 0.25; // R6-WAN scans
        }
      }
      // head look-at-player within 6u (humanoids)
      if (!cfg.droid && distSq < 36) {
        const want = Math.atan2(pp.x - g.position.x, pp.z - g.position.z) - g.rotation.y;
        const clamped = Math.max(-0.95, Math.min(0.95, Math.atan2(Math.sin(want), Math.cos(want))));
        built.head.rotation.y += (clamped - built.head.rotation.y) * Math.min(1, dt * 6);
      } else if (!cfg.droid) {
        built.head.rotation.y *= (1 - Math.min(1, dt * 2));
      }
      // occasional wave (right arm, humanoids only — armless NPCs must skip)
      if (!cfg.droid && built.armR) {
        r.waveAt -= dt;
        if (r.waveT >= 0) {
          r.waveT -= dt;
          const k = Math.sin(r.waveT * 14) * 0.5;
          built.armR.rotation.x = -2.2 + k;
          built.armR.rotation.z = -0.5;
          if (r.waveT < 0) { built.armR.rotation.set(-0.22, 0, -0.16); r.waveAt = 7 + Math.random() * 9; }
        } else if (r.waveAt <= 0 && distSq < 64) {
          r.waveT = 1.1;
        }
      }
    }
  });
}
