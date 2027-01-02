# Perubahan UI Pandu

Palet navy #123B66 + emas #C9A24D dan font Inter/Poppins dipertahankan.

## Batas unggah: satu sumber kebenaran
`src/config/uploads.js`. Sebelumnya tidak konsisten (Registri 10MB, AddDocument 20MB, OCR 5MB).
- Dokumen PDF: 100 MB
- Arsip ZIP (batch): 200 MB, maks. 50 dokumen
- Scan OCR (PDF/PNG/JPG): 25 MB
- Foto profil: 5 MB
Ubah angka di file ini, semua layar ikut. Catatan: batas di backend (FastAPI/proxy) harus disamakan.

## Bug yang diperbaiki
- Tombol "Keluar" admin tidak menghapus token (sesi tetap aktif).
- Judul header admin salah di /registri, /validasi, /evaluasi.
- Status penolakan (refused) dari backend tidak pernah ditampilkan di chat.
- Kutipan dokumen (`quote`) tidak pernah dirender di kartu sitasi.
- SourceDetail & DocumentDetail menampilkan layar kosong saat memuat / dokumen tidak ada.
- Tombol "Filter" di Registri & Validasi tidak berfungsi.
- Halaman Validasi: tombol "Periksa" hanya alert().

## Fitur baru
- Chart SVG asli (tanpa library): status dokumen di dashboard, tren evaluasi + garis target di Evaluasi.
- Panel tinjauan Validasi: metadata, buka PDF, checklist wajib, catatan (wajib saat menolak), setujui/tolak via API.
- Upload drag & drop dengan validasi ukuran/format dan pesan error yang jelas.
- Chat: textarea yang membesar, Enter kirim / Shift+Enter baris baru, salin jawaban, tanya ulang, sitasi bernomor.
- Dashboard mahasiswa: "Lanjutkan percakapan" dari riwayat lokal.
- Empty state & skeleton loading di tabel admin.
- Login: error inline, penjelasan peran mahasiswa/admin.

## File baru
src/config/uploads.js · src/components/charts/{BarChart,TrendLine}.jsx, charts.css · src/pages/admin/Validasi.css

## Belum dikerjakan
Halaman legacy (Mahasiswa, Dokumen, Proposal, Bimbingan) dan duplikat komponen ui/ vs common/ tidak disentuh.
Data di admin Dashboard & Evaluasi masih contoh statis, sambungkan ke API bila endpoint-nya ada.

---

# Tahap 2: Integrasi dengan Pandu-Backend

Semua halaman admin & mahasiswa utama kini memakai API backend; tidak ada lagi angka contoh di Dashboard, Evaluasi, OCR, Pengaturan.
Setiap panggilan `api()` di frontend sudah dicocokkan otomatis dengan route backend (35/35 cocok, termasuk metode HTTP).

## Backend: yang ditambah/diubah
| Endpoint | Fungsi |
|---|---|
| `GET /api/config/public` | batas unggah; frontend membacanya saat start (`loadUploadLimits` di main.jsx) |
| `POST /api/documents` | batas dari `MAX_UPLOAD_MB` (100MB), berkas di-stream ke disk per 1MB, bukan dimuat utuh ke RAM |
| `POST /api/documents/batch` | unggah ZIP (200MB, maks. 50 PDF); tahan zip bomb, lewati duplikat & non-PDF dengan alasan |
| `GET /api/dashboard/activity` | linimasa aktivitas dari jejak waktu registri & evaluasi |
| `GET /api/dashboard/summary` | + `expiring_soon` (≤30 hari), `eval_questions` |
| `GET /api/dashboard/system` | konfigurasi aktif untuk Pengaturan (hanya baca) |
| `PATCH /api/auth/me`, `POST /api/auth/password` | ubah nama & kata sandi admin (dibatasi laju) |

Tidak ada perubahan skema database, database lama tetap bisa dipakai. Tes baru di `tests/test_api.py` (jalankan `pytest`).

## Frontend: yang tersambung
- Dashboard admin: statistik, grafik status, aktivitas, antrean → data asli.
- Registri: unggah PDF **atau ZIP**; tombol Edit kini menyimpan lewat PATCH.
- Validasi: catatan dikirim ke backend; tombol setujui terkunci sampai teks selesai diolah; antrean memperbarui diri tiap 5 detik.
- Evaluasi: metrik dari run terakhir, tren dari riwayat run, tombol "Jalankan evaluasi", impor CSV, detail per pertanyaan, panel penggunaan nyata.
- OCR → "Pengolahan Teks Dokumen": teks hasil ekstraksi asli, proses ulang, tempel teks OCR untuk PDF hasil pindai (pemisah halaman `---`).
- Pengaturan: profil, ganti kata sandi, konfigurasi sistem.
- Chat: tombol "Membantu? Ya/Tidak" → umpan balik; error server tidak lagi tampil sebagai "informasi tidak ditemukan".
- Dashboard mahasiswa: dokumen dari API (sebelumnya data statis ber-id `doc-1` yang selalu "tidak ditemukan").
- Tanggal dari server (UTC) ditampilkan benar dalam WIB (`src/utils/time.js`).

## Masih statis
FAQ (admin & mahasiswa), OCR mahasiswa (`/ocr`), halaman legacy (Mahasiswa/Dokumen/Proposal/Bimbingan). `src/pages/Document.jsx` mengimpor `mockDocuments` yang tidak ada, tapi tidak dipakai di routing.
Backend tidak punya mesin OCR, teks OCR dibuat di luar (mis. Tesseract) lalu ditempel di halaman Pengolahan Teks.

---

# Tahap 3: Landing page interaktif + pemeriksaan menyeluruh

