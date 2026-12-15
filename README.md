# CBT Dump Reader — Leaked by ThatGuy

Dashboard web untuk membaca hasil panen data dari deployment Google Apps Script
**CBT TKA / SAS SMP — "10. Tryuot 2 TKA - MKKS SMP Swasta Kab. Mojokerto"**.

**Leaked by ThatGuy.**

Berjalan lokal tanpa database: server Node membaca `data/full_dump.json` (hasil dump)
dan menyajikan dashboard + REST API.

## Isi data

| Dataset | Baris | Isi |
|---|---|---|
| `Peserta` | 3.460 | NISN, nama, JK, kelas, sekolah, NPSN, status ujian, timer, catatan pelanggaran |
| `Jawaban_Siswa` | 19.274 | jawaban per soal (99 siswa, MAT-TO2 + BIN-TO2, 52 soal), skor, status koreksi, timestamp |
| `Pengaturan` | 13 | konfigurasi ujian + `Token_Ujian` |
| `kunci_jawaban` | 52 | 33 kunci direkonstruksi dari baris skor penuh |

Roster: 85 sekolah, 86 NPSN, Kab. Mojokerto, kelas IX. Satu NISN ganda.

## Jalankan

```bash
npm install
npm start
# http://localhost:8720
```

Atau buka langsung `index.html` setelah `data/` terisi — front-end mendeteksi
tidak adanya `/api` dan membaca `data/*.json` sendiri (mode statis). Itulah yang dipakai
GitHub Pages: https://barkfart34-netizen.github.io/cbt-dump-reader/

Tombol **Tarik Data Terbaru** hanya aktif di mode server (butuh Node + browser headless).

### Hosting gratis tanpa kartu kredit

**Opsi A — Leapcell Hobby (REST API + tombol refresh, tanpa CC)**
1. https://leapcell.io → sign in with GitHub (free plan, tanpa kartu).
2. **New Service** → pilih repo `cbt-dump-reader` → runtime Node.js.
3. Build: `npm install --omit=optional` · Start: `node server.js` · port 8080 (default).
4. Set env `AUTO_REFRESH_MINUTES=30` supaya data ditarik otomatis tiap 30 menit.
5. Dapat URL `https://<project>.leapcell.app` — semua `/api/*` hidup, tombol refresh jalan.

**Opsi B — GitHub Pages + GitHub Actions (tanpa server, tanpa CC)**
Workflow `.github/workflows/refresh.yml` menarik data tiap 30 menit lewat HTTP RPC,
commit `data/`, dan Pages otomatis menyajikan versi baru. Tidak ada proses server,
jadi REST API dinamis tidak ada — yang tersedia endpoint JSON statis
(`/data/full_dump.json`, `/data/summary.json`, dst.) dan dashboard tetap penuh.
Aktifkan di repo → **Settings → Actions → General → Workflow permissions → Read and write**.
Jalankan manual sekali dari tab **Actions → refresh-data → Run workflow**.

**Opsi C — Zeabur Free Plan (tanpa CC, tidur saat idle)**
Deploy repo yang sama sebagai Node service; free plan tidak butuh kartu, service
auto-sleep saat idle dan bangun saat request berikutnya.

**Opsi D — Render** (blueprint `render.yaml` tetap disertakan) — sekarang meminta kartu
untuk verifikasi di banyak akun; pakai kalau sudah ada kartu.

Catatan: instance free yang tidur bisa dibangunkan dengan uptime monitor gratis
(cron-job.org / UptimeRobot) yang memanggil `GET /api/summary` tiap 10 menit.
Refresh menarik ±8 MB lewat HTTP RPC tanpa browser, aman di RAM 512 MB.

Pipeline refresh sekarang murni Node (tanpa Python, tanpa Chromium):
`tools/http_rpc.js` memanggil `POST <deployment>/callback` dengan protokol `google.script.run`,
lalu `tools/export.js` menulis ulang `data/*.json` + CSV. `tools/rpc.js` (browser) tetap ada
sebagai cadangan: `npm run refresh:browser`.

## Fitur

- **Ringkasan** — kartu statistik, status peserta, mapel, sekolah teratas.
- **Peserta** — tabel 3.460 baris, cari NISN/nama/sekolah, filter sekolah & status, klik baris untuk detail + jawaban.
- **Sekolah** — 85 sekolah dengan jumlah peserta dan proporsi.
- **Jawaban** — 18.217 baris jawaban, filter soal/tipe, pencarian, paginasi.
- **Kunci Jawaban** — 30 soal, status kunci, kandidat dari data.
- **Konfigurasi** — Pengaturan + info mapel.
- **Reproduksi** — langkah panen ulang.
- **Tarik Data Terbaru** — jalankan `tools/rpc.js` (browser headless) + rebuild export.

## API (mode server)

```
GET  /api/summary
GET  /api/peserta?page=1&limit=50&q=&school=&status=
GET  /api/sekolah?q=
GET  /api/jawaban?page=1&limit=50&q=&soal=&tipe=&nisn=
GET  /api/siswa/:nisn
GET  /api/kunci
GET  /api/config
POST /api/refresh          mulai tarikan baru
GET  /api/refresh          status + log
```

Di GitHub Pages tidak ada server: `fetch('/api/...')` gagal dan dashboard otomatis
memuat `data/full_dump.json`, `data/settings.json`, `data/exam_info.json`,
`data/kunci_jawaban.json` lalu menjalankan filter/paginasi di browser.

## Struktur

```
server.js              server HTTP + API + static
index.html             dashboard (vanilla JS, dual mode: API atau data/*.json)
data/                  hasil dump + export CSV (dipakai mode statis & GitHub Pages)
render.yaml            blueprint Render free (API + refresh)
tools/http_rpc.js      RPC lewat HTTP murni (tanpa browser) — dipakai tombol refresh
tools/export.js        gabung sheet -> full_dump.json + CSV + kunci + rekap
tools/calls.json       daftar pemanggilan
tools/rpc.js           fallback: RPC lewat browser headless (puppeteer-core)
tools/extract.py       ambil payload goog.script.init (HTML + fungsi)
tools/export_all.py    versi Python (cadangan)
tools/keys.py          versi Python (cadangan)
tools/dedupe.py        versi Python (cadangan)
```

## Cara data diambil

Deployment HtmlService mengekspos semua fungsi server ke browser lewat
`google.script.run`, dan getter datanya tidak memeriksa autentikasi:

- `getSheetDataAsObjects(namaSheet)` — dump mentah tab mana pun di spreadsheet terikat
- `getSettingsMap()` — seluruh konfigurasi, termasuk token ujian
- `checkPesertaByNisn(nisn)` — data siswa lengkap
- `getInitialExamInfo()` — metadata ujian

`tools/rpc.js` memuat halaman di browser headless, menemukan iframe sandbox yang
mengekspos `google.script.run`, lalu memanggil fungsi-fungsi itu dan menyimpan JSON-nya.
`export_all.py` menggabungkan hasilnya.

Catatan: `loginAndStartExam` butuh token per-mapel; token global `TKASMP26` ditolak.
`Bank_Soal` dan `Rekap_Nilai` ada tetapi kosong. Tidak ada fungsi destruktif yang dipanggil —
semua operasi baca.

## Lisensi

MIT. Data di `data/` adalah hasil panen; gunakan sesuai tanggung jawab masing-masing.
