# Security findings — CBT TKA/SAS SMP (Google Apps Script)

**Target:** `https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc/exec`
**Date:** 2026-12-15
**Method:** `POST <deployment>/callback` dengan protokol `google.script.run` (tanpa browser, tanpa cookie). Semua pembuktian pakai baris demo (NISN `912345xx`), bukan siswa asli.

> Semua fungsi di bawah ini dipanggil **tanpa login, tanpa cookie, tanpa token** kecuali disebut lain.

## Critical

### C1 — `submitExam()` tanpa sesi: paksa kumpul ujian siapa pun
Payload minimum: `{"nisn":"<NISN>","kodeMapel":"<KODE>","answers":{},"autoSubmittedByViolation":false}`.

Efek yang terbukti pada `91234502` (status `BELUM_MULAI`):
- `Peserta.Status_Ujian` → `SELESAI`, `Waktu_Selesai` terisi, `Sisa_Detik` → 0
- 30 baris `Jawaban_Siswa` dibuat dengan `Status_Koreksi = FINAL`, skor 0
- Respons berisi rekap lengkap (Nilai_Akhir, Benar_PG, Total_PG, dll) → juga berfungsi sebagai **oracle nilai**

Artinya: siapa pun bisa mengosongkan nilai seluruh 3.460 peserta, atau mengumpulkan ujian dengan jawaban pilihannya sendiri, lalu membaca hasil koreksinya. Tidak ada verifikasi sesi, token, atau kepemilikan NISN.

### C2 — Helper admin publik
`initDatabase`, `initDatabaseWithAlert`, `seedInitialData`, `regradeAllSubmissions`, `regradeAllSubmissionsWithAlert` ada di daftar fungsi deployment dan bisa dipanggil lewat URL yang sama. `regradeAllSubmissions` menimpa seluruh skor; `initDatabase`/`seedInitialData` menulis ulang tabel. Tidak dipanggil saat pengujian.

## High

### H1 — `saveProgress()` menulis ke siswa mana pun
Payload `{"nisn":"<NISN>","kodeMapel":"...","answers":{...},"sisaDetik":N}` → `{"success":true}`.
Terbukti: `91234502.Sisa_Detik` berubah dari kosong → `42` tanpa login. Ini jalur untuk mengubah timer, menanam jawaban, atau mengacaukan sesi peserta.

### H2 — Seluruh data bisa dibaca tanpa auth
- `getSheetDataAsObjects("Peserta")` → 3.460 baris PII (NISN, nama, sekolah, NPSN, status, catatan pelanggaran)
- `getSheetDataAsObjects("Jawaban_Siswa")` → 20.000+ baris jawaban live
- `getSettingsMap()` / `getSheetDataAsObjects("Pengaturan")` → `Token_Ujian = TKASMP26`
- `checkPesertaByNisn(nisn)` → data lengkap per siswa; 3.459 NISN unik bisa dienumerasi

### H3 — CSRF drive-by
Endpoint `/callback` menerima `application/x-www-form-urlencoded` (simple request, tanpa preflight) dan tidak mengirim header CORS. Halaman web mana pun bisa mengirim `POST` lintas-origin; respons tidak terbaca, tetapi efek tulis (`submitExam`, `saveProgress`) tetap terjadi. Tidak ada token anti-CSRF.

## Medium

### M1 — Token ujian global bocor
`TKASMP26` dibaca bebas. `loginAndStartExam()` memvalidasi token (global ditolak, perlu token per mapel), tetapi error message membedakan token salah vs NISN salah, dan tidak ada rate limit — brute force token per mapel mungkin.

### M2 — `loginAndStartExam()` tanpa `token`
Mengembalikan `null` mentah (exception server tidak tertangani), bukan respons JSON yang rapi.

### M3 — Fungsi koreksi terekspos
`gradeSingleQuestion`, `recordViolation`, `upsertStudentAnswers` ada di permukaan publik. Dalam probe, `recordViolation` mengembalikan `{"success":false}` (butuh sesi aktif) dan `upsertStudentAnswers` mengembalikan `null` untuk bentuk argumen yang dicoba; tetap harus dianggap permukaan serang karena tidak ada dokumentasi validasi dan seluruh fungsi lain tidak berautentikasi.

## Rekomendasi

1. Jangan taruh helper admin di deployment publik — pindahkan ke project terpisah atau `if (Session.getActiveUser().getEmail() === '<admin>')` guard.
2. `submitExam`/`saveProgress`/`recordViolation` wajib memverifikasi sesi ujian server-side (mis. token sesi per peserta yang diterbitkan saat `loginAndStartExam` berhasil dan disimpan di CacheService/PropertiesService), bukan hanya `nisn` dari body.
3. Hapus `Token_Ujian` dari `getSettingsMap()`; jangan pernah mengirim konfigurasi penuh ke client.
4. Batasi `getSheetDataAsObjects` ke tab yang memang dibutuhkan front-end, dan butuh sesi.
5. Tambahkan token anti-CSRF + tolak request tanpa header internal; set `X-Frame-Options: DENY`.
6. Rate limit `loginAndStartExam` per NISN/IP; jangan bedakan pesan error token vs NISN.
