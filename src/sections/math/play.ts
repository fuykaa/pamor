import {
  DAILY_LENGTH,
  addDailyAnswer,
  dayKey,
  emptyDaily,
  isDailyDone,
  isWeakSlot,
  mixedOp,
  upsertDaily,
  type Daily,
} from '../../core/daily';
import { OPS, OP_NAME, formatNumber, generate, type Op, type Question } from '../../core/generator';
import { findWeaknesses, freshQuestion, nextDrillQuestion, type Mode } from '../../core/progress';
import { pick } from '../../core/rng';
import { recordAttempt, setLevels, type CustomSettings, type Format } from '../../core/store';
import { commit, getData, levels, show } from '../../app/state';

export const RUSH_MS = 60_000;
export const DRILL_LENGTH = 20;

export const FORMAT_INFO: Record<Format, { label: string; durationMs?: number; limit?: number }> = {
  '60s': { label: '60 detik', durationMs: 60_000 },
  '120s': { label: '2 menit', durationMs: 120_000 },
  q10: { label: '10 soal', limit: 10 },
  q20: { label: '20 soal', limit: 20 },
  q50: { label: '50 soal', limit: 50 },
};

export const MODE_NAME: Record<Mode, string> = {
  rush: 'Rush',
  drill: 'Drill',
  daily: 'Daily',
  custom: 'Custom',
};

/** Satu sesi math yang sedang berjalan. Diubah langsung oleh fungsi di berkas ini. */
export interface Play {
  id: number;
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
  finished: boolean;
  /** Pengaturan yang dikunci saat Custom dimulai. */
  custom?: CustomSettings;
  daily?: Daily;
  /** Daily hari ini sudah selesai, jadi hasilnya tidak dicatat lagi. */
  practice?: boolean;
  /** Daily: soal sekarang dari campuran, bukan dari kelemahan. */
  fromMix?: boolean;
}

type Draft = Omit<Play, 'question' | 'shownAt'>;

let sessions = 0;

export function customSettings(): CustomSettings {
  const data = getData();
  return data.custom ?? { ops: [...data.ops], levels: levels(), format: '60s' };
}

/** Banyaknya soal yang sudah dijawab, termasuk bagian Daily sebelum dilanjutkan. */
export const answered = (play: Play) => play.daily?.total ?? play.correct + play.wrong;
export const score = (play: Play) => play.daily?.correct ?? play.correct;

const opsKey = (ops: Op[]) => OPS.filter((op) => ops.includes(op)).join(',');

export function bestRush(ops: Op[]): number {
  const key = opsKey(ops);
  return getData()
    .rushes.filter((r) => opsKey(r.ops) === key)
    .reduce((best, r) => Math.max(best, r.correct), 0);
}

function nextQuestion(play: Draft, previousSkill: string | null): Question {
  const data = getData();
  const mixed = (ops: Op[], at: Record<Op, number>) =>
    freshQuestion(() => {
      const op = pick(Math.random, ops);
      return generate(op, at[op]);
    }, play.recent);
  // Hanya 3 soal terakhir untuk mode berbasis kelemahan, supaya satu fakta lemah boleh sering muncul.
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

export function start(mode: Mode) {
  const data = getData();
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

  const base: Draft = {
    id: ++sessions,
    mode,
    endsAt: 0,
    correct: 0,
    wrong: 0,
    recent: [],
    missed: [],
    paused: false,
    finished: false,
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
}

export function finish(play: Play) {
  if (play.finished) return;
  play.finished = true;
  const data = getData();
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
    best: bestRush(getData().ops),
    shownAt: performance.now(),
  });
}

export interface Outcome {
  ok: boolean;
  message: string;
  /** Mode tanpa timer berhenti dulu setelah jawaban salah. */
  pause: boolean;
}

/** Nilai jawaban dan catat. null kalau kosong atau waktunya sudah habis. */
export function answerQuestion(play: Play, raw: string): Outcome | null {
  if (raw === '') return null;
  const now = performance.now();
  if (play.durationMs && now >= play.endsAt) {
    finish(play);
    return null;
  }
  const { question } = play;
  const ok = Number(raw) === question.answer;
  const before = getData().adapt[question.op].level;
  let next = recordAttempt(getData(), question, ok, now - play.shownAt, play.mode);
  if (play.daily) {
    const { ms } = next.attempts[next.attempts.length - 1];
    play.daily = addDailyAnswer(play.daily, question.op, ok, ms, play.fromMix!);
    if (!play.practice) next = { ...next, dailies: upsertDaily(next.dailies, play.daily) };
  }
  commit(next);
  const after = getData().adapt[question.op].level;

  if (ok) play.correct++;
  else {
    play.wrong++;
    play.missed.push(question);
  }

  const parts = [ok ? 'Benar' : `Salah: ${question.text} = ${formatNumber(question.answer)}`];
  if (after !== before) {
    parts.push(`${OP_NAME[question.op]} ${after > before ? 'naik' : 'turun'} ke level ${after}`);
  }
  return { ok, message: parts.join('. '), pause: !play.durationMs && !ok };
}

/** Pindah ke soal berikutnya. false kalau sesi justru selesai. */
export function advance(play: Play): boolean {
  if (play.limit && answered(play) >= play.limit) {
    finish(play);
    return false;
  }
  play.question = nextQuestion(play, play.question.skill);
  play.recent = [...play.recent, play.question.text].slice(-6);
  play.shownAt = performance.now();
  play.paused = false;
  return true;
}

export function toggleOp(op: Op) {
  const data = getData();
  const ops = data.ops.includes(op)
    ? data.ops.filter((o) => o !== op)
    : OPS.filter((o) => o === op || data.ops.includes(o));
  if (ops.length === 0) {
    show({ name: 'home', notice: 'Minimal satu operasi harus aktif.' });
    return;
  }
  commit({ ...data, ops });
  show({ name: 'home' });
  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-op="${op}"]`)?.focus());
}

export function saveCustom(custom: CustomSettings) {
  commit({ ...getData(), custom });
}

export function adoptLevels() {
  const { ops, levels: chosen } = customSettings();
  if (ops.length === 0) {
    show({ name: 'custom', notice: 'Pilih minimal satu operasi.' });
    return;
  }
  commit(setLevels(getData(), ops, chosen));
  const summary = ops.map((op) => `${OP_NAME[op]} ${chosen[op]}`).join(', ');
  show({ name: 'custom', notice: `Level kamu sekarang: ${summary}.` });
}
