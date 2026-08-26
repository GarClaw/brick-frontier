// BRICK FRONTIER — core engine: renderer, post-processing, player physics,
// input, studs, interactables, HUD, day-cycle hooks. Orchestrator-owned.
import * as THREE from '../lib/three.module.js';
import { EffectComposer } from '../lib/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../lib/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../lib/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../lib/addons/postprocessing/OutputPass.js';

const ERRORS = [];
window.BRICK_ERRORS = ERRORS;
window.addEventListener('error', e => ERRORS.push(String(e.message || e)));
window.addEventListener('unhandledrejection', e => ERRORS.push('REJ:' + String(e.reason && e.reason.message || e.reason)));

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
// deterministic LCG helper exported for other modules
export function srand(seed) {
  let s = seed >>> 0 || 88675123;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export async function initEngine(container, opts = {}) {
  const containerEl = container || document.body;
  // ---------------- renderer / scene / camera ----------------
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
  } catch (e0) {
    // GPU blocked/wedged? Retry once allowing software rendering.
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false });
    } catch (e1) {
      throw new Error('WebGL is unavailable in this browser. Try Safari, or in Chrome: Settings → System → turn ON "Use graphics acceleration", then relaunch and reload.');
    }
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  // --- GPU capability probe: software renderers get the lightweight path ---
  let softwareGL = false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
      softwareGL = /swiftshader|software|llvmpipe|basic render/.test(r);
      window.BRICK_GLRENDERER = r;
      console.log('[brick] GL renderer:', r);
    }
  } catch (e) { /* keep defaults */ }
  const PERF = {
    low: softwareGL || new URLSearchParams(location.search).has('lowgfx'),
    shadows: true, bloomStrength: 0.52,
  };
  window.BRICK_PERFMODE = PERF.low ? 'low' : 'high';

  renderer.shadowMap.enabled = !PERF.low;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const SKY_DAY = new THREE.Color('#7fb2e5'), SKY_DUSK = new THREE.Color('#e8a06a');
  scene.fog = new THREE.FogExp2(SKY_DUSK.clone().lerp(SKY_DAY, 0.35).getHex(), 0.0068);
  scene.background = new THREE.Color('#c97b4a').lerp(new THREE.Color('#2a3c66'), 0.35); // placeholder until sky.js lands

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 900);
  camera.rotation.order = 'YXZ';

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    PERF.low ? 0.3 : 0.52, 0.85, 0.83);
  if (PERF.low) bloom.enabled = false; // software GL: skip fullscreen bloom pass entirely
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------------- lights ----------------
  const sun = new THREE.DirectionalLight(0xffb367, 3.1);
  sun.castShadow = !PERF.low;
  sun.shadow.mapSize.set(PERF.low ? 1024 : 2048, PERF.low ? 1024 : 2048);
  const SC = 30;
  Object.assign(sun.shadow.camera, { left: -SC, right: SC, top: SC, bottom: -SC, near: 5, far: 220 });
  sun.shadow.bias = -0.00035; sun.shadow.normalBias = 0.028;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x8a5a30, 0.75);
  scene.add(hemi);
  // cool rim light from the opposite azimuth — separates figures/props from the haze
  const rim = new THREE.DirectionalLight(0x8fb4ff, 0.55);
  rim.position.set(60, 40, 80);
  scene.add(rim);

  // twin suns (visual discs, additive)
  function sunDisc(size, color, opacity) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.32, color);
    grad.addColorStop(0.55, color.replace('rgb', 'rgba').replace(')', ',0.35)'));
    grad.addColorStop(1, 'rgba(255,180,80,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv);
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.scale.setScalar(size);
    return m;
  }
  const sunA = sunDisc(120, 'rgb(255,214,140)', 0.95);
  const sunB = sunDisc(58, 'rgb(255,244,225)', 0.9);
  scene.add(sunA, sunB);

  // ---------------- player ----------------
  const player = {
    obj: new THREE.Object3D(),
    pos: new THREE.Vector3(0, 0.2, 14),
    vel: new THREE.Vector3(),
    yaw: 0, pitch: -0.02,
    onGround: false, height: 1.62, radius: 0.38, bob: 0,
    coyote: 0, jumpBuf: 0, dipAge: 9, dipAmp: 0,
    speedMul: 1, // upgrade hook (Speeder Boots)
    riding: false, // vehicle override (speeder owns horizontal velocity)
    dirMode: false, // directional controls: A/D turn, W/S walk — no mouse needed
    keys: {},
    teleport(x, y, z, yawDeg) {
      this.pos.set(x, y, z); if (yawDeg !== undefined) this.yaw = yawDeg * Math.PI / 180;
      this.vel.set(0, 0, 0);
    },
  };
  player.obj.add(camera);
  scene.add(player.obj);

  // ---------------- first-person body ----------------
  // World body: legs + torso under the camera, so looking down shows yourself.
  const SHOW_FP_BODY = !new URLSearchParams(location.search).has('no_fpbody');
  const SHOW_ARMS = SHOW_FP_BODY && !new URLSearchParams(location.search).has('no_arms');
  const SHOW_LEGS = SHOW_FP_BODY && !new URLSearchParams(location.search).has('no_legs');
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2f6fb2, roughness: 0.35 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x33383d, roughness: 0.5 });
  const worldBody = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.30, 0.54, 4, 1), bodyMat);
  torso.rotation.y = Math.PI / 4; torso.position.y = 0.86; torso.scale.z = 0.62;
  const hip = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.35), legMat);
  hip.position.y = 0.56;
  const fpLeg = side => {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.12, 0.53, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.38, 0.34), legMat);
    leg.position.y = -0.19;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.09, 0.44), legMat);
    foot.position.set(0, -0.415, 0.04);
    pivot.add(leg, foot);
    return pivot;
  };
  const legL = fpLeg(-1), legR = fpLeg(1);
  worldBody.add(torso, hip, legL, legR);
  if (SHOW_LEGS) {
    worldBody.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
    // Layer 1 = "viewmodel": main camera enables it, sun's shadow camera (layer 0
    // only) skips it, so near-plane leg geometry never enters the shadow pass.
    worldBody.traverse(o => o.layers.set(1));
    camera.layers.enable(1);
    player.obj.add(worldBody); // follows yaw automatically
  }

  // Viewmodel arms: attached to the camera so they always fill the bottom of view.
  const armPivots = [];
  if (SHOW_ARMS) for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.24, -0.34, -0.06);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.2, 4, 8), bodyMat);
    upper.rotation.x = Math.PI / 2; upper.position.z = -0.13;
    const hand = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.028, 10, 16, Math.PI * 1.5),
      new THREE.MeshStandardMaterial({ color: 0xffcf40, roughness: 0.25 }));
    hand.position.z = -0.26; hand.rotation.x = Math.PI / 2; hand.rotation.z = Math.PI * 0.75;
    upper.castShadow = false; upper.receiveShadow = false;
    hand.castShadow = false; hand.receiveShadow = false;
    pivot.traverse(o => o.layers.set(1)); // viewmodel layer — shadow-camera exempt
    pivot.add(upper, hand);
    camera.add(pivot);
    armPivots.push(pivot);
  }
  // hide arms when they'd clip geometry right in front of the face
  const clipRay = new THREE.Raycaster(); clipRay.far = 0.55;
  const camDir = new THREE.Vector3(), camPos = new THREE.Vector3();

  // ---------------- audio (procedural, tiny) ----------------
  const audio = { ctx: null, master: null, muted: false };
  audio.ensure = () => {
    if (!audio.ctx) {
      try {
        audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
        audio.master = audio.ctx.createGain(); audio.master.gain.value = 0.22;
        audio.master.connect(audio.ctx.destination);
        // wind bed
        const len = audio.ctx.sampleRate * 2, buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
        const d = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) { last = last * 0.98 + (Math.random() * 2 - 1) * 0.02; d[i] = last * 3.2; }
        const src = audio.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        const f = audio.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
        const g = audio.ctx.createGain(); g.gain.value = 0.16;
        src.connect(f); f.connect(g); g.connect(audio.master); src.start();
      } catch (e) { /* audio optional */ }
    }
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  };
  audio.blip = (f0, f1, dur, type, vol) => {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(audio.master); o.start(t); o.stop(t + dur + 0.02);
  };
  audio.pluck = (base) => audio.blip(base || 1180, base ? base * 1.5 : 1750, 0.09, 'sine', 0.18);

  // ---------------- studs economy ----------------
  const studGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.11, 14);
  const studMats = {};
  const STUD_VALUE = { silver: 10, gold: 50, blue: 200, power: 15, crystal: 150 };
  function studMat(kind) {
    if (!studMats[kind]) {
      studMats[kind] = new THREE.MeshStandardMaterial({
        color: kind === 'silver' ? 0xdfe4ea : kind === 'gold' ? 0xf5cd2f : 0x3fa7ff,
        roughness: 0.22, metalness: kind === 'silver' ? 0.65 : 0.3,
      });
    }
    return studMats[kind];
  }
  const studsGroup = new THREE.Group(); scene.add(studsGroup);
  const liveStuds = [];
  let collected = 0, collectedValue = 0;
  let powerCollected = 0, crystalCollected = 0;
  const POWER_TOTAL = { n: 0 }; // set by world when power studs are placed
  const CRYSTAL_TOTAL = { n: 0 };
  const achievements = []; // fired once, toast + log
  function fireAchievement(id, text) {
    if (achievements.includes(id)) return;
    achievements.push(id);
    hud.msg('🏆 ' + text, 4200);
    audio.pluck(880); setTimeout(() => audio.pluck(1320), 140);
    try { navigator.sendBeacon && location.hostname === 'localhost' && navigator.sendBeacon('/telemetry', JSON.stringify({ kind: 'ach', id })); } catch (e) {}
  }
  const studs = {
    group: studsGroup,
    get collected() { return collected; },
    get value() { return collectedValue; },
    spawn(pos, kind = 'silver') {
      const m = new THREE.Mesh(studGeo, studMat(kind));
      m.position.copy(pos); m.userData.kind = kind; m.userData.t = Math.random() * 6.28;
      m.castShadow = true;
      studsGroup.add(m); liveStuds.push(m);
    },
    // custom-mesh collectible (Collection Update): full control over geometry,
    // material, scale — engine still handles magnet + pickup + counters.
    spawnCustom(mesh) {
      mesh.userData.t = Math.random() * 6.28;
      if (!mesh.userData.kind) mesh.userData.kind = 'power';
      studsGroup.add(mesh); liveStuds.push(mesh);
    },
    powerTotalSet(n) { POWER_TOTAL.n = n; },
    crystalTotalSet(n) { CRYSTAL_TOTAL.n = n; },
    // economy: returns false (and changes nothing) if you can't afford it
    spend(cost) {
      if (collectedValue < cost) return false;
      collectedValue -= cost;
      hud.studPop(collectedValue);
      return true;
    },
    // profile restore: set the wallet without pickup effects
    addRaw(n) {
      collectedValue = (collectedValue || 0) + (n || 0);
      hud.studPop(collectedValue);
    },
    powerGotSet(n) { powerCollected = n || 0; if (n) hud.powerPop(); },
    crystalGotSet(n) { crystalCollected = n || 0; },
    get powerGot() { return powerCollected; },
    get powerTotal() { return POWER_TOTAL.n; },
    get crystalGot() { return crystalCollected; },
    get crystalTotal() { return CRYSTAL_TOTAL.n; },
  };

  // ---------------- interactables ----------------
  const interactables = [];

  // ---------------- HUD ----------------
  const $ = id => document.getElementById(id);
  const hud = {
    msg(text, ms = 3400) {
      const el = $('msg'); el.textContent = text; el.classList.add('show');
      clearTimeout(hud._mt); hud._mt = setTimeout(() => el.classList.remove('show'), ms);
    },
    studPop(n) {
      const el = document.querySelector('#studs .n');
      el.textContent = String(n);
      el.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 240 });
    },
    powerPop() {
      let el = document.getElementById('powerCount');
      if (!el) {
        const box = $('studs');
        el = document.createElement('span');
        el.id = 'powerCount';
        el.style.cssText = 'margin-left:10px;color:#ffc93a;font-weight:700';
        box.appendChild(el);
      }
      const got = studs.powerGot, tot = studs.powerTotal;
      el.textContent = '⚡ ' + got + '/' + tot;
      el.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 240 });
    },
    objective(text) { $('objective').textContent = text; },
    showInteract(label) {
      const el = $('interact');
      if (label) { el.textContent = '[ E ] ' + label; el.classList.add('show'); }
      else el.classList.remove('show');
    },
    start() { $('hud').classList.add('on'); $('title').classList.add('hidden'); },
  };

  // ---------------- day cycle ----------------
  const timeListeners = [];
  let currentTime = 0.84;
  const baseSun = new THREE.Vector3(); // sun direction, re-anchored to the player each frame
  function updateShadowAnchor() {
    const anchor = player.pos;
    sun.position.copy(baseSun).add(anchor);
    sun.target.position.copy(anchor);
    sunA.position.copy(baseSun).multiplyScalar(3.4).add(anchor);
    const sd2 = baseSun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.16).multiplyScalar(0.92);
    sunB.position.copy(sd2).add(anchor);
  }
  function setTime(t01) {
    t01 = clamp(t01, 0, 1);
    currentTime = t01;
    const elev = Math.sin(Math.PI * clamp(t01, 0.04, 0.96)); // 0..1..0
    const duskiness = 1 - Math.pow(elev, 0.7);                 // 1 near horizon
    const az = lerp(-2.1, -0.6, t01);                          // swing westward
    const dist = 130, r = lerp(0.16, 0.94, elev);
    baseSun.set(Math.cos(az) * dist, Math.max(2.5, r * dist), Math.sin(az) * dist * 0.55 - 40);
    const anchor = player.pos;                                 // shadows stay crisp around the player
    sun.position.copy(baseSun).add(anchor);
    sun.target.position.copy(anchor);
    sun.intensity = lerp(3.35, 1.15, duskiness * 0.55);
    sun.color.setHSL(lerp(0.085, 0.055, duskiness), lerp(0.62, 0.86, duskiness), lerp(0.62, 0.56, duskiness));
    hemi.intensity = lerp(0.85, 0.42, duskiness);
    hemi.color.setHSL(0.58, lerp(0.42, 0.68, duskiness), lerp(0.78, 0.62, duskiness));
    rim.intensity = lerp(0.32, 1.15, duskiness);
    rim.color.setHSL(lerp(0.60, 0.64, duskiness), lerp(0.55, 0.72, duskiness), lerp(0.78, 0.62, duskiness));
    scene.fog.color.setHSL(lerp(0.07, 0.055, duskiness), lerp(0.5, 0.66, duskiness), lerp(0.72, 0.6, duskiness));
    bloom.strength = lerp(0.34, 0.62, duskiness);
    sunA.position.copy(baseSun).multiplyScalar(3.4).add(anchor); sunA.visible = elev < 0.42;
    const sd2 = baseSun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.16).multiplyScalar(0.92);
    sunB.position.copy(sd2).add(anchor); sunB.visible = elev < 0.5;
    for (const fn of timeListeners) fn(t01, duskiness);
  }

  // ---------------- frame registry / loop ----------------
  const frameFns = [];
  const clock = new THREE.Clock();

  // ---- feel constants ----
  const COYOTE = 0.12;      // s of grace jumping after leaving ground
  const JUMP_BUFFER = 0.12; // s a Space press stays queued
  const DIP_RECOVER = 0.25; // s landing-dip recovery

  // ---- trauma screen-shake (rotation only) ----
  let trauma = 0, traumaDecay = 3, shakeT = 0;
  function applyShake(cam, dt) {
    shakeT += dt;
    if (trauma > 0) {
      trauma = Math.max(0, trauma - traumaDecay * dt);
      const m = trauma * trauma;
      const n1 = Math.sin(shakeT * 61.7) * 0.6 + Math.sin(shakeT * 23.3 + 1.7) * 0.4;
      const n2 = Math.sin(shakeT * 47.9 + 0.6) * 0.6 + Math.sin(shakeT * 31.1 + 2.9) * 0.4;
      const n3 = Math.sin(shakeT * 53.3 + 1.2) * 0.6 + Math.sin(shakeT * 19.7 + 0.3) * 0.4;
      cam.rotation.x += n1 * m * 0.028;
      cam.rotation.y += n2 * m * 0.032;
      cam.rotation.z += n3 * m * 0.038;
    }
  }

  // ---- adaptive resolution (BRICK_PERF telemetry) ----
  const RATIO_LADDER = [2, 1.75, 1.5, 1.25, 1];
  const perf = {
    frames: 0, time: 0, fps: 60, ratio: Math.min(window.devicePixelRatio, 2),
    changes: [], // timestamps of ratio changes in the last minute
  };
  function setRatio(r) {
    perf.ratio = r;
    renderer.setPixelRatio(r);
    composer.setPixelRatio(r);
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
    ctx.quality.pixelRatio = r;
  }
  function adaptResolution(rawDt) {
    perf.frames++; perf.time += rawDt;
    if (perf.frames < 30) return;
    perf.fps = perf.frames / perf.time;
    perf.frames = 0; perf.time = 0;
    const now = performance.now();
    perf.changes = perf.changes.filter(ts => now - ts < 60000);
    const idx = RATIO_LADDER.indexOf(perf.ratio);
    let next = idx;
    if (perf.fps < 45 && idx < RATIO_LADDER.length - 1) next = idx + 1;      // step down
    else if (perf.fps > 58 && idx > 0) next = idx - 1;                        // step up
    if (next !== idx && perf.changes.length < 4) {
      perf.changes.push(now);
      setRatio(RATIO_LADDER[next]);
    }
  }

  // ---- physics helpers ----
  function collideAxis(colliders, pos, radius, height, axis) {
    for (const c of colliders) {
      const head = pos.y + height, feet = pos.y;
      if (head <= c.min.y || feet >= c.max.y - 0.04) continue;      // no vertical overlap / standing on it
      const dx = pos.x - clamp(pos.x, c.min.x, c.max.x);
      const dz = pos.z - clamp(pos.z, c.min.z, c.max.z);
      if (dx * dx + dz * dz >= radius * radius) continue;
      if (axis === 0) {
        const cx = (c.min.x + c.max.x) / 2;
        pos.x = pos.x < cx ? c.min.x - radius - 0.001 : c.max.x + radius + 0.001;
      } else {
        const cz = (c.min.z + c.max.z) / 2;
        pos.z = pos.z < cz ? c.min.z - radius - 0.001 : c.max.z + radius + 0.001;
      }
    }
  }

  function resolveVertical(colliders, pos, vel, radius, height, dt) {
    let landed = false;
    const prevY = pos.y - vel.y * dt; // y already advanced
    if (vel.y <= 0) {
      let bestTop = -Infinity;
      for (const c of colliders) {
        if (pos.x < c.min.x - radius || pos.x > c.max.x + radius) continue;
        if (pos.z < c.min.z - radius || pos.z > c.max.z + radius) continue;
        if (prevY >= c.max.y - 0.06 && pos.y <= c.max.y + 0.02) bestTop = Math.max(bestTop, c.max.y);
      }
      if (bestTop > -Infinity) { pos.y = bestTop; vel.y = 0; landed = true; }
    } else {
      for (const c of colliders) {
        if (pos.x < c.min.x - radius || pos.x > c.max.x + radius) continue;
        if (pos.z < c.min.z - radius || pos.z > c.max.z + radius) continue;
        const head = pos.y + height;
        if (head > c.min.y && prevY + height <= c.min.y + 0.02) { pos.y = c.min.y - height - 0.01; vel.y = 0; }
      }
    }
    if (pos.y < 0) { pos.y = 0; vel.y = 0; landed = true; } // dunes floor
    return landed;
  }

  player.update = function (dt) {
    if (!this.upgrades) this.upgrades = {}; // speeder shop state (boostTank, neonTrail)
    const k = this.keys;
    const sprint = k['ShiftLeft'] || k['ShiftRight'];
    if (!this.riding) { // vehicle modules own horizontal velocity when riding
      const speed = (sprint ? 8.6 : 5.2) * this.speedMul;
      const fwd = (k['KeyW'] || k['ArrowUp'] ? 1 : 0) - (k['KeyS'] || k['ArrowDown'] ? 1 : 0);
      let strafe = (k['KeyD'] || k['ArrowRight'] ? 1 : 0) - (k['KeyA'] || k['ArrowLeft'] ? 1 : 0);
      if (this.dirMode) {
        // directional mode: A/D turn the player, W/S walk — always face where you move
        if (strafe) {
          this.yaw -= strafe * dt * 2.6;
          strafe = 0; // consumed as turn input
        }
      }
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      let vx = (-sin * fwd + cos * strafe), vz = (-cos * fwd - sin * strafe);
      const len = Math.hypot(vx, vz) || 1;
      vx = vx / len * speed * (fwd || strafe ? 1 : 0);
      vz = vz / len * speed * (fwd || strafe ? 1 : 0);
      // weighty-but-responsive: slower response in air than on ground
      const accel = this.onGround ? 13 : 4.2;
      this.vel.x = lerp(this.vel.x, vx, 1 - Math.exp(-accel * dt));
      this.vel.z = lerp(this.vel.z, vz, 1 - Math.exp(-accel * dt));
    }
    this.vel.y -= 22 * dt;

    // coyote time + jump buffering
    this.coyote = this.onGround ? COYOTE : Math.max(0, this.coyote - dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (this.coyote > 0 && this.jumpBuf > 0) {
      this.vel.y = 8.6; this.onGround = false; this.coyote = 0; this.jumpBuf = 0;
      audio.blip(300, 520, 0.12, 'sine', 0.1);
    }

    const p = this.pos;
    p.x += this.vel.x * dt; collideAxis(ctx.colliders, p, this.radius, this.height, 0);
    p.z += this.vel.z * dt; collideAxis(ctx.colliders, p, this.radius, this.height, 2);
    p.y += this.vel.y * dt;
    const fallSpeed = -this.vel.y;
    const wasGrounded = this.onGround;
    this.onGround = resolveVertical(ctx.colliders, p, this.vel, this.radius, this.height, dt);
    // landing dip: impact-scaled camera dip, eases back over ~0.25s
    if (this.onGround && !wasGrounded && fallSpeed > 3) {
      this.dipAmp = clamp((fallSpeed - 3) / 14, 0.12, 1) * 0.09;
      this.dipAge = 0;
      audio.blip(clamp(150 + fallSpeed * 8, 150, 320), 90, 0.09, 'triangle', clamp(fallSpeed / 40, 0.04, 0.12));
    }
    this.dipAge += dt;

    // camera rig
    const movingWalk = (Math.abs(this.vel.x) + Math.abs(this.vel.z)) > 0.6 && this.onGround;
    const moving = movingWalk;
    this.bob += dt * (sprint ? 13 : 9.4) * (moving ? 1 : 0);
    const bobY = moving ? Math.sin(this.bob) * 0.045 : 0;
    const bobX = moving ? Math.cos(this.bob * 0.5) * 0.028 : 0;
    const dipT = clamp(1 - this.dipAge / DIP_RECOVER, 0, 1);
    camera.position.set(bobX, this.height + bobY - this.dipAmp * dipT * dipT, 0);
    camera.rotation.set(this.pitch, 0, Math.sin(this.bob * 0.5) * (moving ? 0.006 : 0));
    applyShake(camera, dt); // rotation offsets only — never position
    this.obj.position.copy(p);
    this.obj.rotation.y = this.yaw;

    // first-person body: legs swing with stride, arms counter-sway
    this.idleT = (this.idleT || 0) + dt;
    {
      const t2 = this.idleT;
      const riding = !!this.riding;
      const moving = movingWalk && !riding;
      const sw = moving ? Math.sin(this.bob) : 0;
      const amp = moving ? (sprint ? 0.62 : 0.44) : 0;
      const ease = amp > 0 ? 1 : Math.max(0, 1 - Math.abs(sw) * 3);
      legL.rotation.x = sw * amp;
      legR.rotation.x = -sw * amp;
      if (armPivots[0]) {
        armPivots[0].rotation.x = -sw * amp * 0.55 * ease + (moving ? 0 : 0.04);
        armPivots[1].rotation.x = sw * amp * 0.55 * ease + (moving ? 0 : 0.04);
        armPivots[0].position.y = -0.34 + (moving ? sw * 0.012 : Math.sin(t2 * 1.7) * 0.006);
        armPivots[1].position.y = -0.34 + (moving ? -sw * 0.012 : Math.sin(t2 * 1.7 + 1) * 0.006);
      }
    }

    // FOV kick while sprinting
    const targetFov = 72 + (sprint && moving ? 7 : 0);
    if (Math.abs(camera.fov - targetFov) > 0.05) { camera.fov = lerp(camera.fov, targetFov, 1 - Math.pow(0.001, dt)); camera.updateProjectionMatrix(); }
  };

  // ---------------- input ----------------
  // ---- input: pointer-lock mouse look WITH drag-to-look fallback ----
  let bound = false;
  function bindInput(domElement) {
    if (bound) return;               // guard against double-binding
    bound = true;
    window.addEventListener('keydown', e => {
      // Apple numpad arrows arrive as Numpad4/6/2/8 — alias them so the whole
      // movement + steering code sees them identically to the main arrow keys.
      const canonical = (e.code === 'Numpad4' ? 'ArrowLeft' :
                         e.code === 'Numpad6' ? 'ArrowRight' :
                         e.code === 'Numpad2' ? 'ArrowDown' :
                         e.code === 'Numpad8' ? 'ArrowUp' : e.code);
      player.keys[canonical] = player.keys[e.code] = true;
      if (canonical === 'Space' && !e.repeat) player.jumpBuf = JUMP_BUFFER;
      if (canonical === 'KeyM') { audio.muted = !audio.muted; hud.msg(audio.muted ? '🔇 Sound off' : '🔊 Sound on', 1200); }
      if (e.code === 'KeyT' && !e.repeat) {
        const toDay = currentTime < 0.2;
        ctx.setTime(toDay ? 0.84 : 0.04);
        hud.msg(toDay ? '☀️ Golden hour' : '✦ Starlight', 1800);
      }
      if (e.code === 'KeyH' && !e.repeat) {
        hud.msg('💡 ' + computeHint(), 6000);
        audio.pluck && audio.pluck(980);
      }
      if (e.code === 'KeyC' && !e.repeat) {
        player.dirMode = !player.dirMode;
        if (player.dirMode) player.mouseLookUsed = false;
        hud.msg(player.dirMode ? '🎮 Directional mode — A/D turn, W/S walk' : '🖱️ Mouse-look mode', 2200);
      }
      if (e.code === 'KeyE') { if (!player.riding) tryInteract(); }
      if (['Space', 'ArrowUp', 'ArrowDown', 'Numpad2', 'Numpad8'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      const code = (e.code === 'Numpad4' ? 'ArrowLeft' :
                    e.code === 'Numpad6' ? 'ArrowRight' :
                    e.code === 'Numpad2' ? 'ArrowDown' :
                    e.code === 'Numpad8' ? 'ArrowUp' : e.code);
      player.keys[code] = false;
    });

    let dragging = false;
    domElement.tabIndex = 0; // focusable — helps embedded webviews route keyboard
    domElement.addEventListener('mousedown', () => { dragging = true; audio.ensure(); domElement.focus && domElement.focus(); });
    window.addEventListener('mouseup', () => { dragging = false; });
    domElement.addEventListener('click', () => {
      domElement.focus && domElement.focus();
      // pointer lock is a bonus — embedded webviews often block it, so never depend on it
      try {
        if (!document.pointerLockElement && domElement.requestPointerLock) {
          const p = domElement.requestPointerLock();
          if (p && p.catch) p.catch(() => { /* drag-look still works */ });
        }
      } catch (e) { /* drag-look fallback active */ }
      audio.ensure();
    });
    document.addEventListener('mousemove', e => {
      const locked = document.pointerLockElement === domElement;
      if (!locked && !dragging) return;
      player.yaw -= e.movementX * 0.0023;
      player.pitch = clamp(player.pitch - e.movementY * 0.0023, -1.45, 1.45);
      player.mouseLookUsed = true; // mouse takes priority over dirMode turning
    });
  }

  function nearestInteractable() {
    let best = null, bd = Infinity;
    const pp = player.pos;
    for (const it of interactables) {
      const d = it.pos.distanceTo(pp);
      if (d < it.radius && d < bd) { bd = d; best = it; }
    }
    return best;
  }
  let currentIt = null;
  function tryInteract() { if (currentIt && currentIt.onUse) currentIt.onUse(currentIt); }

  // ---------------- Hints (H key): what should I do next? ----------------
  let hintIdx = 0;
  function bearing(dx, dz) {
    const d = Math.hypot(dx, dz);
    if (d < 1) return 'right here';
    let a = Math.atan2(dx, -dz); // 0 = north (-z), clockwise
    if (a < 0) a += Math.PI * 2;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(a / (Math.PI / 4)) % 8] + ', ' + Math.round(d) + 'm';
  }
  function computeHint() {
    const p = player.pos;
    const q = ctx.quest || {};
    const npc = i => (ctx.npcs[i] ? ctx.npcs[i].position : null);
    const to = (x, z) => bearing(x - p.x, z - p.z);
    const jarrow = npc(0), pella = npc(1), tetch = npc(5);
    if (player.riding) return 'Full throttle! Shift for the afterburner, E to dismount.';
    if (q.stage === 'offer') return 'Old Jarrow needs a hand — find him ' + (jarrow ? to(jarrow.x, jarrow.z) : 'among the vaporators') + '.';
    if (q.stage === 'fetch') return 'The hydro-wrench glints by the wrecked speeder — ' + to(-11.4, -12.2) + '.';
    if (q.stage === 'deliver') return 'Deliver the wrench to Jarrow — ' + (jarrow ? to(jarrow.x, jarrow.z) : 'back to the vaporators') + '.';
    if (q.tetchCache === 'fetch') return "Tetch's cache gleams in the west dunes — " + to(-20, -18) + '.';
    if (q.tetchCache === 'deliver') return 'Bring the cache to Tetch — ' + (tetch ? to(tetch.x, tetch.z) : 'by the wreck') + '.';
    if (!q.boots) {
      const need = 150 - studs.value;
      if (need <= 0) return 'You can afford Speeder Boots! Pella sells them ' + (pella ? to(pella.x, pella.z) : 'by the crates') + '.';
      return 'Need ' + need + ' more studs for Speeder Boots — follow stud trails, open mystery boxes, chat with locals.';
    }
    const tips = [
      'Try Starlight mode — press T.',
      'Five mystery boxes are hidden around the outpost. Keep an eye out.',
      'Scamper patrols the plaza — follow the little droid.',
      'Take the speeder out to the butte ring at dusk. Trust me.',
      'Everyone out here has more than one thing to say. Talk twice.',
    ];
    if (studs.powerGot < studs.powerTotal) {
      return 'Power studs glint gold across the frontier — ' + (studs.powerTotal - studs.powerGot) + ' still hidden. Check rooftops.';
    }
    if (ctx.getTime() < 0.2 && studs.crystalGot < studs.crystalTotal) {
      return 'Night crystals shimmer in the dunes — ' + (studs.crystalTotal - studs.crystalGot) + ' left, but they vanish at dawn (T).';
    }
    if (!ctx.achievements.includes('crystalAll')) tips.push('Crystals only appear at night — press T and hunt the cyan glow.');
    return tips[(hintIdx++) % tips.length];
  }

  // ---------------- main loop ----------------
  let running = false;
  let dustTrail = 0;
  const BUILD = '2026-08-25.e'; // bump on every behavioral change; shown in badge

  // --- on-screen perf badge + crash guard + local telemetry ---
  const badge = document.createElement('div');
  badge.style.cssText = 'position:fixed;left:10px;bottom:8px;z-index:30;font:11px/1.4 monospace;color:#ffd9a0;background:rgba(20,12,6,.55);padding:3px 8px;border-radius:6px;pointer-events:none;white-space:pre;';
  document.body.appendChild(badge);
  let teleAcc = 0, lastFrameAt = performance.now();
  function loopCrash(msg) {
    running = false;
    console.error('BRICK_LOOP_CRASH:', msg, new Error().stack);
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:auto 10% 18% 10%;z-index:60;background:#3a120a;color:#ffb09a;border:2px solid #ff7a5c;border-radius:10px;padding:14px;font:13px monospace;white-space:pre-wrap;';
    el.textContent = '⚠ Render loop stopped: ' + msg + '\n\nPress R nowhere — just reload the page. Report this text.';
    document.body.appendChild(el);
    try { navigator.sendBeacon('/telemetry', JSON.stringify({ kind: 'loopcrash', msg, t: Date.now(), pos: [player.pos.x, player.pos.z], renderer: window.BRICK_GLRENDERER })); } catch (e) {}
  }
  function frame() {
    if (!running) return;
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    try {
      adaptResolution(rawDt);
      ctx._fps = Math.round(perf.fps * 10) / 10;
      window.BRICK_PERF = { fps: ctx._fps, pixelRatio: perf.ratio };
      player.update(dt);
      updateShadowAnchor();
    // tactile sprint dust — rate-limited, pooled in fx.js
    dustTrail -= dt;
    if (ctx.fx && dustTrail <= 0 && (player.keys.ShiftLeft || player.keys.ShiftRight) && (Math.abs(player.vel.x) + Math.abs(player.vel.z) > 3.2) && player.onGround) {
      ctx.fx.sprintDust(player.pos.clone().setY(0.12));
      dustTrail = 0.10;
    }
    // studs animate + magnet + collect
    const pp = player.pos;
    for (let i = liveStuds.length - 1; i >= 0; i--) {
      const s = liveStuds[i];
      s.userData.t += dt * 3;
      s.rotation.y += dt * 3.4;
      const dx = pp.x - s.position.x, dy = (pp.y + 0.8) - s.position.y, dz = pp.z - s.position.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (!s.visible) continue; // hidden (e.g. day crystals) — no magnet, no pickup
      if (distSq < 5.3) {
        const d = Math.sqrt(distSq) || 1, pull = dt * (10 - d * 1.6);
        s.position.x += dx / d * pull * 6; s.position.y += dy / d * pull * 6; s.position.z += dz / d * pull * 6;
      } else {
        s.position.y += Math.sin(s.userData.t) * dt * 0.24;
      }
      if (distSq < 0.55) {
        collected++;
        const v = STUD_VALUE[s.userData.kind];
        collectedValue += v;
        if (s.userData.kind === 'power') {
          powerCollected++;
          hud.powerPop();
          fireAchievement('power1', 'First power stud!');
          if (POWER_TOTAL.n && powerCollected >= POWER_TOTAL.n) fireAchievement('powerAll', 'All ' + POWER_TOTAL.n + ' power studs — Master Collector!');
        }
        if (s.userData.kind === 'crystal') crystalCollected++;
        if (ctx.fx) ctx.fx.sparkle(s.position);
        audio.pluck(v >= 200 ? 1560 : v >= 50 ? 1320 : 1100);
        hud.studPop(collectedValue);
        studsGroup.remove(s); liveStuds.splice(i, 1);
      }
    }
    // interact prompt
    const it = nearestInteractable();
    if (it !== currentIt) { currentIt = it; hud.showInteract(it ? it.label : null); }
    for (const fn of frameFns) fn(dt, t);
      composer.render();
    } catch (err) {
      loopCrash(String(err && err.message || err) + '\n' + (err && err.stack ? err.stack.split('\n').slice(0, 4).join('\n') : ''));
      return;
    }
    // watchdog: detect total render-loop death (GPU stall / webview throttle)
    const now = performance.now();
    const gap = now - lastFrameAt;
    lastFrameAt = now;
    if (gap > 1500 && teleAcc >= 0) {
      // long stall: report once, keep running (don't kill the loop — it may recover)
      if (!window.__stallReported) {
        window.__stallReported = true;
        try { navigator.sendBeacon('/telemetry', JSON.stringify({ kind: 'stall', gap, t: Date.now(), pos: [player.pos.x, player.pos.z], renderer: window.BRICK_GLRENDERER })); } catch (e) {}
      }
    }
    // perf badge + local telemetry every ~2s
    teleAcc += dt;
    badge.textContent = BUILD + ' · ' + ctx._fps + ' fps · ' + (window.BRICK_PERFMODE || '?') + '\n' + String(window.BRICK_GLRENDERER || '?').slice(0, 42) + '\n' + player.pos.x.toFixed(0) + ', ' + player.pos.z.toFixed(0);
    if (teleAcc > 2) {
      teleAcc = 0;
      // local-dev telemetry only — silent no-op on any hosted (https) deployment
      if (location.protocol === 'http:' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
        try {
          fetch('/telemetry', { method: 'POST', body: JSON.stringify({
            kind: 'sample', build: BUILD, t: Date.now(), fps: ctx._fps, mode: window.BRICK_PERFMODE,
            renderer: window.BRICK_GLRENDERER, pos: [+player.pos.x.toFixed(1), +player.pos.z.toFixed(1)],
            drawCalls: renderer.info.render.calls,
            yaw: +player.yaw.toFixed(2), dirMode: !!player.dirMode, riding: !!player.riding,
          }) }).catch(() => {});
        } catch (e) {}
      }
    }
    if (running) requestAnimationFrame(frame);
  }

  const ctx = {
    scene, camera, renderer, composer, bloom,
    sun, hemi, fog: scene.fog,
    sunA, sunB, // twin-sun sprites (used by sky.js)
    clock,
    colliders: [], interactables, npcs: [],
    player, studs, hud, audio,
    quality: { pixelRatio: Math.min(window.devicePixelRatio, 2), shadows: true },
    rim, // exposed for day-cycle tuning
    onFrame(fn) { frameFns.push(fn); },
    onTime(fn) { timeListeners.push(fn); },
    setTime,
    getTime() { return currentTime; },
    fireAchievement,
    get achievements() { return achievements; },
    shake(intensity = 0.5, duration = 0.35) {
      // trauma-based: intensity 0..1, quadratic falloff, rotation-only offsets
      const add = clamp(intensity, 0, 1);
      trauma = clamp(Math.max(trauma, add), 0, 1);
      traumaDecay = 1 / Math.max(0.05, duration);
    },
    start() {
      if (running) return;
      running = true;
      bindInput(renderer.domElement);
      setTime(opts.timeOfDay !== undefined ? opts.timeOfDay : 0.84);
      clock.start();
      if (opts.autostart) {
        hud.start();
      } else {
        $('playBtn').addEventListener('click', () => {
          hud.start();
          audio.ensure();
          try {
            const p = renderer.domElement.requestPointerLock();
            if (p && p.catch) p.catch(() => { /* drag-look fallback covers embedded webviews */ });
          } catch (e) { /* ignore — game still fully playable */ }
        }, { once: true });
      }
      requestAnimationFrame(frame); // ONE loop, started exactly once
      window.BRICK_READY = true;
    },
  };

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  });

  return ctx;
}
