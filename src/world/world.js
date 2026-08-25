// BRICK FRONTIER — world.js : the explorable frontier outpost.
// Sections: ground/dunes, outpost plaza, vaporator farm, cantina dome,
// wrecked speeder, landing pad + starship, butte ring, stud trails, mystery boxes.
// Draw-call discipline: instanced batches per material for repeated parts.
import * as THREE from '../lib/three.module.js';
import { MAT, makeStud, brickBox } from './materials.js';

// ---------- deterministic rng (contract: no bare Math.random for placed content) ----------
let _seed = 1337;
function rnd() { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; }
function rr(a, b) { return a + (b - a) * rnd(); }
function ri(a, b) { return Math.floor(rr(a, b + 0.999)); }

// ---------- shared geometries ----------
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  stud: new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  dome: new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  mound: new THREE.SphereGeometry(1, 14, 9),
  disc: new THREE.CylinderGeometry(0.5, 0.5, 0.12, 16),
};

// ---------- instanced batcher ----------
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const batches = new Map();
function inst(key, geo, mat, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
  let b = batches.get(key);
  if (!b) { b = { geo, mat, list: [] }; batches.set(key, b); }
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  b.list.push(new THREE.Matrix4().compose(_p, _q, _s));
}
// chunky brick (instanced) — returns nothing; add collider separately when solid
function brick(key, mat, x, y, z, w, h, d, ry = 0) {
  inst('b:' + key, G.box, mat, x, y + h / 2, z, w, h, d, ry);
}
function flushBatches(scene) {
  for (const b of batches.values()) {
    // guarantee culling bounds exist — InstancedMesh.computeBoundingSphere
    // assumes geometry.boundingSphere is already populated
    if (b.geo && typeof b.geo.computeBoundingSphere === 'function' && !b.geo.boundingSphere) b.geo.computeBoundingSphere();
    const im = new THREE.InstancedMesh(b.geo, b.mat, b.list.length);
    if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere();
    for (let i = 0; i < b.list.length; i++) im.setMatrixAt(i, b.list[i]);
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true; im.receiveShadow = true;
    scene.add(im);
  }
  batches.clear();
}

// ---------- extra world materials (module singletons) ----------
const M = {};
function m(color, rough = 0.4, metal = 0) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); }
function initMats() {
  if (M.sandDark) return;
  M.sandDark = m(0xc9a877, 0.75);      // dunes shadow tone
  M.sandDeep = m(0xb08d5a, 0.8);       // butte rock
  M.sandLight = m(0xeed9ae, 0.7);      // dune crest
  M.orange = m(0xd6762c, 0.4);         // accent
  M.darkTan = m(0x8a6d4b, 0.6);
  M.pipe = m(0x5a5f66, 0.45, 0.35);    // metal pipe
  M.glow = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xff9a3c, emissiveIntensity: 2.2, roughness: 0.4 });
  M.glowBlue = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x3fa7ff, emissiveIntensity: 2.4, roughness: 0.3 });
  M.lamp = new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffc36b, emissiveIntensity: 1.6, roughness: 0.5 });
  M.window = m(0x27313d, 0.25, 0.1);   // dark glass
  M.door = m(0x3a2e22, 0.6);
}

// ---------- colliders ----------
let COLS = null;
function col(x, z, w, d, h, y = 0) {
  COLS.push({ min: new THREE.Vector3(x - w / 2, y, z - d / 2), max: new THREE.Vector3(x + w / 2, y + h, z + d / 2) });
}

