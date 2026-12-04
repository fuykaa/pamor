import { dayKey, TREND_DAYS } from './daily';
import { FACES_START, MEMORY_SLIPS, SEEN_LIMIT, nextFaceCount } from './names';
import { pick, randInt, type Rng } from './rng';
import { WORDS } from './words';

export const MEMORY_KINDS = ['span-f', 'span-b', 'nback', 'words', 'names'] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export const MEMORY_NAME: Record<MemoryKind, string> = {
  'span-f': 'Digit span maju',
  'span-b': 'Digit span mundur',
  nback: 'N-back',
  words: 'Recall kata',
  names: 'Kenalan',
};

export interface MemorySession {
  t: number;
  kind: MemoryKind;
  /** Digit span: panjang terbanyak. N-back: akurasi 0..1. Kata dan Kenalan: yang teringat. */
  score: number;
  /** Digit span: sama dengan score. N-back: N. Kata: panjang daftar. Kenalan: banyak orang. */
  level: number;
  /** Hanya N-back: target terlewat ditambah salah pencet. Tidak ada di catatan lama. */
  errors?: number;
}

export interface MemoryData {
  sessions: MemorySession[];
  /** N untuk sesi N-back berikutnya. */
  nback: number;
  /** Banyaknya kata untuk sesi recall berikutnya. */
  words: number;
  /** Banyaknya orang untuk sesi Kenalan berikutnya. */
  names: number;
  /** Berkas wajah yang baru dipakai, supaya tidak cepat terulang. */
  seen: string[];
}

export const MAX_SESSIONS = 3000;

export const emptyMemory = (): MemoryData => ({
  sessions: [],
  nback: 1,
  words: 8,
  names: FACES_START,
  seen: [],
});

/* ---------- digit span ---------- */

export const SPAN_START = 3;
export const SPAN_MAX = 20;
export const SPAN_TRIES = 2;

export function digitSequence(length: number, rng: Rng = Math.random): number[] {
  const digits: number[] = [];
  while (digits.length < length) {
    const next = randInt(rng, 0, 9);
    // Angka kembar berurutan sulit dibedakan saat tampil bergantian.
    if (next !== digits[digits.length - 1]) digits.push(next);
  }
  return digits;
}

export const spanAnswer = (digits: number[], backward: boolean) =>
  (backward ? [...digits].reverse() : digits).join('');

export interface SpanState {
  length: number;
  fails: number;
  best: number;
  done: boolean;
}

export const startSpan = (): SpanState => ({ length: SPAN_START, fails: 0, best: 0, done: false });

export function nextSpan(state: SpanState, ok: boolean): SpanState {
  if (ok) {
    return {
      length: state.length + 1,
      fails: 0,
      best: state.length,
      done: state.length >= SPAN_MAX,
    };
  }
  const fails = state.fails + 1;
  return { ...state, fails, done: fails >= SPAN_TRIES };
}

/* ---------- N-back ---------- */

export const LETTERS = ['C', 'H', 'K', 'L', 'Q', 'R', 'S', 'T'] as const;
export const NBACK_SCORED = 20;
export const NBACK_TARGETS = 6;
export const NBACK_MAX = 9;

export interface NBackRound {
  n: number;
  letters: string[];
  targets: boolean[];
}

export function nbackRound(n: number, rng: Rng = Math.random): NBackRound {
  const length = NBACK_SCORED + n;
  const positions = new Set<number>();
  while (positions.size < NBACK_TARGETS) positions.add(randInt(rng, n, length - 1));
  const letters: string[] = [];
  for (let i = 0; i < length; i++) {
    if (positions.has(i)) letters.push(letters[i - n]);
    else letters.push(pick(rng, i < n ? LETTERS : LETTERS.filter((l) => l !== letters[i - n])));
  }
  return { n, letters, targets: letters.map((_, i) => positions.has(i)) };
}

