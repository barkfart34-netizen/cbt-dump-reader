// Rebuild data/*.json + CSV from tools/out/*.json. Node port of export_all.py + keys.py + dedupe.py.
const fs = require('fs');
const path = require('path');

const ROOT = path.dirname(__dirname);
const SRC = path.join(ROOT, 'tools', 'out');
const OUT = path.join(ROOT, 'data');
const SOURCE = 'https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc/exec';

const norm = s => String(s ?? '').trim().replace(/^0+/, '');

function load(name) {
  for (const p of [path.join(SRC, name), path.join(OUT, name)]) {
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { /* next */ }
  }
  return null;
}
const unwrap = x => (x && typeof x === 'object' && 'ok' in x) ? x.data : x;

function writeJSON(name, obj) {
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(obj, null, 1));
}

// ---------------------------------------------------------------- csv
function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function writeCSV(name, cols, rows) {
  const lines = [cols.map(csvCell).join(',')];
  for (const r of rows) lines.push(cols.map(c => csvCell(r[c])).join(','));
  fs.writeFileSync(path.join(OUT, name), '\ufeff' + lines.join('\n') + '\n');
}

// ---------------------------------------------------------------- collect
fs.mkdirSync(OUT, { recursive: true });
const known = {
  sheetData_Peserta: 'Peserta',
  sheet_Jawaban_Siswa: 'Jawaban_Siswa',
  sheetData_Pengaturan: 'Pengaturan'
};
const sheets = {};
for (const f of fs.readdirSync(SRC)) {
  if (!f.endsWith('.json')) continue;
  const label = f.slice(0, -5);
  if (['settingsMap', 'initial_exam_info', 'initialExamInfo'].includes(label)) continue;
  let sheet = known[label];
  if (!sheet && label.startsWith('sheet_')) sheet = label.slice(6);
  if (!sheet) continue;
  const data = unwrap(load(f));
  if (Array.isArray(data) && data.length) sheets[sheet] = data;
}
if (!Object.keys(sheets).length) { console.error('no sheet data in tools/out'); process.exit(1); }

const today = new Date().toISOString().slice(0, 10);
writeJSON('full_dump.json', { exported_at: today, source: SOURCE, sheets });

for (const [name, rows] of Object.entries(sheets)) {
  const cols = [];
  const seen = new Set();
  for (const r of rows) for (const k of Object.keys(r)) {
    if (k !== '_rowIndex' && !seen.has(k)) { seen.add(k); cols.push(k); }
  }
  writeCSV(name.toLowerCase() + '.csv', cols, rows);
  console.log('wrote', name, rows.length, 'rows');
}

const settings = unwrap(load('settingsMap.json'));
if (settings) writeJSON('settings.json', settings);

const exam = unwrap(load('initial_exam_info.json')) || unwrap(load('initialExamInfo.json'));
if (exam) writeJSON('exam_info.json', exam);

// ---------------------------------------------------------------- roster exports
const peserta = sheets.Peserta || [];
if (peserta.length) {
  const cols = Object.keys(peserta[0]).filter(k => k !== '_rowIndex');
  writeCSV('peserta.csv', cols, peserta);
  writeCSV('peserta_aktif.csv', cols, peserta.filter(r => String(r.Status_Ujian || '').trim()));

  const schools = new Map();
  for (const r of peserta) {
    const name = r.Nama_Sekolah || '(tanpa sekolah)';
    const s = schools.get(name) || { Nama_Sekolah: name, NPSN: String(r.NPSN || ''), Jumlah_Peserta: 0 };
    s.Jumlah_Peserta++;
    if (!s.NPSN && r.NPSN) s.NPSN = String(r.NPSN);
    schools.set(name, s);
  }
  const sorted = [...schools.values()].sort((a, b) => b.Jumlah_Peserta - a.Jumlah_Peserta);
  writeCSV('sekolah.csv', ['Nama_Sekolah', 'NPSN', 'Jumlah_Peserta'], sorted);
}

// ---------------------------------------------------------------- answers
const jawaban = sheets.Jawaban_Siswa || [];
if (!jawaban.length) { console.error('no Jawaban_Siswa rows'); process.exit(1); }

writeCSV('jawaban_siswa.csv',
  ['_rowIndex', 'NISN', 'Nama_Peserta', 'Jenis_Kelamin', 'Kelas', 'Nama_Sekolah', 'NPSN',
   'Kode_Mapel', 'ID_Soal', 'Tipe', 'Jawaban_Siswa', 'Skor_Otomatis', 'Skor_Maksimal',
   'Status_Koreksi', 'Timestamp'], jawaban);

