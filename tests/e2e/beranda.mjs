// Gambar kecil di kartu mode Memori, Logic, dan Spasial: ada, tidak melebar, beranda tetap muat.
export default async function ({ problems, sleep, send, js, press, shot, check }) {
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');

  const sections = [
    ['e', 'memory', 5],
    ['l', 'logic', 2],
    ['a', 'spatial', 4],
  ];
  const artCount = () => js(`document.querySelectorAll('.mode .art').length`);
  const artFits = () =>
    js(`[...document.querySelectorAll('.mode .art')].every((a) => {
      const r = a.getBoundingClientRect(), card = a.closest('.mode').getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.right <= card.right + 0.5 && r.bottom <= card.bottom + 0.5;
    })`);
  const textClear = () =>
    js(`[...document.querySelectorAll('.mode.with-art')].every((m) => {
      const t = m.querySelector('strong').getBoundingClientRect(), a = m.querySelector('.art').getBoundingClientRect();
      return t.right <= a.left + 0.5;
    })`);

  // Laptop.
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 620, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);
  for (const [key, name, count] of sections) {
    await press(key);
    await sleep(200);
    check(`laptop ${name}: ${count} gambar`, (await artCount()) === count, String(await artCount()));
    check(`laptop ${name}: gambar di dalam kartu`, await artFits());
    check(`laptop ${name}: judul tidak tertimpa gambar`, await textClear());
    check(`laptop ${name}: beranda muat tanpa gulir`, await js(`document.documentElement.scrollHeight <= innerHeight`), String(await js(`document.documentElement.scrollHeight`)));
    await shot(`B-laptop-${name}`);
  }
  // Gambar README: beranda Math dan Spasial di laptop.
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 700, deviceScaleFactor: 1, mobile: false });
  await press('a');
  await sleep(200);
  await shot('README-laptop-spasial');
  await press('m');
  await sleep(200);
  await shot('README-laptop-beranda');
  check('laptop: wajah Kenalan termuat', await js(`(() => { const i = document.querySelector('.name-card img'); return !i || i.naturalWidth > 0; })()`));

  // Ponsel.
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.reload');
  await sleep(1200);
  for (const [, name, count] of sections) {
    await js(`document.querySelector('[data-section=${name}]').click()`);
    await sleep(300);
    check(`ponsel ${name}: ${count} gambar`, (await artCount()) === count);
    check(`ponsel ${name}: tidak melebar`, await js(`document.documentElement.scrollWidth <= innerWidth`));
    check(`ponsel ${name}: gambar di dalam kartu`, await artFits());
    check(`ponsel ${name}: judul tidak tertimpa gambar`, await textClear());
    await shot(`B-ponsel-${name}`);
  }
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