// ================= SECTIONS =================
const DUNE_POS = []; // kept so trails/boxes can avoid dunes
function ground(scene) {
  // base sand disc
  const floorGeo = new THREE.CircleGeometry(170, 48);
  const pos = floorGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const r = Math.hypot(x, y);
    const amp = Math.min(1, Math.max(0, (r - 26) / 20)); // flat near plaza
    pos.setZ(i, amp * (Math.sin(x * 0.11) * Math.cos(y * 0.13) * 0.9 + Math.sin(x * 0.31 + y * 0.17) * 0.4));
  }
  floorGeo.computeVertexNormals();
  const floor = new THREE.Mesh(floorGeo, M.sandDark);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.06;
  floor.receiveShadow = true;
  scene.add(floor);

  // dune mounds (instanced flattened spheres) — keep clear of POI yards
  const avoid = [[0, 0, 16], [-20, 6, 10], [16, 8, 10], [0, -24, 12], [-8, -8, 8]];
  function blocked(x, z) { for (const a of avoid) if (Math.hypot(x - a[0], z - a[1]) < a[2]) return true; return false; }
  let placed = 0, tries = 0;
  while (placed < 46 && tries++ < 400) {
    const ang = rr(0, Math.PI * 2), rad = rr(24, 95);
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    if (blocked(x, z)) continue;
    const w = rr(6, 16), h = rr(1.2, 3.6) * (rad > 60 ? 1.35 : 1);
    inst('duneA', G.mound, rnd() < 0.5 ? M.sandLight : M.sandDark, x, -0.25, z, w, h, w * rr(0.7, 1.1), rr(0, Math.PI));
    DUNE_POS.push([x, z]);
    placed++;
  }
  // low rolling mounds along the walk corridors (visual only, shallow)
  for (let i = 0; i < 14; i++) {
    const ang = rr(0, Math.PI * 2), rad = rr(18, 34);
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    if (blocked(x, z)) continue;
    inst('duneB', G.mound, M.sandDark, x, -0.55, z, rr(4, 8), rr(0.5, 0.9), rr(4, 8), rr(0, Math.PI));
  }

  // studded sand: LEGO baseplate studs across the open desert floor.
  // Two instanced batches (~1.4k total) — one draw call each. Height follows
  // the same terrain formula as the base disc so studs sit ON the sand;
  // plaza ring (r<15.5) is skipped: the paved plates already carry studs.
  {
    const studCols = [M.sandLight, M.sandDark];
    for (let ci = 0; ci < studCols.length; ci++) {
      for (let i = ci; i < 1400; i += 2) {
        const ang = rr(0, Math.PI * 2), rad = rr(4, 118);
        const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
        if (rad < 15.5 || blocked(x, z)) continue;
        const amp = Math.min(1, Math.max(0, (rad - 26) / 20));
        const y = -0.06 + amp * (Math.sin(x * 0.11) * Math.cos(z * 0.13) * 0.9 + Math.sin(x * 0.31 + z * 0.17) * 0.4);
        const s = rr(0.5, 0.85);
        inst('gndstud' + ci, G.stud, studCols[ci], x, y + s * 0.075, z, s, rr(0.6, 1), s, rr(0, Math.PI));
      }
    }
  }

  // scattered rocks / pebble clusters
  for (let i = 0; i < 38; i++) {
    const ang = rr(0, Math.PI * 2), rad = rr(14, 90);
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    if (blocked(x, z)) continue;
    const s = rr(0.3, 1.4);
    inst('rock', G.box, rnd() < 0.6 ? M.darkTan : MAT.gray, x, s * 0.28, z, s * rr(1, 1.8), s * 0.62, s * rr(0.8, 1.5), rr(0, Math.PI));
    if (rnd() < 0.6) inst('rock', G.box, M.darkTan, x + rr(-1.5, 1.5), s * 0.14, z + rr(-1.5, 1.5), s * 0.7, s * 0.3, s * 0.6, rr(0, Math.PI));
  }
}

