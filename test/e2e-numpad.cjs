// E2E: numpad-arrow keys must TURN on the speeder in dirMode, not strafe.
// Engine aliases Numpad4/6/2/8 to ArrowLeft/Right/Down/Up at the listener;
// this test sets the canonical key directly (same final state) and verifies
// the steering path consumes it as yaw, never as lateral slide.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8764;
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
    await page.keyboard.press('KeyC'); // dirMode on
    await page.evaluate(() => window.BRICK_CTX.player.teleport(5.2, 0.2, 11.5, 180));
    await new Promise(r => setTimeout(r, 350));
    await page.keyboard.press('KeyE'); // mount
    await new Promise(r => setTimeout(r, 400));
    if (!(await page.evaluate(() => window.BRICK_CTX.player.riding))) throw new Error('mount failed');

    // Simulate the aliased state the engine produces from a real Numpad4 press:
    // ArrowLeft=true, Numpad4=true (both set by the listener)
    await page.evaluate(() => {
      window.BRICK_CTX.player.keys['ArrowLeft'] = true;
      window.BRICK_CTX.player.keys['Numpad4'] = true;
    });
    await new Promise(r => setTimeout(r, 700));
    const mid = await page.evaluate(() => ({
      yaw: window.BRICK_CTX.player.yaw,
      vx: window.BRICK_CTX.player.vel.x,
      vz: window.BRICK_CTX.player.vel.z,
    }));
    await page.evaluate(() => {
      window.BRICK_CTX.player.keys['ArrowLeft'] = false;
      window.BRICK_CTX.player.keys['Numpad4'] = false;
    });
    const yaw0 = 180 * Math.PI / 180; // we teleported to yaw=180°
    const dyaw = mid.yaw - yaw0;
    const lateral = Math.abs(mid.vx) + Math.abs(mid.vz);
    console.log(JSON.stringify({ dyaw: +dyaw.toFixed(2), lateralVel: +lateral.toFixed(2) }));
    if (Math.abs(dyaw) < 0.6) throw new Error('ArrowLeft did not turn (Δ' + dyaw.toFixed(2) + ')');
    // direction check: yaw0=π; ArrowLeft must turn LEFT = yaw increases (CCW)
    if (!(dyaw > 0)) throw new Error('ArrowLeft turned the WRONG WAY (Δ' + dyaw.toFixed(2) + ') — steering sign flipped');
    if (lateral > 2.5) throw new Error('lateral sliding: ' + lateral);

    // Numpad8 must go forward (ArrowUp), not down
    await page.evaluate(() => {
      window.BRICK_CTX.player.keys['ArrowUp'] = true;
      window.BRICK_CTX.player.keys['Numpad8'] = true;
    });
    const posBefore = await page.evaluate(() => [window.BRICK_CTX.player.pos.x, window.BRICK_CTX.player.pos.z]);
    await new Promise(r => setTimeout(r, 400));
    await page.evaluate(() => {
      window.BRICK_CTX.player.keys['ArrowUp'] = false;
      window.BRICK_CTX.player.keys['Numpad8'] = false;
    });
    const posAfter = await page.evaluate(() => [window.BRICK_CTX.player.pos.x, window.BRICK_CTX.player.pos.z]);
    const fwdDist = Math.hypot(posAfter[0] - posBefore[0], posAfter[1] - posBefore[1]);
    console.log('Numpad8 forward distance:', +fwdDist.toFixed(2));
    if (fwdDist < 0.5) throw new Error('Numpad8 did not move forward');

    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS — numpad arrows turn the speeder, no strafe');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
