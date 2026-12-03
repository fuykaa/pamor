import { writeFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export default async function ({ here, problems, sleep, send, js, press, shot, check, text, screen, stored, answer }) {
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1500);
  check('beranda tampil', (await screen()) === 'home');
  check('font Geist termuat', await js(`document.fonts.ready.then(() => document.fonts.check('16px "Geist Variable"'))`));
  await shot('1-home');

  await press('d');
  check('drill tanpa data menampilkan penjelasan', (await text('.notice:not(.error)'))?.includes('Belum ada kelemahan'));

  await press('r');
  check('R memulai rush', (await screen()) === 'play');
  check('huruf pintasan tidak terketik', (await js(`document.querySelector('#answer').value`)) === '');
  const started = Date.now();
  await press('Enter');
  check('Enter kosong diabaikan', (await stored())?.attempts.length === undefined || (await stored()).attempts.length === 0);
  for (let i = 0; i < 45; i++) await answer(true);
  const wrong = await answer(false);
  check('feedback salah menyebut soalnya', (await text('#feedback')).startsWith(`Salah: ${wrong}`));
  await shot('2-play');
  const mid = await stored();
  check('46 jawaban tersimpan', mid.attempts.length === 46, String(mid.attempts.length));
  check('level naik karena cepat dan benar', Object.values(mid.adapt).some((s) => s.level > 1),
    JSON.stringify(Object.fromEntries(Object.entries(mid.adapt).map(([k, v]) => [k, v.level]))));
  await sleep(59_000 - (Date.now() - started));
  while ((await screen()) === 'play' && Date.now() - started < 65_000) await sleep(50);
  check('rush berakhir setelah 60 detik', (await screen()) === 'result');
  await press('Enter');
  check('Enter sisa ketikan tidak langsung mengulang', (await screen()) === 'result');
  check('skor rush benar', (await text('.score')).startsWith('45'), await text('.score'));
  await shot('3-result');
  await press('Escape');
  check('rekor tampil di beranda', (await text('[data-action=rush]')).includes('Rekor: 45'));

  await press('d');
  check('D memulai drill', (await screen()) === 'play');
  await answer(false);
  check('drill berhenti saat salah', await js(`document.querySelector('#answer').readOnly`));
  await shot('4-drill-salah');
  await press('Enter');
  check('Enter melanjutkan dan membersihkan koreksi',
    !(await js(`document.querySelector('#answer').readOnly`)) && (await text('#feedback')) === '');
  check('penghitung drill', (await text('#clock')) === '2 / 20', await text('#clock'));
  for (let i = 0; i < 19; i++) await answer(true);
  check('drill selesai setelah 20 soal', (await screen()) === 'result');
  check('skor drill', (await text('.score')) === '19 benar dari 20', await text('.score'));
  await press('Escape');

  await press('s');
  check('statistik tampil', (await screen()) === 'stats');
  await shot('5-stats');

  const downloads = mkdtempSync(join(here, 'unduhan-'));
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  await press('e');
  await sleep(1500);
  const files = readdirSync(downloads);
  const exported = files.length ? JSON.parse(readFileSync(join(downloads, files[0]), 'utf8')) : null;
  check('ekspor menghasilkan cadangan utuh', exported?.attempts.length === (await stored()).attempts.length, files.join(','));
  const before = (await stored()).attempts.length;
  const bad = join(here, 'bad.json');
  writeFileSync(bad, '{"version":1}');
  const good = join(here, 'good.json');
  const backup = await stored();
  backup.attempts = backup.attempts.slice(0, 3);
  writeFileSync(good, JSON.stringify(backup));
  const upload = async (file) => {
    const { root } = await send('DOM.getDocument');
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#file' });
    await send('DOM.setFileInputFiles', { nodeId, files: [file] });
    await sleep(500);
  };
  await upload(bad);
  check('impor berkas buruk ditolak', (await text('.notice:not(.error)'))?.includes('tidak diubah'));
  await upload(good);
  check('impor minta konfirmasi dulu', (await stored()).attempts.length === before);
  await js(`document.querySelector('[data-action=confirm-import]').click()`);
  check('impor menimpa setelah konfirmasi', (await stored()).attempts.length === 3);

  await press('Escape');
  await press('4');
  check('tombol 4 mematikan bagi', !(await stored()).ops.includes('div'));
  await send('Page.reload');
  await sleep(1200);
  check('pilihan bertahan setelah muat ulang',
    (await js(`document.querySelector('[data-op=div]').getAttribute('aria-pressed')`)) === 'false');

  await js(`localStorage.setItem('latihan-otak:v1', 'rusak')`);
  await send('Page.reload');
  await sleep(1200);
  check('data rusak diberi peringatan', (await text('#storage-error')).includes('tidak bisa dibaca'));

  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
