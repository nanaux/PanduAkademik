# Merilis Pandu sebagai aplikasi Android & iOS

Pandu adalah aplikasi web (React + Vite). Untuk Play Store / App Store, web ini dibungkus dengan
**Capacitor**, tidak perlu menulis ulang aplikasi. Konfigurasinya sudah ada di `capacitor.config.json`.

## 1. Siapkan backend yang bisa diakses dari HP
HP tidak bisa memanggil `localhost` komputer Anda. Backend harus di-deploy ke server dengan HTTPS
(VPS kampus, Railway, Render, dsb.). Lalu:
- salin `.env.mobile.example` menjadi `.env.production`, isi `VITE_API_URL`;
- di `.env` backend, pastikan `CORS_ORIGINS` memuat `http://localhost,https://localhost,capacitor://localhost`
  (sudah menjadi nilai bawaan).

## 2. Pasang Capacitor (sekali saja)
```
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios @capacitor/app @capacitor/local-notifications @capacitor/share @capacitor/browser @capacitor/haptics @capacitor/status-bar @capacitor/splash-screen
npm install -D @capacitor/assets
npm run build
npx cap add android
npx capacitor-assets generate --android --assetPath resources   # ikon & splash dari folder resources/
node tools/android-patch.mjs https://alamat-pandu 1               # tautan pandu:// & App Link
npx cap add ios          # hanya di Mac
```

## 3. Setiap kali ada perubahan
```
npm run build
npx cap sync
npx cap open android     # buka Android Studio -> Run / Build > Generate Signed Bundle
npx cap open ios         # buka Xcode -> Product > Archive
```

## 4. Ikon & splash
- Ikon: `public/icons/icon-512.png` dan `icon-maskable-512.png` (latar navy, kepala panda di zona aman).
  Untuk ikon native semua ukuran: `npm install -D @capacitor/assets` lalu
  `npx capacitor-assets generate --iconBackgroundColor "#123B66" --splashBackgroundColor "#F5F8FC"`
  dengan `assets/icon.png` = salinan `public/icons/icon-512.png`, `assets/splash.png` = panda + nama.
- Splash di dalam aplikasi sudah ada di `index.html` (tampil selama aplikasi memuat).

## 5. Syarat toko aplikasi yang sudah dipenuhi
- [x] Hapus akun dari dalam aplikasi, Pengaturan > Hapus akun (`DELETE /api/auth/me`).
- [x] Penjelasan data yang disimpan, Pengaturan > Privasi.
- [x] Tampilan HP, area aman notch/poni (`viewport-fit=cover` + `env(safe-area-inset-*)`).
- [ ] **Kebijakan privasi** di URL publik (wajib diisi di Play Console & App Store Connect).
      Isinya bisa diambil dari bagian Privasi di Pengaturan.
- [ ] Akun pengembang: Google Play (bayar sekali), Apple Developer (tahunan).
- [ ] Akun demo untuk peninjau toko (mereka harus bisa login), cantumkan di catatan peninjauan.

## Catatan
- Riwayat chat tersimpan di akun (server), jadi tetap ada setelah aplikasi di-install ulang.
- Tautan "Buka PDF" membuka PDF di browser bawaan HP.

## Suara "Pan-du!" di splash (aplikasi HP)
Browser menahan suara sebelum layar disentuh, jadi di web suara baru terdengar saat pengguna menyentuh layar
selama splash. Di aplikasi Android, izinkan WebView memutar suara tanpa sentuhan dengan menambahkan ini ke
`android/app/src/main/java/.../MainActivity.java` setelah `npx cap add android`:

```java
@Override
public void onStart() {
    super.onStart();
    getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
}
```
Di iPhone, suara tetap mengikuti aturan iOS (bisa tertahan sampai layar disentuh, dan diam bila HP dalam mode senyap).
Pengguna bisa mematikan suara di Pengaturan → Suara. Berkas suara: `public/sound/pandu.mp3`
(buat ulang dengan `python tools/cicit-pandu.py pandu.wav a|b|c` lalu konversi ke mp3,
atau ganti dengan rekaman sendiri bernama sama).

## 6. APK tanpa Android Studio (GitHub Actions)
File `.github/workflows/android-apk.yml` (di folder `Pandu-v15`) membuat APK di server GitHub:
1. Deploy backend dulu (lihat `DEPLOY.md`) sampai punya alamat HTTPS.
2. Upload folder `Pandu-v15` ke repo GitHub (private boleh).
3. GitHub → **Settings → Secrets and variables → Actions → Variables** → tambah `PANDU_API_URL` = alamat HTTPS backend.
4. Tab **Actions** → **Android APK** → **Run workflow**. ±10 menit.
5. Buka hasil run → unduh **pandu-apk** → salin `app-debug.apk` ke HP → pasang (izinkan "sumber tidak dikenal").