function plaza(scene) {
  // paved square: 3x3 studded plates
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    inst('pz:plate', G.box, (i + j) % 2 ? MAT.tan : M.darkTan, i * 6.05, 0.06, j * 6.05, 5.95, 0.12, 5.95);
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++)   // STUD FIELD on every tile
      inst('pz:s', G.stud, (i + j) % 2 ? MAT.tan : M.darkTan, i * 6.05 - 2.4 + a * 1.2, 0.19, j * 6.05 - 2.4 + b * 1.2, 0.6, 1, 0.6);
  }
  // festival pennant arcs across the plaza (saturated LEGO accent pops)
  const PENN = [MAT.red, MAT.blue, MAT.yellow, M.orange];
  let pk = 0;
  for (const [ax, az, bx, bz] of [[-6.5, 3.5, 0.5, 6.8], [6.8, -3.2, -0.5, -6.4], [-6.5, -6.4, 6.8, 3.5]]) {
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      const sag = Math.sin(t * Math.PI) * 0.5;
      inst('pn' + (pk++), G.box, PENN[k % 4], ax + (bx - ax) * t, 2.86 - sag, az + (bz - az) * t, 0.07, 0.44, 0.58);
    }
  }

  // --- outpost house (SW corner of plaza) ---
  const hx = -4.5, hz = -3.5, hw = 5.2, hd = 4.4, hh = 2.7;
  brick('h:back', MAT.tan, hx, 0, hz - hd / 2, hw, hh, 0.35);          // back wall
  brick('h:left', MAT.tan, hx - hw / 2, 0, hz, 0.35, hh, hd);
  // front wall split for doorway
  brick('h:fL', MAT.tan, hx - hw / 2 + 0.95, 0, hz + hd / 2, 1.9, hh, 0.35);
  brick('h:fR', MAT.tan, hx + hw / 2 - 0.85, 0, hz + hd / 2, 1.7, hh, 0.35);
  brick('h:fTop', MAT.tan, hx, 2.05, hz + hd / 2, hw, 0.65, 0.35);     // lintel
  col(hx, hz + hd / 2 - 0.2, hw, 0.4, hh);
  // right wall w/ window hole
  brick('h:rLow', MAT.tan, hx + hw / 2, 0, hz, 0.35, 1.0, hd);
  brick('h:rTop', MAT.tan, hx + hw / 2, 1.9, hz, 0.35, hh - 1.9, hd);
  brick('h:rWin', M.window, hx + hw / 2, 1.42, hz, 0.1, 0.8, 1.5);
  col(hx + hw / 2, hz, 0.4, hd, hh);
  col(hx, hz - hd / 2, hw, 0.4, hh);
  // roof slab + stud field
  brick('h:roof', MAT.red, hx, hh, hz, hw + 0.5, 0.3, hd + 0.5);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++)
    inst('h:rs', G.stud, MAT.red, hx - hw / 2 + 0.55 + i * (hw / 5.6), hh + 0.38, hz - hd / 2 + 0.55 + j * (hd / 4.6), 0.55, 1, 0.55);
  // awning over door: posts + tilted canopy
  brick('h:poleL', M.pipe, hx - 1.2, 0, hz + hd / 2 + 1.15, 0.12, 2.3, 0.12);
  brick('h:poleR', M.pipe, hx + 1.2, 0, hz + hd / 2 + 1.15, 0.12, 2.3, 0.12);
  inst('h:awn', G.box, M.orange, hx, 2.42, hz + hd / 2 + 0.62, 3.4, 0.12, 1.7, 0, -0.28);
  // door (open, leaning)
  inst('h:door', G.box, M.door, hx + 0.55, 1.0, hz + hd / 2 + 0.32, 0.9, 2.0, 0.09, 0.5);

  // --- crate cluster (NE) ---
  const cx0 = 4.2, cz0 = 3.4;
  const crateCols = [MAT.blue, MAT.red, MAT.yellow];
  for (let i = 0; i < 7; i++) {
    const s = rr(0.75, 1.25), lx = cx0 + rr(-1.6, 1.6), lz = cz0 + rr(-1.4, 1.4), ly = i < 4 ? s / 2 : s / 2 + rr(1.1, 1.3);
    inst('cr:' + i, G.box, crateCols[i % 3], lx, ly, lz, s, s, s, ri(0, 3) * Math.PI / 2);
    if (rnd() < 0.7) inst('crs:' + i, G.stud, crateCols[(i + 1) % 3], lx, ly + s / 2 + 0.08, lz, 0.5, 1, 0.5);
  }
  col(cx0, cz0, 3.6, 3.2, 2.2);

  // --- lamp posts ---
  for (const [lx, lz] of [[-6.5, 3.5], [6.8, -3.2], [0.5, 6.8]]) {
    inst('lp', G.cyl, M.pipe, lx, 1.5, lz, 0.14, 3, 0.14);
    inst('lpa', G.box, M.pipe, lx, 2.95, lz, 0.7, 0.1, 0.1);
    inst('lpb', G.disc, M.lamp, lx + 0.33, 2.82, lz, 0.5, 1.6, 0.5);
  }

  // --- antenna mast ---
  inst('am', G.cyl, M.pipe, -0.5, 3.4, -6.4, 0.16, 6.8, 0.16);
  inst('am1', G.box, M.pipe, -0.5, 5.6, -6.4, 1.6, 0.08, 0.08);
  inst('am2', G.box, M.pipe, -0.5, 6.3, -6.4, 1.0, 0.08, 0.08);
  inst('am3', G.disc, M.glowBlue, -0.5, 6.85, -6.4, 0.44, 1.4, 0.44);
}

