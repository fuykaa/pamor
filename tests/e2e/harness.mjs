// Alat uji browser lewat Chrome DevTools Protocol, tanpa dependensi tambahan.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const APP_URL = 'http://localhost:5198/';
export const DEBUG_PORT = 9333;

const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const debugReady = () =>
  fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)
    .then((r) => r.json())
    .catch(() => null);

/** Tunggu sampai port debug tidak dipakai lagi (browser sebelumnya benar-benar tertutup). */
async function waitPortFree(ms) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    if (!(await debugReady())) return true;
  }
  return false;
}

/** Browser tanpa jendela dengan profil baru, jadi localStorage selalu kosong di awal. */
export async function openBrowser(here, shots) {
  const exe = process.env.E2E_BROWSER ?? BROWSERS.find(existsSync);
  if (!exe) throw new Error('Edge atau Chrome tidak ditemukan. Isi E2E_BROWSER dengan path browsernya.');
  if (!(await waitPortFree(10_000))) {
    throw new Error(`Port ${DEBUG_PORT} masih dipakai program lain.`);
  }
  mkdirSync(here, { recursive: true });
  const profile = mkdtempSync(join(here, 'profil-'));
  const browser = spawn(exe, [
    '--headless=new',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profile}`,
    '--window-size=1366,800',
    '--no-first-run',
    // Uji battle memakai dua tab sekaligus: timer tab yang tidak aktif jangan diperlambat.
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    'about:blank',
  ]);

  let targets;
  for (let i = 0; i < 100 && !targets?.some((t) => t.type === 'page'); i++) {
    await sleep(200);
    targets = await debugReady();
  }
  if (!targets?.some((t) => t.type === 'page')) {
    browser.kill();
    throw new Error(`Browser tidak bisa dikendalikan lewat port ${DEBUG_PORT}.`);
  }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve) => (ws.onopen = resolve));

  let id = 0;
  const waiting = new Map();
  const problems = [];
  let passed = 0;
  let failed = 0;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) waiting.get(m.id)?.(m);
    if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description);
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
      problems.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(m.params.entry.text);
  };

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      waiting.set(n, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const js = async (expression) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;

  const CODES = { Enter: 13, Escape: 27 };
  async function press(key) {
    const special = key in CODES;
    const text = key === 'Enter' ? '\r' : special ? undefined : key;
    const base = { key, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0) };
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  }
  async function shot(name) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(shots, `${name}.png`), Buffer.from(data, 'base64'));
  }
  function check(label, ok, extra = '') {
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${label} ${extra}`);
    if (ok) passed++;
    else failed++;
  }
  const text = (sel) =>
    js(`document.querySelector('${sel}')?.textContent.replace(/\\s+/g,' ').trim() ?? null`);
  const screen = () => js(`document.querySelector('#app').dataset.screen`);
  /** Tunggu sampai ekspresi bernilai benar; galat kalau lewat batas waktu. */
  async function waitFor(expression, label, ms = 5000) {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      if (await js(`(() => { try { return !!(${expression}); } catch { return false; } })()`)) return;
      await sleep(25);
    }
    throw new Error(`menunggu terlalu lama: ${label}`);
  }
  /**
   * Muat ulang lalu tunggu app di halaman baru terpasang dan pendengar tombolnya aktif.
   * Penanda di window membedakan halaman baru dari halaman lama yang belum hilang.
   */
  async function reload() {
    await js(`window.__sebelumMuatUlang = true`);
    await send('Page.reload');
    await waitFor(`!window.__sebelumMuatUlang && document.querySelector('#app')?.dataset.screen`, 'app terpasang setelah muat ulang');
    await js(`new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))`);
  }
  const stored = () => js(`JSON.parse(localStorage.getItem('latihan-otak:v1'))`);
  /** Jawab soal math yang tampil, benar atau sengaja salah. */
  async function answer(correct = true) {
    const q = await text('#question');
    const [a, sym, b] = q.split(' ');
    const x = Number(a.replaceAll('.', ''));
    const y = Number(b.replaceAll('.', ''));
    const value = { '+': x + y, '−': x - y, '×': x * y, '÷': x / y }[sym] + (correct ? 0 : 1);
    for (const c of String(value)) await press(c);
    await press('Enter');
    return q;
  }

  return {
    here,
    problems,
    sleep,
    send,
    js,
    press,
    shot,
    check,
    text,
    screen,
    waitFor,
    reload,
    stored,
    answer,
    result: () => ({ passed, failed }),
    /** Tutup lewat perintah browser sendiri, supaya proses anaknya ikut berhenti. */
    async close() {
      await Promise.race([send('Browser.close').catch(() => {}), sleep(3000)]);
      ws.close();
      browser.kill();
      await waitPortFree(10_000);
    },
  };
}
