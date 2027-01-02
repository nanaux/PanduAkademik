// Cadangan build tanpa Vite (bila `npm run build` gagal). Perlu: npm i -D esbuild   lalu: node tools/build-esbuild.mjs .
import { build } from 'esbuild';
import fs from 'node:fs'; import path from 'node:path';
const root = process.argv[2], out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), out, { recursive: true });
const r = await build({
  entryPoints: [path.join(root, 'src/main.jsx')], bundle: true, minify: true, format: 'esm', splitting: true, chunkNames: 'chunk-[hash]',
  outdir: path.join(out, 'assets'), entryNames: 'index-[hash]', assetNames: '[name]-[hash]', publicPath: '/assets',
  jsx: 'automatic', loader: { '.js': 'jsx', '.webp': 'file', '.png': 'file', '.jpg': 'file', '.svg': 'file', '.mp3': 'file', '.woff2': 'file' },
  external: ['/icons/*', '/splash/*', '/sound/*', '/documents/*', '/favicon*', '/splash-panda.webp', '/icons.svg'],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify(process.env.VITE_API_URL || ''), 'import.meta.env.VITE_PUBLIC_URL': JSON.stringify(process.env.VITE_PUBLIC_URL || ''), 'process.env.NODE_ENV': '"production"',
            'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.MODE': '"production"' },
  metafile: true, logLevel: 'warning', nodePaths: [path.join(root, 'node_modules')],
});
const files = Object.keys(r.metafile.outputs).map(f => '/assets/' + path.basename(f));
const js = files.find(f => /index-.*\.js$/.test(f));
// esbuild tidak memuat CSS milik potongan lazy sendiri -> semua CSS dipasang di <head> (kecil, sekali unduh).
const css = files.filter(f => f.endsWith('.css'));
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace(/<script type="module" src="\/src\/main\.jsx"><\/script>/, '')
  .replace('</head>', `  <script type="module" crossorigin src="${js}"></script>\n    ${css.map(c => `<link rel="stylesheet" crossorigin href="${c}">`).join('\n    ')}\n  </head>`);
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('ok', js, css.length + ' css', Object.keys(r.metafile.outputs).length, 'files');
