// Memori di ponsel: semua langkah bisa dijalankan dengan sentuhan, tanpa Enter, spasi, atau Esc.
export default async function ({ problems, sleep, send, js, press, shot, check, text, screen, stored }) {
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);

  const tap = (selector) => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const exists = (selector) => js(`!!document.querySelector(${JSON.stringify(selector)})`);
  const keypad = (label) =>
    js(`[...document.querySelectorAll('.keypad button')].find((b) => b.textContent === ${JSON.stringify(label)}).click()`);
  const keypadType = async (value) => { for (const c of String(value)) await keypad(c); };
  const fits = () =>
    js(`document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight`);
  const size = () => js(`[document.documentElement.scrollWidth, document.documentElement.scrollHeight].join(' x ')`);
  const sessions = async () => (await stored())?.memory?.sessions ?? [];
  const start = async (kind) => {
    await tap(`[data-action=memory-start][data-kind=${kind}]`);
    await sleep(100);
    check(`${kind}: ada tombol Mulai`, await exists('[data-action=memory-begin]'));
    await tap('[data-action=memory-begin]');
  };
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

  await tap('[data-section=memory]');
  await sleep(150);

  // Digit span lewat keypad.
  await start('span-f');
  let digits = await watch();
  check('span: keypad tampil', (await js(`document.querySelectorAll('.keypad button').length`)) === 12);
  check('span: keyboard ponsel tidak dipanggil', (await js(`document.querySelector('#answer').inputMode`)) === 'none');
  check('span: layar jawab muat', await fits(), await size());
  await keypad('9');
  await keypad('Hapus');
  await keypadType(digits.join(''));
  await keypad('OK');
  check('span: jawaban lewat keypad benar', (await text('#feedback')) === 'Benar', await text('#feedback'));
  check('span: jawaban benar tidak berwarna merah', (await js(`getComputedStyle(document.querySelector('#answer')).color === getComputedStyle(document.querySelector('#feedback')).color`)));
  check('span: tombol OK jadi Lanjut', (await js(`!!document.querySelector('.keypad .primary')?.textContent.includes('Lanjut')`)));
  await shot('PM-span');
  await keypad('Lanjut');
  digits = await watch();
  check('span: lanjut ke 4 angka', digits.length === 4, digits.join(''));
  const before = (await sessions()).length;
  await tap('#hint [data-action=home]');
  await sleep(150);
  check('span: Berhenti kembali ke beranda tanpa mencatat', (await screen()) === 'home' && (await sessions()).length === before);

  // N-back dengan tombol Sama.
  await start('nback');
  await sleep(100);
  check('n-back: tombol Sama tampil', await exists('[data-action=nback-match]'));
  check('n-back: tombol Sama cukup besar', (await js(`document.querySelector('[data-action=nback-match]').getBoundingClientRect().height`)) >= 56);
  check('n-back: layar muat', await fits(), await size());
  const letters = [];
  let last = '';
  while ((await screen()) === 'play') {
    const now = await text('#stimulus');
    if (now && !last) {
      if (letters.at(-1) === now) {
        await js(`document.querySelector('[data-action=nback-match]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`);
        if (letters.length === 5 || letters.filter((l, i) => l === letters[i - 1]).length === 0) await shot('PM-nback');
      }
      letters.push(now);
    }
    last = now;
    await sleep(40);
  }
  check('n-back: akurasi penuh lewat sentuhan', (await text('.score')) === '100% akurasi 1-back', await text('.score'));
  await tap('[data-action=home]');
  await sleep(150);

  // Recall kata dengan tombol Simpan dan Selesai.
  await start('words');
  const words = await watch();
  check('kata: 8 kata ditampilkan', words.length === 8);
  check('kata: layar tulis muat', await fits(), await size());
  for (const w of words.slice(0, 5)) {
    for (const c of w) await press(c);
    await tap('[data-action=word-add]');
  }
  check('kata: tombol Simpan menyimpan', (await text('#status')) === '5 ditulis', await text('#status'));
  for (const c of words[5]) await press(c);
  await tap('[data-action=word-done]');
  check('kata: Selesai pertama menyimpan isi kolom dan minta konfirmasi',
    (await screen()) === 'play' && (await text('#status')) === '6 ditulis' && (await text('#feedback')).includes('sekali lagi'));
  await shot('PM-kata');
  await tap('[data-action=word-done]');
  await sleep(100);
  check('kata: Selesai kedua mengakhiri sesi', (await text('.score')) === '6 dari 8 kata teringat', await text('.score'));
  check('kata: hasil tidak melebar', await js(`document.documentElement.scrollWidth <= innerWidth`));
  await tap('[data-action=home]');
  await sleep(150);

  // Kenalan: lihat, hitung lewat keypad, lalu tebak dengan tombol.
  await start('names');
  const people = new Map();
  for (;;) {
    const state = await js(`(() => { const f = document.querySelector('#face'); if (!f) return document.querySelector('#answer') ? 'selesai' : 'tunggu';
      return !f.hidden && f.naturalWidth > 0 ? [f.src, document.querySelector('#stimulus').textContent] : 'tunggu'; })()`);
    if (state === 'selesai') break;
    if (Array.isArray(state) && !people.has(state[0])) {
      people.set(state[0], state[1]);
      if (people.size === 1) {
        check('kenalan: layar wajah muat', await fits(), await size());
        await shot('PM-kenalan');
      }
    }
    await sleep(100);
  }
  check('kenalan: empat orang dikenalkan', people.size === 4);
  check('kenalan: selingan memakai keypad', (await js(`document.querySelectorAll('.keypad button').length`)) === 12);
  check('kenalan: layar selingan muat', await fits(), await size());
  for (let i = 0; i < 5; i++) {
    const [a, sym, b] = (await text('label[for=answer]')).split(' ');
    await keypadType(sym === '+' ? +a + +b : a - b);
    await keypad('OK');
  }
  for (let i = 0; i < people.size; i++) {
    const name = people.get(await js(`document.querySelector('.face').src`));
    if (i === 0) {
      check('kenalan: kolom kosong berarti Lupa', (await text('[data-action=name-next]')) === 'Lupa');
      check('kenalan: layar tebak muat', await fits(), await size());
    } else {
      for (const c of name.toLowerCase()) await press(c);
      check('kenalan: tombol berubah jadi Jawab', (await text('[data-action=name-next]')) === 'Jawab');
    }
    await tap('[data-action=name-next]');
    if (i <= 1) check(`kenalan: warna jawaban sesuai koreksi (${i ? 'benar' : 'lupa'})`, (await js(`getComputedStyle(document.querySelector('#answer')).color === getComputedStyle(document.querySelector('#feedback')).color`)));
    if (i === 1) await shot('PM-tebak');
    await tap('[data-action=name-next]');
  }
  await sleep(100);
  check('kenalan: skor 3 dari 4', (await text('.score')) === '3 dari 4 nama teringat', await text('.score'));
  check('kenalan: hasil tidak melebar', await js(`document.documentElement.scrollWidth <= innerWidth`));
  await shot('PM-kenalan-hasil');
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
