// E2E: on the speeder in dirMode, ArrowLeft/Right must TURN (yaw change), not slide.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8761;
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
    const mounted = await page.evaluate(() => window.BRICK_CTX.player.riding);
    if (!mounted) throw new Error('mount failed');

    // hold ArrowLeft — yaw must swing; lateral velocity must stay ~0
    const yaw0 = await page.evaluate(() => window.BRICK_CTX.player.yaw);
    const v0 = await page.evaluate(() => window.BRICK_CTX.player.vel.clone ? window.BRICK_CTX.player.vel.clone() : null);
    await page.keyboard.down('ArrowLeft');
    await new Promise(r => setTimeout(r, 700));
    const mid = await page.evaluate(() => ({
      yaw: window.BRICK_CTX.player.yaw,
      velX: window.BRICK_CTX.player.vel.x, velZ: window.BRICK_CTX.player.vel.z,
      posPerp: null,
    }));
    await page.keyboard.up('ArrowLeft');
    // measure lateral drift: project velocity onto the ORIGINAL facing's right vector
    const lateralCheck = await page.evaluate((y0) => {
      const p = window.BRICK_CTX.player;
      // right vector for original yaw (180°): right = (cos(y0), 0, -sin(y0))... use generic
      const rx = Math.cos(y0), rz = -Math.sin(y0);
      return +(p.vel.x * rx + p.vel.z * rz).toFixed(2); // component along original-right
    }, yaw0);
    const dyaw = mid.yaw - yaw0;
    console.log(JSON.stringify({ dyaw: +dyaw.toFixed(2), lateralVelAlongOriginalRight: lateralCheck }));
    if (Math.abs(dyaw) < 0.6) throw new Error('ArrowLeft did not turn (Δ' + dyaw.toFixed(2) + ')');
    if (Math.abs(lateralCheck) > 2.0) throw new Error('still strafing laterally: ' + lateralCheck);

    // ArrowRight turns the other way
    await page.keyboard.down('ArrowRight');
    await new Promise(r => setTimeout(r, 500));
    await page.keyboard.up('ArrowRight');
    const dyaw2 = await page.evaluate((y0) => window.BRICK_CTX.player.yaw - y0, yaw0);
    console.log('net after L then R:', dyaw2.toFixed(2));
    if (!(Math.abs(dyaw2) < Math.abs(dyaw))) throw new Error('ArrowRight did not counter-turn');

    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS — arrows turn the speeder, no strafe');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
