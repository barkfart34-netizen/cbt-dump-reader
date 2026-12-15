const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const PUBLIC = ROOT;
const TOOLS = path.join(ROOT, 'tools');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const AUTO_REFRESH_MINUTES = Number(process.env.AUTO_REFRESH_MINUTES || 0);
const COOLDOWN_MS = Number(process.env.REFRESH_COOLDOWN_SECONDS || 15) * 1000;

// ---------------------------------------------------------------- data cache
let db = null;

function readJSON(p, fallback = null) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}
function unwrap(x) { return x && x.ok !== undefined ? x.data : x; }
const norm = s => String(s ?? '').trim().replace(/^0+/, '');

function loadData() {
  const full = readJSON(path.join(DATA, 'full_dump.json'), { sheets: {} });
  const sheets = full.sheets || {};
  const peserta = sheets.Peserta || [];
  const jawaban = sheets.Jawaban_Siswa || [];
  const pengaturan = sheets.Pengaturan || [];

  const byNisn = new Map();
  for (const p of peserta) byNisn.set(norm(p.NISN), p);

  const latest = new Map();
  for (const a of jawaban) {
    const k = norm(a.NISN) + '|' + a.ID_Soal;
    const cur = latest.get(k);
    if (!cur || Number(a._rowIndex) > Number(cur._rowIndex)) latest.set(k, a);
  }
  const answersByNisn = new Map();
  for (const a of latest.values()) {
    const n = norm(a.NISN);
    if (!answersByNisn.has(n)) answersByNisn.set(n, []);
    answersByNisn.get(n).push(a);
  }
  for (const list of answersByNisn.values()) list.sort((x, y) => String(x.ID_Soal).localeCompare(String(y.ID_Soal)));

  const schools = new Map();
  for (const p of peserta) {
    const name = p.Nama_Sekolah || '(tanpa sekolah)';
    const s = schools.get(name) || { Nama_Sekolah: name, NPSN: String(p.NPSN || ''), Jumlah: 0, Peserta: 0 };
    s.Jumlah++;
    if (String(p.Status_Ujian || '').trim()) s.Peserta++;
    if (!s.NPSN && p.NPSN) s.NPSN = String(p.NPSN);
    schools.set(name, s);
  }

  const settings = unwrap(readJSON(path.join(DATA, 'settings.json')));
  const examInfo = unwrap(readJSON(path.join(DATA, 'exam_info.json')));
  const kunci = readJSON(path.join(DATA, 'kunci_jawaban.json'), []);

  db = {
    loadedAt: new Date().toISOString(),
    exportedAt: full.exported_at || null,
    source: full.source || 'https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc/exec',
    peserta, jawaban, pengaturan, byNisn, answersByNisn,
    schools: [...schools.values()].sort((a, b) => b.Jumlah - a.Jumlah),
    settings, examInfo, kunci, norm
  };
  console.log('[db] loaded', peserta.length, 'peserta,', jawaban.length, 'jawaban,', pengaturan.length, 'pengaturan');
}

// ---------------------------------------------------------------- helpers
function json(res, code, body) {
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*'
  });
  res.end(JSON.stringify(body));
}

function statusCounts() {
  const c = { MENGERJAKAN: 0, BELUM_MULAI: 0, SELESAI: 0, '(kosong)': 0 };
  for (const p of db.peserta) {
    const k = String(p.Status_Ujian || '').trim() || '(kosong)';
    c[k] = (c[k] || 0) + 1;
  }
  return c;
}

function summary() {
  const answered = new Set(db.jawaban.map(a => norm(a.NISN)));
  return {
    loadedAt: db.loadedAt,
    exportedAt: db.exportedAt,
    source: db.source,
    exam: db.settings?.Nama_Ujian || db.examInfo?.Nama_Ujian || 'CBT',
    statusUjian: db.settings?.Status_Ujian || '-',
    token: db.settings?.Token_Ujian || '-',
    peserta: db.peserta.length,
    sekolah: db.schools.length,
    jawaban: db.jawaban.length,
    siswaMenjawab: answered.size,
    kunciTerisi: db.kunci.filter(k => k.Kunci).length,
    kunciTotal: db.kunci.length,
    status: statusCounts(),
    mapel: (db.examInfo?.Mapel_List || []).map(m => ({
      kode: m.Kode_Mapel, nama: m.Nama_Mapel, soal: m.Jumlah_Soal, durasi: m.Durasi_Menit
    })),
    topSchools: db.schools.slice(0, 10),
    lastRefresh: refresh.state
  };
}

