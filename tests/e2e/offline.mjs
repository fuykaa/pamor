// Halaman Tentang, lalu PWA: bisa dipasang, dan tetap jalan (termasuk wajah Kenalan) saat server tidak bisa dihubungi.
export default async function ({ problems, sleep, send, js, press, check, text, screen, shot, setServerDown, setSwChanged, waitFor }) {
  await send('Runtime.enable');
  await send('Page.enable');
  // Laptop: T membuka Tentang, beranda tetap muat satu layar.
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 700, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);
  check('beranda dengan tombol Tentang muat tanpa gulir', await js(`document.documentElement.scrollHeight <= innerHeight`), String(await js(`document.documentElement.scrollHeight`)));
  check('tombol Tentang sebaris dengan judul', await js(`(() => { const a = document.querySelector('[data-action=about]').getBoundingClientRect(), h = document.querySelector('.top h1').getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (h.top + h.bottom) / 2) < 8; })()`));
  await press('t');
  check('T membuka Tentang', (await screen()) === 'about' && (await text('h1')) === 'Tentang Pamor');
  check('daftar tombol keyboard tampil di laptop', (await js(`document.querySelectorAll('.prose tr').length`)) >= 5);
  check('tautan kredit membuka tab baru dengan aman', await js(`[...document.querySelectorAll('.prose a')].every((a) => a.target === '_blank' && a.rel.includes('noopener'))`));
  await shot('tentang-laptop');
  await press('Escape');
  check('Esc kembali dari Tentang', (await screen()) === 'home');

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);
  await js(`document.querySelector('[data-action=about]').click()`);
  await sleep(100);
  check('Tentang di ponsel tidak melebar', await js(`document.documentElement.scrollWidth <= innerWidth`));
  check('daftar tombol keyboard disembunyikan di ponsel', (await js(`document.querySelectorAll('.prose tr').length`)) === 0);
  await shot('tentang-ponsel');
  await js(`document.querySelector('[data-action=home]').click()`);
  await sleep(100);

  const manifest = await js(`fetch(document.querySelector('link[rel=manifest]').href).then((r) => r.json())`);
  check('manifest terbaca', manifest?.name === 'Pamor' && manifest.display === 'standalone', JSON.stringify(manifest?.name));
  const icons = await js(`Promise.all(${JSON.stringify(manifest.icons.map((i) => i.src))}.map((src) =>
    fetch(new URL(src, document.querySelector('link[rel=manifest]').href)).then((r) => r.ok && r.headers.get('content-type').startsWith('image/'))))`);
  check('semua ikon manifest ada', icons.every(Boolean) && manifest.icons.some((i) => i.purpose === 'maskable'));

  // Tunggu service worker selesai menyimpan semua berkas.
  const files = await js(`navigator.serviceWorker.ready.then(async () => {
    const keys = await caches.keys();
    return keys.length === 1 ? (await (await caches.open(keys[0])).keys()).length : -keys.length;
  })`);
  const listed = await js(`fetch('sw.js').then((r) => r.text()).then((t) => JSON.parse(t.match(/const FILES = (.*);/)[1]).length)`);
  check('semua berkas build tersimpan untuk offline', files > 400 && files === listed, `${files} dari ${listed}`);

  // Kunjungan berikutnya dilayani service worker.
  await send('Page.reload');
  await sleep(1000);
  check('halaman dikendalikan service worker', await js(`!!navigator.serviceWorker.controller`));

  // Alamat lain (127.0.0.1) supaya tidak dilayani service worker; no-cors: cukup tahu tersambung atau tidak.
  const reach = () => js(`fetch('http://127.0.0.1:5198/?t=' + Date.now(), { mode: 'no-cors', cache: 'no-store' }).then(() => 'hidup', () => 'mati')`);
  check('pemeriksaan server melihat server hidup', (await reach()) === 'hidup');
  setServerDown(true);
  check('server benar-benar mati', (await reach()) === 'mati');
  await send('Page.reload');
  await sleep(1200);
  check('app terbuka tanpa server', (await js(`document.querySelectorAll('[data-section]').length`)) === 4);
  await js(`document.querySelector('[data-section=memory]').click()`);
  await sleep(100);
  await js(`document.querySelector('[data-action=memory-start][data-kind=names]').click()`);
  await sleep(100);
  await js(`document.querySelector('[data-action=memory-begin]').click()`);
  let face = false;
  for (let i = 0; i < 40 && !face; i++) {
    await sleep(150);
    face = await js(`(() => { const f = document.querySelector('#face'); return !!f && !f.hidden && f.naturalWidth > 0; })()`);
  }
  check('wajah Kenalan tampil tanpa server', face, (await text('.stage')) ?? '');
  await shot('offline-kenalan');
  await js(`document.querySelector('#hint [data-action=home]').click()`);
  await sleep(100);
  check('kembali ke beranda', (await screen()) === 'home');
  setServerDown(false);

  // Versi baru di server: beranda menawarkan memuat ulang, layar lain tidak.
  check('belum ada tawaran versi baru', !(await js(`!!document.querySelector('[data-action=update]')`)));
  setSwChanged(true);
  await js(`navigator.serviceWorker.getRegistration().then((r) => r.update())`);
  // Versi baru mengunduh ulang semua berkas app, termasuk foto Kenalan; di uji ini bisa makan 5 sampai 10 detik.
  await waitFor(`!!document.querySelector('[data-action=update]')`, 'tawaran versi baru di beranda', 30000);
  check('beranda menawarkan versi baru', (await text('.notice.update')).includes('Versi baru Pamor tersedia'));
  check('tawaran tidak membuat beranda melebar', await js(`document.documentElement.scrollWidth <= innerWidth`));
  await shot('update-tawaran');
  await js(`document.querySelector('[data-action=about]').click()`);
  await sleep(100);
  check('tawaran tidak muncul di luar beranda', !(await js(`!!document.querySelector('[data-action=update]')`)));
  await js(`document.querySelector('[data-action=home]').click()`);
  await sleep(100);
  // Buat progres dulu (matikan operasi bagi), supaya terlihat tetap ada sesudah update.
  await js(`document.querySelector('[data-section=math]').click()`);
  await sleep(100);
  await js(`document.querySelector('[data-op=div]').click()`);
  const before = await js(`localStorage.getItem('latihan-otak:v1')`);
  await js(`window.__versiLama = true`);
  await js(`document.querySelector('[data-action=update]').click()`);
  await waitFor(`!window.__versiLama && document.querySelector('#app')?.dataset.screen === 'home'`, 'muat ulang ke versi baru', 10000);
  check('sesudah muat ulang: versi baru aktif, tawaran hilang', (await js(`navigator.serviceWorker.getRegistration().then((r) => !r.waiting && !!r.active && !!navigator.serviceWorker.controller)`)) && !(await js(`!!document.querySelector('[data-action=update]')`)));
  check('progres tetap ada sesudah update', !!before && (await js(`localStorage.getItem('latihan-otak:v1')`)) === before && (await js(`document.querySelector('[data-op=div]').getAttribute('aria-pressed')`)) === 'false');
  // Galat jaringan dari pemeriksaan "server mati" di atas memang disengaja.
  const real = problems.filter((p) => !/Failed to fetch|ERR_|net::/.test(p ?? ''));
  check('tidak ada galat konsol', real.length === 0, real.join(' | '));
}
