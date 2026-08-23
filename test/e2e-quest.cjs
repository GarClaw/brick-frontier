// E2E: drive the real E-key interaction flow through quest + shop.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8746;
http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d);
  });
}).listen(PORT, () => {
  (async () => {
    const browser = await puppeteer.launch({
      headless: 'new',
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message)));
    await page.goto('http://127.0.0.1:' + PORT + '/index.html?autostart', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction('window.BRICK_READY === true', { timeout: 20000 });

    // helper: teleport near a position, face it, wait a beat for interact scan
    async function goNear(x, z) {
      await page.evaluate((x, z) => {
        const c = window.BRICK_CTX;
        c.player.teleport(x, 0.2, z, 0);
      }, x, z);
      await new Promise(r => setTimeout(r, 400));
    }
    async function pressE() {
      await page.keyboard.press('KeyE');
      await new Promise(r => setTimeout(r, 350));
    }
    const state = () => page.evaluate(() => ({
      stage: window.BRICK_CTX.quest && window.BRICK_CTX.quest.stage,
      hasWrench: window.BRICK_CTX.quest && window.BRICK_CTX.quest.hasWrench,
      boots: window.BRICK_CTX.quest && window.BRICK_CTX.quest.boots,
      value: window.BRICK_CTX.studs.value,
      speedMul: window.BRICK_CTX.player.speedMul,
      objective: document.getElementById('objective').textContent,
      msg: document.getElementById('msg').textContent,
    }));

    let s = await state();
    console.log('1 start:', JSON.stringify(s));
    if (s.stage !== 'offer') throw new Error('expected offer stage');

    // talk to Jarrow (accept quest)
    await goNear(-8.2, -0.4); await pressE();
    s = await state();
    console.log('2 accepted:', JSON.stringify(s));
    if (s.stage !== 'fetch') throw new Error('quest did not advance to fetch');

    // walk to the wrench by the wreck and take it
    await goNear(-11.4, -13.0); await pressE();
    s = await state();
    console.log('3 took wrench:', JSON.stringify(s));
    if (!s.hasWrench || s.stage !== 'deliver') throw new Error('wrench pickup failed');

    // back to Jarrow to deliver
    await goNear(-8.2, -0.4); await pressE();
    s = await state();
    console.log('4 delivered:', JSON.stringify(s));
    if (s.stage !== 'done') throw new Error('delivery failed');
    if (s.value < 60) throw new Error('no delivery reward');

    // grant studs directly then buy boots from Pella
    await page.evaluate(() => {
      const c = window.BRICK_CTX;
      while (c.studs.value < 160) c.studs.spawn(c.player.pos.clone().setY(1), 'gold');
      // magnet will collect them on the next frames
    });
    await new Promise(r => setTimeout(r, 1200));
    s = await state();
    console.log('5 funded:', JSON.stringify({ value: s.value }));
    await goNear(6.4, 4.4); await pressE();
    s = await state();
    console.log('6 bought boots:', JSON.stringify(s));
    if (!s.boots) throw new Error('boots not granted');
    if (Math.abs(s.speedMul - 1.45) > 0.01) throw new Error('speed not applied');
    if (s.value >= 999999) throw new Error('studs were not spent');

    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS');
    await browser.close(); process.exit(0);
  })().catch(e => { console.error('FAIL:', e.message); process.exit(2); });
});
