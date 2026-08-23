// E2E: mount speeder, verify speed boost + riding state, dismount.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8751;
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

    const st = () => page.evaluate(() => ({
      riding: window.BRICK_CTX.player.riding,
      speeder: window.BRICK_CTX.speeder && window.BRICK_CTX.speeder.riding,
      vel: Math.hypot(window.BRICK_CTX.player.vel.x, window.BRICK_CTX.player.vel.z),
      pos: [window.BRICK_CTX.player.pos.x, window.BRICK_CTX.player.pos.z].map(v => +v.toFixed(1)),
      msg: document.getElementById('msg').textContent,
    }));

    // stand next to the parked bike (spawned at 4, 11.5)
    await page.evaluate(() => window.BRICK_CTX.player.teleport(5.2, 0.2, 11.5, 180));
    await new Promise(r => setTimeout(r, 400));
    await page.keyboard.press('KeyE'); // should MOUNT
    await new Promise(r => setTimeout(r, 400));
    let s = await st();
    console.log('after E near bike:', JSON.stringify(s));
    if (!s.riding || !s.speeder) throw new Error('did not mount');

    // hold W for ~1s — should move fast
    await page.keyboard.down('KeyW');
    await new Promise(r => setTimeout(r, 1000));
    s = await st();
    console.log('riding W:', JSON.stringify(s));
    if (s.vel < 10) throw new Error('speeder too slow: ' + s.vel);
    await page.keyboard.up('KeyW');
    const posAfter = s.pos;

    // press E to dismount (edge-triggered)
    await page.keyboard.press('KeyE');
    await new Promise(r => setTimeout(r, 400));
    s = await st();
    console.log('after E again:', JSON.stringify(s));
    if (s.riding || s.speeder) throw new Error('did not dismount');

    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS moved from spawn-ish to', JSON.stringify(posAfter));
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