## Cara verifikasi kali ini
Frontend di-build sungguhan dengan `bun` (180+ modul, tanpa error), lalu dijalankan di Chromium dengan server tiruan
yang meniru respons backend. Alur klik diuji otomatis: demo landing (pilih contoh & ketik sendiri), lanjut ke Asisten,
FAQ dari API, kartu dokumen → detail, validasi form FAQ & Registri, menu HP. Tidak ada error JavaScript.
Backend tetap belum dijalankan di sini (FastAPI tidak bisa di-install), jalankan `pytest`.

## Landing page (`/`)
- Demo "Coba langsung" memanggil `POST /api/chat/ask` sungguhan: jawaban + kutipan sumber, atau status penolakan.
- Jumlah dokumen dan daftar dokumen diambil dari `/api/documents/public`; kartu membuka detail dokumen.
- "Cara Kerja" berupa tab interaktif (klik atau panah keyboard), sesuai tahap pipeline RAG di backend.
- FAQ diambil dari backend (`/api/faq`), dengan daftar bawaan bila server mati.
- Navigasi menandai bagian yang sedang dibaca; menu hamburger di HP; konten tidak lagi bergantung pada animasi scroll untuk terlihat.

## Ditemukan & diperbaiki saat pemeriksaan menyeluruh
- FAQ admin: tombol Tambah/Edit/Hapus/Filter tidak berfungsi → FAQ kini tersimpan di backend (tabel baru `faqs`, migrasi `0002_faq`).
- FAQ mahasiswa: isi statis dengan klaim "100% valid" → diambil dari backend, klaim diganti yang jujur.
- Lonceng notifikasi admin selalu bertitik merah tanpa makna → kini jumlah dokumen menunggu validasi, membuka antrean.
- Pengaturan mahasiswa menampilkan NIM & prodi palsu (bertentangan dengan "tanpa akun") → kini riwayat percakapan (bisa dihapus) + penjelasan privasi.
- Sidebar mahasiswa menampilkan "NIM:12345678" → "Tanpa akun".
- Registri: 11 `alert()` → pesan di halaman dan di form.
- Bentrok nama kelas CSS antar halaman (`.stat-item`, `.faq-item`, `.header-actions`) yang merusak tampilan landing.
- Label target grafik Evaluasi terpotong/menabrak garis; tombol "Tambah Dokumen" terlipat dua baris.

## Masih statis / di luar cakupan
Halaman OCR mahasiswa (`/ocr`) masih contoh; halaman legacy (Mahasiswa, Dokumen, Proposal, Bimbingan) tidak ada di menu dan tidak disentuh.

---

# Tahap 4: Khusus mahasiswa UNP, 6 dokumen di database, tanya PDF sendiri

## Akses
- Mahasiswa wajib daftar/masuk sebelum bertanya (email apa pun untuk sementara; nanti SSO UNP).
  Batasi ke email kampus kapan saja lewat `ALLOWED_EMAIL_DOMAINS` di `.env` backend.
- Landing: tombol "Masuk / Daftar"; "Masuk Admin" pindah ke footer. Pertanyaan di demo dibawa melewati pendaftaran lalu langsung dijawab.
- Akun mahasiswa tidak bisa membuka panel admin (frontend mengalihkan, backend menolak 403).
- Bug lama diperbaiki: login dengan email tanpa kata "admin" sebelumnya langsung masuk asisten tanpa autentikasi.

## Database (`Pandu-Backend/pandu.db`)
| Dokumen | Status | Alasan |
|---|---|---|
| Kalender Akademik UNP 2026/2027 | Terverifikasi | berlaku s.d. 30 Juni 2027 |
| Juknis Pendaftaran Yudisium (Portal) | Terverifikasi | panduan portal, tanpa batas waktu |
| Buku Panduan PKL | Terverifikasi | hlm. 1–8 (sampul & daftar isi) dilewati |
| Jadwal & Tata Cara Pendaftaran Yudisium (Wisuda 143) | Kedaluwarsa | periode Januari–Juni 2026 sudah lewat; hlm. 2 berupa gambar |
| Jadwal & Tata Cara Pendaftaran Wisuda Periode 143 | Kedaluwarsa | wisuda 29–30 Juni 2026 sudah lewat |
| Pelaksanaan TA Mahasiswa UNP | Menunggu Validasi | hasil pindai tanpa teks, perlu OCR |
Verifikasi otomatis ini hanya untuk pengembangan, tinjau ulang di panel admin.
Bug database lama diperbaiki: kolom `documents.skip_pages` tidak ada sehingga backend error saat membaca dokumen;
kini backend menambahkan kolom yang tertinggal secara otomatis saat start.

## Tanya PDF sendiri
- Tombol klip di Chat → unggah PDF → tanyakan apa saja; termasuk "ringkas dokumen ini" / "apa isi utamanya".
- Jawaban berlabel "Dari dokumen Anda", tombol "Buka PDF Anda" membuka halaman yang dikutip.
- Hanya pemilik yang bisa mengakses; tidak dicatat; terhapus otomatis setelah 72 jam; kelola di Pengaturan.

## Penting: kualitas jawaban
Dengan `LLM_PROVIDER=fake` (bawaan), Pandu tidak menyusun jawaban, hanya mengambil satu kalimat dokumen,
dan dengan ambang bawaan 0.35 hampir semua pertanyaan ditolak. Untuk jawaban yang mengikuti permintaan
pengguna, pakai model sungguhan (OpenAI, atau Ollama lokal gratis), lihat `.env.example`, lalu `python -m scripts.reingest_all`.

---

