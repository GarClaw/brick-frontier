// E2E: speeder steering in dirMode — A/D must yaw the player while riding.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8760;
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

    // enable dirMode BEFORE mounting
    await page.keyboard.press('KeyC');
    await new Promise(r => setTimeout(r, 200));

    // stand by the bike and mount
    await page.evaluate(() => window.BRICK_CTX.player.teleport(5.2, 0.2, 11.5, 180));
    await new Promise(r => setTimeout(r, 350));
    await page.keyboard.press('KeyE'); // mount
    await new Promise(r => setTimeout(r, 400));
    const mounted = await page.evaluate(() => window.BRICK_CTX.player.riding);
    if (!mounted) throw new Error('mount failed');

    // hold A while throttling — yaw should swing
    const yaw0 = await page.evaluate(() => window.BRICK_CTX.player.yaw);
    await page.keyboard.down('KeyA');
    await page.keyboard.down('KeyW');
    await new Promise(r => setTimeout(r, 800));
    await page.keyboard.up('KeyW');
    await page.keyboard.up('KeyA');
    const s = await page.evaluate(() => ({ yaw: window.BRICK_CTX.player.yaw, vel: Math.hypot(window.BRICK_CTX.player.vel.x, window.BRICK_CTX.player.vel.z) }));
    const dyaw = s.yaw - yaw0;
    console.log('yaw delta while riding+dirMode:', dyaw.toFixed(2), 'speed:', s.vel.toFixed(1));
    if (Math.abs(dyaw) < 0.6) throw new Error('A/D did not steer the speeder (Δ' + dyaw.toFixed(2) + ')');
    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS — speeder steers with A/D in directional mode');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
