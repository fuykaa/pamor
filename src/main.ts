import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './style.css';

import {
  DAILY_LENGTH,
  addDailyAnswer,
  dayKey,
  emptyDaily,
  isDailyDone,
  isWeakSlot,
  mixedOp,
  streak,
  upsertDaily,
  type Daily,
} from './core/daily';
import {
  LEVEL_INFO,
  MAX_LEVEL,
  OPS,
  OP_NAME,
  OP_SYMBOL,
  formatNumber,
  generate,
  skillLabel,
  type Op,
  type Question,
} from './core/generator';
import {
  LOGIC_KINDS,
  LOGIC_LEVELS,
  LOGIC_NAME,
  SESSION_LENGTH,
  addLogicAttempt,
  levelSize,
  type LogicKind,
} from './core/logic';
import { MEMORY_KINDS, MEMORY_NAME, addSession, type MemoryKind } from './core/memory';
import {
  SPATIAL_KINDS,
  SPATIAL_LEVELS,
  SPATIAL_NAME,
  SPATIAL_SESSION,
  addSpatialAttempt,
  nextSpatialLevel,
  type SpatialKind,
} from './core/spatial';
import { startSpatialGame, type SpatialGame, type SpatialResult } from './ui/spatial-game';
import { startLogicGame, type LogicGame, type LogicResult } from './ui/logic-game';
import {
  findWeaknesses,
  median,
  freshQuestion,
  nextDrillQuestion,
  summarize,
  type Mode,
} from './core/progress';
import { pick } from './core/rng';
import {
  FORMATS,
  STORAGE_KEY,
  loadData,
  parseData,
  recordAttempt,
  saveData,
  setLevels,
  type AppData,
  type CustomSettings,
  type Format,
} from './core/store';
import { startMemoryGame, type MemoryGame, type MemoryResult } from './ui/memory-game';
import {
  logicProgressBody,
  memoryProgressBody,
  progressBody,
  spatialProgressBody,
} from './ui/progress-view';

const RUSH_MS = 60_000;
const DRILL_LENGTH = 20;
/** Jeda sebelum Enter di layar hasil diterima, supaya sisa ketikan tidak langsung mengulang. */
const RESULT_GUARD_MS = 800;

const FORMAT_INFO: Record<Format, { label: string; durationMs?: number; limit?: number }> = {
  '60s': { label: '60 detik', durationMs: 60_000 },
  '120s': { label: '2 menit', durationMs: 120_000 },
  q10: { label: '10 soal', limit: 10 },
  q20: { label: '20 soal', limit: 20 },
  q50: { label: '50 soal', limit: 50 },
};

const MODE_NAME: Record<Mode, string> = {
  rush: 'Rush',
  drill: 'Drill',
  daily: 'Daily',
  custom: 'Custom',
};

interface Play {
  mode: Mode;
  question: Question;
  shownAt: number;
  /** Format berwaktu punya durationMs, format hitungan punya limit. */
  durationMs?: number;
  limit?: number;
  endsAt: number;
  correct: number;
  wrong: number;
  recent: string[];
  missed: Question[];
  /** Mode tanpa timer berhenti setelah jawaban salah sampai Enter ditekan. */
  paused: boolean;
  /** Pengaturan yang dikunci saat Custom dimulai. */
  custom?: CustomSettings;
  daily?: Daily;
  /** Daily hari ini sudah selesai, jadi hasilnya tidak dicatat lagi. */
  practice?: boolean;
  /** Daily: soal sekarang dari campuran, bukan dari kelemahan. */
  fromMix?: boolean;
}

type Screen =
  | { name: 'home'; notice?: string }
  | { name: 'play'; play: Play }
  | { name: 'result'; play: Play; best: number; previousBest: number; shownAt: number }
  | { name: 'stats'; notice?: string; pending?: AppData }
  | { name: 'custom'; notice?: string }
  | { name: 'progress' }
  | { name: 'game' }
  | { name: 'logic-result'; result: LogicResult; shownAt: number }
  | { name: 'spatial-result'; result: SpatialResult; shownAt: number }
  | { name: 'memory-result'; result: MemoryResult; shownAt: number };

type Section = 'math' | 'memory' | 'logic' | 'spatial';

const app = document.querySelector<HTMLElement>('#app')!;
const loaded = loadData(window.localStorage);
let data = loaded.data;
let storageError = loaded.error;
let screen: Screen = { name: 'home' };
let section: Section = 'math';
/** Latihan memori, logic, atau spasial yang sedang berjalan. */
let game: MemoryGame | LogicGame | SpatialGame | null = null;
let timer: number | undefined;

function commit(next: AppData) {
  data = next;
  storageError = saveData(window.localStorage, data);
}

function show(next: Screen) {
  if (next.name !== 'game') {
    game?.stop();
    game = null;
  }
  screen = next;
  if (next.name !== 'play') window.clearInterval(timer);
  render();
}

const levels = () =>
  Object.fromEntries(OPS.map((op) => [op, data.adapt[op].level])) as Record<Op, number>;

const levelLabel = (q: Question) => `${OP_NAME[q.op]} level ${q.level}`;

const seconds = (ms: number) =>
  ms ? `${(ms / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} dtk` : '-';
const percent = (x: number) => `${Math.round(x * 100)}%`;
const opsKey = (ops: Op[]) => OPS.filter((op) => ops.includes(op)).join(',');

function bestRush(ops: Op[]): number {
  const key = opsKey(ops);
  return data.rushes
    .filter((r) => opsKey(r.ops) === key)
    .reduce((best, r) => Math.max(best, r.correct), 0);
}