export interface NBackResult {
  hits: number;
  misses: number;
  falseAlarms: number;
  /** Rata-rata ketepatan pada target dan bukan target, jadi diam saja atau menekan terus = 50%. */
  accuracy: number;
}

export function scoreNBack(round: NBackRound, pressed: boolean[]): NBackResult {
  let hits = 0;
  let misses = 0;
  let falseAlarms = 0;
  let others = 0;
  for (let i = round.n; i < round.letters.length; i++) {
    if (round.targets[i]) {
      if (pressed[i]) hits++;
      else misses++;
    } else {
      others++;
      if (pressed[i]) falseAlarms++;
    }
  }
  // Tekanan pada huruf awal (belum ada pembanding) juga salah pencet.
  for (let i = 0; i < round.n; i++) if (pressed[i]) falseAlarms++;
  const accuracy = (hits / (hits + misses) + Math.max(0, 1 - falseAlarms / others)) / 2;
  return { hits, misses, falseAlarms, accuracy };
}

export function nextN(n: number, accuracy: number, errors: number): number {
  if (errors <= MEMORY_SLIPS) return Math.min(NBACK_MAX, n + 1);
  if (accuracy < 0.7) return Math.max(1, n - 1);
  return n;
}

/* ---------- recall kata ---------- */

export const WORDS_MIN = 6;
export const WORDS_MAX = 20;

export function wordList(count: number, rng: Rng = Math.random): string[] {
  const pool = [...WORDS];
  return Array.from({ length: count }, () => pool.splice(randInt(rng, 0, pool.length - 1), 1)[0]);
}

export const normalizeWord = (word: string) => word.trim().toLowerCase();

export function scoreWords(list: string[], typed: string[]) {
  const answers = new Set(typed.map(normalizeWord));
  return {
    recalled: list.filter((w) => answers.has(w)),
    missed: list.filter((w) => !answers.has(w)),
    extra: [...answers].filter((w) => !list.includes(w)),
  };
}

export function nextWordCount(count: number, recalled: number): number {
  const share = recalled / count;
  if (count - recalled <= MEMORY_SLIPS) return Math.min(WORDS_MAX, count + 1);
  if (share < 0.5) return Math.max(WORDS_MIN, count - 2);
  return count;
}

/* ---------- catatan ---------- */

export function addSession(
  memory: MemoryData,
  session: MemorySession,
  faces: string[] = [],
): MemoryData {
  const next = {
    ...memory,
    sessions: [...memory.sessions, session].slice(-MAX_SESSIONS),
    seen: [...memory.seen, ...faces].slice(-SEEN_LIMIT),
  };
  if (session.kind === 'names') next.names = nextFaceCount(session.level, session.score);
  if (session.kind === 'nback') next.nback = nextN(session.level, session.score, session.errors ?? Infinity);
  if (session.kind === 'words') next.words = nextWordCount(session.level, session.score);
  return next;
}

export interface MemoryDay {
  date: string;
  value: number;
  sessions: number;
  /** Hanya N-back: akurasi pada sesi dengan N tertinggi hari itu. */
  accuracy?: number;
}

/** Hasil terbaik per hari: N tertinggi untuk N-back, skor tertinggi untuk lainnya. */
export function memoryTrend(sessions: MemorySession[], kind: MemoryKind): MemoryDay[] {
  const days = new Map<string, MemoryDay>();
  for (const s of sessions) {
    if (s.kind !== kind) continue;
    const date = dayKey(new Date(s.t));
    const day = days.get(date) ?? { date, value: -1, sessions: 0 };
    day.sessions++;
    const value = kind === 'nback' ? s.level : s.score;
    const better =
      value > day.value || (kind === 'nback' && value === day.value && s.score > day.accuracy!);
    if (better) {
      day.value = value;
      if (kind === 'nback') day.accuracy = s.score;
    }
    days.set(date, day);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-TREND_DAYS);
}
