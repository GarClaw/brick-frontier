// E2E: stand next to Scamper (the patrol mouse droid) past his wave timer.
// Before the fix this crashed the render loop with "reading 'rotation' of null".
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8758;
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
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + PORT + '/?autostart', {waitUntil:'domcontentloaded'});
    await page.waitForFunction('window.BRICK_READY === true');
    // teleport right onto Scamper's spawn and camp there
    await page.evaluate(() => window.BRICK_CTX.player.teleport(4.5, 0.2, -3, 90));
    // waveAt is 4–12s at spawn; wait well past it, sampling loop liveness
    let minFps = 999, alive = true;
    for (let i = 0; i < 16; i++) {
      await new Promise(r => setTimeout(r, 1000));
      const s = await page.evaluate(() => ({ fps: window.BRICK_PERF.fps, errs: window.BRICK_ERRORS.length }));
      if (s.fps && s.fps < minFps) minFps = s.fps;
      if (s.errs > 0) { alive = false; break; }
    }
    console.log(JSON.stringify({ minFps, alive, errors: errors.slice(0, 3) }));
    if (!alive || errors.length) throw new Error('loop died near Scamper: ' + errors.join('; '));
    console.log('PASS — survived Scamper proximity, no null-rotation crash');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
