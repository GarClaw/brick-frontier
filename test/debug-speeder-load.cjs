// Debug: check for any console errors from module loading.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8749;
http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d);
  });
}).listen(PORT, async () => {
  const browser = await puppeteer.launch({headless:'new', executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--no-sandbox','--disable-gpu','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page = await browser.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto('http://127.0.0.1:' + PORT + '/?autostart', {waitUntil:'domcontentloaded'});
  await page.waitForFunction('window.BRICK_READY === true');
  console.log('Console errors:', JSON.stringify(errors.slice(0, 10), null, 1));
  await browser.close(); process.exit(0);
});