// BRICK FRONTIER — minimap: scrolling world map with compass ring, player arrow,
// NPC dots and POI markers. Canvas 2D overlay, updated ~10Hz. Zero GPU cost.
const RANGE = 42;          // metres from player shown at map edge
const SIZE = 168;          // px

export function initMinimap(ctx) {
  const cv = document.createElement('canvas');
  cv.width = SIZE; cv.height = SIZE;
  cv.style.cssText = 'position:fixed;top:14px;right:14px;z-index:25;border-radius:50%;' +
    'border:2px solid rgba(255,205,63,.45);box-shadow:0 4px 18px rgba(0,0,0,.5);background:#241509;';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  const POIS = [
    { x: -6, z: 2, c: '#ffd27a', r: 3 },     // vaporators (Jarrow)
    { x: 5.5, z: 4, c: '#7ab8ff', r: 3 },    // Pella's crates
    { x: -8, z: -8, c: '#ff8a5c', r: 3.4 },  // wreck
    { x: -11, z: -13, c: '#b0e0ff', r: 2.6 },// speeder
    { x: 12, z: -14, c: '#c8ffb0', r: 3 },   // landing pad
    { x: -10, z: 8, c: '#ffa0d0', r: 2.6 },  // cantina
  ];

  function draw() {
    const p = ctx.player.pos;
    const yaw = ctx.player.yaw; // rotate map so up = facing? No — keep north-up for compass clarity
    g.clearRect(0, 0, SIZE, SIZE);
    // backdrop rings
    g.strokeStyle = 'rgba(255,220,150,.16)';
    for (let rr = 1; rr <= 3; rr++) {
      g.beginPath(); g.arc(SIZE / 2, SIZE / 2, (SIZE / 2 - 6) * rr / 3, 0, 7); g.stroke();
    }
    const toMap = (wx, wz) => [SIZE / 2 + (wx - p.x) * (SIZE / 2 - 8) / RANGE,
                               SIZE / 2 + (wz - p.z) * (SIZE / 2 - 8) / RANGE];

    // ground stud texture hint: faint grid every 12m aligned to world
    g.fillStyle = 'rgba(255,220,150,.10)';
    for (let gx = Math.floor((p.x - RANGE) / 12) * 12; gx < p.x + RANGE; gx += 12) {
      for (let gz = Math.floor((p.z - RANGE) / 12) * 12; gz < p.z + RANGE; gz += 12) {
        const [mx, my] = toMap(gx, gz);
        if (mx > 4 && mx < SIZE - 4 && my > 4 && my < SIZE - 4) g.fillRect(mx - 1, my - 1, 2, 2);
      }
    }

    // POIs (clamped to rim with dimming when out of range)
    for (const poi of POIS) {
      let [mx, my] = toMap(poi.x, poi.z);
      let off = false;
      const d = Math.hypot(mx - SIZE / 2, my - SIZE / 2);
      if (d > SIZE / 2 - 9) {
        const a = Math.atan2(my - SIZE / 2, mx - SIZE / 2);
        mx = SIZE / 2 + Math.cos(a) * (SIZE / 2 - 9);
        my = SIZE / 2 + Math.sin(a) * (SIZE / 2 - 9);
        off = true;
      }
      g.globalAlpha = off ? 0.45 : 1;
      g.fillStyle = poi.c;
      g.beginPath(); g.arc(mx, my, poi.r, 0, 7); g.fill();
      g.globalAlpha = 1;
    }

    // NPCs as white dots
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (const n of ctx.npcs) {
      const [mx, my] = toMap(n.position.x, n.position.z);
      if (Math.hypot(mx - SIZE / 2, my - SIZE / 2) > SIZE / 2 - 6) continue;
      g.beginPath(); g.arc(mx, my, 2.2, 0, 7); g.fill();
    }

    // player arrow at centre, pointing along yaw
    g.save();
    g.translate(SIZE / 2, SIZE / 2);
    g.rotate(-yaw); // yaw is CCW around Y in three.js; canvas is CW on screen
    g.fillStyle = '#ffe98a';
    g.strokeStyle = 'rgba(90,55,0,.9)'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath();
    g.fill(); g.stroke();
    g.restore();

    // compass letters — north-up map so N is always top
    g.font = 'bold 10px Trebuchet MS'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd27a';
    g.fillText('N', SIZE / 2, 9); g.fillText('S', SIZE / 2, SIZE - 9);
    g.fillText('W', 9, SIZE / 2); g.fillText('E', SIZE - 9, SIZE / 2);
  }

  draw();
  setInterval(draw, 100);
}
