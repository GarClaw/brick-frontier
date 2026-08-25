// Walk repro on REAL GPU (Metal via ANGLE) — matches the player's environment.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8757;
const flags = (process.argv[2] || '');
http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d);
  });
}).listen(PORT, async () => {
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const q = flags ? '&no_' + flags.split(',').join('&no_') : '';
  await page.goto('http://127.0.0.1:' + PORT + '/?autostart' + q, {waitUntil:'domcontentloaded'});
  await page.waitForFunction('window.BRICK_READY === true', {timeout: 30000}).catch(() => {});
  // confirm hardware GL
  const glinfo = await page.evaluate(() => {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return 'NO GL';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  console.log('GL renderer:', glinfo);
  await page.keyboard.down('KeyW');
  let minFps = 999;
  for (let i = 0; i < 10; i++) {
    await page.mouse.move(400 + i * 20, 300);
    await new Promise(r => setTimeout(r, 300));
    const fps = await page.evaluate(() => window.BRICK_PERF && window.BRICK_PERF.fps);
    process.stdout.write(fps + ' ');
    if (fps && fps < minFps) minFps = fps;
  }
  await page.keyboard.up('KeyW');
  console.log('\nminFPS:', minFps, errors.length ? ('ERRORS: ' + errors.join('; ')) : '');
  await browser.close();
  process.exit(minFps < 20 ? 1 : 0);
});
