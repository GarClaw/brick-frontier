// E2E: H-key hints across quest stages + full Tetch cache quest flow.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8752;
http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(d);
  });
}).listen(PORT, async () => {
  try {
    const browser = await puppeteer.launch({headless:'new', executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--no-sandbox','--disable-gpu','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + PORT + '/?autostart', {waitUntil:'domcontentloaded'});
    await page.waitForFunction('window.BRICK_READY === true');

    async function hint() {
      await page.keyboard.press('KeyH');
      await new Promise(r => setTimeout(r, 250));
      return page.evaluate(() => document.getElementById('msg').textContent);
    }
    async function goNear(x, z) {
      await page.evaluate((x, z) => window.BRICK_CTX.player.teleport(x, 0.2, z, 0), x, z);
      await new Promise(r => setTimeout(r, 350));
    }
    const pressE = async () => { await page.keyboard.press('KeyE'); await new Promise(r => setTimeout(r, 300)); };

    // 1 — fresh game: hint should point at Jarrow
    let h = await hint();
    console.log('1 fresh:', h);
    if (!h.includes('Jarrow')) throw new Error('fresh hint wrong: ' + h);

    // 2 — accept quest, hint should point at wrench
    await goNear(-8.2, -0.4); await pressE();
    h = await hint();
    console.log('2 fetch:', h);
    if (!h.includes('hydro-wrench')) throw new Error('fetch hint wrong: ' + h);

    // 3 — take wrench, hint should point back at Jarrow
    await goNear(-11.4, -13.2); await pressE();
    h = await hint();
    console.log('3 deliver:', h);
    if (!h.includes('Deliver')) throw new Error('deliver hint wrong: ' + h);

    // 4 — deliver, then Tetch quest
    await goNear(-8.2, -0.4); await pressE();
    await goNear(-10.5, -12); await pressE(); // talk to Tetch → offer→fetch
    h = await hint();
    console.log('4 tetch-fetch:', h);
    if (!h.includes('cache')) throw new Error('tetch hint wrong: ' + h);

    // 5 — cache prop must be visible now; dig it
    const vis = await page.evaluate(() => !!window.BRICK_CTX._cacheProp && window.BRICK_CTX._cacheProp.visible);
    if (!vis) throw new Error('cache prop not visible during fetch');
    await goNear(-20, -18.6); await pressE();
    h = await hint();
    console.log('5 tetch-deliver:', h);
    if (!h.includes('Tetch')) throw new Error('tetch-deliver hint wrong: ' + h);

    // 6 — deliver to Tetch for reward
    await goNear(-9.9, -11.4); await pressE();
    const st = await page.evaluate(() => ({ stage: window.BRICK_CTX.quest.tetchCache, value: window.BRICK_CTX.studs.value }));
    console.log('6 done:', JSON.stringify(st));
    if (st.stage !== 'done' || st.value < 40) throw new Error('tetch reward failed: ' + JSON.stringify(st));

    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
