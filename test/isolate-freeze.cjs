// Isolate the freeze: run the walk repro with feature flags disabling suspects.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8754;
const flags = process.argv[2] || '';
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
  await page.goto('http://127.0.0.1:' + PORT + '/?autostart&no_' + flags.replace(/,/g, '&no_'), {waitUntil:'domcontentloaded'});
  await page.waitForFunction('window.BRICK_READY === true').catch(() => {});
  await page.keyboard.down('KeyW');
  let minFps = 999;
  for (let i = 0; i < 10; i++) {
    await page.mouse.move(400 + i * 20, 300);
    await new Promise(r => setTimeout(r, 300));
    const fps = await page.evaluate(() => window.BRICK_PERF && window.BRICK_PERF.fps);
    if (fps && fps < minFps) minFps = fps;
  }
  await page.keyboard.up('KeyW');
  console.log('flags[' + (flags || 'none') + '] minFPS:', minFps);
  await browser.close();
  process.exit(minFps < 20 ? 1 : 0);
});
