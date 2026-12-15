# Dump report — CBT TKA / SAS SMP (Google Apps Script)

**Leaked by ThatGuy.**

**Target:** https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc/exec
**Deployment ID:** AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc
**Stack:** Google Apps Script web app + bound Google Spreadsheet. Front-end HtmlService sandboxed; every server function callable via `google.script.run`.
**Exam:** "10. Tryuot 2 TKA - MKKS SMP Swasta Kab. Mojokerto" — status AKTIF.

## Exposure

The front-end is the only gate. Every top-level server function is exposed to anyone who loads the page, and the data getters do not check auth:

| Function | What it gave |
|---|---|
| `getSheetDataAsObjects(sheetName)` | Raw sheet dump for any tab in the bound spreadsheet, unfiltered. |
| `getSettingsMap()` | Full Pengaturan config incl. global exam token |
| `checkPesertaByNisn(nisn)` | Full student record for any NISN |
| `getInitialExamInfo()` | Exam metadata, subject list, weights, status |
| `gradeSingleQuestion(...)` | Grading helper, callable |
| `loginAndStartExam(payload)` | Token-gated; not bypassed |
| `saveProgress({nisn,...})` | **Writes timer/answers for any NISN, no auth** |
| `submitExam({nisn,...})` | **Force-submits any exam, writes 30 FINAL rows, returns full score rekap** |
| `initDatabase` / `regradeAllSubmissions` / `seedInitialData` | **Destructive admin helpers exposed on the public deployment** |

Full write-up: [`SECURITY.md`](../SECURITY.md).

## Data

| Dataset | Rows | Contents |
|---|---|---|
| Peserta | 3,460 | Nomor, NISN, Nama_Peserta, Jenis_Kelamin, Kelas, Nama_Sekolah, NPSN, Status_Ujian, Mapel_Aktif, Sisa_Detik, Waktu_Mulai, Waktu_Selesai, Jumlah_Pelanggaran, Catatan_Pelanggaran |
| Jawaban_Siswa | 19,274 | NISN, Nama_Peserta, Jenis_Kelamin, Kelas, Nama_Sekolah, NPSN, Kode_Mapel, ID_Soal, Tipe, Jawaban_Siswa, Skor_Otomatis, Skor_Maksimal, Status_Koreksi, Timestamp |
| Pengaturan | 13 | Nama_Ujian, Kelas, Durasi_Menit, Token_Ujian, Acak_Soal, Acak_Opsi, Status_Ujian, Bobot_PG, Bobot_PG_Kompleks, bobot_Soal_Benar_Atau_Salah, Tampilkan_Nilai, Maks_Pelanggaran, Sumber_Gambar_Diizinkan |

**Roster:** 3,460 students, 3,459 unique NISN (one duplicate: 0122611107, SMPTI AL - HIDAYAH), 85 schools, 86 NPSN, grade IX, Kabupaten Mojokerto.

**Live attempts:** 99 distinct students, MAT-TO2 and BIN-TO2, 52 question IDs. Autosave rows accumulate; newest snapshot on top.

**Answer key:** 33 of 52 keys reconstructed from full-score rows.

**Secrets:** `Token_Ujian` = **TKASMP26** (readable by anyone via `getSettingsMap`). Subject login uses a per-subject token; the global one is rejected.

## Files

- `full_dump.json` — Peserta + Jawaban_Siswa + Pengaturan raw objects.
- `peserta.csv`, `pengaturan.csv`, `sekolah.csv`, `peserta_aktif.csv`
- `jawaban_siswa.csv`, `rekap_siswa_terbaru.csv`, `rekap_siswa_dari_jawaban.csv`
- `kunci_jawaban.csv/.json` — reconstructed keys
- `settings.json`, `exam_info.json`, `summary.json`

— Leaked by ThatGuy