# Tahap 5: Siap dipakai dengan model gratis (Gemini free tier / Ollama)
- Penilaian "apakah potongan dokumen memuat jawaban" kini 1 panggilan untuk semua potongan (sebelumnya 1 panggilan
  per potongan). Satu pertanyaan = 2 panggilan model, bukan 6, penting agar kuota jalur gratis tidak cepat habis.
- Saat API membalas 429 (batas laju), backend menunggu sebentar lalu mencoba sekali lagi.
- Alamat API dengan garis miring di akhir tidak lagi menghasilkan URL ganda (`//chat/completions`).
- `.env.example` berisi contoh konfigurasi Gemini.

---

# Tahap 6: Maskot panda merah
- 14 pose dipotong dari lembar stiker, latar transparan, pinggiran kuning/merah sisa penghapusan latar dibersihkan,
  semua pose berdiri di garis lantai yang sama. File: `src/assets/mascot/` (WebP 256px + 512px untuk layar tajam).
- Komponen `src/components/mascot/PandaMascot.jsx`, dipakai di:
  - Chat & demo landing saat mencari jawaban: membaca → berpikir → serius → membaca → kaget, dengan keterangan
    "Membuka dokumen resmi… / Mencari pasal yang cocok… / Memeriksa sumbernya… / Menyusun jawaban…"
  - Saat menanyakan PDF sendiri: membaca ↔ berpikir ↔ ransel
  - Sambutan chat: menyapa ↔ melambai · Jawaban ditolak: cemas · Server mati: tidur · Ajakan login: "Semangat Terus!"
- Setiap ganti pose ada lompatan kecil; berhenti beranimasi bila pengguna mengaktifkan "kurangi gerakan".

---

# Tahap 7: Nama Pandu, aplikasi HP, riwayat chat di akun
- **Nama baru: Pandu (Pemandu Akademik UNP).** Logo kepala panda di sidebar, login, landing, avatar chat.
  Semua nama internal sudah memakai Pandu (`pandu.db`, kunci `pandu_*` di browser, admin@pandu.local). Database lama dipindah otomatis.
- **Splash screen**: panda + "Pandu", tampil sampai konfigurasi server termuat, lalu memudar.
- **Ikon & PWA**: favicon, apple-touch-icon, ikon 192/512/maskable, `manifest.webmanifest` (bisa "Tambah ke layar utama").
- **Riwayat chat tersimpan di server per akun** (`/api/conversations`), bisa dibuka dari HP/laptop lain.
  Riwayat lama yang tersimpan di browser dipindahkan otomatis sekali saat login.
- **Halaman Riwayat Chat** (`/riwayat`): cari, dikelompokkan per waktu, ganti judul, hapus.
- **Hapus akun dari dalam aplikasi** (Pengaturan → Hapus akun), syarat wajib Play Store & App Store.
- **Siap dibungkus jadi aplikasi** dengan Capacitor: `capacitor.config.json` (id.ac.unp.pandu), `.env.mobile.example`,
  panduan lengkap di `MOBILE.md`. CORS backend sudah mengizinkan `capacitor://localhost` & `https://localhost`.
- **Tampilan HP**: jarak aman untuk poni/garis bawah layar, tinggi layar mengikuti `100dvh`,
  kotak ketik chat selalu terlihat (hanya daftar pesan yang menggulir), placeholder dipersingkat.
- **Teks privasi diperbarui**: riwayat chat disimpan per akun; log evaluasi tetap anonim; PDF pribadi tidak dicatat dan terhapus otomatis.

---

# Tahap 8: Unggah Word (.docx) & sapaan nama
- **Admin bisa mengunggah dokumen Word (.docx)** selain PDF, satu per satu atau di dalam ZIP (boleh campur PDF + Word).
  - Teks, tabel (dibaca per baris, sel dipisah " | "), BAB/Pasal ikut terbaca.
  - Nomor halaman memakai pemisah halaman yang tersimpan di berkas Word; bila tidak ada, dibagi ±3.000 karakter per halaman.
  - Ditolak dengan pesan jelas: .doc lama (minta Simpan Sebagai .docx), .docm bermakro, berkas terkunci, ZIP yang bukan Word.
  - Word tidak bisa dipratinjau di browser, jadi tombolnya menjadi "Unduh Berkas Word"; daftar registri memberi label "Word".
  - Nama dokumen terisi otomatis dari nama berkas saat memilih file.
- **Mahasiswa juga bisa melampirkan Word** di chat untuk ditanyakan isinya (sama seperti PDF pribadi).
- **Sapaan nama** di chat baru dan beranda: "Selamat Datang, Ilham Sanusi" sesuai nama akun
  (nama yang diketik huruf kecil semua ditampilkan berhuruf kapital di awal kata). Tanpa nama: "Selamat Datang di Pandu".
- Backend: modul baru `app/rag/docx_text.py` (tanpa dependensi tambahan), `file_type` ("pdf"/"docx") di data dokumen & kutipan.
- Tes baru: `test_upload_docx`, `test_docx_rejections`, `test_batch_zip_with_docx`, `test_private_docx`.

---

# Tahap 9: Mode demo multi-perangkat (/demo)
- Halaman baru **`/demo`** (tautan "Mode demo" di footer halaman awal): Pandu yang sungguhan berjalan di dalam
  bingkai **Android, iPhone, Tablet, Windows, dan Mac** sekaligus. Semua bisa diklik, diketik, login, bertanya.
- Pilih perangkat mana saja (tombol Semua / per perangkat), pilih halaman awal (Halaman awal, Masuk, Chat,
  Beranda, Riwayat, Panel admin), atur ukuran (Pas layar / 35–100%).
