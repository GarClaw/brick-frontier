// Compose blind side-by-side comparison images for the visual critic.
// Usage: node test/compose.js <imageA> <imageB> --out shots/pair-1.png [--labels "A,B"]
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
function arg(name, def) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; }
const imgA = path.resolve(ROOT, args[0]);
const imgB = path.resolve(ROOT, args[1]);
const OUT = arg('--out', 'shots/pair.png');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  let file = p.startsWith('/img/') ? path.join(ROOT, p.slice(5)) : path.join(ROOT, p);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

(async () => {
  await new Promise(r => server.listen(8750, r));
  const relA = '/img/' + path.relative(ROOT, imgA);
  const relB = '/img/' + path.relative(ROOT, imgB);
  const html = `<!DOCTYPE html><html><head><style>
    body{margin:0;background:#000;font-family:monospace;color:#fff}
    .wrap{display:flex;gap:4px}
    .col{position:relative;flex:1}
    .col img{width:100%;display:block}
    .tag{position:absolute;top:10px;left:10px;font-size:28px;font-weight:bold;
      background:rgba(0,0,0,.7);padding:4px 14px;border-radius:8px}
  </style></head><body>
  <div class="wrap">
    <div class="col"><img src="${relA}"><div class="tag">A</div></div>
    <div class="col"><img src="${relB}"><div class="tag">B</div></div>
  </div></body></html>`;
  fs.writeFileSync(path.join(ROOT, 'test', '_pair.html'), html);

  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 500, deviceScaleFactor: 1 });
  await page.goto('http://127.0.0.1:8750/test/_pair.html', { waitUntil: 'networkidle0', timeout: 20000 });
  // size viewport to content
  const h = await page.evaluate(() => document.querySelector('.wrap').getBoundingClientRect().height);
  await page.setViewport({ width: 1600, height: Math.ceil(h), deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 400));
  await page.screenshot({ path: path.resolve(ROOT, OUT) });
  console.log(JSON.stringify({ out: OUT, a: path.basename(imgA), b: path.basename(imgB) }));
  await browser.close(); server.close();
  try { fs.unlinkSync(path.join(ROOT, 'test', '_pair.html')); } catch (e) {}
})().catch(e => { console.error('COMPOSE FAIL:', e.message); process.exit(2); });