/* ---------- permainan ---------- */

const customSettings = (): CustomSettings =>
  data.custom ?? { ops: [...data.ops], levels: levels(), format: '60s' };

/** Banyaknya soal yang sudah dijawab, termasuk bagian Daily sebelum dilanjutkan. */
const answered = (play: Play) => play.daily?.total ?? play.correct + play.wrong;
const score = (play: Play) => play.daily?.correct ?? play.correct;

function nextQuestion(play: Omit<Play, 'question' | 'shownAt'>, previousSkill: string | null): Question {
  // Hanya 3 soal terakhir untuk mode berbasis kelemahan, supaya satu fakta lemah boleh sering muncul.
  const mixed = (ops: Op[], at: Record<Op, number>) =>
    freshQuestion(() => {
      const op = pick(Math.random, ops);
      return generate(op, at[op]);
    }, play.recent);
  const fromWeak = (ops: Op[], share?: number) =>
    freshQuestion(
      () =>
        nextDrillQuestion(
          findWeaknesses(data.attempts, levels()),
          levels(),
          ops,
          previousSkill,
          Math.random,
          share,
        ),
      play.recent.slice(-3),
    );

  if (play.mode === 'rush') return mixed(data.ops, levels());
  if (play.mode === 'custom') return mixed(play.custom!.ops, play.custom!.levels);
  if (play.mode === 'drill') return fromWeak(data.ops);

  const daily = play.daily!;
  play.fromMix = !(isWeakSlot(daily.total) && findWeaknesses(data.attempts, levels()).length > 0);
  if (!play.fromMix) return fromWeak([...OPS], 1);
  const op = mixedOp(daily);
  return freshQuestion(() => generate(op, data.adapt[op].level), play.recent);
}

function start(mode: Mode) {
  if (mode === 'drill') {
    const weak = findWeaknesses(data.attempts, levels()).filter((w) => data.ops.includes(w.op));
    if (weak.length === 0) {
      show({
        name: 'home',
        notice:
          'Belum ada kelemahan tercatat untuk operasi yang dipilih. Main Rush dulu, soal yang salah atau lambat akan masuk ke sini.',
      });
      return;
    }
  }

  const base: Omit<Play, 'question' | 'shownAt'> = {
    mode,
    endsAt: 0,
    correct: 0,
    wrong: 0,
    recent: [],
    missed: [],
    paused: false,
  };
  if (mode === 'rush') base.durationMs = RUSH_MS;
  if (mode === 'drill') base.limit = DRILL_LENGTH;
  if (mode === 'custom') {
    const custom = customSettings();
    if (custom.ops.length === 0) {
      show({ name: 'custom', notice: 'Pilih minimal satu operasi.' });
      return;
    }
    const { durationMs, limit } = FORMAT_INFO[custom.format];
    Object.assign(base, { custom, durationMs, limit });
  }
  if (mode === 'daily') {
    const today = dayKey();
    const saved = data.dailies.find((d) => d.date === today);
    base.limit = DAILY_LENGTH;
    base.practice = !!saved && isDailyDone(saved);
    // Daily yang terhenti dilanjutkan, bukan diulang dari awal.
    base.daily = saved && !base.practice ? saved : emptyDaily(today);
  }

  const question = nextQuestion(base, null);
  const now = performance.now();
  base.endsAt = now + (base.durationMs ?? 0);
  base.recent = [question.text];
  show({ name: 'play', play: { ...base, question, shownAt: now } });
  window.clearInterval(timer);
  if (base.durationMs) timer = window.setInterval(tick, 100);
}

function tick() {
  if (screen.name !== 'play') return;
  const left = screen.play.endsAt - performance.now();
  if (left <= 0) {
    finish(screen.play);
    return;
  }
  setText('#clock', String(Math.ceil(left / 1000)));
  const share = left / screen.play.durationMs!;
  app.querySelector<HTMLElement>('#bar')?.style.setProperty('transform', `scaleX(${share})`);
}

function finish(play: Play) {
  const previousBest = bestRush(data.ops);
  if (play.mode === 'rush') {
    commit({
      ...data,
      rushes: [
        ...data.rushes,
        { t: Date.now(), ops: [...data.ops], correct: play.correct, wrong: play.wrong },
      ].slice(-500),
    });
  }
  show({
    name: 'result',
    play,
    previousBest,
    best: bestRush(data.ops),
    shownAt: performance.now(),
  });
}

function submit(play: Play, raw: string) {
  if (raw === '') return;
  const now = performance.now();
  if (play.durationMs && now >= play.endsAt) {
    finish(play);
    return;
  }
  const { question } = play;
  const ok = Number(raw) === question.answer;
  const before = data.adapt[question.op].level;
  let next = recordAttempt(data, question, ok, now - play.shownAt, play.mode);
  if (play.daily) {
    const { ms } = next.attempts[next.attempts.length - 1];
    play.daily = addDailyAnswer(play.daily, question.op, ok, ms, play.fromMix!);
    if (!play.practice) next = { ...next, dailies: upsertDaily(next.dailies, play.daily) };
  }
  commit(next);
  const after = data.adapt[question.op].level;

  if (ok) play.correct++;
  else {
    play.wrong++;
    play.missed.push(question);
  }

  const parts = [ok ? 'Benar' : `Salah: ${question.text} = ${formatNumber(question.answer)}`];
  if (after !== before) {
    parts.push(`${OP_NAME[question.op]} ${after > before ? 'naik' : 'turun'} ke level ${after}`);
  }
  setFeedback(parts.join('. '), ok);
  setText('#score', String(score(play)));
  showStorageError();

  if (!play.durationMs && !ok) {
    play.paused = true;
    const input = app.querySelector<HTMLInputElement>('#answer')!;
    input.readOnly = true;
    setText('#hint', 'Enter untuk lanjut, Esc untuk berhenti');
    return;
  }
  advance(play);
}

