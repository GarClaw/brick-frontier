// BRICK FRONTIER — shared materials library (glossy ABS-plastic LEGO look).
// Contract: MeshStandardMaterial roughness ~0.25–0.45, procedural CanvasTextures only,
// module-level caches, seeded randomness, backward-compatible exports:
//   MAT, studTexture(), makeStud(mat), brickBox(w,h,d,mat,studsTop)  (+ srand helper)
import * as THREE from '../lib/three.module.js';

// ------------------------------------------------------------------
// Deterministic RNG — contract rule 5 (no bare Math.random for content)
// ------------------------------------------------------------------
export function srand(seed = 1) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------------
// Canvas plumbing
// ------------------------------------------------------------------
function canvas2d(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return [cv, cv.getContext('2d')];
}
const _texCache = new Map();
function cachedTex(key, build) {
  let t = _texCache.get(key);
  if (!t) { t = build(); _texCache.set(key, t); }
  return t;
}

// ------------------------------------------------------------------
// Core ABS plastic factory — every molded part shares the speckle
// roughness map + micro-normal so big surfaces never read dead-flat.
// ------------------------------------------------------------------
const SPECKLE = speckleRoughness();   // hoisted fn decls — safe pre-definition
const PNORM = plasticNormal();

function m(color, rough = 0.32, metal = 0, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({
    color,
    roughness: rough,
    metalness: metal,
    roughnessMap: metal > 0.5 ? null : SPECKLE,   // brushed metals stay clean
    normalMap: PNORM,
    normalScale: new THREE.Vector2(0.16, 0.16),
    envMapIntensity: 0.55, // sky.js may install scene.environment; subtle sheen
  }, extra));
}

// Palette anchors — official LEGO colors (contract "visual bar").
export const MAT = {};
MAT.red      = m(0xc4281b);
MAT.yellow   = m(0xf5cd2f);
MAT.blue     = m(0x0055bf);
MAT.sand     = m(0xdec69c, 0.66, 0, { map: sandGrain(26, 26) });
MAT.tan      = m(0xe4cd9e, 0.60, 0, { map: sandGrain(10, 10) });
MAT.gray     = m(0x9ba3a8);
MAT.darkGray = m(0x6d6e68);
MAT.white    = m(0xf4f4f4);
MAT.brown    = m(0x7b5d41);

// Extended set — metals, rubber, trans elements.
MAT.steel     = m(0xa8adb2, 0.38, 0.85, { roughnessMap: null, envMapIntensity: 0.9 });
MAT.gold      = m(0xe6b84c, 0.30, 0.9, { roughnessMap: null, envMapIntensity: 1.15 });
MAT.silver    = m(0xd6d7d6, 0.28, 0.9, { roughnessMap: null, envMapIntensity: 1.0 });
MAT.rubber    = m(0x1b1b1b, 0.92, 0, { roughnessMap: null, normalScale: new THREE.Vector2(0.3, 0.3) });
MAT.transOrange = m(0xff8a1e, 0.08, 0, {
  transparent: true, opacity: 0.5, depthWrite: false,
  emissive: 0xff8a1e, emissiveIntensity: 0.22, side: THREE.DoubleSide,
});
MAT.transBlue = m(0x88c8ff, 0.08, 0, {
  transparent: true, opacity: 0.48, depthWrite: false,
  emissive: 0x88c8ff, emissiveIntensity: 0.18, side: THREE.DoubleSide,
});
MAT.glass = m(0xd4ecf2, 0.06, 0, {
  transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide,
});

// Convenience factory for one-off colored parts (world/characters agents):
// still shares the global texture maps so GPU memory stays flat.
export function plastic(colorHex, opts = {}) {
  return m(colorHex, opts.rough ?? 0.32, opts.metal ?? 0, opts.extra || {});
}

