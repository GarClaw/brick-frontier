// Headless screenshot harness for BRICK FRONTIER.
// Usage: node test/shoot.js [--out shots/name.png] [--views "yaw,pitch;x,y,z;t=0.84"]
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
function arg(name, def) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; }
const OUT = arg('--out', 'shots/boot.png');
const PORT = parseInt(arg('--port', '8737'), 10);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0];
  if (p === '/') p = '/index.html';
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  const file = path.join(ROOT, p);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto('http://127.0.0.1:' + PORT + '/index.html?autostart&t=' + (arg('--t', '0.84')), { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction('window.BRICK_READY === true', { timeout: 20000 });
  // let a few frames render
  await new Promise(r => setTimeout(r, parseFloat(arg('--wait', '2500'))));

  // optional camera placement: --pose "x,y,z,yawDeg,pitchDeg"
  const pose = arg('--pose', null);
  if (pose) {
    const [x, y, z, yaw, pitch] = pose.split(',').map(Number);
    await page.evaluate((x, y, z, yaw, pitch) => {
      const c = window.BRICK_CTX;
      c.player.teleport(x, y, z, yaw); c.player.pitch = pitch * Math.PI / 180;
    }, x, y, z, yaw, pitch);
    await new Promise(r => setTimeout(r, 700));
  }

  await page.screenshot({ path: path.resolve(ROOT, OUT) });

  // optional sustained-fps measurement
  let fps = null;
  if (args.includes('--fps')) {
    fps = await page.evaluate(() => new Promise(res => {
      let n = 0; const t0 = performance.now();
      (function tick() { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(Math.round(n / ((performance.now() - t0) / 1000))); })();
    }));
  }

  const stats = await page.evaluate(() => {
    const c = window.BRICK_CTX;
    let meshes = 0, mats = new Set(), geos = new Set();
    if (c) c.scene.traverse(o => { if (o.isMesh || o.isInstancedMesh) { meshes++; if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m.uuid)); geos.add(o.geometry && o.geometry.uuid); } });
    return {
      errors: window.BRICK_ERRORS,
      drawCalls: c ? c.renderer.info.render.calls : -1,
      meshes, uniqueMaterials: mats.size,
      fps: c && c._fps ? c._fps : null,
      studs: c ? c.studs.collected : -1,
      pos: c ? [c.player.pos.x.toFixed(1), c.player.pos.y.toFixed(1), c.player.pos.z.toFixed(1)] : null,
    };
  });
  console.log(JSON.stringify({ out: OUT, errors: errors.concat(stats.errors), drawCalls: stats.drawCalls, meshes: stats.meshes, uniqueMaterials: stats.uniqueMaterials, studs: stats.studs, pos: stats.pos, fps }, null, 1));

  await browser.close();
  server.close();
  const fatal = errors.length > 0 || stats.errors.length > 0;
  process.exit(fatal ? 1 : 0);
})().catch(e => { console.error('HARNESS FAIL:', e.message); process.exit(2); });
