// Simulates the real user flow: load page, click PLAY, verify game responds.
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'text/plain' });
    res.end(data);
  });
});
(async () => {
  await new Promise(r => server.listen(8752, r));
  const browser = await puppeteer.launch({ headless: 'new',
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message)));
  // NOTE: no autostart — this is the exact path Garth hits
  await page.goto('http://127.0.0.1:8752/index.html?t=0.84', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForFunction('window.BRICK_READY === true', { timeout: 15000 });

  const before = await page.evaluate(() => ({
    hudOn: document.getElementById('hud').classList.contains('on'),
    titleHidden: document.getElementById('title').classList.contains('hidden'),
    fc: window.frameCount,
  }));
  // click PLAY
  await page.click('#playBtn');
  await new Promise(r => setTimeout(r, 1200));
  // simulate walking forward for a moment
  await page.keyboard.down('KeyW');
  await new Promise(r => setTimeout(r, 900));
  await page.keyboard.up('KeyW');
  const after = await page.evaluate(() => ({
    hudOn: document.getElementById('hud').classList.contains('on'),
    titleHidden: document.getElementById('title').classList.contains('hidden'),
    fc: window.frameCount,
    pos: window.BRICK_CTX ? [window.BRICK_CTX.player.pos.x.toFixed(1), window.BRICK_CTX.player.pos.z.toFixed(1)] : null,
    pointerLocked: !!document.pointerLockElement,
  }));
  console.log(JSON.stringify({
    before, after,
    hudTurnedOn: after.hudOn && !before.hudOn,
    titleDismissed: after.titleHidden && !before.titleHidden,
    loopAlive: after.fc > before.fc + 30,
    playerMoved: after.pos && after.pos[1] !== '13.5',
    errors,
  }, null, 1));
  await page.screenshot({ path: path.join(ROOT, 'shots/play-click.png') });
  await browser.close(); server.close();
})().catch(e => { console.error('FAIL:', e.message); process.exit(2); });
