// Battle dua tab di satu browser, lewat jalur lokal (BroadcastChannel), tanpa internet.
// E2E_BATTLE_ASLI=1 memakai Supabase sungguhan dari .env.local (butuh internet).
import { APP_URL, DEBUG_PORT } from './harness.mjs';

export default async function ({ problems, sleep, send, js, shot, check, text, screen, stored, waitFor }) {
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 700, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: APP_URL });
  await sleep(1000);
  const real = process.env.E2E_BATTLE_ASLI === '1';
  if (!real) await js(`localStorage.setItem('pamor-battle-jalur', 'lokal')`);
  await send('Page.reload');
  await sleep(1000);

  /* ---------- tab kedua ---------- */
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const target = (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`).then((r) => r.json())).find((t) => t.id === targetId);
  const ws2 = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok) => (ws2.onopen = ok));
  let id2 = 0;
  const waiting2 = new Map();
  const problems2 = [];
  ws2.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) waiting2.get(m.id)?.(m);
    if (m.method === 'Runtime.exceptionThrown') problems2.push(m.params.exceptionDetails.exception?.description);
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
      problems2.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const send2 = (method, params = {}) =>
    new Promise((ok, fail) => {
      const n = ++id2;
      waiting2.set(n, (m) => (m.error ? fail(new Error(m.error.message)) : ok(m.result)));
      ws2.send(JSON.stringify({ id: n, method, params }));
    });
  const js2 = async (expression) =>
    (await send2('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
  const text2 = (sel) => js2(`document.querySelector('${sel}')?.textContent.replace(/\\s+/g,' ').trim() ?? null`);
  const waitFor2 = async (expression, label, ms = 5000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) {
      if (await js2(`(() => { try { return !!(${expression}); } catch { return false; } })()`)) return;
    }
    throw new Error(`tab kedua menunggu terlalu lama: ${label}`);
  };
  await send2('Runtime.enable');
  await send2('Emulation.setDeviceMetricsOverride', { width: 1366, height: 700, deviceScaleFactor: 1, mobile: false });

  /** Isi kolom (React) dengan mengetik, menimpa isi lama. */
  const type = async (run, sendTo, selector, value) => {
    await run(`(() => { const el = document.querySelector('${selector}'); el.focus(); el.select(); })()`);
    await sendTo('Input.insertText', { text: value });
  };
  /** Indeks pilihan benar untuk soal Math yang tampil. */
  const rightChoice = async (run) => {
    const { q, options } = await run(`({ q: document.querySelector('#battle-question').textContent.trim(),
      options: [...document.querySelectorAll('.battle-options .choice')].map((b) => b.textContent.replace(/^\\s*\\d\\s+/, '').trim()) })`);
    const [a, op, b] = q.split(' ');
    const [x, y] = [a, b].map((n) => Number(n.replaceAll('.', '')));
    const truth = { '+': x + y, '−': x - y, '×': x * y, '÷': x / y }[op];
    const index = options.findIndex((o) => Number(o.replaceAll('.', '')) === truth);
    if (index < 0) throw new Error(`jawaban ${truth} tidak ada di ${options}`);
    return index;
  };
  const status1 = () => text('#status');
  const status2 = () => text2('#status');

  /* ---------- buat ruang dan gabung ---------- */
  await js(`document.querySelector('[data-action=battle]').click()`);
  await sleep(100);
  check('tombol Battle membuka persiapan', (await text('h1')) === 'Battle');
  await js(`document.querySelector('[data-action=battle-create]').click()`);
  await sleep(50);
  check('nama kosong ditolak', (await text('.notice-text')).includes('nama panggilan'));
  await type(js, send, '#battle-name', 'Andi');
  await js(`document.querySelector('[data-action=battle-create]').click()`);
  await waitFor(`/^\\d{4}$/.test(document.querySelector('.room-code')?.textContent)`, 'kode ruang tampil');
  const code = await text('.room-code');
  check('ruang dibuat dengan kode 4 angka', /^\d{4}$/.test(code), code);
  check('Mulai belum bisa tanpa lawan', await js(`document.querySelector('[data-action=battle-start]').disabled`));
  check('ruang tunggu muat tanpa gulir di laptop', await js(`document.documentElement.scrollHeight <= innerHeight`), String(await js(`document.documentElement.scrollHeight`)));
  check('ruang tunggu: tanda tersambung dan titik menunggu', (await text('#battle-link-status')) === 'Tersambung' && (await js(`document.querySelectorAll('#battle-lobby .dots i').length`)) === 3);
  await shot('B-ruang-tunggu');

  await send2('Page.navigate', { url: `${APP_URL}#battle=${code}` });
  await sleep(1000);
  check('link undangan membuka gabung dengan kodenya', (await js2(`document.querySelector('#battle-code').value`)) === code);
  check('link undangan dibersihkan dari alamat', (await js2('location.hash')) === '');
  await type(js2, send2, '#battle-name', 'Budi');
  await js2(`document.querySelector('[data-action=battle-join]').click()`);
  await waitFor(`document.querySelector('#battle-lobby')?.textContent.includes('Budi sudah masuk')`, 'Budi masuk', 8000);
  await waitFor2(`document.querySelector('#battle-lobby')?.textContent.includes('Menunggu Andi memulai')`, 'Budi menunggu', 8000);
  check('kedua pemain bertemu di ruang tunggu', true);
  check('lawan masuk ditandai dengan animasi', await js(`document.querySelector('#battle-lobby').classList.contains('joined')`));
  await shot('B-lawan-masuk');
  check('lawan tidak bisa mengubah pengaturan', await js2(`[...document.querySelectorAll('.segmented button')].every((b) => b.disabled)`));
  await js(`document.querySelector('[data-level="1"]').click()`);
  await waitFor2(`document.querySelector('[data-level="1"]').getAttribute('aria-pressed') === 'true'`, 'pengaturan sampai ke lawan');
  check('pengaturan pembuat ruang terlihat lawan', true);

  /* ---------- pertandingan ---------- */
  await js(`document.querySelector('[data-action=battle-start]').click()`);
  await waitFor2(`document.querySelector('.countdown')`, 'hitung mundur di lawan');
  check('hitung mundur di kedua layar', await js(`!!document.querySelector('.countdown')`));
  await waitFor(`document.querySelector('#status').textContent === 'soal 1'`, 'soal 1', 6000);
  await waitFor2(`document.querySelector('#status').textContent === 'soal 1'`, 'soal 1 di lawan');
  check('soal sama di kedua layar', (await text('#battle-question')) === (await text2('#battle-question')));
  await shot('B-soal');

  // Soal 1: Budi benar.
  await js2(`document.querySelector('[data-choice="${await rightChoice(js2)}"]').click()`);
  await waitFor(`document.querySelector('#score-them').textContent === '1'`, 'poin Budi sampai ke wasit');
  await waitFor2(`document.querySelector('#score-me').textContent === '1'`, 'poin Budi di layarnya');
  check('jawaban benar dari lawan memberi poin', (await text2('#feedback')) === 'Poin untukmu!' && (await text('#feedback')) === 'Poin untuk Budi.');
  await shot('B-poin-lawan');

  // Soal 2: Andi salah dan terkunci, Budi benar.
  await waitFor(`document.querySelector('#status').textContent === 'soal 2'`, 'soal 2', 4000);
  await waitFor2(`document.querySelector('#status').textContent === 'soal 2'`, 'soal 2 di lawan');
  const wrong = ((await rightChoice(js)) + 1) % 4;
  await js(`document.querySelector('[data-choice="${wrong}"]').click()`);
  await sleep(50);
  check('salah langsung terkunci', (await text('#feedback')).includes('terkunci') && (await js(`[...document.querySelectorAll('.battle-options .choice')].every((b) => b.disabled)`)));
  await waitFor2(`document.querySelector('#feedback').textContent.includes('sudah menjawab')`, 'lawan melihat Andi sudah menjawab');
  check('lawan melihat tanda sudah menjawab', true);
  await js2(`document.querySelector('[data-choice="${await rightChoice(js2)}"]').click()`);
  await waitFor(`document.querySelector('#score-them').textContent === '2'`, 'poin kedua Budi');

  // Soal 3: keduanya salah, tidak ada poin.
  await waitFor(`document.querySelector('#status').textContent === 'soal 3'`, 'soal 3', 4000);
  await waitFor2(`document.querySelector('#status').textContent === 'soal 3'`, 'soal 3 di lawan');
  await js(`document.querySelector('[data-choice="${((await rightChoice(js)) + 1) % 4}"]').click()`);
  await js2(`document.querySelector('[data-choice="${((await rightChoice(js2)) + 2) % 4}"]').click()`);
  await waitFor(`document.querySelector('#feedback').textContent === 'Tidak ada yang benar.'`, 'keduanya salah');
  check('keduanya salah: tidak ada poin', (await text('#score-me')) === '0' && (await text('#score-them')) === '2');

  // Soal 4: tidak ada yang menjawab; batas waktu Math Mudah 15 detik habis, tidak ada poin.
  await waitFor(`document.querySelector('#status').textContent === 'soal 4'`, 'soal 4', 4000);
  // Warna merah app dibaca dari elemen pembanding, supaya format warna browser tidak jadi soal.
  const timerColor = () => js(`getComputedStyle(document.querySelector('.battle-timer')).backgroundColor`);
  const red = await js(`(() => { const d = document.createElement('div'); d.style.background = 'var(--error)'; document.body.append(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; })()`);
  const early = await timerColor();
  check('bar waktu masih redup di awal soal', early !== red, early);
  await sleep(12_000);
  // Animasi menulis warna sebagai oklab, CSS menulisnya oklch: ubah ke oklab lalu bandingkan.
  const lab = (c) => {
    const [L, x, y] = c.match(/[\d.]+/g).map(Number);
    return c.startsWith('oklch') ? [L, x * Math.cos((y * Math.PI) / 180), x * Math.sin((y * Math.PI) / 180)] : [L, x, y];
  };
  const late = await timerColor();
  check('bar waktu memerah di 5 detik terakhir', lab(late).every((v, i) => Math.abs(v - lab(red)[i]) < 0.01), `${late} vs ${red}`);
  await waitFor(`document.querySelector('#feedback').textContent === 'Tidak ada yang benar.'`, 'waktu habis', 6000);
  check('waktu habis tanpa jawaban: tidak ada poin', (await text('#score-me')) === '0' && (await text('#score-them')) === '2');

  // Andi menang 7 poin beruntun.
  for (let n = 5; n <= 11; n++) {
    await waitFor(`document.querySelector('#status').textContent === 'soal ${n}'`, `soal ${n}`, 4000);
    await js(`document.querySelector('[data-choice="${await rightChoice(js)}"]').click()`);
  }
  await waitFor(`document.querySelector('#battle-result')`, 'hasil akhir', 5000);
  await waitFor2(`document.querySelector('#battle-result')`, 'hasil akhir di lawan', 5000);
  check('pemenang dan skor akhir di kedua layar', (await text('#battle-result')) === 'Kamu menang!' && (await text2('#battle-result')) === 'Andi menang.' && (await text('#app')).includes('Skor akhir 7–2'));
  // Kedua tab berbagi localStorage (di dunia nyata dua HP berbeda), jadi tulisan yang hampir bersamaan
  // bisa saling menimpa: cukup pastikan catatan yang tersimpan benar dari sisi masing-masing.
  const records = (await stored()).battle.records;
  const host = (r) => r.won && r.opponent === 'Budi' && r.me === 7 && r.them === 2;
  const guest = (r) => !r.won && r.opponent === 'Andi' && r.me === 2 && r.them === 7;
  check('riwayat pertandingan tercatat benar', records.length >= 1 && records.every((r) => host(r) || guest(r)), JSON.stringify(records));
  await shot('B-menang');

  /* ---------- main lagi, lalu lawan keluar: menang WO ---------- */
  await js(`document.querySelector('[data-action=battle-again]').click()`);
  await waitFor2(`document.querySelector('.countdown')`, 'main lagi sampai ke lawan');
  check('main lagi: skor kembali 0', (await text2('#score-me')) === '0' && (await text2('#score-them')) === '0');
  await waitFor(`document.querySelector('#status').textContent === 'soal 1'`, 'soal 1 main lagi', 6000);
  await js2(`document.querySelector('[data-action=battle-leave]').click()`);
  await waitFor(`document.querySelector('#battle-result')`, 'menang WO', 5000);
  check('lawan keluar di tengah: menang WO', (await text('#battle-result')) === 'Kamu menang!' && (await text('#app')).includes('Budi keluar sebelum selesai') && !(await js(`!!document.querySelector('[data-action=battle-again]')`)));
  check('lawan yang keluar kembali ke persiapan', (await text2('h1')) === 'Battle');

  /* ---------- ruang yang tidak ada ---------- */
  await type(js2, send2, '#battle-code', '0000' === code ? '0001' : '0000');
  await js2(`document.querySelector('[data-action=battle-join]').click()`);
  await waitFor2(`document.querySelector('#battle-problem')`, 'ruang tidak ditemukan', 14000);
  check('kode salah: ruang tidak ditemukan', (await text2('#battle-problem')).includes('tidak ditemukan'));

  /* ---------- digit span gugur ---------- */
  await js2(`document.querySelector('[data-action=battle-leave]').click()`);
  await js(`document.querySelector('[data-action=battle-leave]').click()`);
  await sleep(100);
  await type(js, send, '#battle-name', 'Andi');
  await js(`document.querySelector('[data-action=battle-create]').click()`);
  await waitFor(`/^\\d{4}$/.test(document.querySelector('.room-code')?.textContent)`, 'ruang digit span');
  const spanCode = await text('.room-code');
  await type(js2, send2, '#battle-name', 'Budi');
  await type(js2, send2, '#battle-code', spanCode);
  await js2(`document.querySelector('[data-action=battle-join]').click()`);
  await waitFor(`!document.querySelector('[data-action=battle-start]').disabled`, 'lawan masuk (digit span)', 8000);
  await js(`document.querySelector('[data-mode=span]').click()`);
  await waitFor2(`document.querySelector('[data-mode=span]').getAttribute('aria-pressed') === 'true'`, 'mode digit span sampai ke lawan');
  check('pilihan Maju dan Mundur untuk digit span', (await text('.battle-settings')).includes('Maju') && (await text('.battle-settings')).includes('Mundur'));
  check('ganti mode memilih tingkat bawaannya (Maju), bukan sisa Sedang', (await js(`document.querySelector('[data-level="1"]').getAttribute('aria-pressed')`)) === 'true');
  await js(`document.querySelector('[data-action=battle-start]').click()`);

  /** Baca deret yang tampil satu per satu di layar, seperti pemain menghafalnya. */
  const watchDigits = async () => {
    const seen = [];
    let last = '';
    await waitFor(`document.querySelector('#span-digit') && /^\\d$/.test(document.querySelector('#span-digit').textContent)`, 'angka pertama tampil', 8000);
    for (const end = Date.now() + 15_000; Date.now() < end; await sleep(40)) {
      const now = await js(`document.querySelector('#span-answer') ? 'ketik' : document.querySelector('#span-digit')?.textContent ?? ''`);
      if (now === 'ketik') return seen.join('');
      if (/^\d$/.test(now) && now !== last) seen.push(now);
      last = now;
    }
    throw new Error('deret tidak selesai tampil');
  };
  const answerSpan = async (runType, runJs, sendTo, value) => {
    await runType(runJs, sendTo, '#span-answer', value);
    await sendTo('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await sendTo('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', windowsVirtualKeyCode: 13 });
  };
  const wrongOf = (s) => s.split('').map((d) => String((Number(d) + 1) % 10)).join('');

  // Ronde 1: keduanya benar, deret jadi 5 angka.
  const first = await watchDigits();
  check('deret 4 angka tampil satu per satu', first.length === 4, first);
  await shot('B-span-hafal');
  await waitFor2(`document.querySelector('#span-answer')`, 'kolom ketik di lawan');
  await answerSpan(type, js, send, first);
  await sleep(100);
  check('jawaban tidak dibuka sebelum lawan menjawab', (await text('#feedback')).includes('Menunggu Budi') && !(await js(`!!document.querySelector('#span-answers')`)));
  await answerSpan(type, js2, send2, first);
  await waitFor(`document.querySelector('#span-answers')`, 'jawaban dibuka');
  check('keduanya benar: lanjut 5 angka', (await text('#feedback')).includes('Lanjut ke 5 angka') && (await js(`[...document.querySelectorAll('#span-answers li')].every((li) => li.dataset.ok === 'true')`)));
  await shot('B-span-hasil-ronde');

  // Ronde 2: keduanya salah, ulang 5 angka.
  const second = await watchDigits();
  check('deret bertambah jadi 5 angka', second.length === 5, second);
  await answerSpan(type, js, send, wrongOf(second));
  await waitFor2(`document.querySelector('#span-answer')`, 'kolom ketik di lawan (ronde 2)');
  await answerSpan(type, js2, send2, wrongOf(wrongOf(second)));
  await waitFor(`document.querySelector('#span-answers')`, 'jawaban ronde 2');
  check('keduanya salah: ulang 5 angka', (await text('#feedback')).includes('Ulang 5 angka'));

  // Ronde 3: Andi benar, Budi salah: Andi menang.
  const third = await watchDigits();
  check('ronde ulang tetap 5 angka, deret baru', third.length === 5 && third !== second, `${second} lalu ${third}`);
  await answerSpan(type, js, send, third);
  await waitFor2(`document.querySelector('#span-answer')`, 'kolom ketik di lawan (ronde 3)');
  await answerSpan(type, js2, send2, wrongOf(third));
  await waitFor(`document.querySelector('#battle-result')`, 'hasil digit span', 8000);
  await waitFor2(`document.querySelector('#battle-result')`, 'hasil digit span di lawan', 5000);
  check('yang bertahan menang', (await text('#battle-result')) === 'Kamu menang!' && (await text2('#battle-result')) === 'Andi menang.');
  check('hasil menyebut deret terpanjang', (await text('#app')).includes('Deret terpanjang: kamu 5, Budi 4'), await text('#app'));
  const spanRecord = (await stored()).battle.records.at(-1);
  check('riwayat digit span tercatat', spanRecord.mode === 'span' && [spanRecord.me, spanRecord.them].sort().join() === '4,5', JSON.stringify(spanRecord));
  await shot('B-span-menang');

  /* ---------- ponsel ---------- */
  await js(`document.querySelector('[data-action=battle-leave]').click()`);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.reload');
  await sleep(1000);
  check('ponsel: tombol Battle di kepala tidak membuat melebar', await js(`document.documentElement.scrollWidth <= innerWidth`));
  await js(`document.querySelector('[data-action=battle]').click()`);
  await sleep(100);
  check('ponsel: persiapan tidak melebar', await js(`document.documentElement.scrollWidth <= innerWidth`));
  await shot('B-ponsel-persiapan');

  await js2(`document.querySelector('[data-action=battle-leave]').click()`);
  await sleep(100);
  // Kedua tab berbagi localStorage: nama terakhir yang tersimpan milik tab kedua.
  await type(js, send, '#battle-name', 'Andi');
  await js(`document.querySelector('[data-action=battle-create]').click()`);
  await waitFor(`/^\\d{4}$/.test(document.querySelector('.room-code')?.textContent)`, 'kode ruang ponsel');
  const code2 = await text('.room-code');
  await type(js2, send2, '#battle-code', code2);
  await js2(`document.querySelector('[data-action=battle-join]').click()`);
  await waitFor(`!document.querySelector('[data-action=battle-start]').disabled`, 'lawan masuk (ponsel)', 8000);
  await shot('B-ponsel-ruang');
  await js(`document.querySelector('[data-action=battle-start]').click()`);
  await waitFor(`document.querySelector('#status').textContent === 'soal 1'`, 'soal 1 ponsel', 6000);
  check('ponsel: soal tidak melebar', await js(`document.documentElement.scrollWidth <= innerWidth`));
  check('ponsel: pilihan cukup besar dan terlihat', await js(`[...document.querySelectorAll('.battle-options .choice')].every((b) => { const r = b.getBoundingClientRect(); return r.height >= 48 && r.bottom <= innerHeight; })`));
  await shot('B-ponsel-soal');

  await js2(`document.querySelector('[data-action=battle-leave]').click()`);
  ws2.close();
  await send('Target.closeTarget', { targetId });
  const all = [...problems, ...problems2];
  check('tidak ada galat konsol', all.length === 0, all.join(' | '));
}