// ---------------------------------------------------------------- refresh
const refresh = { state: 'idle', startedAt: null, finishedAt: null, log: [], error: null };

function run(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', d => { out += d; refresh.log.push(d.toString().trimEnd()); trimLog(); });
    p.stderr.on('data', d => { err += d; });
    p.on('error', reject);
    p.on('close', code => code === 0 ? resolve(out) : reject(new Error(cmd + ' exit ' + code + '\n' + err + out)));
  });
}
function trimLog() { if (refresh.log.length > 40) refresh.log.splice(0, refresh.log.length - 40); }

async function doRefresh() {
  if (refresh.state === 'running') return;
  refresh.state = 'running'; refresh.startedAt = new Date().toISOString();
  refresh.finishedAt = null; refresh.error = null; refresh.log = [];
  try {
    refresh.log.push('Menarik Peserta, Jawaban_Siswa, Pengaturan, settings, exam info (HTTP RPC)...');
    await run('node', ['http_rpc.js'], TOOLS);
    refresh.log.push('Menyusun ulang export...');
    await run('node', ['export.js'], TOOLS);
    loadData();
    refresh.state = 'done'; refresh.finishedAt = new Date().toISOString();
    refresh.log.push('Selesai. Data dimuat ulang.');
  } catch (e) {
    refresh.state = 'error'; refresh.finishedAt = new Date().toISOString();
    refresh.error = String(e.message || e);
    refresh.log.push('GAGAL: ' + refresh.error.split('\n')[0]);
  }
}

// ---------------------------------------------------------------- filters
function paginate(list, url) {
  const limit = Math.min(Number(url.searchParams.get('limit') || 25), 200);
  const page = Math.max(Number(url.searchParams.get('page') || 1), 1);
  const total = list.length;
  const pages = Math.max(Math.ceil(total / limit), 1);
  const start = (page - 1) * limit;
  return { total, page, pages, limit, rows: list.slice(start, start + limit) };
}

function filterPeserta(url) {
  const q = (url.searchParams.get('q') || '').toLowerCase().trim();
  const school = url.searchParams.get('school') || '';
  const status = url.searchParams.get('status') || '';
  let rows = db.peserta;
  if (q) rows = rows.filter(r =>
    String(r.NISN).toLowerCase().includes(q) ||
    String(r.Nama_Peserta || '').toLowerCase().includes(q) ||
    String(r.Nama_Sekolah || '').toLowerCase().includes(q) ||
    String(r.Kelas || '').toLowerCase().includes(q));
  if (school) rows = rows.filter(r => String(r.Nama_Sekolah) === school);
  if (status === '(kosong)') rows = rows.filter(r => !String(r.Status_Ujian || '').trim());
  else if (status) rows = rows.filter(r => String(r.Status_Ujian || '') === status);
  return rows;
}

function filterJawaban(url) {
  const q = (url.searchParams.get('q') || '').toLowerCase().trim();
  const soal = url.searchParams.get('soal') || '';
  const tipe = url.searchParams.get('tipe') || '';
  const nisn = url.searchParams.get('nisn') || '';
  let rows = db.jawaban;
  if (q) rows = rows.filter(r =>
    String(r.NISN).includes(q) ||
    String(r.Nama_Peserta || '').toLowerCase().includes(q) ||
    String(r.Nama_Sekolah || '').toLowerCase().includes(q) ||
    String(r.ID_Soal || '').toLowerCase().includes(q));
  if (soal) rows = rows.filter(r => r.ID_Soal === soal);
  if (tipe) rows = rows.filter(r => r.Tipe === tipe);
  if (nisn) rows = rows.filter(r => norm(r.NISN) === norm(nisn));
  return [...rows].sort((a, b) => (b._rowIndex || 0) - (a._rowIndex || 0));
}

