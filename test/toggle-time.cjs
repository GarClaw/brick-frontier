// Verify the live T-key day/night toggle updates sky and lamp lighting.
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier', PORT = 8747;
http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html'}); res.end(d);
  });
}).listen(PORT, async () => {
  try {
    const browser = await puppeteer.launch({headless:'new', executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--no-sandbox','--disable-gpu','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + PORT + '/?autostart&t=0.84', {waitUntil:'domcontentloaded'});
    await page.waitForFunction('window.BRICK_READY === true');
    const read = () => page.evaluate(() => ({
      sun: window.BRICK_CTX.sun.intensity, rim: window.BRICK_CTX.rim.intensity,
      stars: [...window.BRICK_CTX.scene.children].filter(o => o.type === 'Mesh' && o.material && o.material.uniforms && o.material.uniforms.uStars).map(o => o.material.uniforms.uStars.value)[0] || 0,
      msg: document.getElementById('msg').textContent,
    }));
    const day = await read(); await page.keyboard.press('KeyT'); await new Promise(r => setTimeout(r, 300)); const night = await read();
    await page.keyboard.press('KeyT'); await new Promise(r => setTimeout(r, 300)); const dayAgain = await read();
    console.log(JSON.stringify({day, night, dayAgain}, null, 1));
    if (!(night.rim > day.rim && night.sun < day.sun && dayAgain.sun > night.sun)) throw new Error('lighting did not toggle');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
