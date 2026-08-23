// Deep diagnosis: main-thread load + renderer.info along the fatal walk.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8755;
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
  await page.goto('http://127.0.0.1:' + PORT + '/?autostart', {waitUntil:'domcontentloaded'});
  await page.waitForFunction('window.BRICK_READY === true');
  // hook: record per-frame JS cost inside rAF
  await page.evaluate(() => {
    window.__jsCosts = [];
    window.__info = [];
    const origRAF = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = fn => origRAF(t => {
      const t0 = performance.now();
      fn(t);
      window.__jsCosts.push(performance.now() - t0);
      if (window.__jsCosts.length % 30 === 0) {
        const i = window.BRICK_CTX.renderer.info;
        window.__info.push({ calls: i.render.calls, tris: i.render.triangles, geoms: i.memory.geometries, progs: i.programs ? i.programs.length : -1 });
      }
    });
  });
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 10; i++) {
    await new Promise(r => setTimeout(r, 300));
    const s = await page.evaluate(() => ({
      z: +window.BRICK_CTX.player.pos.z.toFixed(1),
      fps: window.BRICK_PERF.fps,
      jsAvg: +(window.__jsCosts.slice(-30).reduce((a, b) => a + b, 0) / Math.min(30, window.__jsCosts.length)).toFixed(2),
      info: window.__info[window.__info.length - 1] || null,
    }));
    console.log(JSON.stringify(s));
  }
  await page.keyboard.up('KeyW');
  // count programs & shader compiles at the end
  const fin = await page.evaluate(() => ({
    progs: window.BRICK_CTX.renderer.info.programs ? window.BRICK_CTX.renderer.info.programs.length : -1,
    geoms: window.BRICK_CTX.renderer.info.memory.geometries,
    tex: window.BRICK_CTX.renderer.info.memory.textures,
  }));
  console.log('FINAL:', JSON.stringify(fin));
  await browser.close(); process.exit(0);
});
