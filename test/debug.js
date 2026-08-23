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
  await new Promise(r => server.listen(8738, r));
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
  });
  const page = await browser.newPage();
  const logs = [];
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  page.on('console', m => logs.push(m.type().toUpperCase() + ': ' + m.text()));
  page.on('requestfailed', r => logs.push('REQFAIL: ' + r.url() + ' ' + (r.failure() || {}).errorText));
  await page.goto('http://127.0.0.1:8738/index.html?autostart', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await new Promise(r => setTimeout(r, 8000));
  const probe = await page.evaluate(() => ({
    ready: !!window.BRICK_READY,
    ctx: !!window.BRICK_CTX,
    errors: window.BRICK_ERRORS || [],
    canvas: !!document.querySelector('#app canvas'),
  }));
  console.log('PROBE:', JSON.stringify(probe, null, 1));
  console.log('LOGS:');
  logs.slice(0, 15).forEach(l => console.log('---\n' + l));
  await browser.close(); server.close();
})().catch(e => { console.error('FAIL:', e.message); process.exit(2); });