APK debug cukup untuk demo & uji pengguna. Untuk Play Store: buat akun Google Play Console (sekali bayar),
lalu di Android Studio **Build → Generate Signed Bundle (.aab)** dan unggah. Kebijakan privasi publik:
`https://<alamat-pandu>/privasi` (sudah tersedia di aplikasi).

## 7. Fitur HP yang sudah ada (v20)
- **Tombol Back Android**: kembali ke halaman sebelumnya, menutup poster/panel yang terbuka, keluar aplikasi hanya
  dari beranda. Butuh paket `@capacitor/app` (sudah ada di perintah pasang & workflow APK).
- **Offline**: service worker (`public/sw.js`) menyimpan tampilan, Info Kampus, info yang disimpan, dan riwayat chat.
  Tanpa sinyal, data terakhir tetap tampil dengan spanduk "Anda sedang offline". Data pribadi dihapus saat keluar akun.
- **Bagikan**: tombol bagikan di tiap kartu membuka menu bagikan bawaan HP (WhatsApp, Telegram, ...);
  di laptop langsung ke WhatsApp Web. Tautan `https://<alamat-pandu>/info?id=12` membuka info itu di paling atas.
  Untuk APK, isi `VITE_PUBLIC_URL` (workflow memakai `PANDU_API_URL`) supaya tautannya mengarah ke alamat publik.
- **Hemat kuota**: kartu memakai thumbnail WebP (lebar 600 px, +-45 KB), poster penuh hanya saat diketuk.
- **Coba di HP tanpa APK**: klik dua kali `jalankan-pandu-hp.bat`, lalu buka alamat `http://192.168.x.x:8000`
  yang tampil di jendela, dari Chrome HP di Wi-Fi yang sama.

## 8. Fitur bawaan HP (v21)
| Fitur | Plugin | Keterangan |
|---|---|---|
| Pengingat walau aplikasi ditutup | `@capacitor/local-notifications` | Info yang disimpan: H-1 pukul 09.00 & hari-H pukul 07.00. Aktifkan lewat lonceng: "Aktifkan pengingat di HP". Ketuk notifikasi = buka infonya. |
| Bagikan | `@capacitor/share` | Menu bagikan Android (WhatsApp, Telegram, ...). |
| Tautan keluar | `@capacitor/browser` | Instagram, pendaftaran, Google Calendar dibuka di browser HP (bukan di dalam aplikasi). |
| Getar halus | `@capacitor/haptics` | Saat simpan, bagikan, tarik-untuk-muat-ulang. |
| Status bar | `@capacitor/status-bar` | Warna mengikuti tema terang/gelap. |
| Ikon & splash | `@capacitor/assets` | Dari `resources/` (ikon adaptif navy + splash panda, terang & gelap). |
| Deep link | `tools/android-patch.mjs` | `pandu://info?id=12` dan `https://<alamat-pandu>/info?id=12` membuka aplikasi. |
| Tarik untuk muat ulang | (tanpa plugin) | Di Info Kampus. |

### APK/AAB rilis (Play Store) lewat GitHub Actions
1. Buat keystore sekali (simpan baik-baik, jangan hilang):
   `keytool -genkey -v -keystore pandu.jks -alias pandu -keyalg RSA -keysize 2048 -validity 10000`
2. Base64-kan: Windows PowerShell `[Convert]::ToBase64String([IO.File]::ReadAllBytes("pandu.jks")) | Set-Clipboard`
3. GitHub -> Settings -> Secrets and variables -> Actions -> **Secrets**: `ANDROID_KEYSTORE_BASE64`,
   `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (= pandu), `ANDROID_KEY_PASSWORD`.
4. Run workflow -> hasil berisi `app-release.apk`, `app-release.aab` (unggah ke Play Console), dan
   `sha256-fingerprint.txt`. Isi nilainya ke `ANDROID_SHA256=` di `.env` backend agar App Link terverifikasi
   (`/.well-known/assetlinks.json`).

### Checklist uji di HP (untuk laporan)
- [ ] Pasang APK, buka: splash panda, beranda tampil, status bar sesuai tema
- [ ] Login, buka Info Kampus, tarik ke bawah -> memuat ulang
- [ ] Simpan info bertanggal, lonceng -> "Aktifkan pengingat di HP" -> izinkan
- [ ] Tutup aplikasi; notifikasi muncul sesuai jadwal; ketuk -> infonya terbuka
- [ ] Bagikan -> menu Android; tautan Instagram -> browser HP
- [ ] Mode pesawat -> buka lagi: data terakhir tampil + spanduk offline
- [ ] Tombol Back: kembali antar halaman, tutup poster, keluar dari beranda
- [ ] Buka `pandu://info?topic=beasiswa` dari aplikasi catatan/WA -> Pandu terbuka di topik Beasiswa