function farm(scene) {
  // two rows of moisture vaporators west of plaza
  const rows = [{ z: -5.5, xs: [-15, -17.8, -20.6, -23.4] }, { z: 5.5, xs: [-15, -17.8, -20.6, -23.4] }];
  for (const row of rows) {
    // manifold pipe along the row
    brick('fm', M.pipe, -19.2, 0.5, row.z, 11.5, 0.22, 0.22);
    for (const tx of row.xs) {
      brick('fb', M.darkTan, tx, 0, row.z, 1.7, 0.9, 1.7);                       // footing
      inst('fv', G.cyl, MAT.gray, tx, 3.6, row.z, 0.92, 5.4, 0.92);              // tower body
      for (let f = 0; f < 7; f++)                                                 // cooling fins
        inst('ff' + f, G.disc, f % 2 ? M.pipe : MAT.gray, tx, 1.7 + f * 0.72, row.z, 2.35 - Math.abs(f - 3) * 0.18, 0.42, 2.35 - Math.abs(f - 3) * 0.18);
      inst('fc', G.dome, MAT.gray, tx, 6.35, row.z, 0.55, 0.55, 0.55);            // cap
      inst('fg', G.disc, M.glowBlue, tx, 6.72, row.z, 0.3, 0.9, 0.3);             // beacon
      inst('fr', G.cyl, M.pipe, tx + 0.95, 0.85, row.z, 0.13, 1.2, 0.13);         // riser
      col(tx, row.z, 1.7, 1.7, 6.6);
    }
  }
  // cross manifolds to plaza line
  brick('fx1', M.pipe, -14.2, 0.5, 0, 0.22, 0.22, 11.4);
  brick('fx2', M.pipe, -14.2, 0.5, 0, 2.4, 0.22, 0.22);
  // pump house at row end
  const px = -25.6, pz = 0;
  brick('ph:b', M.darkTan, px, 0, pz, 2.6, 1.9, 2.2);
  brick('ph:r', MAT.blue, px, 1.9, pz, 2.9, 0.26, 2.5);
  inst('ph:w', G.box, M.window, px + 1.32, 1.1, pz, 0.06, 0.6, 0.9);
  inst('ph:d', G.box, M.door, px - 1.31, 0.7, pz, 0.07, 1.4, 0.85);
  inst('ph:l', G.disc, M.lamp, px, 2.25, pz + 0.9, 0.36, 1.2, 0.36);
  col(px, pz, 2.7, 2.3, 2.2);
}

