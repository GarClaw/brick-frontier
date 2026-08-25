// E2E: cantina doorway — walk in through the door, walk back out, no traps.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8765;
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

    // approach the cantina (cx=16, cz=0), door on west face
    await page.evaluate(() => window.BRICK_CTX.player.teleport(9.5, 0.2, 0, 90));
    await new Promise(r => setTimeout(r, 300));
    // hold D to turn right toward the door... simpler: yaw=90° faces -x? Just walk E with W while facing east.
    // Set yaw explicitly: facing +x is yaw = -90° per (-sin yaw, -cos yaw) convention? Verify by walking.
    await page.keyboard.press('KeyC'); // dirMode so A/D turn deterministically
    // face +x: try yaw=-90 and check x increases on W
    await page.evaluate(() => { window.BRICK_CTX.player.yaw = -Math.PI / 2; });
    await page.keyboard.down('KeyW');
    await new Promise(r => setTimeout(r, 1200));
    await page.keyboard.up('KeyW');
    let pos = await page.evaluate(() => [+window.BRICK_CTX.player.pos.x.toFixed(2), +window.BRICK_CTX.player.pos.z.toFixed(2)]);
    if (!(pos[0] > 10)) {
      // wrong way — flip
      await page.evaluate(() => { window.BRICK_CTX.player.yaw = Math.PI / 2; });
      await page.keyboard.down('KeyW');
      await new Promise(r => setTimeout(r, 1500));
      await page.keyboard.up('KeyW');
      pos = await page.evaluate(() => [+window.BRICK_CTX.player.pos.x.toFixed(2), +window.BRICK_CTX.player.pos.z.toFixed(2)]);
    }
    console.log('approach:', JSON.stringify(pos));

    // walk through the doorway (door on west face x≈11.4, gap now ±1.3 around z=0)
    // test like a kid: three approach lines — center, +0.9 off, −0.9 off
    const lines = [0, 0.9, -0.9];
    let inside = false;
    for (const off of lines) {
      await page.evaluate(() => window.BRICK_CTX.player.teleport(9.5, 0.2, 0, -90)); // face +x (east)
      await new Promise(r => setTimeout(r, 250));
      await page.evaluate(z => { window.BRICK_CTX.player.pos.z = z; }, off);
      await page.keyboard.down('KeyW');
      await new Promise(r => setTimeout(r, 1400));
      await page.keyboard.up('KeyW');
      pos = await page.evaluate(() => [+window.BRICK_CTX.player.pos.x.toFixed(2), +window.BRICK_CTX.player.pos.z.toFixed(2)]);
      console.log('entry line z=' + off + ':', JSON.stringify(pos));
      if (pos[0] > 13.5) { inside = true; break; }
    }
    if (!inside) throw new Error('could not enter through the doorway, stuck at ' + JSON.stringify(pos));

    // now walk back OUT (face -x)
    await page.evaluate(() => { window.BRICK_CTX.player.yaw = window.BRICK_CTX.player.yaw > Math.PI / 2 ? -Math.PI / 2 : Math.PI / 2; });
    let escaped = false;
    for (let i = 0; i < 12; i++) {
      await page.evaluate(z => { window.BRICK_CTX.player.pos.z = z; }, 0);
      await page.keyboard.down('KeyW');
      await new Promise(r => setTimeout(r, 400));
      await page.keyboard.up('KeyW');
      pos = await page.evaluate(() => [+window.BRICK_CTX.player.pos.x.toFixed(2), +window.BRICK_CTX.player.pos.z.toFixed(2)]);
      if (pos[0] < 11.5) { escaped = true; break; }
    }
    console.log('escape position:', JSON.stringify(pos), 'escaped:', escaped);
    if (!escaped) throw new Error('TRAPPED INSIDE CANTINA at ' + JSON.stringify(pos));

    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS — entered via doorway and escaped cleanly');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
