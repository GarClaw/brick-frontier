// Find the speeder bike in the scene and report its transform + visibility.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8748;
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
  const rep = await page.evaluate(() => {
    const bikes = [];
    window.BRICK_CTX.scene.traverse(o => {
      if (o.type === 'Group' && o.children.some(c => c.type === 'Mesh' && c.material && c.material.color && c.material.color.r === 0.1647 && c.material.color.b > 0.5)) {
        const m = new THREE.Matrix4();
        o.getWorldPosition(m);
        bikes.push({ x: m.x, y: m.y, z: m.z, visible: o.visible, children: o.children.map(c => ({ type: c.type, geo: c.geometry?.type, mat: c.material?.type })) });
      }
    });
    return bikes;
  });
  console.log('speeder groups:', JSON.stringify(rep, null, 1));
  await browser.close(); process.exit(0);
});