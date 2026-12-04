export default async function ({ problems, sleep, send, js, press, reload, waitFor, shot, check, text, screen, stored, answer }) {
  // Pemecah soal mandiri yang hanya membaca teks di layar.
  const WHO = ['Andi', 'Budi', 'Citra', 'Dedi', 'Eka', 'Fajar'];
  const NUM = { satu: 1, dua: 2, tiga: 3, empat: 4 };
  function truth(sentence, speaker, k) {
    const ids = (s) => s.replace(/[".]/g, '').split(/,\s*dan\s+|,\s*|\s+dan\s+/).map((n) => (/^aku$/i.test(n.trim()) ? speaker : WHO.indexOf(n.trim())));
    let m;
    if ((m = sentence.match(/^(\w+) (ksatria|pembohong)\.$/))) return k[WHO.indexOf(m[1])] === (m[2] === 'ksatria');
    if ((m = sentence.match(/^(.+) (sejenis|berbeda jenis)\.$/))) { const [a, b] = ids(m[1]); return (k[a] === k[b]) === (m[2] === 'sejenis'); }
    if ((m = sentence.match(/^(Tepat|Minimal) (\w+) di antara (.+) adalah (ksatria|pembohong)\.$/))) {
      const n = ids(m[3]).filter((i) => k[i] === (m[4] === 'ksatria')).length;
      return m[1] === 'Tepat' ? n === NUM[m[2]] : n >= NUM[m[2]];
    }
    throw new Error('kalimat tak dikenal: ' + sentence);
  }
  function clueTrue(c, order, people) {
    const at = (n) => order.indexOf(WHO.indexOf(n));
    const pos = (s) => (s === 'yang pertama' ? 0 : s === 'yang terakhir' ? people - 1 : Number(s.match(/ke-(\d)/)[1]) - 1);
    let m;
    if ((m = c.match(/^Ada tepat (\w+) orang di antara (\w+) dan (\w+)\.$/))) return Math.abs(at(m[2]) - at(m[3])) === NUM[m[1]] + 1;
    if ((m = c.match(/^(\w+) tepat di belakang (\w+)\.$/))) return at(m[1]) === at(m[2]) + 1;
    if ((m = c.match(/^(\w+) di depan (\w+)\.$/))) return at(m[1]) < at(m[2]);
    if ((m = c.match(/^(\w+) dan (\w+) tidak bersebelahan\.$/))) return Math.abs(at(m[1]) - at(m[2])) > 1;
    if ((m = c.match(/^(\w+) dan (\w+) bersebelahan\.$/))) return Math.abs(at(m[1]) - at(m[2])) === 1;
    if ((m = c.match(/^(\w+) bukan (yang pertama|yang terakhir|urutan ke-\d)\.$/))) return at(m[1]) !== pos(m[2]);
    if ((m = c.match(/^(\w+) (yang pertama|yang terakhir|di urutan ke-\d)\.$/))) return at(m[1]) === pos(m[2]);
    throw new Error('petunjuk tak dikenal: ' + c);
  }
  const perms = (n) => (n === 0 ? [[]] : perms(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 620, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);
  const logic = async () => (await stored())?.logic ?? { attempts: [] };
  const list = (sel) => js(`[...document.querySelectorAll('${sel}')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim())`);

  const unique = [];
  async function knights(correct) {
    const lines = (await list('.people-list li p')).map((l) => l.replace(/^\w+: "/, '').replace(/"$/, ''));
    const n = lines.length;
    const sols = [];
    for (let mask = 0; mask < 1 << n; mask++) {
      const k = lines.map((_, i) => !!(mask & (1 << i)));
      if (lines.every((s, i) => truth(s, i, k) === k[i])) sols.push(k);
    }
    unique.push(sols.length === 1);
    const guess = correct ? sols[0] : sols[0].map((v, i) => (i === 0 ? !v : v));
    for (let i = 0; i < n; i++) {
      await press(String(i + 1));
      if (!guess[i]) await press(String(i + 1));
    }
    await press('Enter');
    return n;
  }
  async function order(correct) {
    const clues = await list('.clues li');
    const n = Number(await js(`document.querySelector('#answer').maxLength`)) / 2;
    const sols = perms(n).filter((p) => clues.every((c) => clueTrue(c, p, n)));
    unique.push(sols.length === 1);
    if (sols.length === 0) throw new Error(`tanpa solusi (${n} orang): ${clues.join(' | ')}`);
    const guess = correct ? sols[0] : [...sols[0]].reverse();
    for (const i of guess) await press(WHO[i][0].toLowerCase());
    await press('Enter');
    return n;
  }

  await press('l');
  check('L membuka logic', (await js(`document.querySelectorAll('[data-action=logic-start]').length`)) === 2);
  await shot('G-home');
  await press('1');
  check('ksatria dimulai level 1', (await text('.hud')).includes('level 1'));
  await press('Enter');
  check('belum diisi semua ditolak', (await text('#feedback')).includes('semua orang') && (await logic()).attempts.length === 0);
  check('ada 2 orang di level 1', (await knights(true)) === 2);
  check('feedback benar', (await text('#feedback')) === 'Benar');
  await press('Enter'); await knights(true);
  await press('Enter'); await knights(true);
  check('3 benar beruntun naik level', (await logic()).levels.knights.level === 2);
  await press('Enter');
  check('soal berikutnya level 2 dengan 3 orang', (await text('.hud')).includes('level 2') && (await knights(false)) === 3);
  check('salah menjelaskan kontradiksi dan kunci', (await text('#feedback')).includes('seharusnya') && (await text('#feedback')).includes('Jawaban:'), await text('#feedback'));
  check('petunjuk tombol berada di bawah soal', await js(`document.querySelector('#hint').getBoundingClientRect().top > document.querySelector('.puzzle #feedback').getBoundingClientRect().bottom`));
  await shot('G-ksatria-salah');
  await press('Enter'); await knights(false);
  check('2 salah beruntun turun level', (await logic()).levels.knights.level === 1);
  await press('Enter');
  check('hasil sesi 3 dari 5', (await screen()) === 'logic-result' && (await text('.score')) === '3 benar dari 5', await text('.score'));
  await press('Escape');

  await press('2');
  check('huruf pintasan tidak terketik', (await js(`document.querySelector('#answer').value`)) === '');
  await press('a'); await press('Enter');
  check('jawaban tak lengkap ditolak', (await text('#feedback')).includes('inisial'));
  await js(`document.querySelector('#answer').value = ''`);
  await order(true);
  check('urutan benar', (await text('#feedback')) === 'Benar', await text('#feedback'));
  await press('Enter');
  await order(false);
  check('salah menunjukkan petunjuk dilanggar', (await text('#feedback')).includes('melanggar') && (await text('#feedback')).includes('Jawaban:'));
  await shot('G-urutan-salah');
  await press('Escape');
  check('berhenti di tengah tetap tercatat', (await logic()).attempts.filter((a) => a.kind === 'order').length === 2);

  // Semua level, dengan banyak soal acak, diselesaikan dari teksnya.
  let fits = [];
  for (let level = 1; level <= 5; level++) {
    for (const [key, solve, kind] of [['1', knights, 'knights'], ['2', order, 'order']]) {
      for (let round = 0; round < 4; round++) {
        await js(`(() => { const d = JSON.parse(localStorage.getItem('latihan-otak:v1')); d.logic.levels.${kind} = { level: ${level}, right: 0, wrong: 0 }; localStorage.setItem('latihan-otak:v1', JSON.stringify(d)); })()`);
        await reload();
        await press('l');
        await press(key);
        await waitFor(`document.querySelector('#app').dataset.screen === 'play'`, `soal ${kind} level ${level} tampil`);
        if (level === 5 && round === 0) {
          await shot(`G-${kind}-5`);
          fits.push(await js(`document.documentElement.scrollHeight`));
        }
        await solve(true);
        if ((await text('#feedback')) !== 'Benar') throw new Error(`kunci tidak cocok: ${kind} level ${level}: ${await text('.puzzle')}`);
        await press('Escape');
      }
    }
  }
  check('40 soal semua level: teks dan kunci cocok', true);
  check('setiap soal punya tepat satu solusi menurut teksnya', unique.every(Boolean), String(unique.length));
  check('soal level 5 muat tanpa gulir', fits.every((h) => h <= 620), fits.join(' / '));

  await press('l');
  await press('p');
  check('progress logic: 4 grafik tanpa NaN', (await js(`document.querySelectorAll('svg').length`)) === 4 && !(await js(`document.querySelector('#app').innerHTML.includes('NaN')`)));
  await press('Escape');
  await press('m');
  check('M kembali ke math', await js(`!!document.querySelector('[data-action=daily]')`));
  await press('e');
  check('E masih membuka memori', (await js(`document.querySelectorAll('[data-action=memory-start]').length`)) === 5);
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