- Tiap perangkat punya tombol **Putar layar** (HP & tablet), **Muat ulang**, dan **Buka di tab baru**.
- Ukuran layar mengikuti perangkat asli (mis. iPhone 15 = 393×852, iPad Air = 820×1180), jadi tampilan di bingkai
  sama dengan yang terlihat di perangkat itu. Pilihan tersimpan di browser.
- Perbaikan: judul halaman di tablet tidak lagi tertutup tombol menu.

---

# Tahap 10: Tiga bahasa: Indonesia, English, 中文
- Semua halaman (mahasiswa, admin, halaman awal, masuk/daftar, mode demo) tersedia dalam **Bahasa Indonesia, English, dan 中文 (简体)**.
- Pemilih bahasa ada di: header halaman awal & menu HP, halaman masuk, sidebar mahasiswa, header admin,
  Pengaturan → Bahasa, dan toolbar /demo. Pilihan tersimpan; bahasa pertama mengikuti bahasa browser.
- **Jawaban AI ikut bahasa pilihan.** Frontend mengirim `Accept-Language`; backend menambahkan instruksi bahasa ke prompt
  (kutipan dokumen tetap asli Bahasa Indonesia, judul/pasal/tanggal tidak diubah). Pesan penolakan juga diterjemahkan.
- Pesan error backend (login salah, batas unggah, dll.) dan umpan aktivitas admin ikut bahasa pengguna
  (`app/i18n.py`, middleware). Pesan yang belum ada di kamus tetap Bahasa Indonesia.
- Tanggal & jam mengikuti format tiap bahasa (12 Okt 2026 · Oct 12, 2026 · 2026年10月12日).
- Kamus: `src/i18n/locales/*.js` (≈860 kunci × 3 bahasa). Tambah/ubah teks cukup di sana.
- Tetap asli: nama dokumen, isi dokumen & kutipan, FAQ yang ditulis admin, judul percakapan tersimpan.
- Tes baru: `test_language_errors_and_refusal`, `test_language_instruction_in_prompt`.

---

# Tahap 11: Splash screen berkedip
- Splash menampilkan 5 stiker panda bergantian: Menyapa → Melambai → Membaca → Tertawa → Semangat.
- Tiap 0,6 detik stiker lama menghilang, jeda singkat, lalu stiker berikutnya muncul; berhenti di "Semangat!".
- Total ±3 detik saat pertama dibuka di tab itu; dibuka ulang di tab yang sama hanya sekilas (±0,75 detik).
- Pengguna yang mengaktifkan "kurangi gerakan" melihat satu stiker saja tanpa menunggu.
- Berkas: `index.html`, `src/main.jsx`, `public/splash/*.webp`.

---

# Tahap 12: Pemandu Kampus UNP & Info Kampus
- **Slogan baru: "Pandu, Pemandu Kampus UNP"** (splash, judul tab, halaman awal, masuk, manifest aplikasi, 3 bahasa).
- **Topik bersama** untuk dokumen resmi dan Info Kampus: Akademik · Maba · KKN · Beasiswa · Lomba & Dies Natalis ·
  Seminar & Acara · Berita. Registri dokumen punya pilihan & filter topik; halaman Dokumen mahasiswa bisa difilter.
- **Info Kampus (admin → Info Kampus):**
  - Unggah **foto poster** (mis. dari Instagram UNP, bisa banyak sekaligus) atau **tempel teks** pengumuman/berita.
  - AI membaca isinya: judul, topik, jenis (seminar, lomba, wawancara, pengumuman hasil, berita…), tanggal & jam WIB,
    tempat, online/offline/hybrid, penyelenggara, tautan daftar, biaya, ringkasan 3 bahasa, dan isi lengkap
    (mis. daftar pemenang/penerima). Admin memeriksa, mengubah, lalu **Terbitkan**.
  - Masa tayang otomatis: sampai acara selesai, atau 30 hari sejak terbit (90 hari untuk pengumuman hasil); bisa diatur.
- **Mahasiswa:** halaman **Info Kampus** (/info) dengan tab Terbaru / Acara mendatang dan filter topik; beranda
  menampilkan "Info kampus terbaru".
- **Chat:** pertanyaan kabar/jadwal/hasil dijawab dengan **kartu poster + ringkasan** (acara apa, tanggal, tempat,
  online/offline), misalnya "Kapan seminar terdekat?", "Siapa pemenang lomba Dies Natalis?", "Kapan wawancara beasiswa?".
  Pertanyaan aturan ("syarat seminar proposal", "cara daftar KKN") tetap dijawab dari dokumen resmi dengan kutipan;
  bila dokumen tidak menjawab tetapi ada info terkait, Pandu menawarkan info itu.
- Membaca poster butuh model AI yang bisa melihat gambar (`VISION_MODEL`, mis. model Flash Gemini). Dengan provider
  fake, admin mengisi detail secara manual.
- Backend baru: `app/api/events.py`, `app/services/events.py`, migrasi `0005_info_kampus`, `0006_topik_dokumen`.
  Tes baru: `test_info_kampus_*`, `test_document_topic`.

---

# Tahap 13: Mode terang & gelap
- Pilihan **Terang / Gelap / Ikuti perangkat** di Pengaturan → Tampilan, plus tombol cepat ☀/☾ di halaman awal,
  halaman masuk, sidebar mahasiswa, header admin, dan /demo. Pilihan tersimpan; default mengikuti tema HP/laptop.
- Tema dipasang sebelum halaman tampil (tanpa kedipan putih), splash ikut gelap, warna bilah status HP ikut berganti.
- Semua warna memakai token tema (`src/index.css`, blok `:root[data-theme="dark"]`); warna tetap navy untuk
  sidebar admin, logo, dan panel promosi (`--brand`, `--brand-deep`).
- Berkas baru: `src/theme.js`, `src/components/theme/ThemeSwitcher.jsx`.

