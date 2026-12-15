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

Atau buka langsung `public/index.html` setelah `public/data/` terisi — front-end mendeteksi
tidak adanya `/api` dan membaca `data/*.json` sendiri (mode statis). Itulah yang dipakai
GitHub Pages: https://barkfart34-netizen.github.io/cbt-dump-reader/

Tombol **Tarik Data Terbaru** hanya aktif di mode server (butuh Node + browser headless).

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
public/index.html      dashboard (vanilla JS, dual mode: API atau data/*.json)
public/data/           hasil dump + export CSV (dipakai mode statis & GitHub Pages)
tools/extract.py       ambil payload goog.script.init (HTML + fungsi)
tools/rpc.js           panggil google.script.run lewat iframe sandbox (puppeteer-core)
tools/calls.json       daftar pemanggilan
tools/export_all.py    gabung sheet -> full_dump.json + CSV
tools/keys.py          rekonstruksi kunci jawaban
tools/dedupe.py        jawaban terbaru per siswa/soal + rekap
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
