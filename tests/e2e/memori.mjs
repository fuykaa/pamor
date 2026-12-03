export default async function ({ problems, sleep, send, js, press, shot, check, text, screen, stored }) {
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 700, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);
  await shot('M-home-math');
  check('beranda math muat tanpa gulir', await js(`document.documentElement.scrollHeight <= innerHeight`), String(await js(`document.documentElement.scrollHeight`)));
  await press('e');
  check('E membuka bagian memori', (await js(`document.querySelectorAll('[data-action=memory-start]').length`)) === 5);
  await shot('M-home-memori');
  const memory = async () => (await stored())?.memory ?? { sessions: [] };

  // Baca stimulus satu per satu sampai kolom jawaban muncul.
  async function watch(onItem) {
    const items = [];
    let last = '';
    for (;;) {
      const [now, done] = await js(`[document.querySelector('#stimulus')?.textContent ?? null, !document.querySelector('#stimulus')]`);
      if (done) return items;
      if (now && !last) { items.push(now); await onItem?.(items); }
      last = now;
      await sleep(40);
    }
  }
  const type = async (value) => { for (const c of value) await press(c); await press('Enter'); };

  async function spanRound(backward, correct) {
    const digits = await watch();
    let value = (backward ? [...digits].reverse() : digits).join('');
    if (!correct) value = value.slice(0, -1) + ((Number(value.at(-1)) + 1) % 10);
    await type(value);
    return digits.length;
  }

  await press('1');
  check('angka pintasan tidak memulai terlalu dini', (await text('#hint')).startsWith('Enter untuk mulai'));
  await press('Enter');
  check('span maju mulai 3 angka', (await spanRound(false, true)) === 3);
  check('feedback benar', (await text('#feedback')) === 'Benar');
  await press('Enter');
  check('lanjut 4 angka', (await spanRound(false, true)) === 4);
  await press('Enter');
  await spanRound(false, false);
  check('salah menampilkan urutan benar', (await text('#feedback')).startsWith('Salah. Seharusnya'), await text('#feedback'));
  await shot('M-span-salah');
  await press('Enter');
  check('kesempatan kedua di panjang sama', (await spanRound(false, false)) === 5);
  await press('Enter');
  check('span maju selesai dengan skor 4', (await text('.score')) === '4 angka terpanjang', await text('.score'));
  check('sesi span tersimpan', (await memory()).sessions.at(-1).score === 4);
  await press('Escape');

  await press('2');
  await press('Enter');
  await spanRound(true, true);
  await press('Enter');
  for (let i = 0; i < 2; i++) { await spanRound(true, false); await press('Enter'); }
  check('span mundur dinilai terbalik', (await memory()).sessions.at(-1).kind === 'span-b' && (await memory()).sessions.at(-1).score === 3);
  await press('Escape');

  await press('3');
  await shot('M-nback-siap');
  await press('Enter');
  const letters = [];
  let last = '';
  while ((await screen()) === 'play') {
    const now = await text('#stimulus');
    if (now && !last) {
      if (letters.at(-1) === now) await press(' ');
      letters.push(now);
    }
    last = now;
    await sleep(40);
  }
  check('1-back menampilkan 21 huruf', letters.length === 21, String(letters.length));
  check('akurasi penuh', (await text('.score')) === '100% akurasi 1-back', await text('.score'));
  check('N naik jadi 2', (await memory()).nback === 2);
  await shot('M-nback-hasil');
  await press('Escape');

  await press('4');
  await press('Enter');
  const words = await watch();
  check('8 kata ditampilkan', words.length === 8, words.join(' '));
  for (const w of words.slice(0, 6)) await type(w);
  await type(words[0]);
  check('kata ganda ditandai', (await text('#feedback')) === 'Sudah ditulis');
  await type('zzz');
  await shot('M-kata-isi');
  await press('Enter');
  check('satu Enter kosong belum selesai', (await screen()) === 'play');
  await press('Enter');
  check('6 dari 8 teringat', (await text('.score')) === '6 dari 8 kata teringat', await text('.score'));
  check('kata terlewat ditampilkan', (await text('#app section')).includes(words[7]) && (await text('#app section')).includes('zzz'));
  await shot('M-kata-hasil');
  await press('Escape');

  const count = (await memory()).sessions.length;
  await press('1');
  await press('Enter');
  await sleep(900);
  await press('Escape');
  await sleep(4000);
  check('Esc membatalkan tanpa mencatat', (await screen()) === 'home' && (await memory()).sessions.length === count);
  await press('4');
  await press('Enter');
  await sleep(900);
  await js(`Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))`);
  check('tab ditinggal membatalkan sesi', (await text('.notice:not(.error)'))?.includes('dibatalkan'));
  await js(`delete document.hidden`);
  check('jumlah sesi tetap', (await memory()).sessions.length === count);

  await press('p');
  check('progress memori punya grafik untuk latihan yang dimainkan', (await js(`document.querySelectorAll('svg').length`)) === 4);
  check('tidak ada NaN', !(await js(`document.querySelector('#app').innerHTML.includes('NaN')`)));
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  await shot('M-progress');
  await press('Escape');
  check('Esc kembali ke beranda memori', (await js(`document.querySelectorAll('[data-action=memory-start]').length`)) === 5);
  await press('m');
  check('M kembali ke math', (await js(`!!document.querySelector('[data-action=daily]')`)));
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