// ------------------------------------------------------------------
// Stud-top micro texture (bump): faint mold ring + injection noise
// ------------------------------------------------------------------
export function studTexture() {
  return cachedTex('studBump', () => {
    const S = 128;
    const [cv, g] = canvas2d(S, S);
    g.fillStyle = '#808080';
    g.fillRect(0, 0, S, S);
    // soft raised dome center + rim groove, like an injected stud cap
    const rg = g.createRadialGradient(52, 52, 4, 64, 64, 60);
    rg.addColorStop(0, '#a8a8a8');
    rg.addColorStop(0.55, '#8c8c8c');
    rg.addColorStop(0.82, '#6f6f6f'); // circumferential groove
    rg.addColorStop(1, '#909090');
    g.fillStyle = rg;
    g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
    // fine mold speckle
    const rnd = srand(77);
    for (let i = 0; i < 260; i++) {
      const v = 110 + ((rnd() * 50) | 0);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect((rnd() * S) | 0, (rnd() * S) | 0, 1, 1);
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

// ------------------------------------------------------------------
// Plastic speckle ROUGHNESS map (green channel drives roughnessMap):
// mid-gray base = molded sheen; darker flecks = glossier swirl marks,
// lighter flecks = microscopic matte pits. Multiplies material.roughness.
// ------------------------------------------------------------------
export function speckleRoughness() {
  return cachedTex('speckleRough', () => {
    const S = 256;
    const [cv, g] = canvas2d(S, S);
    g.fillStyle = '#b4b4b4';
    g.fillRect(0, 0, S, S);
    const rnd = srand(1337);
    // faint horizontal flow lines from injection molding
    for (let i = 0; i < 26; i++) {
      const y = (rnd() * S) | 0, v = 168 + ((rnd() * 24) | 0);
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + rnd() * 6 - 3); g.stroke();
    }
    // speckle flecks
    for (let i = 0; i < 900; i++) {
      const bright = rnd() < 0.5;
      const v = bright ? 200 + ((rnd() * 40) | 0) : 120 + ((rnd() * 40) | 0);
      g.fillStyle = `rgba(${v},${v},${v},${0.5 + rnd() * 0.5})`;
      const r = 0.6 + rnd() * 1.7;
      g.beginPath(); g.arc(rnd() * S, rnd() * S, r, 0, Math.PI * 2); g.fill();
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

// ------------------------------------------------------------------
// SAND GRAIN color-detail map — near-white so material.color keeps the
// palette hue while grain/ripples survive (multiplied as `map`).
// ------------------------------------------------------------------
export function sandGrain(rx = 1, ry = 1) {
  return cachedTex('sandGrain' + rx + 'x' + ry, () => {
    const S = 512;
    const [cv, g] = canvas2d(S, S);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, S, S);
    const rnd = srand(90210);
    // broad soft blotches (dune patchiness)
    for (let i = 0; i < 60; i++) {
      const x = rnd() * S, y = rnd() * S, r = 30 + rnd() * 90;
      const v = 232 + ((rnd() * 18) | 0);
      const rg = g.createRadialGradient(x, y, 2, x, y, r);
      rg.addColorStop(0, `rgba(${v},${v - 4},${v - 12},0.35)`);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // wind ripple streaks
    g.globalAlpha = 0.16;
    for (let i = 0; i < 90; i++) {
      const y = rnd() * S, v = 205 + ((rnd() * 35) | 0);
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = 1 + rnd() * 2;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(S * 0.33, y + rnd() * 14 - 7, S * 0.66, y + rnd() * 14 - 7, S, y + rnd() * 10 - 5);
      g.stroke();
    }
    g.globalAlpha = 1;
    // dense grain pixels
    for (let i = 0; i < 26000; i++) {
      const v = 216 + ((rnd() * 39) | 0);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect((rnd() * S) | 0, (rnd() * S) | 0, 1, 1);
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

// ------------------------------------------------------------------
// Brick-face MICRO-NORMAL map — tileable bump noise so large flat walls
// read as molded plastic instead of dead-flat CG surfaces.
// ------------------------------------------------------------------
export function plasticNormal() {
  return cachedTex('plasticNormal', () => {
    const S = 256;
    const [cv, g] = canvas2d(S, S);
    const img = g.createImageData(S, S);
    const rnd = srand(4242);
    // value-noise heightfield: coarse octaves + fine grain
    const coarse = [];
    for (let i = 0; i < 64 * 64; i++) coarse.push(rnd());
    const sample = (x, y) => {
      const xi = ((x / 4) | 0) % 64, yi = ((y / 4) | 0) % 64;
      const fx = (x % 4) / 4, fy = (y % 4) / 4;
      const xj = (xi + 1) % 64, yj = (yi + 1) % 64;
      const sm = t => t * t * (3 - 2 * t);
      const a = coarse[yi * 64 + xi], b = coarse[yi * 64 + xj];
      const c = coarse[yj * 64 + xi], d = coarse[yj * 64 + xj];
      return a + (b - a) * sm(fx) + (c - a) * sm(fy) + (a - b - c + d) * sm(fx) * sm(fy);
    };
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        // finite-difference normal from the heightfield
        const hL = sample(x > 0 ? x - 1 : S - 1, y), hR = sample((x + 1) % S, y);
        const hU = sample(x, y > 0 ? y - 1 : S - 1), hD = sample(x, (y + 1) % S);
        const strength = 1.1;
        let nx = (hL - hR) * strength, ny = (hD - hU) * strength, nz = 1;
        const il = 1 / Math.hypot(nx, ny, nz);
        const k = (y * S + x) * 4;
        img.data[k] = (nx * il * 0.5 + 0.5) * 255;
        img.data[k + 1] = (ny * il * 0.5 + 0.5) * 255;
        img.data[k + 2] = (nz * il * 0.5 + 0.5) * 255;
        img.data[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

// ------------------------------------------------------------------
// Studs — chamfered lathe profile (beveled ABS feel), shared geometry
// ------------------------------------------------------------------
let _studGeo = null;
export function studGeometry() {
  if (!_studGeo) {
    // r=0.24 h=0.18 on unit brick pitch, slight top chamfer
    const P = [
      [0.200, 0.000], [0.240, 0.010], [0.240, 0.130],
      [0.232, 0.162], [0.196, 0.180], [0.000, 0.180],
    ].map(p => new THREE.Vector2(p[0], p[1]));
    _studGeo = new THREE.LatheGeometry(P, 18);
    _studGeo.computeBoundingSphere(); // InstancedMesh culling requires it
  }
  return _studGeo;
}

export function makeStud(mat) {
  const mesh = new THREE.Mesh(studGeometry(), mat || MAT.gray);
  mesh.castShadow = true;
  return mesh;
}

// ------------------------------------------------------------------
// brickBox(w,h,d,mat,studsTop) — studded brick group (shared geos/mats)
// ------------------------------------------------------------------
const _boxGeo = new THREE.BoxGeometry(1, 1, 1);
const _m4 = new THREE.Matrix4();

export function brickBox(w, h, d, mat, studsTop = true) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(_boxGeo, mat);
  body.scale.set(w, h, d);
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);

  if (studsTop && h > 0.15) {
    const nx = Math.max(1, Math.round(w / 0.8));
    const nz = Math.max(1, Math.round(d / 0.8));
    if (nx * nz <= 40) {
      const sx = w / nx, sz = d / nz;
      const y = h / 2 + 0.09;
      const place = (i, j) => [-w / 2 + (i + 0.5) * sx, y, -d / 2 + (j + 0.5) * sz];
      if (nx * nz >= 10) {
        // one draw call for big grids (perf budget rule 4)
        const sGeo = studGeometry();
        if (!sGeo.boundingSphere) sGeo.computeBoundingSphere();
        const inst = new THREE.InstancedMesh(sGeo, mat || MAT.gray, nx * nz);
        let k = 0;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          _m4.makeTranslation(...place(i, j));
          inst.setMatrixAt(k++, _m4);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.castShadow = true;
        g.add(inst);
      } else {
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const s = makeStud(mat);
          s.position.set(...place(i, j));
          g.add(s);
        }
      }
    }
  }
  return g;
}
