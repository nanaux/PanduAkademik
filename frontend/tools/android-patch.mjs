/* Dipanggil workflow APK setelah `npx cap add android`:
   - tautan pandu://... dan https://<alamat-pandu>/info... dibuka langsung di aplikasi (deep link / App Link),
   - nomor versi APK naik otomatis (versionCode = nomor run GitHub).
   Pakai: node tools/android-patch.mjs https://alamat-pandu 42 */
import fs from 'node:fs';

const [, , publicUrl = '', run = '1'] = process.argv;
const manifest = 'android/app/src/main/AndroidManifest.xml';
const gradle = 'android/app/build.gradle';

let xml = fs.readFileSync(manifest, 'utf8');
if (!xml.includes('android:scheme="pandu"')) {
  let host = '';
  try { host = new URL(publicUrl).host; } catch { /* tanpa alamat publik: hanya pandu:// */ }
  const appLink = host ? `
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="${host}" android:pathPrefix="/info" />
            </intent-filter>` : '';
  const filters = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="pandu" />
            </intent-filter>${appLink}
`;
  // sisipkan sebelum penutup <activity> pertama (MainActivity)
  xml = xml.replace(/(\n\s*<\/activity>)/, `${filters}$1`);
  fs.writeFileSync(manifest, xml);
  console.log('AndroidManifest: deep link pandu://' + (host ? ` + https://${host}/info` : ''));
}

let g = fs.readFileSync(gradle, 'utf8');
const code = Math.max(1, parseInt(run, 10) || 1);
g = g.replace(/versionCode\s+\d+/, `versionCode ${code}`).replace(/versionName\s+"[^"]*"/, `versionName "1.0.${code}"`);
fs.writeFileSync(gradle, g);
console.log(`build.gradle: versionCode ${code}, versionName 1.0.${code}`);
