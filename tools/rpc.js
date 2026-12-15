// Pull the live sheet data through google.script.run inside the sandboxed iframe.
// Requires puppeteer-core:  npm install
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const URL_ = process.env.TARGET_URL ||
  'https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc/exec';
const OUT = path.join(__dirname, 'out');
const CALLS = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'calls.json');

function findBrowser() {
  if (process.env.BROWSER_PATH) return process.env.BROWSER_PATH;
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('browser not found; set BROWSER_PATH');
}

function safeName(s) { return String(s).replace(/[^a-z0-9_-]+/gi, '_').slice(0, 80); }

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const calls = JSON.parse(fs.readFileSync(CALLS, 'utf8'));

  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.goto(URL_, { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise(r => setTimeout(r, 5000));

  let frame = null;
  for (const f of page.frames()) {
    try {
      const has = await f.evaluate(() => typeof google !== 'undefined' && !!(google && google.script && google.script.run));
      if (has) { frame = f; break; }
    } catch (e) { /* cross-origin frame, skip */ }
  }
  if (!frame) { console.error('no frame exposing google.script.run'); await browser.close(); process.exit(2); }
  console.log('RPC frame ready:', frame.url());

  async function call(name, ...args) {
    return frame.evaluate((name, args) => new Promise((resolve) => {
      const t = setTimeout(() => resolve({ ok: false, err: 'client timeout' }), 120000);
      try {
        google.script.run
          .withSuccessHandler(r => { clearTimeout(t); resolve({ ok: true, data: r }); })
          .withFailureHandler(e => { clearTimeout(t); resolve({ ok: false, err: String(e && e.message || e) }); })
          [name](...args);
      } catch (e) {
        clearTimeout(t);
        resolve({ ok: false, err: 'call throw: ' + e.message });
      }
    }), name, args);
  }

  for (const c of calls) {
    const label = c.label || c.name;
    process.stdout.write('CALL ' + label + ' ... ');
    const res = await call(c.name, ...(c.args || []));
    fs.writeFileSync(path.join(OUT, safeName(label) + '.json'), JSON.stringify(res, null, 2));
    if (res.ok) {
      const s = JSON.stringify(res.data);
      console.log('OK', s.length, 'bytes');
      if (s.length < 400) console.log('  ', s.slice(0, 400));
    } else {
      console.log('FAIL', String(res.err).slice(0, 300));
    }
  }
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