function cantina(scene) {
  const cx = 16, cz = 0;
  // cylindrical drum wall with doorway gap
  const R = 4.6, H = 2.9;
  inst('cd', G.cyl, MAT.tan, cx, H / 2, cz, R * 2, H, R * 2);
  // colliders follow the VISUAL wall (R=4.6) and leave a real 1.9m doorway on
  // the plaza-facing (west) side — the old single undersized box created a
  // hidden walkable ring that trapped players between visuals and collision.
  const T = 2.4; // wall thickness used for collision boxes
  const GAP = 1.3; // half-width of the doorway — generous for kids + speeder dismounts
  col(cx + (R - T / 2), cz, T, R * 2, H);                       // east wall
  col(cx, cz - (R - T / 2), R * 2 - T, T, H);                   // north wall
  col(cx, cz + (R - T / 2), R * 2 - T, T, H);                   // south wall
  const segD = R - GAP; // west wall segments flanking the door gap
  col(cx - (R - T / 2), cz - (GAP + segD / 2), T, segD, H);     // west, south of door
  col(cx - (R - T / 2), cz + (GAP + segD / 2), T, segD, H);     // west, north of door
  // door swung OPEN against the west wall (hinged at the south jamb) — reads
  // as "come in" instead of a shut panel kids try to walk through
  brick('cdf', M.door, cx - R - 0.75, 0, cz - (GAP + 0.55), 0.32, 2.35, 1.55, 1.15);
  brick('cdfT', M.darkTan, cx - R - 0.02, 2.45, cz, 0.36, H - 2.45, GAP * 2 + 0.3);
  // warm glow spilling from the open door marks the entrance
  inst('cdglow', G.disc, M.lamp, cx - R + 0.15, 1.6, cz, 1.9, 0.12, 2.4);
  inst('cdl', G.disc, M.lamp, cx - R - 0.12, 2.62, cz, 0.42, 1.2, 0.42);
  // dome roof (scaled) + finial
  inst('cdo', G.dome, M.orange, cx, H, cz, R * 1.06, R * 0.72, R * 1.06);
  inst('cdn', G.cyl, M.pipe, cx, H + R * 0.72, cz, 0.14, 1.15, 0.14);
  inst('cdb', G.disc, M.glowBlue, cx, H + R * 0.72 + 0.6, cz, 0.34, 1.1, 0.34);
  // roof stud ring
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    inst('crs' + i, G.stud, M.orange, cx + Math.cos(a) * R * 0.72, H + R * 0.5, cz + Math.sin(a) * R * 0.52, 0.5, 1, 0.5);
  }
  // string lights: two sagging runs of emissive studs on pipe posts
  for (const [sx, sz, ex, ez] of [[cx - R - 2.5, cz + 5.2, cx + R + 2.5, cz + 5.2], [cx - R - 2.5, cz - 5.2, cx + R + 2.5, cz - 5.2]]) {
    brick('slp1', M.pipe, sx, 0, sz, 0.12, 2.6, 0.12);
    brick('slp2', M.pipe, ex, 0, ez, 0.12, 2.6, 0.12);
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const lx = sx + (ex - sx) * t, lz = sz + (ez - sz) * t;
      const sag = Math.sin(t * Math.PI) * 0.45;
      inst('slb' + k, G.disc, k % 2 ? M.lamp : M.glow, lx, 2.55 - sag, lz, 0.26, 0.85, 0.26);
    }
  }
  // patio barrels + bench facing the sunset side
  for (let i = 0; i < 4; i++) {
    const bx = cx + rr(-2, 2), bz = cz + 6.4 + rr(0, 1.2);
    inst('bar' + i, G.cyl, MAT.brown, bx, 0.55, bz, 1.0, 1.1, 1.0);
    inst('bars' + i, G.disc, M.darkTan, bx, 1.16, bz, 0.95, 0.9, 0.95);
  }
  col(cx, cz + 6.8, 4.6, 1.4, 1.2);
}

