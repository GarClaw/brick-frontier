// BRICK FRONTIER — golden-hour sky dome: gradient + rose band + dithering +
// procedural starfield that fades in at dusk. Orchestrator-built.
import * as THREE from '../lib/three.module.js';

const VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_Position.z = gl_Position.w * 0.99999; // push to far plane, behind everything
  }
`;

const FRAG = /* glsl */`
  varying vec3 vDir;
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uRose;
  uniform vec3 uSunDir;
  uniform float uStars;

  float hash(vec2 p) {
    p = fract(p * vec2(443.897, 441.423));
    p += dot(p, p.yx + 19.19);
    return fract((p.x + p.y) * p.x);
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, -0.08, 1.0);

    // vertical gradient: horizon -> mid -> zenith
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
    col = mix(col, uZenith, smoothstep(0.22, 0.75, h));

    // rose band hugging the horizon
    float band = exp(-pow(abs(h - 0.035) * 16.0, 2.0));
    col = mix(col, uRose, band * 0.55);

    // warm glow toward the sun azimuth near the horizon
    float sunAmt = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 3.0);
    float lowGlow = exp(-max(h, 0.0) * 5.5);
    col += vec3(1.0, 0.55, 0.25) * sunAmt * lowGlow * 0.55;

    // below-horizon fade to haze so ground fog blends seamlessly
    col = mix(col, uHorizon * 0.92, smoothstep(0.02, -0.08, h));

    // stars: hashed cells, only strong enough when uStars > 0, fade near horizon
    if (uStars > 0.01 && h > 0.14) {
      vec2 sp = d.xz / (d.y + 0.38) * 34.0;
      vec2 cell = floor(sp);
      float star = step(0.988, hash(cell));
      float tw = 0.62 + 0.38 * sin(hash(cell.yx) * 40.0);
      float core = star * tw * uStars * smoothstep(0.14, 0.45, h);
      col += vec3(0.9, 0.94, 1.0) * core * 1.25;
    }

    // ordered dithering kills gradient banding
    float dith = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    col += dith;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function buildSkyDome(ctx) {
  const { scene } = ctx;

  const uniforms = {
    uZenith: { value: new THREE.Color('#2a3c66') },
    uMid: { value: new THREE.Color('#c97b8a') },
    uHorizon: { value: new THREE.Color('#ffb367') },
    uRose: { value: new THREE.Color('#ff9a8a') },
    uSunDir: { value: new THREE.Vector3(-1, 0.18, -0.35).normalize() },
    uStars: { value: 0.65 },
  };

  // ---------- IMAGE-BASED LIGHTING: bake the sky into scene.environment ----------
  // This is what makes every MeshStandardMaterial read as glossy ABS plastic.
  let lastBakeT = -99;
  function bakeEnvironment(t01, duskiness) {
    if (Math.abs(t01 - lastBakeT) < 0.04 && lastBakeT >= 0) return;
    lastBakeT = t01;
    try {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
      const g = cv.getContext('2d');
      // vertical gradient matching the dome
      const grad = g.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#' + uniforms.uZenith.value.getHexString());
      grad.addColorStop(0.45, '#' + uniforms.uMid.value.getHexString());
      grad.addColorStop(0.72, '#' + uniforms.uHorizon.value.getHexString());
      grad.addColorStop(1, '#8a6a4a');
      g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
      // sun hotspot (drives specular highlights)
      const sd = uniforms.uSunDir.value;
      const sx = ((Math.atan2(sd.z, sd.x) / (Math.PI * 2)) + 0.5) * 512;
      const sy = (1 - Math.max(0.02, Math.min(0.98, sd.y))) * 128;
      const rg = g.createRadialGradient(sx, sy, 4, sx, sy, 110);
      rg.addColorStop(0, 'rgba(255,240,220,' + (1.15 - duskiness * 0.35) + ')');
      rg.addColorStop(1, 'rgba(255,200,140,0)');
      g.fillStyle = rg;
      g.fillRect(sx - 120, sy - 120, 240, 240);
      // wrap-around second sun for twin-sun feel
      const sx2 = (sx + 256) % 512;
      const rg2 = g.createRadialGradient(sx2, sy + 14, 4, sx2, sy + 14, 80);
      rg2.addColorStop(0, 'rgba(255,250,235,0.85)');
      rg2.addColorStop(1, 'rgba(255,210,150,0)');
      g.fillStyle = rg2;
      g.fillRect(sx2 - 96, sy - 82, 192, 192);
      const tex = new THREE.CanvasTexture(cv);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      const pmrem = new THREE.PMREMGenerator(ctx.renderer);
      const rt = pmrem.fromEquirectangular(tex);
      if (!scene.environment) {
        scene.environment = rt.texture;
      } else {
        scene.environment.dispose?.();
        scene.environment = rt.texture;
      }
      pmrem.dispose(); tex.dispose();
    } catch (e) { /* env lighting is enhancement only */ }
  }

  // soft warm bounce so shadows aren't pitch black
  const bounce = new THREE.AmbientLight(0xffd9b0, 0.24);
  scene.add(bounce);

  // ---------- DUST MOTES: drifting golden particles catching the light ----------
  const DUST_N = 420;
  const dustGeo = new THREE.BufferGeometry();
  const dpos = new Float32Array(DUST_N * 3);
  const dseed = new Float32Array(DUST_N);
  for (let i = 0; i < DUST_N; i++) {
    const r = 6 + Math.sqrt(Math.random()) * 26;
    const a = Math.random() * Math.PI * 2;
    dpos[i * 3] = Math.cos(a) * r;
    dpos[i * 3 + 1] = 0.15 + Math.random() * 4.2;
    dpos[i * 3 + 2] = Math.sin(a) * r;
    dseed[i] = Math.random() * 100;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dustCv = document.createElement('canvas'); dustCv.width = dustCv.height = 32;
  const dg = dustCv.getContext('2d');
  const dgr = dg.createRadialGradient(16, 16, 1, 16, 16, 15);
  dgr.addColorStop(0, 'rgba(255,225,180,0.85)');
  dgr.addColorStop(1, 'rgba(255,200,140,0)');
  dg.fillStyle = dgr; dg.fillRect(0, 0, 32, 32);
  const dustMat = new THREE.PointsMaterial({
    size: 0.09, map: new THREE.CanvasTexture(dustCv), transparent: true,
    opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);
  ctx.onFrame((dt, t) => {
    // drift with wind + gentle bob; keep field centered on player
    const p = ctx.player.pos;
    dust.position.set(p.x, 0, p.z);
    const arr = dustGeo.attributes.position.array;
    for (let i = 0; i < DUST_N; i++) {
      arr[i * 3] += Math.sin(t * 0.4 + dseed[i]) * dt * 0.22 + dt * 0.35;
      arr[i * 3 + 1] += Math.sin(t * 0.7 + dseed[i] * 2.1) * dt * 0.12;
      if (arr[i * 3] > 30) arr[i * 3] -= 60;
    }
    dustGeo.attributes.position.needsUpdate = true;
  });

  const geo = new THREE.SphereGeometry(620, 32, 18);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  // keep the dome centered on the player and follow sun azimuth for the glow
  ctx.onFrame(() => {
    dome.position.copy(ctx.player.pos);
  });

  // day-cycle retune driven by engine's setTime
  const ZEN_DAY = new THREE.Color('#3d6fb0'), ZEN_DUSK = new THREE.Color('#232f52'), ZEN_NIGHT = new THREE.Color('#07122b');
  const MID_DAY = new THREE.Color('#a8c4e0'), MID_DUSK = new THREE.Color('#c97b8a'), MID_NIGHT = new THREE.Color('#24345a');
  const HOR_DAY = new THREE.Color('#ffd9a0'), HOR_DUSK = new THREE.Color('#ffb367'), HOR_NIGHT = new THREE.Color('#68486a');
  function tune(t01, duskiness) {
    const night = THREE.MathUtils.clamp((duskiness - 0.62) / 0.20, 0, 1);
    uniforms.uZenith.value.copy(ZEN_DAY).lerp(ZEN_DUSK, duskiness).lerp(ZEN_NIGHT, night);
    uniforms.uMid.value.copy(MID_DAY).lerp(MID_DUSK, duskiness).lerp(MID_NIGHT, night);
    uniforms.uHorizon.value.copy(HOR_DAY).lerp(HOR_DUSK, duskiness).lerp(HOR_NIGHT, night);
    uniforms.uRose.value.setHSL(0.02 + 0.03 * (1 - duskiness), 0.85, 0.66 - 0.13 * duskiness);
    uniforms.uStars.value = Math.max(0, duskiness - 0.42) * 2.8;
    if (ctx.sun) {
      const sd = ctx.sun.position.clone().normalize();
      uniforms.uSunDir.value.copy(sd);
    }
  }
  if (ctx.onTime) ctx.onTime((t01, duskiness) => { bakeEnvironment(t01, duskiness); tune(t01, duskiness); });
  else { tune(0.84, 0.8); bakeEnvironment(0.84, 0.8); }

  // shrink sun sprite halos (they were blowing out the horizon)
  for (const s of [ctx.sunA, ctx.sunB]) {
    if (!s) continue;
    s.scale.multiplyScalar(0.55);
    if (s.material) s.material.opacity = Math.min(s.material.opacity ?? 1, 0.55);
  }

  return { dome, uniforms };
}
