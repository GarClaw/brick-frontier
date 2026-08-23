// Headed-Chrome repro for the "PLAY does nothing" report.
const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({
    headless: false,
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-first-run', '--no-default-browser-check', '--window-size=1280,800'],
  });
  const page = (await browser.pages())[0] || await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.message)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('http://localhost:8741/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await new Promise(r => setTimeout(r, 3000));
  const before = await page.evaluate(() => ({
    ready: !!window.BRICK_READY,
    titleText: document.title,
    gpu: (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })(),
  }));
  await page.click('#playBtn').catch(e => errors.push('click: ' + e.message));
  await new Promise(r => setTimeout(r, 2000));
  const after = await page.evaluate(() => ({
    titleHidden: document.getElementById('title').classList.contains('hidden'),
    hudOn: document.getElementById('hud').classList.contains('on'),
    locked: !!document.pointerLockElement,
    footText: (document.querySelector('#title .foot') || {}).textContent,
  }));
  console.log(JSON.stringify({ before, after, errors: errors.slice(0, 8) }, null, 1));
  await browser.close();
})().catch(e => { console.error('HEADED FAIL:', e.message); process.exit(2); });
