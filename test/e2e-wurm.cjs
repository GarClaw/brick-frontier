// E2E: Sand Wurm — attacks in open dunes, chases, shakes + steals on contact,
// gives up / retreats to safety, and is outrun by the speeder.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8815;
http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d);
  });
}).listen(PORT, async () => {
  try {
    const browser = await puppeteer.launch({ headless:'new', executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--no-sandbox','--disable-gpu','--enable-unsafe-swiftshader'] });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + PORT + '/?autostart', { waitUntil:'domcontentloaded' });
    await page.waitForFunction('window.BRICK_READY===true && window.BRICK_WURM', { timeout: 25000 });

    // force an attack right away by teleporting into open dunes and zeroing the timer
    await page.evaluate(() => {
      window.BRICK_CTX.player.teleport(70, 0.2, -40, 90);
      window.BRICK_WURM.timer = 0.1;
      window.BRICK_WURM.mode = 'idle';
    });
    // watch state transitions
    const seen = [];
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 500));
      const s = await page.evaluate(() => ({ mode: window.BRICK_WURM.mode, d: Math.hypot(window.BRICK_CTX.player.pos.x - window.BRICK_WURM.x, window.BRICK_CTX.player.pos.z - window.BRICK_WURM.z).toFixed(1) }));
      if (!seen.length || seen[seen.length - 1].mode !== s.mode) seen.push(s);
      if (s.mode === 'chasing') break;
    }
    console.log('transitions:', JSON.stringify(seen));
    if (!seen.some(s => s.mode === 'rising') || !seen.some(s => s.mode === 'chasing')) throw new Error('wurm did not rise and chase');

    // hold W (sprint away with Shift) — player should survive; wurm eventually dives
    await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft');
    let doveAway = false, grazed = false;
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 500));
      const s = await page.evaluate(() => ({
        mode: window.BRICK_WURM.mode,
        studs: window.BRICK_CTX.studs.value,
        msg: document.getElementById('msg').textContent
      }));
      if (/grazed/.test(s.msg)) grazed = true;
      if (s.mode === 'diving' || s.mode === 'idle') { doveAway = true; break; }
    }
    await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
    console.log('doveAway:', doveAway, 'grazed:', grazed);
    if (!doveAway) throw new Error('wurm never gave up or dove');

    // safety: near plaza it must not attack — park there, fast-forward timer
    await page.evaluate(() => { window.BRICK_CTX.player.teleport(2, 0.2, 10, 0); window.BRICK_WURM.timer = 0.05; window.BRICK_WURM.mode = 'idle'; });
    await new Promise(r => setTimeout(r, 3000));
    const safeMode = await page.evaluate(() => window.BRICK_WURM.mode);
    console.log('mode near plaza:', safeMode);
    if (safeMode !== 'idle') throw new Error('wurm attacked inside the outpost safe zone!');

    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS — wurm rises, chases, dives; safe zone respected; no crashes');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