---

# Tahap 14: Suara "Pan-du!" di splash
- (Riwayat) Splash sempat memutar panggilan maskot "Pan-du!": dua cicitan nada lembut + kilau kecil (±0,8 detik), dibuat dengan
  kode, bukan rekaman manusia, bebas hak cipta (`public/sound/pandu.mp3`, pembuatnya `tools/cicit-pandu.py`).
  Versi pertama (sintesis vokal, `tools/suara-pandu.py`) diganti karena terdengar tidak jelas.
- Diganti lagi dengan suara animasi yang **menyanyikan "Paaa-nduuu~"** (±1,5 detik, nada G4 → C5 dengan vibrato),
  dibuat dengan `tools/nyanyi-pandu.py`. Versi cicitan tetap ada di `tools/cicit-pandu.py`.
- Akhirnya dipakai **jingle 3 nada marimba** (C6–E6–G6, ±1,2 detik, `python tools/jingle-pandu.py out.wav marimba`) karena suara ucapan
  buatan tidak enak didengar. Untuk suara "Pandu" yang diucapkan, ganti `public/sound/pandu.mp3` dengan rekaman.
- Hanya saat pembukaan pertama di tab/sesi itu. Bisa dimatikan di Pengaturan → Suara (ada tombol "Dengar contoh").
- Browser menahan suara sampai layar disentuh: bila tertahan, suara diputar saat sentuhan pertama selama splash.
  Cara mengizinkan suara otomatis di aplikasi Android ada di MOBILE.md.

---

# Tahap 15: Frontend bisa dijalankan dari backend (satu server)
- Setelah `npm run build`, backend otomatis menyajikan folder `dist` frontend: cukup jalankan uvicorn lalu buka
  http://localhost:8000. Folder frontend dicari otomatis (folder saudara berisi package.json + dist), atau atur
  `FRONTEND_DIST` di .env. Mode pengembangan dua terminal (Vite :5173) tetap bisa dipakai.
- Splash: tombol "🔊 Ketuk untuk suara" bila browser menahan suara; dengan "kurangi gerakan" splash tetap tampil 1,5 detik.

---

# v15: Satu paket siap jalan
- Semua tahap 1–15 dalam satu folder. Frontend sudah di-build (`Pandu-Frontend/dist`), backend menyajikannya di
  http://localhost:8000.
- `jalankan-pandu.bat`: klik dua kali → siapkan Python (sekali), pasang paket, jalankan server, buka browser.
- Untuk mengedit kode frontend tetap bisa mode dua terminal (`npm.cmd install` + `npm.cmd run dev` di Pandu-Frontend);
  setelah selesai mengedit, jalankan `npm.cmd run build` agar folder dist ikut diperbarui.

## v15: nama lama dihapus
- Folder: `Pandu-Frontend`, `Pandu-Backend`. Database `pandu.db`, admin `admin@pandu.local`, kunci browser `pandu_*`,
  kelas CSS `pandu-*`, ikon lama diganti ikon kompas.
- Database lama otomatis diganti nama jadi `pandu.db` saat backend pertama jalan; email admin lama & kode alasan tolak
  ikut diperbarui. Pengguna perlu login ulang sekali (kunci login di browser berganti nama).

## v15: font gaya DTI UNP
- Judul: **Playfair Display** (serif tebal). Menu/navigasi: **Poppins**. Teks isi: **Segoe UI** (bawaan Windows;
  di Mac/Android/iPhone memakai font sistem yang mirip). Font dimuat dari Google Fonts lewat `index.html`.

## v15: kolom Sumber dokumen
- Form Tambah/Edit Dokumen (Registri) punya kolom **Sumber (Unit Penerbit)**: pilih fakultas/unit UNP dari daftar
  atau ketik sendiri. Bawaan untuk dokumen baru: "Universitas Negeri Padang" (sebelumnya selalu "Fakultas Teknik").

## v15: jawaban lebih cepat (Gemini)
- Mode "berpikir" (thinking) Gemini dimatikan otomatis untuk chat; dulu tiap pertanyaan = 3 panggilan model
  yang masing-masing bisa 5–15 detik. Atur manual lewat `LLM_REASONING_EFFORT` bila perlu.
- Jendela server menampilkan lama tiap tahap: `PANDU INFO: Waktu: cari dokumen …, cek grounding …, menyusun jawaban …`.
- **Satu panggilan model per pertanyaan** (`RAG_MODE=fast`, bawaan): model menilai tiap potongan (gerbang grounding)
  sekaligus menjawab. Gerbang tetap berlaku; bila format balasan tak terbaca, otomatis pakai jalur dua panggilan.
  `RAG_MODE=strict` = cara lama (berguna untuk perbandingan di penelitian).
- **Cache jawaban** 30 menit untuk pertanyaan yang sama (mis. tombol FAQ), langsung muncul. Kosong otomatis saat
  dokumen berubah. Vektor pertanyaan juga di-cache. Evaluasi Sistem tidak memakai cache.
- Nomor [n] di jawaban kini sama dengan urutan kartu sumber.

## v15: Info Kampus dari Instagram
- **198 info dari 27 akun Instagram** UNP (Ditmawa, UPT PKK, fakultas, departemen, BEM/HMD, UKM, GenBI, perpustakaan, Info UNP; Sep–Nov 2026)
  sudah dibaca & diringkas (3 bahasa) di `Pandu-Backend/seed/info_kampus/`. Otomatis masuk Info Kampus
  (status Terbit) saat backend pertama menyala, sekali saja, info yang dihapus admin tidak muncul lagi.
