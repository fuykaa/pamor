export default async function ({ problems, sleep, send, js, press, shot, check, text, screen, stored, answer }) {
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  const size = (h) => send('Emulation.setDeviceMetricsOverride', { width: 1366, height: h, deviceScaleFactor: 1, mobile: false });
  await size(700);
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);

  // Data berformat tahap 1 (tanpa dailies dan custom), tersebar di beberapa hari.
  await js(`(() => {
    const day = 86400000, attempts = [];
    for (let d = 6; d >= 1; d--) for (let i = 0; i < 40; i++) {
      const op = ['add','sub','mul','div'][i % 4];
      const level = d > 3 ? 1 : 2;
      const skill = { add: level === 1 ? 'add:1' : 'add:2:plain', sub: level === 1 ? 'sub:1' : 'sub:2:plain',
        mul: 'mul:fact:3x7', div: 'div:fact:21/3' }[op];
      attempts.push({ t: Date.now() - d * day + i, op, level, skill, ms: 900 + d * 200 + (level === 2 ? 700 : 0) + i * 5, ok: i % (d + 5) !== 0, mode: 'rush' });
    }
    const a = () => ({ level: 2, window: [] });
    localStorage.setItem('latihan-otak:v1', JSON.stringify({ version: 1, ops: ['add','sub','mul','div'],
      adapt: { add: a(), sub: a(), mul: a(), div: a() }, attempts, rushes: [] }));
  })()`);
  await send('Page.reload');
  await sleep(1200);
  check('data lama terbaca tanpa peringatan', (await text('#storage-error')) === '' || (await js(`document.querySelector('#storage-error').hidden`)));
  await shot('N-home');
  check('beranda muat tanpa gulir', await js(`document.documentElement.scrollHeight <= innerHeight`),
    String(await js(`document.documentElement.scrollHeight`)));

  await press('h');
  check('H memulai daily', (await text('#clock')) === '1 / 30', await text('#clock'));
  check('huruf H tidak terketik', (await js(`document.querySelector('#answer').value`)) === '');
  for (let i = 0; i < 5; i++) await answer(true);
  await press('Escape');
  check('daily terhenti bisa dilanjutkan', (await text('[data-action=daily]')).includes('Lanjutkan, 5 dari 30'));
  check('data lama tidak hilang setelah disimpan', (await stored()).attempts.length === 245);
  await press('h');
  check('lanjut di soal ke-6', (await text('#clock')) === '6 / 30' && (await text('#score')) === '5', await text('#clock'));
  await answer(false);
  check('daily berhenti saat salah', await js(`document.querySelector('#answer').readOnly`));
  await press('Enter');
  for (let i = 0; i < 24; i++) await answer(true);
  check('daily selesai', (await screen()) === 'result' && (await text('.score')) === '29 benar dari 30', await text('.score'));
  await shot('N-daily-hasil');
  let s = await stored();
  check('satu catatan daily', s.dailies.length === 1 && s.dailies[0].total === 30 && s.dailies[0].correct === 29);
  const recorded = JSON.stringify(s.dailies);
  await sleep(900);
  await press('Enter');
  await answer(false);
  check('ulangan tidak mengubah hasil daily', JSON.stringify((await stored()).dailies) === recorded && (await text('#clock')) !== null);
  await press('Escape');
  check('beranda menampilkan hasil dan streak', (await text('[data-action=daily]')).includes('29 dari 30') && (await text('[data-action=daily]')).includes('Streak: 1 hari'), await text('[data-action=daily]'));

  await press('c');
  check('C membuka custom', (await screen()) === 'custom');
  for (const k of ['1', '2', '4']) await press(k);
  await js(`(() => {
    const sel = document.querySelector('[name=level-mul]'); sel.value = '5'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('input[value=q10]').click();
    document.activeElement.blur();
  })()`);
  s = await stored();
  check('pengaturan custom tersimpan', s.custom.ops.join() === 'mul' && s.custom.levels.mul === 5 && s.custom.format === 'q10', JSON.stringify(s.custom));
  await shot('N-custom');
  const adaptBefore = JSON.stringify(s.adapt);
  await press('Enter');
  check('custom memakai level pilihan', (await text('#level')) === 'Kali level 5' && (await text('#clock')) === '1 / 10', await text('#level'));
  for (let i = 0; i < 10; i++) await answer(true);
  s = await stored();
  check('custom selesai setelah 10 soal', (await screen()) === 'result');
  check('custom tidak mengubah level dan rekor', JSON.stringify(s.adapt) === adaptBefore && s.rushes.length === 0);
  await press('Escape');
  await press('c');
  await press('j');
  check('J menjadikan level custom sebagai level', (await stored()).adapt.mul.level === 5 && (await stored()).adapt.add.level === JSON.parse(adaptBefore).add.level);
  await js(`document.querySelector('input[value="120s"]').click(); document.activeElement.blur()`);
  await press('Enter');
  check('format 2 menit berwaktu', (await text('#clock')) === '120' && !!(await text('#bar') !== null));
  await answer(false);
  check('mode berwaktu tidak berhenti saat salah', !(await js(`document.querySelector('#answer').readOnly`)));
  await press('Escape');
  await send('Page.reload');
  await sleep(1200);
  await press('c');
  check('custom bertahan setelah muat ulang', await js(`document.querySelector('input[value="120s"]').checked && document.querySelector('[name=level-mul]').value === '5'`));
  await press('Escape');

  // Hanya Tambah dan Kali: Rush dan Weakness drill tidak memunculkan operasi lain. Daily tetap 4 operasi dan menyebutnya.
  await press('2');
  await press('4');
  check('bisa memilih hanya tambah dan kali', (await stored()).ops.join() === 'add,mul', (await stored()).ops.join());
  check('Daily menyebut selalu 4 operasi', (await text('[data-action=daily]')).includes('Selalu 4 operasi'), await text('[data-action=daily]'));
  const symbols = async (n) => {
    const seen = new Set();
    for (let i = 0; i < n; i++) seen.add((await answer(true)).split(' ')[1]);
    return [...seen];
  };
  await press('r');
  let seen = await symbols(15);
  check('Rush hanya tambah dan kali', seen.length > 0 && seen.every((x) => x === '+' || x === '×'), seen.join(' '));
  await press('Escape');
  await press('d');
  check('Weakness drill dimulai dengan tambah dan kali', (await screen()) === 'play', await screen());
  seen = await symbols(10);
  check('Weakness drill hanya tambah dan kali', seen.length > 0 && seen.every((x) => x === '+' || x === '×'), seen.join(' '));
  await press('Escape');
  await press('2');
  await press('4');
  check('operasi dinyalakan lagi', (await stored()).ops.join() === 'add,sub,mul,div');

  await press('p');
  check('progress punya 8 grafik', (await js(`document.querySelectorAll('svg').length`)) === 8);
  check('tidak ada NaN di grafik', !(await js(`document.querySelector('#app').innerHTML.includes('NaN')`)));
  // Bagian Kraepelin di atasnya bisa mendorong grafik ke bawah layar: gulir dulu seperti pengguna.
  await js(`document.querySelectorAll('svg')[0].scrollIntoView({ block: 'center' })`);
  const at = await js(`(() => { const r = document.querySelectorAll('svg')[0].querySelectorAll('.point rect')[2].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
  check('hover menampilkan keterangan', (await js(`getComputedStyle(document.querySelectorAll('svg')[0].querySelectorAll('.tip')[2]).opacity`)) === '1');
  await size(1500);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
  await shot('N-progress');
  await press('Escape');
  check('Esc dari progress ke beranda', (await screen()) === 'home');
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
