/* Uji asap (smoke test) tampilan Pandu yang sedang berjalan.
   Pakai:  npm i -D playwright && npx playwright install chromium
           npm run test:smoke                 (default http://localhost:8000)
           PANDU_URL=https://alamat-pandu npm run test:smoke
   Memeriksa tiap halaman di ukuran HP, tablet, laptop: terbuka tanpa galat JavaScript, judul benar,
   tidak ada geser horizontal, tidak ada tanda pisah panjang, dan API /api/health hidup. */
import { chromium } from 'playwright';

const BASE = (process.env.PANDU_URL || 'http://localhost:8000').replace(/\/$/, '');
const PAGES = ['/', '/login', '/privasi', '/demo', '/halaman-tidak-ada'];
const SIZES = { hp: { width: 360, height: 780 }, tablet: { width: 820, height: 1180 }, laptop: { width: 1366, height: 860 } };
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };

const health = await fetch(`${BASE}/api/health`).then(r => r.json()).catch(e => ({ error: String(e) }));
ok(health.status === 'ok', `API /api/health tidak ok: ${JSON.stringify(health)}`);

const browser = await chromium.launch();
for (const [name, viewport] of Object.entries(SIZES)) {
  const ctx = await browser.newContext({ viewport });
  for (const path of PAGES) {
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + path, { waitUntil: 'networkidle' }).catch(e => errs.push(e.message));
    await page.evaluate(() => sessionStorage.setItem('pandu_splash_seen', '1')).catch(() => {});
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({
      title: document.title,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      emdash: (document.body.innerText.match(/—/g) || []).length,
    }));
    const where = `${name} ${path}`;
    ok(!errs.length, `${where}: galat JS ${errs.join(' | ')}`);
    ok(/Pandu/.test(r.title), `${where}: judul "${r.title}"`);
    ok(r.overflow <= 1, `${where}: halaman bergeser ke samping ${r.overflow}px`);
    ok(r.emdash === 0, `${where}: ${r.emdash} tanda pisah panjang`);
    await page.close();
  }
  await ctx.close();
}
await browser.close();

const total = PAGES.length * Object.keys(SIZES).length;
if (fails.length) {
  console.log(`GAGAL ${fails.length} pemeriksaan (dari ${total} halaman):\n- ${fails.join('\n- ')}`);
  process.exit(1);
}
console.log(`LULUS: ${total} halaman x 3 ukuran layar, API hidup (${BASE}).`);