- Tidak dimasukkan: ucapan hari besar/hari peringatan, postingan ulang (media partner) yang isinya sudah ada,
  dan 1 SK pemberhentian anggota (menyangkut nama orang).
- Masa tayang mengikuti aturan biasa: acara yang sudah lewat tidak ditawarkan di chat; berita 30 hari, pengumuman
  pemenang 90 hari sejak diunggah. Admin tetap melihat semuanya di Admin → Info Kampus.
- Unggahan IG baru berikutnya: `python -m scripts.import_instagram "<folder>"` → AI membaca poster + caption,
  hasilnya draf untuk diperiksa admin. Matikan impor otomatis dengan `SEED_INFO_KAMPUS=false`.

## v15: menuju nilai 90
- **Topik baru "Karier & Lowongan"** (3 bahasa) di chat, Info Kampus, registri dokumen, dan admin. Pertanyaan seperti
  "ada lowongan kerja apa?" / "kapan campus hiring?" dijawab dari Info Kampus. Info UPT PKK dipindah ke topik ini
  (otomatis juga untuk data yang sudah pernah diimpor). Saran pertanyaan chat ditambah "Ada lowongan kerja apa?".
- **Siap online**: `Dockerfile` + `start.sh` + `render.yaml` di folder `Pandu-v15`, panduan di `DEPLOY.md`
  (Render / Railway / VPS). Data & berkas tersimpan di disk permanen `/app/data`.
- **Uji 1 klik**: `uji-pandu.bat` → menjalankan pytest + 40 pertanyaan uji (`seed/eval/pertanyaan_uji.csv`:
  26 Info Kampus, 9 dokumen, 5 harus ditolak) → `laporan-uji-<tanggal>.md` berisi ketepatan per jenis dan waktu
  respons (rata-rata, median, P95). `uji-pandu.bat --mode strict` untuk membandingkan mode.
- **UI/UX**: halaman 404 (3 bahasa), kerangka loading (skeleton) di Info Kampus & Dokumen Resmi, menghormati
  reduced-motion.
- **Info Kampus lebih interaktif**: kotak pencarian (judul, ringkasan, isi poster, penyelenggara, tempat; beberapa kata
  sekaligus, tanpa peduli huruf besar/aksen) dengan kata yang cocok ditandai kuning; tombol pencarian cepat (beasiswa,
  lomba, lowongan, Porprov, wisuda); saring Online/Offline; urutkan Terbaru/Tanggal acara/Judul A–Z; tekan "/"
  untuk langsung mengetik; kata kunci tersimpan di alamat (`/info?q=porprov`) jadi bisa dibagikan; bila tidak ketemu
  ada tombol "Tanya Pandu" yang langsung membuka chat dengan pertanyaan itu.

## v15: fitur yang tadinya bolong
- **Simpan info + pengingat**: tombol 🔖 di tiap kartu Info Kampus (perlu login), tab baru **Disimpan**.
  Lonceng notifikasi di header: pengingat H-1 / hari-H untuk info yang disimpan + info baru dari topik yang
  dilanggan (atur lewat ikon ⚙ di panel lonceng). Bila diizinkan, muncul juga sebagai notifikasi browser/HP selama
  Pandu terbuka. API: `/api/me/saved`, `/api/me/subscriptions`, `/api/me/notifications` (migrasi `0007`).
- **Tambah ke kalender**: tombol 📅 di kartu acara bertanggal → Google Calendar atau berkas `.ics`
  (Outlook / kalender HP, dengan alarm H-1). API: `/api/events/{id}/calendar.ics`.
- **Instagram otomatis** (`app/services/ig_sync.py`), hasilnya draf yang tetap diperiksa admin:
  1. Folder kotak masuk `Pandu-Backend/storage/ig_inbox/`: taruh hasil unduhan IG (format sama dengan RAR
     sebelumnya), diproses tiap 15 menit lalu dipindah ke `_selesai/`.
  2. Instagram Graph API resmi (akun IG Bisnis + Meta App): isi `IG_ACCESS_TOKEN`, `IG_USER_ID`,
     `IG_WATCH_USERNAMES` di `.env`, dicek tiap `IG_SYNC_HOURS` (6 jam).
  Tombol **Sinkron Instagram** di Admin → Info Kampus untuk menjalankan sekarang.
- **Lowongan kedaluwarsa**: info topik Karier otomatis turun setelah 60 hari (atau tanggal tutup bila ada).
- **APK Android tanpa Android Studio**: `.github/workflows/android-apk.yml` (lihat `Pandu-Frontend/MOBILE.md` bag. 6).
- **Halaman Kebijakan Privasi** `/privasi` (id/en), tautan di footer beranda, syarat Google Play.
- **Sumber resmi**: info kalender versi HMD kini merujuk ke Keputusan Rektor 286/2026 (Kalender Akademik resmi)
  yang sudah ada di Dokumen Resmi.
- Build cadangan tanpa Vite: `node tools/build-esbuild.mjs .` (bila `npm run build` gagal di mesin tertentu).
- **Sumber resmi web**: 5 info dari unp.ac.id & akademik.unp.ac.id (Nov 2026: QS Award 2027, workshop SLR LPPM,
  PPG, S2 Psikologi, wisuda tiap bulan) masuk Info Kampus otomatis, bertautan ke halaman resminya.
  baak.unp.ac.id menolak pengambilan otomatis (robots.txt) → isi lewat admin atau folder ig_inbox.

## v17: Info Kampus lebih rapi
- **Jenis info dipisah**: tab *Semua jenis · Pendaftaran & Acara · Prestasi & Pemenang · Berita & Pengumuman*
  (dengan jumlah). Tampilan awal bersekat: lomba/beasiswa/seminar yang masih bisa diikuti tidak lagi bercampur
  dengan pengumuman pemenang. Alamat bisa dibagikan: `/info?topic=lomba&jenis=prestasi`.
