import { MAX_LEVEL, generate, generateForSkill, type Op, type Question } from './generator';
import { pick, type Rng } from './rng';

export const MODES = ['rush', 'drill', 'daily', 'custom'] as const;
export type Mode = (typeof MODES)[number];

export interface Attempt {
  t: number;
  op: Op;
  level: number;
  skill: string;
  ms: number;
  ok: boolean;
  mode: Mode;
}

export interface Adapt {
  level: number;
  /** Jawaban pada level sekarang sejak penilaian terakhir. */
  window: { ok: boolean; ms: number }[];
}

export const WINDOW_SIZE = 10;
export const PERSONAL_SAMPLES = 30;

/** Tebakan awal batas "cepat" dalam milidetik (termasuk waktu mengetik). */
export const DEFAULT_TARGET: Record<Op, number[]> = {
  add: [1800, 2500, 4500, 7000, 11000],
  sub: [2000, 3000, 5500, 8500, 13000],
  mul: [2000, 2500, 7000, 15000, 25000],
  div: [2500, 3000, 8000, 15000, 25000],
};

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Batas "cepat": tebakan awal, lalu median waktumu sendiri setelah cukup data.
 * Dibatasi 0,5x sampai 1,5x tebakan awal supaya tidak melenceng jauh.
 */
export function targetMs(op: Op, level: number, attempts: Attempt[]): number {
  const base = DEFAULT_TARGET[op][level - 1];
  const times = attempts
    .filter((a) => a.ok && a.op === op && a.level === level)
    .slice(-100)
    .map((a) => a.ms);
  if (times.length < PERSONAL_SAMPLES) return base;
  return Math.min(base * 1.5, Math.max(base * 0.5, median(times)));
}

/** Nilai ulang level setiap WINDOW_SIZE jawaban. */
export function adapt(state: Adapt, ok: boolean, ms: number, target: number): Adapt {
  const window = [...state.window, { ok, ms }];
  if (window.length < WINDOW_SIZE) return { level: state.level, window };

  const correct = window.filter((w) => w.ok);
  const accuracy = correct.length / window.length;
  let level = state.level;
  if (accuracy >= 0.9 && median(correct.map((w) => w.ms)) <= target) {
    level = Math.min(MAX_LEVEL, level + 1);
  } else if (accuracy < 0.7) {
    level = Math.max(1, level - 1);
  }
  return { level, window: [] };
}

export interface Weakness {
  skill: string;
  op: Op;
  level: number;
  score: number;
  count: number;
  errors: number;
  medianMs: number;
}

/**
 * Skill yang sering salah atau lambat, dari 10 percobaan terakhir masing-masing.
 * Kalau `levels` diberikan, jawaban Custom di atas level sekarang diabaikan:
 * mencoba level tinggi tidak boleh membuat Drill dan Daily ikut naik level.
 */
export function findWeaknesses(attempts: Attempt[], levels?: Record<Op, number>): Weakness[] {
  const bySkill = new Map<string, Attempt[]>();
  for (const attempt of attempts) {
    if (levels && attempt.mode === 'custom' && attempt.level > levels[attempt.op]) continue;
    const list = bySkill.get(attempt.skill);
    if (list) list.push(attempt);
    else bySkill.set(attempt.skill, [attempt]);
  }

  const weak: Weakness[] = [];
  for (const [skill, all] of bySkill) {
    const recent = all.slice(-10);
    const { op, level } = recent[recent.length - 1];
    const errors = recent.filter((a) => !a.ok).length;
    const medianMs = median(recent.filter((a) => a.ok).map((a) => a.ms));
    // Salah diberi bobot lebih berat daripada lambat: skor lambat dibatasi 2, salah sampai 3.
    const slowness = Math.min(2, Math.max(0, medianMs / targetMs(op, level, attempts) - 1.2));
    const score = (errors / recent.length) * 3 + slowness;
    if (score > 0) {
      weak.push({ skill, op, level, score, count: recent.length, errors, medianMs });
    }
  }
  return weak.sort((a, b) => b.score - a.score);
}

function weighted(items: Weakness[], rng: Rng): Weakness {
  let roll = rng() * items.reduce((sum, w) => sum + w.score, 0);
  for (const item of items) {
    roll -= item.score;
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

export const WEAK_SHARE = 0.7;

/** Soal drill: sekitar 70% dari kelemahan, sisanya campuran di level sekarang. */
export function nextDrillQuestion(
  weak: Weakness[],
  levels: Record<Op, number>,
  ops: Op[],
  previousSkill: string | null,
  rng: Rng = Math.random,
  share: number = WEAK_SHARE,
): Question {
  // Skill yang sama tidak muncul dua kali berturut-turut.
  const candidates = weak.filter((w) => ops.includes(w.op) && w.skill !== previousSkill);
  if (candidates.length > 0 && rng() < share) {
    const target = weighted(candidates, rng);
    return generateForSkill(target.skill, target.level, rng);
  }
  const op = pick(rng, ops);
  return generate(op, levels[op], rng);
}

/** Hindari soal yang baru saja muncul. */
export function freshQuestion(make: () => Question, recent: string[]): Question {
  let question = make();
  for (let tries = 0; recent.includes(question.text) && tries < 20; tries++) {
    question = make();
  }
  return question;
}

export interface OpSummary {
  count: number;
  accuracy: number;
  medianMs: number;
}

export function summarize(attempts: Attempt[], op: Op): OpSummary {
  const recent = attempts.filter((a) => a.op === op).slice(-100);
  const correct = recent.filter((a) => a.ok);
  return {
    count: recent.length,
    accuracy: recent.length ? correct.length / recent.length : 0,
    medianMs: median(correct.map((a) => a.ms)),
  };
}