function pad(scene) {
  const px = 0, pz = -24;
  // octagonal landing pad: chunky slab + hazard stripe border
  inst('pd', G.cyl, MAT.gray, px, 0.18, pz, 13.5, 0.36, 13.5, Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 16;
    inst('phz' + i, G.box, M.orange, px + Math.cos(a) * 6.35, 0.42, pz + Math.sin(a) * 6.35, 2.1, 0.1, 0.62, -a);
  }
  // center H marker
  brick('pH1', M.darkTan, px - 1.6, 0.36, pz, 0.7, 0.06, 5.2);
  brick('pH2', M.darkTan, px + 1.6, 0.36, pz, 0.7, 0.06, 5.2);
  brick('pH3', M.darkTan, px, 0.36, pz, 2.5, 0.06, 0.7);
  // approach lights toward plaza
  for (let k = 0; k < 5; k++) inst('pal' + k, G.disc, M.glowBlue, px, 0.5, pz + 8.2 + k * 2.2, 0.34, 0.8, 0.34);

  // --- the brick starship ---
  const sx = px, sz = pz + 1.2, sy = 1.55;
  // fuselage: stacked tapered bricks
  inst('sf1', G.box, MAT.white, sx, sy, sz, 3.0, 0.75, 6.4);
  inst('sf2', G.box, MAT.white, sx, sy + 0.72, sz + 0.3, 2.3, 0.6, 5.0);
  inst('snose', G.box, MAT.red, sx, sy + 0.1, sz - 3.6, 1.7, 0.5, 1.5);
  // cockpit canopy
  inst('sck', G.box, M.window, sx, sy + 1.05, sz - 1.5, 1.5, 0.55, 1.6, 0, 0.12);
  // STUD FIELDS on the fuselage roof (LEGO-ness!)
  for (let r = 0; r < 2; r++) for (let c = 0; c < 7; c++)
    inst('sfs' + r + c, G.stud, MAT.white, sx - 0.55 + r * 1.1, sy + 1.12, sz - 2.2 + c * 0.82, 0.72, 1, 0.72);
  // wings (S-foils open) + red stripes + wing-top studs
  inst('swL', G.box, MAT.white, sx - 3.1, sy + 0.28, sz + 0.8, 4.2, 0.22, 2.1, 0, 0, 0.16);
  inst('swR', G.box, MAT.white, sx + 3.1, sy + 0.28, sz + 0.8, 4.2, 0.22, 2.1, 0, 0, -0.16);
  inst('ssL', G.box, MAT.red, sx - 4.9, sy + 0.32, sz + 1.1, 0.9, 0.24, 1.5, 0, 0, 0.16);
  inst('ssR', G.box, MAT.red, sx + 4.9, sy + 0.32, sz + 1.1, 0.9, 0.24, 1.5, 0, 0, -0.16);
  for (let c = 0; c < 5; c++) {
    const wxo = sx - 4.6 + c * 0.95;
    inst('swsL' + c, G.stud, MAT.white, wxo, sy + 0.52, sz + 0.9, 0.62, 1, 0.62, 0, 0, 0.16);
    inst('swsR' + c, G.stud, MAT.white, -wxo + sx * 2, sy + 0.52, sz + 0.9, 0.62, 1, 0.62, 0, 0, -0.16);
  }
  // astromech socket behind cockpit
  inst('sr2', G.cyl, MAT.gray, sx - 0.85, sy + 0.98, sz - 0.4, 0.42, 0.7, 0.42);
  inst('sr2d', G.dome, M.glowBlue, sx - 0.85, sy + 1.28, sz - 0.4, 0.34, 0.34, 0.34);
  // engines + glow
  for (const s of [-1, 1]) {
    inst('se' + s, G.cyl, MAT.gray, sx + s * 2.1, sy + 0.25, sz + 3.4, 0.85, 2.2, 0.85, 0, Math.PI / 2);
    inst('seg' + s, G.disc, M.glowBlue, sx + s * 2.1, sy + 0.25, sz + 4.55, 0.66, 1.5, 0.66, 0, Math.PI / 2);
    inst('sew' + s, G.cyl, MAT.red, sx + s * 2.1, sy + 0.25, sz + 2.35, 0.92, 0.5, 0.92, 0, Math.PI / 2);
  }
  // chunkier landing gear w/ wide feet pads
  for (const [gx, gz] of [[-1.7, -2.2], [1.7, -2.2], [0, 2.6]]) {
    inst('sg' + gx + '_' + gz, G.cyl, M.pipe, sx + gx, 0.78, sz + gz, 0.38, 1.15, 0.38);
    inst('sgr' + gx + '_' + gz, G.disc, M.darkTan, sx + gx, 0.36, sz + gz, 1.25, 0.75, 1.25);
  }
  col(px, pz, 12.4, 11.4, 0.5);           // pad edge is low; ship body above
  col(sx, sz + 1.2, 3.4, 6.8, 2.4, 0.5);  // fuselage block
}