function studentPayload(rawNisn) {
  const key = norm(rawNisn);
  const peserta = db.byNisn.get(key) || null;
  const answers = db.answersByNisn.get(key) || [];
  let skor = 0;
  for (const a of answers) skor += Number(a.Skor_Otomatis || 0);
  if (!peserta && !answers.length) return null;
  const base = peserta || (() => {
    const a = answers[0];
    return {
      NISN: a.NISN, Nama_Peserta: a.Nama_Peserta, Nama_Sekolah: a.Nama_Sekolah,
      Jenis_Kelamin: a.Jenis_Kelamin, Kelas: a.Kelas, NPSN: a.NPSN,
      Status_Ujian: 'MENGERJAKAN', Mapel_Aktif: a.Kode_Mapel,
      Jumlah_Pelanggaran: '', Sisa_Detik: '', Waktu_Mulai: '', Waktu_Selesai: ''
    };
  })();
  return { peserta: base, answers, answered: answers.length, skor: Math.round(skor * 100) / 100 };
}

// ---------------------------------------------------------------- server
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const p = url.pathname;

  try {
    if (p === '/' || p === '/index.html') return sendFile(res, path.join(PUBLIC, 'index.html'));
    if (p.startsWith('/static/')) {
      const file = path.normalize(path.join(PUBLIC, p.slice(7)));
      if (!file.startsWith(PUBLIC)) return json(res, 403, { error: 'forbidden' });
      return sendFile(res, file);
    }

    if (p === '/api/summary') return json(res, 200, summary());

    if (p === '/api/peserta') {
      const pg = paginate(filterPeserta(url), url);
      return json(res, 200, pg);
    }

    if (p === '/api/sekolah') {
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const rows = db.schools.filter(s => !q || s.Nama_Sekolah.toLowerCase().includes(q));
      return json(res, 200, { total: rows.length, rows });
    }

    if (p === '/api/jawaban') {
      const pg = paginate(filterJawaban(url), url);
      return json(res, 200, pg);
    }

    if (p.startsWith('/api/siswa/')) {
      const payload = studentPayload(decodeURIComponent(p.slice('/api/siswa/'.length)));
      if (!payload) return json(res, 404, { error: 'NISN tidak ditemukan' });
      return json(res, 200, payload);
    }

    if (p === '/api/kunci') return json(res, 200, { total: db.kunci.length, rows: db.kunci });

    if (p === '/api/config') {
      return json(res, 200, { settings: db.settings, examInfo: db.examInfo, pengaturan: db.pengaturan });
    }

    if (p === '/api/refresh' && req.method === 'POST') {
      if (refresh.state === 'running') return json(res, 202, { state: refresh.state, log: refresh.log });
      if (refresh.state === 'done' && refresh.finishedAt && Date.now() - Date.parse(refresh.finishedAt) < COOLDOWN_MS) {
        const wait = Math.ceil((COOLDOWN_MS - (Date.now() - Date.parse(refresh.finishedAt))) / 1000);
        return json(res, 429, { error: 'Baru saja ditarik. Tunggu ' + wait + ' detik lagi.' });
      }
      doRefresh();
      return json(res, 202, { state: 'running' });
    }
    if (p === '/api/refresh' && req.method === 'GET') return json(res, 200, refresh);

    json(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: String(e.message || e) });
  }
});

function sendFile(res, file) {
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    const ext = path.extname(file).toLowerCase();
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
    res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(buf);
  });
}

loadData();
server.listen(PORT, HOST, () => {
  console.log('CBT dump reader on http://' + (HOST === '0.0.0.0' ? 'localhost' : HOST) + ':' + PORT);
  if (AUTO_REFRESH_MINUTES > 0) {
    const ms = AUTO_REFRESH_MINUTES * 60 * 1000;
    setInterval(() => {
      console.log('[auto] refresh, interval', AUTO_REFRESH_MINUTES, 'min');
      doRefresh();
    }, ms).unref?.();
    console.log('[auto] refresh every', AUTO_REFRESH_MINUTES, 'minutes');
  }
});
