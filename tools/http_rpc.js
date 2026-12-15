// Pure-HTTP google.script.run client — no browser, no cookies.
// Captured protocol: POST <deployment>/callback?nocache_id=N
// body: request=["fn","[args]",null,[0],null,null,null,0]
// resp: )]}' \n\n [["op.exec",[0,"<json string>"]],["di",ms]]
const fs = require('fs');
const path = require('path');

const BASE = process.env.TARGET_URL ||
  'https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc/exec';
const ORIGIN = BASE.replace(/\/exec.*$/, '');
const OUT = path.join(__dirname, 'out');
const CALLS = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'calls.json');
const TIMEOUT_MS = Number(process.env.RPC_TIMEOUT_MS || 90000);

let counter = Date.now() % 100000;

function safeName(s) { return String(s).replace(/[^a-z0-9_-]+/gi, '_').slice(0, 80); }

async function call(fn, args = []) {
  const body = new URLSearchParams({
    request: JSON.stringify([fn, JSON.stringify(args), null, [0], null, null, null, 0])
  });
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  let raw;
  try {
    const res = await fetch(`${ORIGIN}/callback?nocache_id=${++counter}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'x-same-domain': '1',
        'referer': `${ORIGIN}/exec`,
        'user-agent': 'Mozilla/5.0 (compatible; cbt-dump-reader)'
      },
      body,
      signal: ac.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    raw = await res.text();
  } finally {
    clearTimeout(t);
  }

  if (raw.startsWith(")]}'")) {
    const nl = raw.indexOf('\n');
    raw = nl >= 0 ? raw.slice(nl).trim() : raw.slice(5);
  }
  let data;
  try { data = JSON.parse(raw); } catch (e) { throw new Error('bad response: ' + raw.slice(0, 120)); }

  const first = data[0];
  if (!Array.isArray(first) || first[0] !== 'op.exec') throw new Error('unexpected op: ' + JSON.stringify(data).slice(0, 160));
  const args = first[1];
  if (!Array.isArray(args)) return { __raw__: args };
  const [status, payload] = args;
  if (status !== 0) throw new Error('server error: ' + String(payload).slice(0, 300));
  try { return JSON.parse(payload); } catch { return payload; }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const calls = JSON.parse(fs.readFileSync(CALLS, 'utf8'));
  let failed = 0;
  for (const c of calls) {
    const label = c.label || c.name;
    process.stdout.write('CALL ' + label + ' ... ');
    try {
      const data = await call(c.name, c.args || []);
      fs.writeFileSync(path.join(OUT, safeName(label) + '.json'), JSON.stringify({ ok: true, data }));
      const size = JSON.stringify(data).length;
      console.log('OK', size, 'bytes');
    } catch (e) {
      failed++;
      fs.writeFileSync(path.join(OUT, safeName(label) + '.json'), JSON.stringify({ ok: false, err: String(e.message || e) }));
      console.log('FAIL', String(e.message || e).slice(0, 200));
    }
  }
  if (failed) process.exit(1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
