// Audit NPCs: mesh counts + any mesh with an invalid material (the bug we fixed).
const { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8743;
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'text/plain' }); res.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(PORT, r));
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + PORT + '/index.html?autostart', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.BRICK_READY === true', { timeout: 20000 });
  const report = await page.evaluate(() => {
    return window.BRICK_CTX.npcs.map((npc, i) => {
      let total = 0, badMaterial = [];
      npc.traverse(o => {
        if (o.isMesh) {
          total++;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          if (!o.material || mats.some(m => !m || typeof m === 'number')) {
            badMaterial.push(o.name || o.geometry.type);
          }
        }
      });
      return { npc: i, pos: npc.position.toArray().map(v => Math.round(v)), meshes: total, badMaterial };
    });
  });
  console.log(JSON.stringify(report, null, 1));
  await browser.close(); server.close();
})().catch(e => { console.error('AUDIT FAIL:', e.message); process.exit(2); });