function advance(play: Play) {
  if (play.limit && answered(play) >= play.limit) {
    finish(play);
    return;
  }
  play.question = nextQuestion(play, play.question.skill);
  play.recent = [...play.recent, play.question.text].slice(-6);
  play.shownAt = performance.now();
  // Setelah jeda, koreksi lama dibersihkan agar tidak tertukar dengan soal baru.
  if (play.paused) setFeedback('', true);
  play.paused = false;
  const input = app.querySelector<HTMLInputElement>('#answer')!;
  input.value = '';
  input.readOnly = false;
  input.focus();
  setText('#question', play.question.text);
  setText('#level', levelLabel(play.question));
  setText('#hint', 'Enter untuk jawab, Esc untuk berhenti');
  if (play.limit) setText('#clock', `${answered(play) + 1} / ${play.limit}`);
}

/* ---------- tampilan ---------- */

function setText(selector: string, text: string) {
  const el = app.querySelector(selector);
  if (el) el.textContent = text;
}

function setFeedback(text: string, ok: boolean) {
  const el = app.querySelector<HTMLElement>('#feedback');
  if (!el) return;
  el.textContent = text;
  el.dataset.ok = String(ok);
}

function showStorageError() {
  const el = app.querySelector<HTMLElement>('#storage-error');
  if (!el) return;
  el.textContent = storageError ?? '';
  el.hidden = !storageError;
}

const key = (k: string) => `<kbd>${k}</kbd>`;

function sectionTabs(): string {
  const tab = (id: Section, k: string, label: string) =>
    `<button data-action="section" data-section="${id}" aria-pressed="${section === id}">${key(k)} ${label}</button>`;
  return `
    <header class="top">
      <h1>Latihan Otak</h1>
      <nav class="tabs" aria-label="Bagian">${tab('math', 'M', 'Math')}${tab('memory', 'E', 'Memori')}${tab('logic', 'L', 'Logic')}${tab('spatial', 'A', 'Spasial')}</nav>
    </header>`;
}

function memoryHomeView(notice?: string): string {
  const best = (kind: MemoryKind) =>
    data.memory.sessions
      .filter((s) => s.kind === kind)
      .reduce((top, s) => Math.max(top, kind === 'nback' ? s.level : s.score), 0);
  const about: Record<MemoryKind, string> = {
    'span-f': `Ingat deret angka${best('span-f') ? `. Terbaik: ${best('span-f')}` : ''}`,
    'span-b': `Ingat lalu balik urutannya${best('span-b') ? `. Terbaik: ${best('span-b')}` : ''}`,
    nback: `Berikutnya ${data.memory.nback}-back, sekitar 1 menit`,
    words: `Berikutnya ${data.memory.words} kata${best('words') ? `. Terbanyak teringat: ${best('words')}` : ''}`,
    names: `Hafalkan wajah dan nama. Berikutnya ${data.memory.names} orang`,
  };
  const buttons = MEMORY_KINDS.map(
    (kind, i) => `
      <button class="mode" data-action="memory-start" data-kind="${kind}">
        ${key(String(i + 1))}<strong>${MEMORY_NAME[kind]}</strong>
        <span>${about[kind]}</span>
      </button>`,
  ).join('');
  return `
    ${sectionTabs()}
    <nav class="modes" aria-label="Latihan memori">
      ${buttons}
      <button class="mode" data-action="progress">
        ${key('P')}<strong>Progress</strong>
        <span>Grafik dari hari ke hari</span>
      </button>
      <button class="mode" data-action="stats">
        ${key('S')}<strong>Cadangan data</strong>
        <span>Ekspor dan impor, di halaman Statistik</span>
      </button>
    </nav>
    ${notice ? `<p class="notice" role="status">${notice}</p>` : ''}`;
}

function memoryResultView(result: MemoryResult): string {
  const { kind } = result.session;
  const next =
    kind === 'nback'
      ? `Sesi berikutnya ${data.memory.nback}-back.`
      : kind === 'words'
        ? `Sesi berikutnya ${data.memory.words} kata.`
        : kind === 'names'
          ? `Sesi berikutnya ${data.memory.names} orang.`
          : '';
  return `
    <header>
      <h1>${MEMORY_NAME[kind]} selesai</h1>
      <p class="score">${result.headline}<span class="muted"> ${result.unit}</span></p>
      <p class="muted">${next}</p>
    </header>
    <section>${result.detail}</section>
    <div class="actions">
      <button class="primary" data-action="memory-again">${key('Enter')} Main lagi</button>
      <button data-action="home">${key('Esc')} Beranda</button>
    </div>`;
}

function startMemory(kind: MemoryKind) {
  game?.stop();
  screen = { name: 'game' };
  window.clearInterval(timer);
  app.dataset.screen = 'play';
  app.dataset.game = 'memory';
  game = startMemoryGame(
    app,
    kind,
    data.memory,
    (result) => {
      commit({ ...data, memory: addSession(data.memory, result.session, result.faces) });
      show({ name: 'memory-result', result, shownAt: performance.now() });
    },
    () => show({ name: 'home' }),
  );
}

