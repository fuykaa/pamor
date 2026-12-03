// Tampilan ponsel: layar sentuh 390 x 844, keypad di layar, tanpa gulir ke samping.
export default async function ({ problems, sleep, send, js, shot, check, text, screen, stored }) {
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);

  const fits = () => js(`document.documentElement.scrollWidth <= innerWidth`);
  const tap = (selector) => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const keypad = (label) =>
    js(`[...document.querySelectorAll('.keypad button')].find((b) => b.textContent === ${JSON.stringify(label)}).click()`);

  check('dianggap layar sentuh', await js(`matchMedia('(pointer: coarse)').matches`));
  check('beranda tidak melebar ke samping', await fits());
  // Diukur dari teksnya, bukan kotaknya: teks yang meluap keluar dari kotak elemen.
  const overlap = `[...document.querySelectorAll('.mode')].filter((m) => {
    const box = (el) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()]; };
    const titles = box(m.querySelector('strong'));
    return box(m.querySelector('span')).some((b) => titles.some((a) =>
      a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
  }).length`;
  check('judul dan keterangan menu tidak bertumpuk', (await js(overlap)) === 0, String(await js(overlap)));
  // Pastikan pemeriksaan di atas memang bisa gagal: kembalikan tata letak lama sebentar.
  await js(`document.head.insertAdjacentHTML('beforeend', '<style id="lama">.mode{grid-template-columns:2.5rem 1fr!important}.mode span{grid-column:2!important}</style>')`);
  check('pemeriksaan tumpang-tindih mendeteksi tata letak lama', (await js(overlap)) > 0, String(await js(overlap)));
  await js(`document.querySelector('#lama').remove()`);
  check('petunjuk keyboard disembunyikan', await js(`(() => { const all = [...document.querySelectorAll('kbd')]; return all.length > 5 && all.every((k) => getComputedStyle(k).display === 'none'); })()`));
  await shot('ponsel-beranda');

  await tap('[data-action=rush]');
  await sleep(200);
  check('rush dimulai lewat sentuhan', (await screen()) === 'play');
  check('keypad tampil', (await js(`document.querySelectorAll('.keypad button').length`)) === 12);
  check('keyboard bawaan ponsel tidak dipanggil', (await js(`document.querySelector('#answer').inputMode`)) === 'none');
  check('layar bermain muat tanpa gulir', await js(`document.documentElement.scrollHeight <= innerHeight`), String(await js(`document.documentElement.scrollHeight`)));
  await shot('ponsel-bermain');

  for (let i = 0; i < 3; i++) {
    const q = await text('#question');
    const [a, sym, b] = q.split(' ');
    const x = Number(a.replaceAll('.', ''));
    const y = Number(b.replaceAll('.', ''));
    const value = String({ '+': x + y, '−': x - y, '×': x * y, '÷': x / y }[sym]);
    await keypad('9');
    await keypad('Hapus');
    for (const digit of value) await keypad(digit);
    await keypad('OK');
    await sleep(50);
  }
  check('tiga jawaban lewat keypad benar semua', (await text('#score')) === '3', await text('#score'));
  check('tercatat di penyimpanan', (await stored()).attempts.filter((a) => a.ok).length === 3);
  await tap('#hint [data-action=home]');
  await sleep(150);
  check('bisa berhenti lewat tombol', (await screen()) === 'home');

  await send('Page.reload');
  await sleep(1000);
  for (const [action, name] of [
    ['custom', 'custom'],
    ['progress', 'progress'],
    ['stats', 'stats'],
  ]) {
    await tap(`[data-action=${action}]`);
    await sleep(200);
    check(`${name} tidak melebar ke samping`, await fits(), String(await js(`document.documentElement.scrollWidth`)));
    await shot(`ponsel-${name}`);
    await tap('[data-action=home]');
    await sleep(150);
  }
  for (const section of ['memory', 'logic', 'spatial']) {
    await tap(`[data-section=${section}]`);
    await sleep(150);
    check(`beranda ${section} tidak melebar`, await fits());
    check(`menu ${section} tidak bertumpuk`, (await js(overlap)) === 0);
  }
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