- **Prestasi & berita** tampil sebagai baris ringkas (poster kecil di kiri, 2 kolom) dengan lencana 🏆 Prestasi;
  **Pendaftaran & Acara** tetap kartu poster besar (4 kolom di layar lebar).
- **Presisi**: tinggi kartu seragam per baris, judul maks. 3 baris, ringkasan 3 baris, fakta 1 baris (dipotong rapi),
  tombol rata bawah dalam satu baris (Instagram + ikon kalender/simpan), label ganda ("Berita Berita") dihapus.
- **Tipografi**: judul kartu kini Poppins 600 (sans), serif Playfair hanya untuk judul halaman & judul bagian;
  ukuran teks 13–15,5 px yang konsisten.

## v17.1: topik GenBI
- Unggahan **GenBI UNP** (organisasi penerima Beasiswa Bank Indonesia) kini masuk **Berita**: pelantikan,
  GenBIPedia, kilas balik, capacity building (9 info). Tetap **Beasiswa** hanya bila soal pendaftaran, seleksi,
  wawancara, atau pengumuman penerima/lolos (3 info). Data yang sudah terimpor ikut diperbarui otomatis saat server
  dinyalakan (kecuali yang topiknya sudah diubah admin).
- Aturan yang sama berlaku untuk poster baru: AI diberi panduan, dan backend memeriksa ulang, topik "beasiswa" tanpa
  kata pendaftaran/seleksi/wawancara/lolos/penerima/syarat dialihkan ke Berita.

## v18: Info Kampus per tahap
- **Lapis 1, tahap / sub-kategori** (dibaca otomatis dari judul & ringkasan; admin bisa menimpa):
  - Beasiswa: Pendaftaran dibuka · Seleksi berkas/tes · Wawancara · Pengumuman · Info & tips
  - Lomba: Pendaftaran dibuka · Pelaksanaan & teknis · Pemenang
  - Karier: Lowongan dibuka · Job fair & campus hiring · Pengumuman lolos · Kabar karier
  - Akademik: Wisuda · KRS & UKT · Ujian (UTS/UAS) · Nilai & yudisium · Kalender & perkuliahan · Layanan akademik
  - Prestasi (pemenang): Tingkat kampus · Provinsi · Nasional · Internasional
  Pilih topik → muncul baris tahap (dengan jumlah) dan halaman dibagi per tahap. Alamat bisa dibagikan:
  `/info?topic=beasiswa&tahap=wawancara`, `/info?topic=lomba&tahap=hasil&tingkat=nasional`.
- **Lapis 2, linimasa program**: posting program yang sama (mis. "Beasiswa Bank Indonesia 2026") menampilkan
  linimasa Daftar → Seleksi → Wawancara → Hasil di kartunya. Program beasiswa umum dikenali otomatis (BI, BAZNAS,
  Beasiswa Unggulan, ADik, KIP-K, LPDP, Djarum, BSI, LPS, PPA, ...); admin bisa mengisi/menyamakan nama program.
- **Chat**: "beasiswa BI sudah sampai mana?" → tahap terbaru + riwayat tahapnya.
- Hasil seleksi beasiswa/rekrutmen tidak lagi diberi lencana "Prestasi" (masuk Berita & Pengumuman).
- Admin → Info Kampus → edit: kolom **Tahap / kategori**, **Tingkat prestasi**, **Nama program** (kosong = otomatis).
- Backend: `app/services/stages.py`, kolom `events.stage/level/program` (migrasi `0008`; SQLite ditambah otomatis).

## v19 - tanpa tanda pisah panjang (em dash)
- Judul aplikasi/tab kini **"Pandu | Pemandu Kampus UNP"** (juga manifest HP & footer).
- Semua teks antarmuka 3 bahasa dirapikan: "—" diganti koma, titik dua, titik koma, atau kurung; nilai kosong
  di tabel admin kini "-".
- Info Kampus: judul & ringkasan dari poster dirapikan (data awal + saat ditampilkan, termasuk data lama di database
  dan berkas .ics). Contoh "LOEKOMOTIF 2026 – Lomba Ekonomi" -> "LOEKOMOTIF 2026: Lomba Ekonomi". Rentang angka
  seperti "8–12 Oktober" tetap.
- Jawaban chat: AI diminta tidak memakai "—", dan backend tetap merapikannya bila masih muncul (`app/text.py`).

## v20 - siap HP & lebih ringan
- **Poster hemat kuota**: kartu memakai thumbnail WebP 600 px (+-45 KB, sebelumnya +-150 KB per poster);
  poster penuh WebP 1080 px hanya saat diketuk. Paket data awal 39 MB -> 29 MB. Unggahan baru dibuatkan
  thumbnail otomatis (butuh Pillow, sudah masuk requirements.txt). API: `/api/events/{id}/poster?size=thumb`.
- **Pembukaan lebih cepat**: halaman admin, OCR, dokumen, pengaturan, dll. dimuat terpisah (lazy);
  JavaScript awal 735 KB -> +-275 KB (+190 KB pustaka bersama).
- **Offline** (service worker): tampilan, Info Kampus, info disimpan, riwayat tetap terbuka tanpa sinyal + spanduk
  "Anda sedang offline". Cache data pribadi dihapus saat keluar akun.
- **Tombol Back Android** (APK): kembali / tutup panel / keluar dari beranda.
- **Bagikan** tiap info (menu bagikan HP atau WhatsApp) + tautan `/info?id=..` yang membuka info itu paling atas.
  API publik baru: `GET /api/events/{id}`.
