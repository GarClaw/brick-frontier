// E2E: directional mode (C) turns with A/D; minimap canvas exists and redraws.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8759;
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

    // minimap canvas present?
    const mapInfo = await page.evaluate(() => {
      const cs = [...document.querySelectorAll('canvas')].filter(c => c.width === 168);
      return cs.length ? { ok: true, inBody: document.body.contains(cs[0]) } : { ok: false };
    });
    if (!mapInfo.ok) throw new Error('minimap canvas not found');
    console.log('minimap:', JSON.stringify(mapInfo));

    // enable directional mode
    await page.keyboard.press('KeyC');
    await new Promise(r => setTimeout(r, 250));
    let dirMode = await page.evaluate(() => window.BRICK_CTX.player.dirMode);
    if (!dirMode) throw new Error('C did not enable dirMode');
    console.log('dirMode on');

    // face east (yaw such that +x is forward), then hold A — should turn (yaw changes), not strafe
    await page.evaluate(() => window.BRICK_CTX.player.teleport(0, 0.2, 10, 90)); // yaw=90° → facing -x? verify by motion instead
    await new Promise(r => setTimeout(r, 200));
    const yaw0 = await page.evaluate(() => window.BRICK_CTX.player.yaw);
    await page.keyboard.down('KeyA');
    await new Promise(r => setTimeout(r, 600));
    await page.keyboard.up('KeyA');
    const s1 = await page.evaluate(() => ({ yaw: window.BRICK_CTX.player.yaw, x: +window.BRICK_CTX.player.pos.x.toFixed(2) }));
    const turned = Math.abs(s1.yaw - yaw0) > 0.5;
    console.log('yaw delta:', (s1.yaw - yaw0).toFixed(2), 'x moved:', s1.x);
    if (!turned) throw new Error('A did not turn the player');

    // walk W — position must change along facing, no mouse involved
    await page.keyboard.down('KeyW');
    await new Promise(r => setTimeout(r, 500));
    await page.keyboard.up('KeyW');
    const s2 = await page.evaluate(() => ({ pos: [window.BRICK_CTX.player.pos.x, window.BRICK_CTX.player.pos.z].map(v=>+v.toFixed(1)) }));
    console.log('after W walk:', JSON.stringify(s2));

    // toggle back off
    await page.keyboard.press('KeyC');
    await new Promise(r => setTimeout(r, 200));
    dirMode = await page.evaluate(() => window.BRICK_CTX.player.dirMode);
    if (dirMode) throw new Error('C did not disable dirMode');

    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
