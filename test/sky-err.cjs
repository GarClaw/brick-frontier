// Capture the exact sky.js import failure message.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/Users/garthwoods/brick-frontier';
const PORT = 8744;
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'text/plain' }); res.end(d);
  });
}).listen(PORT, () => {
  (async () => {
    const browser = await puppeteer.launch({
      headless: 'new',
      executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const page = await browser.newPage();
    page.on('console', m => { if (m.text().includes('pending')) console.log(m.text()); });
    await page.goto('http://127.0.0.1:' + PORT + '/index.html?autostart', { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 4000));
    await browser.close(); process.exit(0);
  })();
});
