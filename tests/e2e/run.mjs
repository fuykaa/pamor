// Build app, sajikan hasilnya, lalu jalankan semua uji browser.
// Pakai: npm run test:e2e            (semua)
//        npm run test:e2e -- logic   (sebagian, sebut nama berkasnya)
// Tambahkan --simpan untuk menyimpan tangkapan layar.
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './harness.mjs';

const SUITES = ['tahap1', 'mode-math', 'beranda', 'kraepelin', 'battle', 'memori', 'kenalan', 'logic', 'spasial', 'ponsel', 'ponsel-memori', 'ponsel-soal', 'offline'];

const args = process.argv.slice(2);
const keep = args.includes('--simpan');
const chosen = args.filter((a) => !a.startsWith('--'));
const unknown = chosen.filter((name) => !SUITES.includes(name));
if (unknown.length) {
  console.error(`Uji tidak dikenal: ${unknown.join(', ')}. Pilihan: ${SUITES.join(', ')}`);
  process.exit(1);
}
const suites = chosen.length ? chosen : SUITES;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const work = mkdtempSync(join(tmpdir(), 'latihan-otak-e2e-'));
const dist = join(work, 'dist');
const shots = join(work, 'tangkapan');
mkdirSync(shots);

console.log('Build app...');
const build = spawnSync(
  process.execPath,
  [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'],
  { cwd: root, stdio: 'inherit' },
);
if (build.status !== 0) process.exit(1);

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};
// Uji offline mematikan server ini sementara: koneksi diputus seperti jaringan hilang.
let down = false;
// Uji update menyajikan service worker yang isinya berbeda, seperti sesudah deploy baru.
let swChanged = false;
const server = createServer((req, res) => {
  if (down) return req.socket.destroy();
  const path = resolve(dist, '.' + (req.url === '/' ? '/index.html' : decodeURIComponent(req.url.split('?')[0])));
  if (!path.startsWith(dist + sep) || !existsSync(path)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
  const body = readFileSync(path);
  res.end(swChanged && path.endsWith(`${sep}sw.js`) ? `${body}\n// versi uji berikutnya\n` : body);
});
await new Promise((ok, fail) => {
  server.once('error', (e) =>
    fail(e.code === 'EADDRINUSE' ? new Error('Port 5198 sedang dipakai. Tutup program yang memakainya.') : e),
  );
  server.listen(5198, ok);
});

let failed = 0;
let passed = 0;
try {
  for (const name of suites) {
    console.log(`\n${name}`);
    const suite = (await import(`./${name}.mjs`)).default;
    let h;
    try {
      h = await openBrowser(join(work, name), shots);
    } catch (error) {
      console.log(`  FAIL browser tidak bisa dibuka: ${error.message}`);
      failed++;
      continue;
    }
    try {
      await suite({ ...h, setServerDown: (value) => (down = value), setSwChanged: (value) => (swChanged = value) });
    } catch (error) {
      h.check(`berhenti karena galat: ${error.message}`, false);
    } finally {
      down = false;
      swChanged = false;
      await h.close();
    }
    passed += h.result().passed;
    failed += h.result().failed;
  }
} finally {
  server.close();
  server.closeAllConnections();
}

console.log(`\n${passed} lolos, ${failed} gagal.`);
// Profil browser kadang masih terkunci sesaat setelah ditutup.
await new Promise((r) => setTimeout(r, 1000));
if (keep || failed) {
  console.log(`Tangkapan layar: ${shots}`);
  for (const name of suites) rmSync(join(work, name), { recursive: true, force: true, maxRetries: 5 });
  rmSync(dist, { recursive: true, force: true, maxRetries: 5 });
} else {
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}
process.exitCode = failed ? 1 : 0;
