// Repro: simulate real walking (held keys + mouse look) and watch for loop death.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8753;
http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d);
  });
}).listen(PORT, async () => {
  try {
    const browser = await puppeteer.launch({headless:'new', executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--no-sandbox','--disable-gpu','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
    await page.goto('http://127.0.0.1:' + PORT + '/?autostart', {waitUntil:'domcontentloaded'});
    await page.waitForFunction('window.BRICK_READY === true');
    // frame heartbeat: BRICK_PERF is rewritten every frame
    await page.evaluate(() => { window.__frames = 0; const orig = window.BRICK_CTX; });

    // walk forward ~3s with mouse wiggling (like a player)
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 10; i++) {
      await page.mouse.move(400 + i * 20, 300 + (i % 2) * 15);
      await new Promise(r => setTimeout(r, 300));
      const snap = await page.evaluate(() => ({
        fps: window.BRICK_PERF && window.BRICK_PERF.fps,
        pos: [window.BRICK_CTX.player.pos.x, window.BRICK_CTX.player.pos.z].map(v => +v.toFixed(1)),
        errs: (window.BRICK_ERRORS || []).slice(-3),
      }));
      console.log('t+' + ((i + 1) * 0.3).toFixed(1) + 's', JSON.stringify(snap));
    }
    await page.keyboard.up('KeyW');
    // final state
    const final = await page.evaluate(() => ({
      errs: window.BRICK_ERRORS || [],
      pos: [window.BRICK_CTX.player.pos.x, window.BRICK_CTX.player.pos.z],
      perf: window.BRICK_PERF,
    }));
    console.log('FINAL:', JSON.stringify(final));
    console.log('captured errors:', JSON.stringify(errors.slice(0, 10), null, 1));
    await browser.close();
    process.exit(errors.length ? 1 : 0);
  } catch (e) { console.error('REPRO FAIL:', e.message); process.exit(2); }
});