function logicHomeView(notice?: string): string {
  const buttons = LOGIC_KINDS.map((kind, i) => {
    const { level } = data.logic.levels[kind];
    return `
      <button class="mode" data-action="logic-start" data-kind="${kind}">
        ${key(String(i + 1))}<strong>${LOGIC_NAME[kind]}</strong>
        <span>Level ${level} dari ${LOGIC_LEVELS}, ${levelSize(kind, level)} orang, ${SESSION_LENGTH} soal</span>
      </button>`;
  }).join('');
  return `
    ${sectionTabs()}
    <nav class="modes" aria-label="Latihan logic">
      ${buttons}
      <button class="mode" data-action="progress">
        ${key('P')}<strong>Progress</strong>
        <span>Grafik dari hari ke hari</span>
      </button>
      <button class="mode" data-action="stats">
        ${key('S')}<strong>Cadangan data</strong>
        <span>Ekspor dan impor, di halaman Statistik</span>
      </button>
    </nav>
    ${notice ? `<p class="notice" role="status">${notice}</p>` : ''}`;
}

function logicResultView(result: LogicResult): string {
  const { kind, correct, attempts } = result;
  const total = attempts.reduce((sum, a) => sum + a.ms, 0);
  return `
    <header>
      <h1>${LOGIC_NAME[kind]} selesai</h1>
      <p class="score">${correct}<span class="muted"> benar dari ${attempts.length}</span></p>
      <p class="muted">Waktu total ${seconds(total)}. Level sekarang ${data.logic.levels[kind].level}.</p>
    </header>
    <div class="actions">
      <button class="primary" data-action="logic-again">${key('Enter')} Main lagi</button>
      <button data-action="home">${key('Esc')} Beranda</button>
    </div>`;
}

function startLogic(kind: LogicKind) {
  game?.stop();
  screen = { name: 'game' };
  window.clearInterval(timer);
  app.dataset.screen = 'play';
  app.dataset.game = 'logic';
  game = startLogicGame(
    app,
    kind,
    () => data.logic.levels[kind].level,
    (attempt) => commit({ ...data, logic: addLogicAttempt(data.logic, attempt) }),
    (result) => show({ name: 'logic-result', result, shownAt: performance.now() }),
    () => show({ name: 'home' }),
  );
}

function spatialHomeView(notice?: string): string {
  const buttons = SPATIAL_KINDS.map(
    (kind, i) => `
      <button class="mode" data-action="spatial-start" data-kind="${kind}">
        ${key(String(i + 1))}<strong>${SPATIAL_NAME[kind]}</strong>
        <span>Level ${data.spatial.levels[kind]} dari ${SPATIAL_LEVELS}, ${SPATIAL_SESSION} soal</span>
      </button>`,
  ).join('');
  return `
    ${sectionTabs()}
    <nav class="modes" aria-label="Latihan spasial">
      ${buttons}
      <button class="mode" data-action="progress">
        ${key('P')}<strong>Progress</strong>
        <span>Grafik dari hari ke hari</span>
      </button>
      <button class="mode" data-action="stats">
        ${key('S')}<strong>Cadangan data</strong>
        <span>Ekspor dan impor, di halaman Statistik</span>
      </button>
    </nav>
    ${notice ? `<p class="notice" role="status">${notice}</p>` : ''}`;
}

function spatialResultView(result: SpatialResult): string {
  const { kind, level, attempts } = result;
  const correct = attempts.filter((a) => a.ok);
  const typical = correct.length ? seconds(median(correct.map((a) => a.ms))) : '-';
  const now = data.spatial.levels[kind];
  const change = now > level ? `Naik ke level ${now}.` : now < level ? `Turun ke level ${now}.` : `Tetap di level ${now}.`;
  return `
    <header>
      <h1>${SPATIAL_NAME[kind]} selesai</h1>
      <p class="score">${correct.length}<span class="muted"> benar dari ${attempts.length}</span></p>
      <p class="muted">Waktu tengah jawaban benar ${typical}. ${change}</p>
    </header>
    <div class="actions">
      <button class="primary" data-action="spatial-again">${key('Enter')} Main lagi</button>
      <button data-action="home">${key('Esc')} Beranda</button>
    </div>`;
}

function startSpatial(kind: SpatialKind) {
  game?.stop();
  screen = { name: 'game' };
  window.clearInterval(timer);
  app.dataset.screen = 'play';
  app.dataset.game = 'spatial';
  game = startSpatialGame(
    app,
    kind,
    data.spatial.levels[kind],
    (attempt) => commit({ ...data, spatial: addSpatialAttempt(data.spatial, attempt) }),
    (result) => {
      // Level dinilai hanya untuk sesi yang selesai.
      const correct = result.attempts.filter((a) => a.ok).length;
      const levels = { ...data.spatial.levels, [kind]: nextSpatialLevel(result.level, correct) };
      commit({ ...data, spatial: { ...data.spatial, levels } });
      show({ name: 'spatial-result', result, shownAt: performance.now() });
    },
    () => show({ name: 'home' }),
  );
}