// latest answer per (nisn, soal)
const latest = new Map();
for (const a of jawaban) {
  const k = norm(a.NISN) + '|' + a.ID_Soal;
  const cur = latest.get(k);
  if (!cur || Number(a._rowIndex) > Number(cur._rowIndex)) latest.set(k, a);
}
const perStudent = new Map();
for (const a of latest.values()) {
  const n = norm(a.NISN);
  const s = perStudent.get(n) || { NISN: String(a.NISN), Nama_Peserta: a.Nama_Peserta, Nama_Sekolah: a.Nama_Sekolah, Kode_Mapel: a.Kode_Mapel, Soal_Dijawab: 0, Skor_Berjalan: 0, Jawaban_FINAL: 0 };
  s.Soal_Dijawab++;
  s.Skor_Berjalan += Number(a.Skor_Otomatis || 0);
  if (a.Status_Koreksi === 'FINAL') s.Jawaban_FINAL++;
  perStudent.set(n, s);
}
const rekap = [...perStudent.values()].map(s => ({ ...s, Skor_Berjalan: Math.round(s.Skor_Berjalan * 100) / 100 }));
rekap.sort((a, b) => b.Skor_Berjalan - a.Skor_Berjalan);
writeCSV('rekap_siswa_terbaru.csv', ['NISN', 'Nama_Peserta', 'Nama_Sekolah', 'Kode_Mapel', 'Soal_Dijawab', 'Skor_Berjalan', 'Jawaban_FINAL'], rekap);

// ---------------------------------------------------------------- answer keys
const byQ = new Map();
for (const r of jawaban) {
  if (!byQ.has(r.ID_Soal)) byQ.set(r.ID_Soal, []);
  byQ.get(r.ID_Soal).push(r);
}
const normPgk = s => String(s).split(',').map(x => x.trim()).filter(Boolean).sort().join(',');
const parseBS = s => {
  const m = {};
  for (const part of String(s).split('|')) {
    const i = part.indexOf(':');
    if (i > 0) m[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return m;
};

const keys = [];
for (const qid of [...byQ.keys()].sort()) {
  const rows = byQ.get(qid);
  const tipe = rows[0].Tipe;
  const entry = { ID_Soal: qid, Tipe: tipe, Rows: rows.length };
  const full = rows.filter(r => Number(r.Skor_Otomatis || 0) >= 19.99);

  if (tipe === 'PG' || tipe === 'PG_KOMPLEKS') {
    const cnt = new Map();
    for (const r of full) {
      const key = tipe === 'PG' ? String(r.Jawaban_Siswa).trim() : normPgk(r.Jawaban_Siswa);
      cnt.set(key, (cnt.get(key) || 0) + 1);
    }
    const best = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0];
    entry.Kunci = best ? best[0] : null;
    entry.Full_Score_Rows = full.length;
    entry.Candidates = Object.fromEntries(cnt);
  } else {
    const parsed = rows.map(r => [parseBS(r.Jawaban_Siswa), Number(r.Skor_Otomatis || 0)]);
    const idx = [...new Set(parsed.flatMap(([m]) => Object.keys(m)))].sort();
    entry.Kunci = null;
    entry.Model_Fit_Rows = 0;
    if (idx.length && idx.length <= 12) {
      let best = null, bestHits = -1;
      for (let mask = 0; mask < (1 << idx.length); mask++) {
        const key = {};
        idx.forEach((k, i) => { key[k] = (mask >> i) & 1 ? 'BENAR' : 'SALAH'; });
        let hits = 0;
        for (const [m, sc] of parsed) {
          const correct = idx.filter(k => m[k] === key[k]).length;
          const pred = Math.round(correct / idx.length * 20 * 100) / 100;
          if (Math.abs(pred - sc) < 0.05) hits++;
        }
        if (hits > bestHits) { best = key; bestHits = hits; }
      }
      if (best) {
        entry.Kunci = idx.map(k => `${k}:${best[k]}`).join('|');
        entry.Model_Fit_Rows = bestHits;
      }
    }
  }
  keys.push(entry);
}
writeJSON('kunci_jawaban.json', keys);
{
  const lines = ['ID_Soal,Tipe,Kunci'];
  for (const k of keys) lines.push(`${k.ID_Soal},${k.Tipe},"${k.Kunci || ''}"`);
  fs.writeFileSync(path.join(OUT, 'kunci_jawaban.csv'), '\ufeff' + lines.join('\n') + '\n');
}

// ---------------------------------------------------------------- summary
const statusCounts = {};
for (const r of peserta) {
  const k = String(r.Status_Ujian || '').trim() || '(kosong)';
  statusCounts[k] = (statusCounts[k] || 0) + 1;
}
const summary = {
  exported_at: today,
  source: SOURCE,
  data_sets: Object.fromEntries(Object.entries(sheets).map(([k, v]) => [k, v.length])),
  peserta_total: peserta.length,
  unique_nisn: new Set(peserta.map(r => String(r.NISN))).size,
  sekolah_total: new Set(peserta.map(r => r.Nama_Sekolah)).size,
  status_counts: statusCounts,
  violations_logged: peserta.filter(r => ![ '', 0, null, undefined ].includes(r.Jumlah_Pelanggaran)).length
};
writeJSON('summary.json', summary);

console.log('keys:', keys.filter(k => k.Kunci).length, '/', keys.length);
console.log('students answered:', perStudent.size);
console.log(JSON.stringify(summary.data_sets));
