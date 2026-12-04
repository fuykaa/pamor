export default async function ({ problems, sleep, send, js, press, shot, check, text, screen, stored, answer }) {
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 620, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);
  // Format memori sebelum ada Kenalan.
  await js(`localStorage.setItem('latihan-otak:v1', JSON.stringify({ version: 1, ops: ['add'],
    adapt: { add: { level: 2, window: [] }, sub: { level: 1, window: [] }, mul: { level: 1, window: [] }, div: { level: 1, window: [] } },
    attempts: [], rushes: [], dailies: [], custom: null,
    memory: { sessions: [{ t: Date.now(), kind: 'words', level: 8, score: 5 }], nback: 2, words: 10 } }))`);
  await send('Page.reload');
  await sleep(1200);
  check('data lama terbaca tanpa peringatan', await js(`document.querySelector('#storage-error').hidden`));
  await press('e');
  check('lima latihan memori', (await js(`document.querySelectorAll('[data-action=memory-start]').length`)) === 5);
  check('beranda memori muat tanpa gulir', await js(`document.documentElement.scrollHeight <= innerHeight`));
  await shot('K-home');
  const memory = async () => (await stored()).memory;

  async function study(shootName) {
    const people = new Map();
    for (;;) {
      const state = await js(`(() => { const f = document.querySelector('#face'); if (!f) return document.querySelector('#answer') ? 'selesai' : 'tunggu';
        return !f.hidden && f.naturalWidth > 0 ? [f.src, document.querySelector('#stimulus').textContent] : 'tunggu'; })()`);
      if (state === 'selesai') return people;
      if (Array.isArray(state) && !people.has(state[0])) {
        people.set(state[0], state[1]);
        if (shootName && people.size === 1) await shot(shootName);
      }
      await sleep(100);
    }
  }
  async function distract() {
    for (let i = 0; i < 5; i++) {
      const [a, sym, b] = (await text('label[for=answer]')).split(' ');
      for (const c of String(sym === '+' ? +a + +b : a - b)) await press(c);
      await press('Enter');
    }
  }
  async function recall(people, wrong, shootName) {
    for (let i = 0; i < people.size; i++) {
      const src = await js(`document.querySelector('.face').src`);
      const name = people.get(src);
      if (!name) throw new Error('wajah yang tidak dikenalkan muncul');
      if (i >= wrong) for (const c of name.toLowerCase()) await press(c);
      await press('Enter');
      if (i === 0 && shootName) {
        await shot(shootName);
        check('layar tebak muat tanpa gulir', await js(`document.documentElement.scrollHeight <= innerHeight`), String(await js(`document.documentElement.scrollHeight`)));
      }
      await press('Enter');
    }
  }

  await press('5');
  check('layar siap menjelaskan', (await text('.instruction')).includes('4 orang'));
  await press('Enter');
  const first = await study('K-kenalan');
  check('empat orang dikenalkan', first.size === 4 && new Set(first.values()).size === 4, [...first.values()].join(' '));
  check('ada hitungan selingan', (await text('#status')) === 'selingan 1 / 5');
  await distract();
  // Lupa 2 dari 4: dengan aturan ketat (naik hanya kalau salah paling banyak 1) jumlahnya tetap.
  await recall(first, 2, 'K-tebak');
  check('skor 2 dari 4', (await text('.score')) === '2 dari 4 nama teringat', await text('.score'));
  check('hasil menampilkan wajah dan nama', (await js(`[...document.querySelectorAll('.people img')].filter((i) => i.naturalWidth > 0).length`)) === 4 && (await text('.people')).includes('Lupa'));
  await shot('K-hasil');
  let m = await memory();
  check('lupa 2: tersimpan, wajah dicatat, jumlah tetap 4', m.sessions.at(-1).kind === 'names' && m.seen.length === 4 && m.names === 4 && m.sessions.length === 2);
  await sleep(900);
  await press('Enter');
  await press('Enter');
  const second = await study();
  check('wajah sesi kedua baru semua', [...second.keys()].every((src) => !first.has(src)));
  await distract();
  await recall(second, 0);
  check('semua benar menaikkan jadi 5 orang', (await memory()).names === 5 && (await text('.score')) === '4 dari 4 nama teringat');
  await press('Escape');
  const count = (await memory()).sessions.length;
  await press('5');
  await press('Enter');
  await sleep(1200);
  await press('Escape');
  await sleep(6000);
  check('Esc saat berkenalan tidak mencatat', (await screen()) === 'home' && (await memory()).sessions.length === count);
  await press('p');
  check('progress memuat Kenalan', (await text('#app')).includes('Kenalan') && (await text('#app')).includes('4 dari 4 nama'));
  check('tidak ada NaN', !(await js(`document.querySelector('#app').innerHTML.includes('NaN')`)));
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
