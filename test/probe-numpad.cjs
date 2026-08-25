const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8763;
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
  page.on('pageerror', e => console.error('pageerror:', e.message));
  await page.goto('http://127.0.0.1:' + PORT + '/?autostart', {waitUntil:'domcontentloaded'});
  await page.waitForFunction('window.BRICK_READY === true');
  await page.keyboard.press('KeyC');
  await page.evaluate(() => window.BRICK_CTX.player.teleport(5.2, 0.2, 11.5, 180));
  await new Promise(r => setTimeout(r, 350));
  await page.keyboard.press('KeyE');
  await new Promise(r => setTimeout(r, 400));
  if (!(await page.evaluate(() => window.BRICK_CTX.player.riding))) { console.error('mount failed'); process.exit(2); }
  
  // Patch keydown listener to log what codes arrive
  await page.evaluate(() => {
    window.__keyLog = [];
    const orig = window.addEventListener;
    window.addEventListener('keydown', e => {
      window.__keyLog.push({ code: e.code, key: e.key, keyCode: e.keyCode, which: e.which });
    }, true);
  });
  
  // Press ArrowLeft (main keyboard arrow) and simulate Numpad4
  await page.keyboard.press('ArrowLeft');
  await new Promise(r => setTimeout(r, 100));
  await page.evaluate(() => { window.BRICK_CTX.player.keys['Numpad4'] = true; });
  await new Promise(r => setTimeout(r, 300));
  
  const keyLog = await page.evaluate(() => window.__keyLog);
  const keysState = await page.evaluate(() => JSON.stringify(window.BRICK_CTX.player.keys));
  const yaw = await page.evaluate(() => window.BRICK_CTX.player.yaw);
  
  console.log('=== key events received ===');
  keyLog.forEach((k, i) => console.log(`  ${i}: code=${k.code} key="${k.key}" keyCode=${k.keyCode} which=${k.which}`));
  console.log('=== keys state ===');
  console.log(keysState);
  console.log('=== yaw ===');
  console.log(yaw.toFixed(3));
  
  await browser.close();
  process.exit(0);
});