function homeView(notice?: string): string {
  if (section === 'spatial') return spatialHomeView(notice);
  if (section === 'memory') return memoryHomeView(notice);
  if (section === 'logic') return logicHomeView(notice);
  const toggles = OPS.map(
    (op, i) => `
      <button class="op" data-action="toggle" data-op="${op}" aria-pressed="${data.ops.includes(op)}">
        ${key(String(i + 1))}
        <span class="symbol" aria-hidden="true">${OP_SYMBOL[op]}</span>
        <span>${OP_NAME[op]}</span>
        <span class="level">Level ${data.adapt[op].level} dari ${MAX_LEVEL}</span>
        <span class="about">${LEVEL_INFO[op][data.adapt[op].level - 1].about}</span>
        <span class="about">cth. ${LEVEL_INFO[op][data.adapt[op].level - 1].example}</span>
      </button>`,
  ).join('');
  const best = bestRush(data.ops);
  const today = data.dailies.find((d) => d.date === dayKey());
  const days = streak(data.dailies, dayKey());
  const dailyText = !today
    ? `${DAILY_LENGTH} soal campuran 4 operasi`
    : isDailyDone(today)
      ? `Hari ini selesai: ${today.correct} dari ${today.total}`
      : `Lanjutkan, ${today.total} dari ${DAILY_LENGTH} terjawab`;
  return `
    ${sectionTabs()}
    <section aria-labelledby="ops-title">
      <h2 id="ops-title">Operasi</h2>
      <div class="ops">${toggles}</div>
      <p class="rule muted">Level dinilai tiap 10 jawaban: naik kalau minimal 9 benar dan cukup cepat, turun kalau kurang dari 7 benar.</p>
    </section>
    <nav class="modes" aria-label="Mode latihan">
      <button class="mode primary" data-action="daily">
        ${key('H')}<strong>Daily</strong>
        <span>${dailyText}${days ? `. Streak: ${days} hari` : ''}</span>
      </button>
      <button class="mode" data-action="rush">
        ${key('R')}<strong>Rush</strong>
        <span>60 detik, sebanyak mungkin${best ? `. Rekor: ${best}` : ''}</span>
      </button>
      <button class="mode" data-action="drill">
        ${key('D')}<strong>Weakness drill</strong>
        <span>${DRILL_LENGTH} soal, tanpa timer, dari yang sering salah atau lambat</span>
      </button>
      <button class="mode" data-action="custom">
        ${key('C')}<strong>Custom</strong>
        <span>Pilih sendiri operasi, level, dan lama latihan</span>
      </button>
      <button class="mode" data-action="progress">
        ${key('P')}<strong>Progress</strong>
        <span>Grafik dari hari ke hari dan streak</span>
      </button>
      <button class="mode" data-action="stats">
        ${key('S')}<strong>Statistik</strong>
        <span>Akurasi, waktu, dan cadangan data</span>
      </button>
    </nav>
    ${notice ? `<p class="notice" role="status">${notice}</p>` : ''}`;
}

function playView(play: Play): string {
  const timed = !!play.durationMs;
  const clock = timed ? String(play.durationMs! / 1000) : `${answered(play) + 1} / ${play.limit}`;
  return `
    <div class="hud">
      <span><span id="clock">${clock}</span>${timed ? ' dtk' : ''}</span>
      <span id="level">${levelLabel(play.question)}</span>
      <span>benar <span id="score">${score(play)}</span></span>
    </div>
    ${timed ? '<div class="track"><div id="bar"></div></div>' : ''}
    <div class="stage">
      <label for="answer" id="question">${play.question.text}</label>
      <input id="answer" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="12" />
      <p id="feedback" role="status" aria-live="polite"></p>
    </div>
    <p id="hint" class="muted">Enter untuk jawab, Esc untuk berhenti</p>`;
}

function resultView(s: Extract<Screen, { name: 'result' }>): string {
  const { play } = s;
  const total = answered(play);
  const record =
    play.mode === 'rush'
      ? s.best > s.previousBest
        ? `Rekor baru. Sebelumnya ${s.previousBest}.`
        : `Rekor: ${s.best}.`
      : play.daily
        ? play.practice
          ? 'Latihan ulang. Hasil Daily hari ini tidak berubah.'
          : `Waktu total ${seconds(play.daily.ms)}. Streak: ${streak(data.dailies, dayKey())} hari.`
        : play.mode === 'custom'
          ? 'Custom tidak mengubah level dan rekor.'
          : '';
  const missed = play.missed.length
    ? `<h2>Yang terlewat</h2>
       <ul class="missed">${play.missed
         .map((q) => `<li>${q.text} = <strong>${formatNumber(q.answer)}</strong></li>`)
         .join('')}</ul>`
    : total
      ? '<p class="muted">Tidak ada yang salah.</p>'
      : '<p class="muted">Belum ada soal yang dijawab.</p>';
  return `
    <header>
      <h1>${MODE_NAME[play.mode]} selesai</h1>
      <p class="score">${score(play)}<span class="muted"> benar dari ${total}</span></p>
      <p class="muted">${record}</p>
    </header>
    <section>${missed}</section>
    <div class="actions">
      <button class="primary" data-action="again">${key('Enter')} Main lagi</button>
      <button data-action="home">${key('Esc')} Beranda</button>
    </div>`;
}

