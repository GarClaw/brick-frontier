const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/test/iso.html';
  fs.readFile(path.join(ROOT, p), (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'text/plain' });
    res.end(data);
  });
});
(async () => {
  await new Promise(r => server.listen(8749, r));
  const browser = await puppeteer.launch({ headless: 'new',
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message)));
  page.on('console', m => { if (m.type() === 'error') errors.push('C: ' + m.text()); });
  await page.goto('http://127.0.0.1:8749/', { waitUntil: 'domcontentloaded', timeout: 20000 });
  try {
    await page.waitForFunction('window.BRICK_READY === true', { timeout: 15000 });
  } catch (e) {
    const pe = await page.evaluate(() => window.BRICK_ERRORS || []).catch(() => ['eval-fail']);
    console.log(JSON.stringify({ ready: false, errors: errors.concat(pe) }, null, 1));
    await browser.close(); server.close();
    process.exit(1);
  }
  await new Promise(r => setTimeout(r, 2200));
  await page.screenshot({ path: path.join(ROOT, 'shots/iso-minifig.png') });
  const pe = await page.evaluate(() => window.BRICK_ERRORS || []);
  console.log(JSON.stringify({ ready: true, errors: errors.concat(pe) }));
  await browser.close(); server.close();
})().catch(e => { console.error('HARNESS FAIL:', e.message); process.exit(2); });
