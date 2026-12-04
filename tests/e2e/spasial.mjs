export default async function ({ reload, waitFor, problems, sleep, send, js, press, shot, check, text, screen, stored }) {
  // Rotasi 2D: bandingkan posisi kotak di layar, tanpa membaca transformnya.
  async function same2d() {
    const [a, b] = await js(`[...document.querySelectorAll('.pair svg')].map((svg) => [...svg.querySelectorAll('rect')].map((r) => { const q = r.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }))`);
    const center = (pts) => { const m = [0, 1].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length); return pts.map((p) => [p[0] - m[0], p[1] - m[1]]); };
    const norm = (pts) => { const c = center(pts); const d = c.map((p) => Math.hypot(...p)); const unit = Math.min(...c.flatMap((p, i) => c.slice(i + 1).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))); return c.map((p) => [p[0] / unit, p[1] / unit]); };
    const [x, y] = [norm(a), norm(b)];
    for (let deg = 0; deg < 360; deg += 15) {
      const t = (deg * Math.PI) / 180;
      const turned = x.map(([px, py]) => [px * Math.cos(t) - py * Math.sin(t), px * Math.sin(t) + py * Math.cos(t)]);
      if (turned.every((p) => y.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.15))) return true;
    }
    return false;
  }

  // Lipat kertas: baca gambar, lipat sendiri setiap kotak.
  async function foldAnswer() {
    const info = await js(`(() => {
      const grid = Number(document.querySelector('.steps .outline').getAttribute('width'));
      const folds = [...document.querySelectorAll('.steps figcaption')].slice(0, -1).map((f) => f.textContent.trim().replace(/^\\d\\. /, ''));
      const holes = (svg) => [...svg.querySelectorAll('circle')].map((c) => [c.cx.baseVal.value - 0.5, c.cy.baseVal.value - 0.5]);
      return { grid, folds, punched: holes([...document.querySelectorAll('.steps svg')].at(-1)), options: [...document.querySelectorAll('.options svg')].map(holes) };
    })()`);
    const { grid, folds, punched, options } = info;
    const truth = [];
    for (let sx = 0; sx < grid; sx++) for (let sy = 0; sy < grid; sy++) {
      let x = sx, y = sy, x0 = 0, x1 = grid, y0 = 0, y1 = grid;
      for (const f of folds) {
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        if (f === 'kiri ke kanan') { if (x < mx) x = x0 + x1 - 1 - x; x0 = mx; }
        else if (f === 'kanan ke kiri') { if (x >= mx) x = x0 + x1 - 1 - x; x1 = mx; }
        else if (f === 'atas ke bawah') { if (y < my) y = y0 + y1 - 1 - y; y0 = my; }
        else if (f === 'bawah ke atas') { if (y >= my) y = y0 + y1 - 1 - y; y1 = my; }
        else throw new Error('lipatan tak dikenal ' + f);
      }
      if (punched.some((h) => h[0] === x && h[1] === y)) truth.push([sx, sy]);
    }
    const key = (hs) => hs.map((h) => h.join()).sort().join(' ');
    const matches = options.map((o, i) => (key(o) === key(truth) ? i : -1)).filter((i) => i >= 0);
    if (matches.length !== 1) throw new Error(`pilihan benar ${matches.length}: ${folds} ${JSON.stringify(punched)}`);
    return matches[0];
  }

  // Hitung kubus: baca tiga tampak dari layar. Tinggi tiap petak = yang lebih rendah dari depan dan kanan.
  async function countAnswer() {
    const { views, options } = await js(`(() => {
      const blocks = (svg) => [...svg.querySelectorAll('rect.block')].map((r) => [r.x.baseVal.value, r.y.baseVal.value]);
      const size = (svg) => { const v = svg.viewBox.baseVal; return [Math.round(v.width - 0.24), Math.round(v.height - 0.24)]; };
      return {
        views: [...document.querySelectorAll('.views svg.view')].map((svg) => ({ blocks: blocks(svg), size: size(svg) })),
        options: [...document.querySelectorAll('.options .choice')].map((b) => Number(b.textContent.trim().split(/\\s+/).at(-1))),
      };
    })()`);
    const [top, front, right] = views;
    const [cols, rows] = top.size;
    const tall = (view, col) => view.blocks.filter(([x]) => x === col).length;
    let total = 0;
    for (const [c, r] of top.blocks) total += Math.min(tall(front, c), tall(right, rows - 1 - r));
    const index = options.indexOf(total);
    if (index < 0 || cols !== front.size[0] || rows !== right.size[0]) throw new Error(`hitung kubus: ${total} tidak ada di ${options}`);
    return index;
  }

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 620, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5198/' });
  await sleep(1200);
  await press('a');
  check('A membuka spasial', (await js(`document.querySelectorAll('[data-action=spatial-start]').length`)) === 4);
  check('beranda 4 tab muat', await js(`document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth`));
  await shot('S-home');
  const spatial = async () => (await stored())?.spatial ?? { attempts: [], levels: {} };
  const setLevel = async (kind, level, key) => {
    await js(`(() => { const raw = localStorage.getItem('latihan-otak:v1'); if (!raw) return; const d = JSON.parse(raw); d.spatial.levels.${kind} = ${level}; localStorage.setItem('latihan-otak:v1', JSON.stringify(d)); })()`);
    await reload();
    await press('a');
    await press(key);
    await waitFor(`document.querySelector('#app').dataset.screen === 'play'`, `soal ${kind} level ${level} tampil`);
  };
  const arrow = async (key, code) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, windowsVirtualKeyCode: code });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: code });
  };
  const answer2d = async (correct) => {
    const same = await same2d();
    if (same === correct) await arrow('ArrowLeft', 37);
    else await arrow('ArrowRight', 39);
  };

  // Sesi lipat kertas penuh, semua benar.
  await press('3');
  for (let i = 0; i < 10; i++) {
    await press(String((await foldAnswer()) + 1));
    if ((await text('#feedback')) !== 'Benar') throw new Error('lipat: jawaban dinilai salah');
    await sleep(850);
  }
  check('10 benar menyelesaikan sesi', (await screen()) === 'spatial-result' && (await text('.score')) === '10 benar dari 10', await text('.score'));
  check('level lipat naik ke 2', (await spatial()).levels.fold === 2 && (await text('#app')).includes('Naik ke level 2'));
  await press('Escape');

  // Rotasi 2D: semua salah menurunkan level.
  await setLevel('rotate2d', 3, '1');
  await answer2d(false);
  check('salah memberi penjelasan', (await text('#feedback')).startsWith('Belum tepat'), await text('#feedback'));
  await sleep(1000);
  check('salah menunggu Enter', (await text('.hud')).includes('1 / 10'));
  await shot('S-2d-salah');
  await arrow('ArrowLeft', 37);
  check('tidak bisa menjawab dua kali', (await spatial()).attempts.filter((a) => a.kind === 'rotate2d').length === 1);
  await press('Enter');
  for (let i = 1; i < 10; i++) { await answer2d(false); await press('Enter'); }
  check('0 benar menurunkan level', (await spatial()).levels.rotate2d === 2);
  await press('Escape');

  // Berhenti di tengah tidak mengubah level.
  await setLevel('rotate2d', 2, '1');
  await answer2d(true);
  check('rotasi 2D benar menurut ukuran layar', (await text('#feedback')) === 'Benar');
  await press('Escape');
  await sleep(900);
  check('berhenti: level tetap, jawaban tercatat', (await screen()) === 'home' && (await spatial()).levels.rotate2d === 2);

  // Banyak soal semua level.
  const fits = [];
  for (let level = 1; level <= 5; level++) {
    await setLevel('rotate2d', level, '1');
    for (let i = 0; i < 8; i++) {
      await answer2d(true);
      if ((await text('#feedback')) !== 'Benar') throw new Error(`2D level ${level}: kunci tidak cocok`);
      if (i === 0 && level === 5) { await shot('S-2d-5'); fits.push(await js(`document.documentElement.scrollHeight`)); }
      await sleep(800);
    }
    await setLevel('fold', level, '3');
    for (let i = 0; i < 8; i++) {
      const right = await foldAnswer();
      if (i === 0 && (level === 5 || level === 3)) { await shot(`S-lipat-${level}`); fits.push(await js(`document.documentElement.scrollHeight`)); }
      await press(String(right + 1));
      if ((await text('#feedback')) !== 'Benar') throw new Error(`lipat level ${level}: kunci tidak cocok`);
      await sleep(800);
    }
    await setLevel('count', level, '4');
    for (let i = 0; i < 6; i++) {
      const right = await countAnswer();
      if (i === 0 && level >= 4) { await shot(`S-kubus-${level}`); fits.push(await js(`document.documentElement.scrollHeight`)); }
      await press(String(right + 1));
      if ((await text('#feedback')) !== 'Benar') throw new Error(`hitung kubus level ${level}: kunci tidak cocok`);
      await sleep(800);
    }
    await setLevel('rotate3d', level, '2');
    await shot(`S-3d-${level}`);
    fits.push(await js(`document.documentElement.scrollHeight`));
    await press('1');
    const verdict = await text('#feedback');
    check(`3D level ${level} bisa dijawab`, verdict === 'Benar' || verdict.includes('cermin'), verdict);
  }
  check('40 soal 2D, 40 lipat kertas, 30 hitung kubus cocok dengan kunci', true);
  check('layar soal muat tanpa gulir', fits.every((h) => h <= 620), fits.join(' / '));
  await press('Enter');
  await shot('S-3d-sesudah');
  await press('Escape');

  // Hitung kubus salah: susunan aslinya muncul, layar tetap muat.
  await setLevel('count', 5, '4');
  await press(String(((await countAnswer()) + 1) % 4 + 1));
  check('hitung kubus salah: penjelasan dan susunan aslinya', (await text('#feedback')).startsWith('Belum tepat') && (await js(`!!document.querySelector('.reveal svg polygon')`)));
  check('hitung kubus salah: jawaban benar ditandai', await js(`!!document.querySelector('.choice.right') && !document.querySelector('.choice.right.chosen')`));
  check('hitung kubus salah: masih muat tanpa gulir', (await js(`document.documentElement.scrollHeight`)) <= 620, String(await js(`document.documentElement.scrollHeight`)));
  await shot('S-kubus-salah');
  await press('Escape');

  await setLevel('fold', 3, '3');
  await press(String(((await foldAnswer()) + 1) % 4 + 1));
  check('lipat salah menandai jawaban benar', (await js(`!!document.querySelector('.choice.right') && !document.querySelector('.choice.right.chosen')`)));
  await shot('S-lipat-salah');
  await press('Escape');

  await press('a');
  await press('p');
  check('progress spasial: 8 grafik tanpa NaN', (await js(`document.querySelectorAll('svg').length`)) === 8 && !(await js(`document.querySelector('#app').innerHTML.includes('NaN')`)));
  await press('Escape');
  await press('m');
  check('M kembali ke math', await js(`!!document.querySelector('[data-action=daily]')`));
  await press('l');
  check('L masih membuka logic', (await js(`document.querySelectorAll('[data-action=logic-start]').length`)) === 2);
  check('tidak ada galat konsol', problems.length === 0, problems.join(' | '));
}
