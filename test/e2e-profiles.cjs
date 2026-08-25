// E2E: profiles — sign in as two players, save persists, resume restores, leaderboard ranks.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8772;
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
    await page.goto('http://127.0.0.1:' + PORT, {waitUntil:'domcontentloaded'});

    // --- player 1: Christopher signs in ---
    await page.waitForSelector('#bfAuth .bfInput', {timeout: 15000});
    await page.type('#bfNew', 'Christopher');
    await page.click('#bfGo');
    await page.waitForFunction('window.BRICK_READY === true', {timeout: 20000});
    console.log('P1 signed in and game started');

    // collect a power stud + earn studs
    await page.evaluate(() => window.BRICK_CTX.player.teleport(3.2, 0.2, -4.6, 0));
    await new Promise(r => setTimeout(r, 1000));
    const p1state = await page.evaluate(() => ({ power: window.BRICK_CTX.studs.powerGot, val: window.BRICK_CTX.studs.value }));
    console.log('P1 state:', JSON.stringify(p1state));
    if (p1state.power !== 1) throw new Error('P1 power stud not collected');

    // force autosave by waiting >5s
    await new Promise(r => setTimeout(r, 6500));
    const lsBefore = await page.evaluate(() => localStorage.getItem('bf.save.Christopher'));
    console.log('LS before reload:', lsBefore ? lsBefore.slice(0, 90) : 'NULL');

    // reload — auth screen should show Christopher with meta
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('.bfP[data-name="Christopher"]', {timeout: 15000});
    const metaTxt = await page.evaluate(() => document.querySelector('.bfP[data-name="Christopher"]').textContent);
    console.log('save chip:', metaTxt.trim().replace(/\s+/g,' '));
    if (!/⚡1\/25/.test(metaTxt)) throw new Error('save did not persist power stud');

    // resume
    await page.click('.bfP[data-name="Christopher"]');
    await page.waitForFunction('window.BRICK_READY === true', {timeout: 25000});
    await new Promise(r => setTimeout(r, 2500)); // restore runs on the attach poll (60ms) + hud timing
    const resumed = await page.evaluate(() => ({ power: window.BRICK_CTX.studs.powerGot, val: window.BRICK_CTX.studs.value }));
    console.log('P1 resumed:', JSON.stringify(resumed));
    if (resumed.power !== 1 || resumed.val < p1state.val) throw new Error('resume did not restore progress: ' + JSON.stringify(resumed));

    // --- player 2: Jacob has his own fresh profile ---
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('#bfNew', {timeout: 15000});
    await page.evaluate(() => { document.querySelector('#bfNew').value = ''; }); // clear pre-filled last player
    await page.type('#bfNew', 'Jacob');
    await page.click('#bfGo');
    await page.waitForFunction('window.BRICK_READY === true', {timeout: 20000});
    const p2state = await page.evaluate(() => ({ power: window.BRICK_CTX.studs.powerGot, val: window.BRICK_CTX.studs.value }));
    console.log('P2 fresh state:', JSON.stringify(p2state));
    if (p2state.power !== 0) throw new Error('Jacob inherited Christopher progress!');

    // Jacob collects something too so board has two entries
    await page.evaluate(() => window.BRICK_CTX.player.teleport(-7.4, 0.2, 1.9, 0));
    await new Promise(r => setTimeout(r, 1000));
    await new Promise(r => setTimeout(r, 9000)); // autosave + board refresh

    // leaderboard check
    const board = await page.evaluate(() => JSON.parse(localStorage.getItem('bf.board') || '[]'));
    console.log('board:', JSON.stringify(board.map(e => ({ n: e.name, s: e.score }))));
    if (!board.find(e => e.name === 'Christopher')) throw new Error('Christopher missing from board');
    if (!board.find(e => e.name === 'Jacob')) throw new Error('Jacob missing from board');

    if (errors.length) throw new Error('page errors: ' + errors.join('; '));
    console.log('PASS — profiles, saves, resume, leaderboard all work');
    await browser.close(); process.exit(0);
  } catch (e) { console.error('FAIL:', e.message); process.exit(2); }
});