function wrecks(scene) {
  const wx = -8, wz = -8;
  // half-buried cargo speeder, nose down, listing to port
  const hull = new THREE.Group();
  hull.position.set(wx, 0.35, wz);
  hull.rotation.set(-0.38, 0.65, 0.17);
  scene.add(hull);
  _e.set(hull.rotation.x, hull.rotation.y, hull.rotation.z);
  function hp(key, mat, x, y, z, w, h, d) {
    _q.setFromEuler(_e); _p.set(x, y, z).applyQuaternion(_q).add(hull.position); _s.set(w, h, d);
    let b = batches.get('wk:' + key);
    if (!b) { b = { geo: G.box, mat, list: [] }; batches.set('wk:' + key, b); }
    b.list.push(new THREE.Matrix4().compose(_p, _q, _s));
  }
  hp('hull', M.orange, 0, 0.55, 0, 2.6, 1.0, 5.6);
  hp('deck', M.darkTan, 0, 1.08, -0.3, 2.2, 0.18, 4.4);
  hp('cab', M.window, 0, 1.35, -1.7, 1.9, 0.7, 1.1);
  hp('stripe', MAT.white, 0, 0.86, 0.6, 2.62, 0.16, 1.2);
  // scattered spilled cargo crates around it
  for (let i = 0; i < 5; i++) {
    const cxs = wx + rr(-3.4, 3.4), czs = wz + rr(-3.4, 3.4);
    const s = rr(0.5, 0.9);
    inst('wc' + i, G.box, i % 2 ? MAT.brown : M.darkTan, cxs, s * 0.4, czs, s, s, s, rr(0, Math.PI));
  }
  // one engine pod torn off nearby, still glowing faintly
  inst('weng', G.cyl, MAT.gray, wx + 3.6, 0.4, wz + 2.6, 0.7, 1.6, 0.7, 0, Math.PI / 2);
  inst('wengg', G.disc, M.glow, wx + 4.45, 0.4, wz + 2.6, 0.5, 1.1, 0.5, 0, Math.PI / 2);
  col(wx, wz, 5.2, 6.2, 1.6);
}

function buttes(scene) {
  // ring of stacked-slab mesas, radius 55-80
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + rr(-0.1, 0.1);
    const rad = rr(56, 80);
    const bx = Math.cos(a) * rad, bz = Math.sin(a) * rad;
    const layers = ri(4, 7);
    let y = 0, w = rr(9, 17), d = rr(8, 15);
    for (let l = 0; l < layers; l++) {
      const h = rr(1.6, 3.2) * (1 - l * 0.06);
      inst('bt' + i + ':' + l, G.box, l % 2 ? M.sandDeep : M.sandLight, bx, y + h / 2, bz, w, h, d, rr(-0.09, 0.09));
      y += h;
      w *= rr(0.78, 0.92); d *= rr(0.78, 0.92);
    }
    // cap stone
    inst('btc' + i, G.box, M.darkTan, bx, y + 0.35, bz, w * 1.05, 0.7, d * 1.05, rr(-0.05, 0.05));
    col(bx, bz, w * 1.6, d * 1.6, Math.min(y, 12));
  }
}

function trails(ctx) {
  // stud trails linking POIs: spawn->plaza->farm, plaza->cantina, plaza->pad, plaza->wreck
  function line(ax, az, bx, bz, n, kind) {
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      ctx.studs.spawn(new THREE.Vector3(
        ax + (bx - ax) * t + Math.sin(t * 7) * 0.35,
        0.72 + Math.sin(t * Math.PI) * 0.28,
        az + (bz - az) * t + Math.cos(t * 5) * 0.35,
      ), kind);
    }
  }
  line(0, 12.5, 0, 7, 6, 'silver');          // spawn -> plaza
  line(-7, 0, -13.5, 0, 8, 'silver');        // plaza -> farm gate
  line(-14.5, 0, -24.5, 0.5, 10, 'gold');    // farm -> pump house (gold reward line)
  line(7, 0, 12.5, 0.5, 7, 'silver');        // plaza -> cantina
  line(0, -7, 0, -18, 8, 'silver');          // plaza -> pad approach
  line(-3, -5, -6.5, -6.8, 5, 'gold');       // plaza -> wreck
  line(4.5, 4.5, 12, 6, 5, 'silver');        // plaza -> patio
}