function statsView(s: Extract<Screen, { name: 'stats' }>): string {
  const rows = OPS.map((op) => {
    const sum = summarize(data.attempts, op);
    return `<tr>
      <th scope="row">${OP_NAME[op]}</th>
      <td>${data.adapt[op].level}</td>
      <td>${sum.count}</td>
      <td>${sum.count ? percent(sum.accuracy) : '-'}</td>
      <td>${seconds(sum.medianMs)}</td>
    </tr>`;
  }).join('');

  const levelRows = Array.from({ length: MAX_LEVEL }, (_, i) => {
    const cells = OPS.map((op) => {
      const info = LEVEL_INFO[op][i];
      const current = data.adapt[op].level === i + 1;
      return `<td${current ? ' class="current"' : ''}>${info.example}<span class="about">${info.about}${current ? ' (kamu di sini)' : ''}</span></td>`;
    }).join('');
    return `<tr><th scope="row">${i + 1}</th>${cells}</tr>`;
  }).join('');

  const weak = findWeaknesses(data.attempts, levels()).slice(0, 8);
  const weakView = weak.length
    ? `<table>
        <thead><tr><th scope="col">Jenis soal</th><th scope="col">Salah</th><th scope="col">Waktu tengah</th></tr></thead>
        <tbody>${weak
          .map(
            (w) => `<tr><th scope="row">${skillLabel(w.skill)}</th>
              <td>${w.errors} / ${w.count}</td><td>${seconds(w.medianMs)}</td></tr>`,
          )
          .join('')}</tbody>
      </table>`
    : '<p class="muted">Belum ada. Main Rush untuk mengumpulkan data.</p>';

  const rushes = data.rushes.slice(-8).reverse();
  const rushView = rushes.length
    ? `<table>
        <thead><tr><th scope="col">Waktu</th><th scope="col">Operasi</th><th scope="col">Benar</th><th scope="col">Salah</th></tr></thead>
        <tbody>${rushes
          .map(
            (r) => `<tr>
              <th scope="row">${new Date(r.t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</th>
              <td>${r.ops.map((op) => OP_SYMBOL[op]).join(' ')}</td>
              <td>${r.correct}</td><td>${r.wrong}</td></tr>`,
          )
          .join('')}</tbody>
      </table>`
    : '<p class="muted">Belum ada Rush yang selesai.</p>';

  const confirmImport = s.pending
    ? `<div class="notice" role="alertdialog" aria-label="Konfirmasi impor">
        <p>Impor akan menimpa data tersimpan (${data.attempts.length} jawaban math, ${data.memory.sessions.length} sesi memori, ${data.logic.attempts.length} soal logic, ${data.spatial.attempts.length} soal spasial) dengan isi berkas (${s.pending.attempts.length}, ${s.pending.memory.sessions.length}, ${s.pending.logic.attempts.length}, ${s.pending.spatial.attempts.length}).</p>
        <div class="actions">
          <button class="primary" data-action="confirm-import">Timpa data</button>
          <button data-action="cancel-import">Batal</button>
        </div>
      </div>`
    : '';

  return `
    <header><h1>Statistik</h1></header>
    <section>
      <h2>Per operasi (100 jawaban terakhir)</h2>
      <table>
        <thead><tr><th scope="col">Operasi</th><th scope="col">Level</th><th scope="col">Jawaban</th><th scope="col">Akurasi</th><th scope="col">Waktu tengah</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>
    <section><h2>Paling lemah</h2>${weakView}</section>
    <section>
      <h2>Arti level</h2>
      <table>
        <thead><tr><th scope="col">Level</th>${OPS.map((op) => `<th scope="col">${OP_NAME[op]}</th>`).join('')}</tr></thead>
        <tbody>${levelRows}</tbody>
      </table>
    </section>
    <section><h2>Rush terakhir</h2>${rushView}</section>
    ${s.notice ? `<p class="notice" role="status">${s.notice}</p>` : ''}
    ${confirmImport}
    <div class="actions">
      <button data-action="export">${key('E')} Ekspor cadangan</button>
      <button data-action="import">${key('I')} Impor cadangan</button>
      <button data-action="home">${key('Esc')} Beranda</button>
    </div>
    <input type="file" id="file" accept="application/json,.json" hidden />`;
}

function customView(notice?: string): string {
  const custom = customSettings();
  const rows = OPS.map((op, i) => {
    const options = LEVEL_INFO[op]
      .map(
        (info, n) =>
          `<option value="${n + 1}" ${custom.levels[op] === n + 1 ? 'selected' : ''}>Level ${n + 1} (${info.example})</option>`,
      )
      .join('');
    return `<div class="row">
      <label>${key(String(i + 1))}
        <input type="checkbox" name="op" value="${op}" ${custom.ops.includes(op) ? 'checked' : ''} />
        ${OP_NAME[op]}
      </label>
      <select name="level-${op}" aria-label="Level ${OP_NAME[op]}">${options}</select>
      <span class="muted">level kamu: ${data.adapt[op].level}</span>
    </div>`;
  }).join('');
  const formats = FORMATS.map(
    (f) => `<label><input type="radio" name="format" value="${f}" ${custom.format === f ? 'checked' : ''} />
      ${FORMAT_INFO[f].label}</label>`,
  ).join('');
  return `
    <header>
      <h1>Custom</h1>
      <p class="muted">Masuk statistik. Tidak mengubah level dan rekor Rush. Soal di atas levelmu tidak masuk daftar kelemahan.</p>
    </header>
    <form id="custom-form">
      <fieldset><legend>Operasi dan level</legend>${rows}</fieldset>
      <fieldset><legend>Lama latihan</legend><div class="choices">${formats}</div></fieldset>
    </form>
    ${notice ? `<p class="notice" role="status">${notice}</p>` : ''}
    <div class="actions">
      <button class="primary" data-action="start-custom">${key('Enter')} Mulai</button>
      <button data-action="adopt">${key('J')} Jadikan level saya</button>
      <button data-action="home">${key('Esc')} Beranda</button>
    </div>`;
}

function progressView(): string {
  const title = { math: 'math', memory: 'memori', logic: 'logic', spatial: 'spasial' }[section];
  const body =
    section === 'spatial'
      ? spatialProgressBody(data.spatial.attempts)
      : section === 'memory'
      ? memoryProgressBody(data.memory.sessions)
      : section === 'logic'
        ? logicProgressBody(data.logic.attempts)
        : progressBody(data.attempts, data.dailies);
  return `
    <header><h1>Progress ${title}</h1></header>
    ${body}
    <div class="actions">
      <button data-action="home">${key('Esc')} Beranda</button>
    </div>`;
}

/** Simpan isi formulir Custom tanpa render ulang, supaya fokus keyboard tidak lompat. */
function saveCustom() {
  const form = app.querySelector<HTMLFormElement>('#custom-form');
  if (!form) return;
  const fields = new FormData(form);
  commit({
    ...data,
    custom: {
      ops: OPS.filter((op) => fields.getAll('op').includes(op)),
      levels: Object.fromEntries(
        OPS.map((op) => [op, Number(fields.get(`level-${op}`))]),
      ) as Record<Op, number>,
      format: fields.get('format') as Format,
    },
  });
  showStorageError();
}

function adoptLevels() {
  const { ops, levels: chosen } = customSettings();
  if (ops.length === 0) {
    show({ name: 'custom', notice: 'Pilih minimal satu operasi.' });
    return;
  }
  commit(setLevels(data, ops, chosen));
  const summary = ops.map((op) => `${OP_NAME[op]} ${chosen[op]}`).join(', ');
  show({ name: 'custom', notice: `Level kamu sekarang: ${summary}.` });
}

function render() {
  const view =
    screen.name === 'home'
      ? homeView(screen.notice)
      : screen.name === 'play'
        ? playView(screen.play)
        : screen.name === 'result'
          ? resultView(screen)
          : screen.name === 'custom'
            ? customView(screen.notice)
            : screen.name === 'progress'
              ? progressView()
              : screen.name === 'memory-result'
                ? memoryResultView(screen.result)
                : screen.name === 'logic-result'
                  ? logicResultView(screen.result)
                  : screen.name === 'spatial-result'
                    ? spatialResultView(screen.result)
                  : statsView(screen as Extract<Screen, { name: 'stats' }>);
  delete app.dataset.game;
  app.dataset.screen = screen.name;
  app.innerHTML = `<p id="storage-error" class="notice error" role="alert" hidden></p>${view}`;
  showStorageError();
  if (screen.name === 'play') app.querySelector<HTMLInputElement>('#answer')!.focus();
}

/* ---------- cadangan ---------- */

function exportData() {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `latihan-otak-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  show({ name: 'stats', notice: `Cadangan diunduh: ${link.download}` });
}

async function readImport(file: File) {
  try {
    show({ name: 'stats', pending: parseData(await file.text()) });
  } catch {
    show({
      name: 'stats',
      notice: 'Berkas itu bukan cadangan Latihan Otak yang utuh. Data sekarang tidak diubah.',
    });
  }
}

/* ---------- masukan ---------- */

function toggleOp(op: Op) {
  const ops = data.ops.includes(op)
    ? data.ops.filter((o) => o !== op)
    : OPS.filter((o) => o === op || data.ops.includes(o));
  if (ops.length === 0) {
    show({ name: 'home', notice: 'Minimal satu operasi harus aktif.' });
    return;
  }
  commit({ ...data, ops });
  show({ name: 'home' });
  app.querySelector<HTMLElement>(`[data-op="${op}"]`)?.focus();
}

function act(action: string, el?: HTMLElement) {
  switch (action) {
    case 'toggle':
      toggleOp(el!.dataset.op as Op);
      break;
    case 'rush':
    case 'drill':
    case 'daily':
      start(action);
      break;
    case 'start-custom':
      start('custom');
      break;
    case 'custom':
    case 'progress':
      show({ name: action });
      break;
    case 'section':
      section = el!.dataset.section as Section;
      show({ name: 'home' });
      break;
    case 'memory-start':
      startMemory(el!.dataset.kind as MemoryKind);
      break;
    case 'memory-again':
      if (screen.name === 'memory-result') startMemory(screen.result.session.kind);
      break;
    case 'logic-start':
      startLogic(el!.dataset.kind as LogicKind);
      break;
    case 'logic-again':
      if (screen.name === 'logic-result') startLogic(screen.result.kind);
      break;
    case 'spatial-start':
      startSpatial(el!.dataset.kind as SpatialKind);
      break;
    case 'spatial-again':
      if (screen.name === 'spatial-result') startSpatial(screen.result.kind);
      break;
    case 'adopt':
      adoptLevels();
      break;
    case 'stats':
      show({ name: 'stats' });
      break;
    case 'home':
      show({ name: 'home' });
      break;
    case 'again':
      if (screen.name === 'result') start(screen.play.mode);
      break;
    case 'export':
      exportData();
      break;
    case 'import':
      app.querySelector<HTMLInputElement>('#file')?.click();
      break;
    case 'confirm-import':
      if (screen.name === 'stats' && screen.pending) {
        commit(screen.pending);
        show({ name: 'stats', notice: 'Data diimpor.' });
      }
      break;
    case 'cancel-import':
      show({ name: 'stats' });
      break;
  }
}

app.addEventListener('click', (event) => {
  const el = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el) return;
  act(el.dataset.action!, el);
});

app.addEventListener('change', (event) => {
  const input = event.target as HTMLInputElement;
  if (input.id === 'file' && input.files?.[0]) void readImport(input.files[0]);
  if (input.closest('#custom-form')) saveCustom();
});

app.addEventListener('input', (event) => {
  const input = event.target as HTMLInputElement;
  // Kolom recall kata menerima huruf, jadi hanya kolom angka yang disaring.
  if (input.id === 'answer' && input.inputMode === 'numeric') input.value = input.value.replace(/\D/g, '');
});

window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const pressed = event.key.toLowerCase();
  const onButton = event.target instanceof HTMLButtonElement;

  if (screen.name === 'play') {
    const { play } = screen;
    const input = app.querySelector<HTMLInputElement>('#answer')!;
    if (pressed === 'escape') {
      show({ name: 'home' });
    } else if (pressed === 'enter') {
      event.preventDefault();
      if (event.repeat) return;
      if (play.paused) advance(play);
      else submit(play, input.value);
    } else if (document.activeElement !== input && pressed !== 'tab') {
      input.focus();
    }
    return;
  }

  if (screen.name === 'game') {
    game!.key(event);
    return;
  }

  if (event.repeat) return;
  // Enter dan spasi pada tombol yang terfokus sudah ditangani browser sebagai klik.
  if (onButton && (pressed === 'enter' || pressed === ' ')) return;

  const tab = ({ m: 'math', e: 'memory', l: 'logic', a: 'spatial' } as Record<string, Section>)[pressed];
  if (screen.name === 'home' && tab) {
    section = tab;
    show({ name: 'home' });
  } else if (screen.name === 'home' && section === 'spatial') {
    const index = SPATIAL_KINDS.findIndex((_, i) => String(i + 1) === pressed);
    if (index >= 0) {
      event.preventDefault();
      startSpatial(SPATIAL_KINDS[index]);
    } else if (pressed === 'p') act('progress');
    else if (pressed === 's') act('stats');
  } else if (screen.name === 'home' && section === 'logic') {
    const index = LOGIC_KINDS.findIndex((_, i) => String(i + 1) === pressed);
    if (index >= 0) {
      // Supaya angka pintasan tidak ikut terketik.
      event.preventDefault();
      startLogic(LOGIC_KINDS[index]);
    } else if (pressed === 'p') act('progress');
    else if (pressed === 's') act('stats');
  } else if (screen.name === 'home' && section === 'memory') {
    const index = MEMORY_KINDS.findIndex((_, i) => String(i + 1) === pressed);
    if (index >= 0) {
      // Supaya angka pintasan tidak ikut terketik.
      event.preventDefault();
      startMemory(MEMORY_KINDS[index]);
    } else if (pressed === 'p') act('progress');
    else if (pressed === 's') act('stats');
  } else if (screen.name === 'home') {
    const mode = ({ h: 'daily', r: 'rush', d: 'drill' } as const)[pressed as 'h' | 'r' | 'd'];
    const index = ['1', '2', '3', '4'].indexOf(pressed);
    if (index >= 0) toggleOp(OPS[index]);
    else if (mode) {
      // Supaya huruf pintasan tidak ikut terketik ke kolom jawaban.
      event.preventDefault();
      start(mode);
    } else if (pressed === 'c') act('custom');
    else if (pressed === 'p') act('progress');
    else if (pressed === 's') act('stats');
  } else if (screen.name === 'result') {
    if (pressed === 'escape') act('home');
    else if (pressed === 'enter' && performance.now() - screen.shownAt > RESULT_GUARD_MS) {
      act('again');
    }
  } else if (screen.name === 'spatial-result') {
    if (pressed === 'escape') act('home');
    else if (pressed === 'enter' && performance.now() - screen.shownAt > RESULT_GUARD_MS) {
      act('spatial-again');
    }
  } else if (screen.name === 'logic-result') {
    if (pressed === 'escape') act('home');
    else if (pressed === 'enter' && performance.now() - screen.shownAt > RESULT_GUARD_MS) {
      act('logic-again');
    }
  } else if (screen.name === 'memory-result') {
    if (pressed === 'escape') act('home');
    else if (pressed === 'enter' && performance.now() - screen.shownAt > RESULT_GUARD_MS) {
      act('memory-again');
    }
  } else if (screen.name === 'custom') {
    if (pressed === 'escape') act('home');
    else if (pressed === 'enter') {
      event.preventDefault();
      start('custom');
    } else if (!(event.target instanceof HTMLSelectElement)) {
      const index = ['1', '2', '3', '4'].indexOf(pressed);
      if (index >= 0) {
        app.querySelector<HTMLInputElement>(`input[value="${OPS[index]}"]`)!.click();
      } else if (pressed === 'j') adoptLevels();
    }
  } else if (screen.name === 'progress') {
    if (pressed === 'escape') act('home');
  } else {
    if (pressed === 'escape') act(screen.pending ? 'cancel-import' : 'home');
    else if (pressed === 'e') act('export');
    else if (pressed === 'i') act('import');
  }
});

// Timer diperlambat di tab tersembunyi, jadi sesi yang sedang menampilkan stimulus dibatalkan.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game?.presenting()) {
    show({ name: 'home', notice: 'Sesi memori dibatalkan karena tab ditinggal saat soal tampil.' });
  }
});

// Tab lain mengubah data: muat ulang supaya tidak saling menimpa.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  data = loadData(window.localStorage).data;
  if (screen.name !== 'play' && screen.name !== 'game') render();
});

render();
