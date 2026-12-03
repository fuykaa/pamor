import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * Service worker untuk dipakai offline: semua berkas hasil build (termasuk wajah) disimpan
 * saat app pertama dibuka, lalu selalu dilayani dari cache. Nama cache berubah setiap isi build
 * berubah, jadi versi baru terpasang sendiri dan versi lama dihapus.
 */
function offline(): Plugin {
  return {
    name: 'latihan-otak-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const publicFiles = readdirSync('public');
      const files = [...Object.keys(bundle), ...publicFiles]
        .filter((f) => f !== 'index.html' && !f.endsWith('.map'))
        .sort();
      const hash = createHash('sha256');
      for (const name of files) {
        const out = bundle[name];
        hash.update(name);
        if (!out) hash.update(readFileSync(`public/${name}`));
      }
      const page = bundle['index.html'];
      if (page?.type === 'asset') hash.update(page.source);
      const version = hash.digest('hex').slice(0, 12);
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(['./', ...files]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Port dikunci: data latihan tersimpan di localStorage yang terikat ke alamat + port.
// Kalau port berpindah, progres terlihat seperti hilang.
export default defineConfig({
  // Alamat relatif, supaya hasil build jalan di subfolder (misalnya GitHub Pages) tanpa diubah.
  base: './',
  plugins: [react(), offline()],
  server: { port: 5199, strictPort: true },
  // Preview memasang service worker, jadi jangan di 5199: nanti `npm start` ikut tersaji dari cache lama.
  preview: { port: 4173, strictPort: true },
});
