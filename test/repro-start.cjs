// Repro: compare file:// vs http:// loading of brick-frontier, then click PLAY.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8741;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

function makeServer() {
  return new Promise(res => {
    const s = http.createServer((req, resp) => {
      let p = req.url.split('?')[0];
      if (p === '/') p = '/index.html';
      fs.readFile(path.join(ROOT, p), (err, data) => {
        if (err) { resp.writeHead(404); resp.end('nf'); return; }
        resp.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
        resp.end(data);
      });
    });
    s.listen(PORT, () => res(s));
  });
}

async function probe(browser, url, label) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.message)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(e => errors.push('goto: ' + e.message));
  await new Promise(r => setTimeout(r, 3000));
  const before = await page.evaluate(() => ({
    ready: !!window.BRICK_READY,
    hasCtx: !!window.BRICK_CTX,
    titleHidden: document.getElementById('title') ? document.getElementById('title').classList.contains('hidden') : null,
    brickErrors: window.BRICK_ERRORS || [],
  }));
  // click PLAY like a user would
  await page.click('#playBtn').catch(e => errors.push('click: ' + e.message));
  await new Promise(r => setTimeout(r, 1500));
  const after = await page.evaluate(() => ({
    titleHidden: document.getElementById('title') ? document.getElementById('title').classList.contains('hidden') : null,
    hudOn: document.getElementById('hud') ? document.getElementById('hud').classList.contains('on') : null,
    locked: !!document.pointerLockElement,
    ready: !!window.BRICK_READY,
    brickErrors: window.BRICK_ERRORS || [],
  }));
  console.log('=== ' + label + ' (' + url.slice(0, 60) + ') ===');
  console.log('before click:', JSON.stringify(before));
  console.log('after  click:', JSON.stringify(after));
  console.log('errors:', JSON.stringify(errors.slice(0, 6), null, 1));
  await page.close();
}

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'].concat(process.env.EXTRA_FLAGS ? ['--allow-file-access-from-files'] : []),
  });
  // Scenario A: what happens when the user double-clicks the HTML file
  await probe(browser, 'file://' + ROOT + '/index.html', 'A: file:// (double-clicked)');
  // Scenario B: served over local HTTP
  const server = await makeServer();
  await probe(browser, 'http://127.0.0.1:' + PORT + '/', 'B: http://localhost:' + PORT);
  await browser.close();
  server.close();
})().catch(e => { console.error('REPRO FAIL:', e.message); process.exit(2); });