function boxes(ctx) {
  const SPOTS = [
    { x: -24.5, z: 3.2, msg: '"Farm-fresh power cells. Don\'t tell Jarrow."' },
    { x: 15.5, z: 8.6, msg: 'Someone stashed their tips under the patio.' },
    { x: 5.5, z: -19.5, msg: 'A pilot\'s emergency kit — still sealed.' },
    { x: -4.6, z: -10.8, msg: 'Salvage from the wreck. Barely scorched!' },
  ];
  for (const s of SPOTS) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(G.box, M.orange);
    body.scale.set(1.15, 0.85, 1.15); body.position.y = 0.43;
    const lid = new THREE.Mesh(G.box, MAT.red);
    lid.scale.set(1.25, 0.22, 1.25); lid.position.y = 0.94;
    const stud = new THREE.Mesh(G.stud, MAT.red);
    stud.scale.set(1.4, 1.4, 1.4); stud.position.y = 1.1;
    body.castShadow = lid.castShadow = true;
    body.receiveShadow = true;
    g.add(body, lid, stud);
    g.position.set(s.x, 0, s.z);
    g.rotation.y = rr(0, Math.PI * 2);
    ctx.scene.add(g);
    ctx._worldBobs.push({ obj: stud, y0: 1.1, ph: rr(0, 6.28) });

    ctx.interactables.push({
      pos: new THREE.Vector3(s.x, 0.8, s.z), radius: 2.4, label: 'Open mystery box',
      onUse: () => {
        ctx.hud.msg(s.msg, 3600);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          ctx.studs.spawn(new THREE.Vector3(s.x + Math.cos(a) * 0.4, 1.3 + Math.sin(i * 2.1) * 0.4, s.z + Math.sin(a) * 0.4), i % 4 === 0 ? 'blue' : i % 2 ? 'gold' : 'silver');
        }
        try { ctx.shake && ctx.shake(0.22, 0.25); } catch (e) {}
        try { ctx.audio.pluck && ctx.audio.pluck(1400); } catch (e) {}
        g.visible = false;
      },
    });
  }
}

// ================= ENTRY =================
function addLampLights(ctx) {
  // A handful of real point lights, kept intentionally sparse for performance.
  const lamps = [[-6.15, 2.72, 3.5], [7.13, 2.72, -3.2], [0.83, 2.72, 6.8], [11.4, 2.58, 1.7]];
  const lights = lamps.map(([x, y, z]) => {
    const light = new THREE.PointLight(0xffa95c, 0.18, 7.5, 2);
    light.position.set(x, y, z);
    ctx.scene.add(light);
    return light;
  });
  ctx.onTime((t01, duskiness) => {
    for (const l of lights) l.intensity = 0.10 + duskiness * 1.55;
    M.lamp.emissiveIntensity = 0.45 + duskiness * 4.0;
    M.glow.emissiveIntensity = 0.8 + duskiness * 3.0;
    M.glowBlue.emissiveIntensity = 0.9 + duskiness * 3.2;
  });
}

export function buildWorld(ctx) {
  initMats();
  COLS = ctx.colliders;
  const scene = ctx.scene;
  ctx._worldBobs = [];   // ready BEFORE sections use it
  ground(scene);
  plaza(scene);
  farm(scene);
  cantina(scene);
  pad(scene);
  wrecks(scene);
  buttes(scene);
  trails(ctx);
  boxes(ctx);
  if (!new URLSearchParams(location.search).has('no_lamps') && !window.BRICK_PERFMODE?.includes('low')) addLampLights(ctx);
  flushBatches(scene);

  // gentle bob for floating collectibles
  const bobs = [];
  ctx.onFrame((dt, t) => {
    for (const b of bobs) { b.obj.position.y = b.y0 + Math.sin(t * 2 + b.ph) * 0.12; b.obj.rotation.y = t * 0.6 + b.ph; }
  });
  ctx._worldBobs = bobs; // sections push {obj,y0,ph}
}
