// Character lab: renders the cast in a controlled studio scene.
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/test/charlab.html';
  fs.readFile(path.join(ROOT, p), (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'text/plain' });
    res.end(data);
  });
});
(async () => {
  await new Promise(r => server.listen(8751, r));
  const browser = await puppeteer.launch({ headless: 'new',
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message)));
  await page.goto('http://127.0.0.1:8751/', { waitUntil: 'domcontentloaded', timeout: 20000 });
  try { await page.waitForFunction('window.__ready === true', { timeout: 12000 }); }
  catch (e) { console.log(JSON.stringify({ ready: false, errors })); await browser.close(); server.close(); process.exit(1); }
  await new Promise(r => setTimeout(r, 2500));
  // NUMERIC connectivity check: head must overlap torso, torso must overlap hip/legs
  const conn = await page.evaluate(() => {
    return import('../src/characters/characters.js').then(mod => {
      const g = window.__npc0;
      const box = n => mod.partBox(g, n);
      const b = { head: box('head'), torso: box('torso'), hip: box('hip'), legL: box('legL'), legR: box('legR') };
      const overlapY = (a, c) => a && c && a.max.y >= c.min.y - 0.005 && a.min.y <= c.max.y + 0.005;
      return {
        head_torso: overlapY(b.head, b.torso),
        torso_hip: overlapY(b.torso, b.hip),
        hip_legs: overlapY(b.hip, b.legL) && overlapY(b.hip, b.legR),
        headY: b.head && [b.head.min.y.toFixed(2), b.head.max.y.toFixed(2)],
        torsoY: b.torso && [b.torso.min.y.toFixed(2), b.torso.max.y.toFixed(2)],
        hipY: b.hip && [b.hip.min.y.toFixed(2), b.hip.max.y.toFixed(2)],
        legY: b.legL && [b.legL.min.y.toFixed(2), b.legL.max.y.toFixed(2)],
      };
    });
  });
  await page.screenshot({ path: path.join(ROOT, 'shots/charlab.png') });
  console.log(JSON.stringify({ ready: true, errors, conn }));
  await browser.close(); server.close();
})().catch(e => { console.error('HARNESS FAIL:', e.message); process.exit(2); });