- **Hitung mundur pendaftaran**: lencana "Tutup 5 hari lagi" (merah bila <= 3 hari) di info pendaftaran/lowongan.
- **`jalankan-pandu-hp.bat`**: buka Pandu dari HP di Wi-Fi yang sama (menampilkan alamat IP laptop).
- **Uji asap tampilan**: `Pandu-Frontend/tests/smoke.mjs` (`npm run test:smoke`): semua halaman publik di ukuran
  HP/tablet/laptop, tanpa galat JS, tanpa geser samping, tanpa tanda pisah panjang, API hidup.
- Tes backend baru: thumbnail poster & info publik.

## v21 - aplikasi HP
- **Pengingat terjadwal di HP** (notifikasi lokal): info yang disimpan diingatkan H-1 09.00 & hari-H 07.00 walau
  aplikasi ditutup, tanpa Firebase. Ketuk notifikasi = buka infonya.
- **Bagikan** lewat menu Android, **tautan keluar** dibuka di browser HP, **getar halus**, **status bar** mengikuti tema,
  **ikon adaptif & splash** bawaan (`resources/`), **deep link** `pandu://` & App Link https, **tarik untuk muat ulang**.
- `.ics` disembunyikan di APK (WebView tidak bisa mengunduh berkas); Google Calendar tetap ada.
- Workflow APK: semua plugin, ikon/splash, nomor versi otomatis, **APK & AAB rilis bertanda tangan** bila secret
  keystore diisi, sidik SHA-256 untuk App Link. Backend: `/.well-known/assetlinks.json` (`ANDROID_SHA256`).
- Checklist uji di HP: `Pandu-Frontend/MOBILE.md` bagian 8.

## v22 - Hubungi admin (laporan kendala) berfungsi
- Formulir di **Bantuan** kini benar-benar terkirim (sebelumnya tombol Kirim tidak melakukan apa pun).
  Kategori: aplikasi error, jawaban Pandu keliru, info/dokumen belum ada, akun/login, lainnya. Tamu wajib mengisi
  email/WA. Batas 5 laporan per 15 menit per alamat (anti-spam).
- **"Laporkan"** di setiap jawaban chat (menonjol bila diberi jempol bawah): membuka Bantuan dengan kategori,
  pertanyaan, dan id log terisi. Jawaban ditolak: "Hubungi unit akademik" juga membawa pertanyaannya.
- **Laporan saya** di Bantuan: status (Baru, Diproses, Selesai) + balasan admin; balasan juga muncul di **lonceng**.
- **Admin -> Laporan Pengguna** (menu baru + lencana jumlah laporan baru): saring status, cari, buka detail
  (pengirim, halaman, pertanyaan terkait), balas, tandai Diproses/Selesai.
- Kontak langsung di Bantuan (tombol WhatsApp & email, jam layanan): isi `SUPPORT_EMAIL`, `SUPPORT_WHATSAPP`,
  `SUPPORT_OFFICE` di `Pandu-Backend/.env`.
- Teks panduan Bantuan langkah 1 diperbarui (sebelumnya masih menyebut "simulasi").
- API: `POST /api/support`, `GET /api/support/mine`, `GET /api/support/contact`, admin `GET/PATCH /api/support`,
  `GET /api/support/stats`. Migrasi `0009`.
- Nomor WhatsApp admin: kosong secara bawaan (tombol WhatsApp di Bantuan aktif setelah diisi). Bisa diganti lewat
  `SUPPORT_WHATSAPP` di `.env`; format 08xx atau +62 diubah otomatis ke format WhatsApp.
- **Sidebar admin** kini terang (sama dengan sisi mahasiswa): latar putih, teks navy, menu aktif berlatar emas
  tipis dengan garis emas. Mode gelap ikut menyesuaikan (abu gelap, aksen emas).

## v23 - beranda sinematik
- Beranda baru bergaya situs premium: **foto kampus layar penuh** (wisuda, seminar, kegiatan malam, kebersamaan)
  berganti perlahan dengan zoom halus, **judul serif kapital singkat** per sorotan, tombol emas "Mulai Bertanya",
  **deretan cuplikan** di bawah dengan garis progres (klik untuk pindah), panah kiri/kanan, tombol keyboard.
  Header transparan di atas foto, menjadi solid saat digulir. Menghormati "kurangi gerakan".
- Lencana "Jawaban dari sumber resmi UNP yang terverifikasi" dan deretan statistik lama dihapus.
- Demo chat pindah ke bagian **"Coba langsung"** di bawah foto, dengan angka nyata: 200+ info resmi, 27 akun, 3 bahasa.
- Foto diambil dari unggahan publik akun resmi UNP (Info Kampus), dikompres WebP (+-90-190 KB). Ganti dengan foto
  resmi kampus lain cukup menimpa berkas di `Pandu-Frontend/public/hero/` (nama sama).

## v24 - data akun resmi @universitasnegeripadang_unp
- **115 info baru** dari akun Instagram resmi UNP (15 September-7 November 2026): berita kampus, prestasi mahasiswa
  dan dosen (Porprov, KMLI, KBMK, IMT-GT, debat, olimpiade, dll.), Dies Natalis ke-72, wisuda ke-145, akreditasi
  Unggul, konferensi, kerja sama, karier (campus hiring, rekrutmen RS Awal Bros, ASPIRE), dan pengumuman
  (larangan angkutan umum naik-turun penumpang di depan kampus, UNP Charity). Ringkasan 3 bahasa, poster WebP +
  thumbnail.
- Total Info Kampus kini **318 info dari 30 sumber resmi**. Masuk otomatis saat server dinyalakan (data lama tidak
  terimpor ulang). Beranda: "300+ info kampus resmi, 30 sumber resmi UNP".
