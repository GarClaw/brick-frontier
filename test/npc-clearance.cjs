// Verify NPCs don't intersect world colliders after spawn-time depenetration.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8745;
http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d);
  });
}).listen(PORT, () => {
  (async () => {
    const browser = await puppeteer.launch({
      headless: 'new',
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + PORT + '/index.html?autostart', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction('window.BRICK_READY === true', { timeout: 20000 });
    const rep = await page.evaluate(() => {
      const R = 0.68;
      return window.BRICK_CTX.npcs.map((npc, i) => {
        const p = npc.position;
        let worst = Infinity, hits = 0;
        for (const c of window.BRICK_CTX.colliders) {
          if (p.y + 1.7 <= c.min.y || p.y >= c.max.y - 0.04) continue;
          const cx = Math.max(c.min.x, Math.min(p.x, c.max.x));
          const cz = Math.max(c.min.z, Math.min(p.z, c.max.z));
          const d = Math.hypot(p.x - cx, p.z - cz);
          if (d < R) hits++;
          worst = Math.min(worst, d);
        }
        return { npc: i, x: +p.x.toFixed(2), z: +p.z.toFixed(2), penetrating: hits, clearance: +worst.toFixed(2) };
      });
    });
    console.log(JSON.stringify(rep, null, 1));
    await browser.close(); process.exit(rep.some(r => r.penetrating > 0) ? 1 : 0);
  })();
});
