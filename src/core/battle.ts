// Battle dua pemain: soal yang sama dari satu benih, rebutan jawaban benar, pertama ke 7 poin.
// Murni tanpa jaringan dan timer; pengirim pesan dan jam ada di bagian tampilan.
import { OPS, formatNumber, generate } from './generator';
import { digitSequence, spanAnswer } from './memory';
import { shuffled } from './names';
import { pick, seededRng, type Rng } from './rng';
import { countPuzzle, type Heights } from './spatial';

export const BATTLE_TARGET = 7;
/** Bar waktu baru memerah di detik-detik terakhir, supaya perhatian tetap di soal. */
export const WARN_MS = 5_000;
/** Setelah jawaban benar pertama tiba, tunggu sebentar: yang reaksinya lebih cepat tapi sinyalnya lambat tetap menang. */
export const GRACE_MS = 300;
export const REVEAL_MS = 1_600;
export const COUNTDOWN_MS = 3_000;
/** Lawan tidak terdengar selama ini: tampilkan "menunggu lawan". */
export const QUIET_MS = 6_000;
/** Lawan hilang selama ini: menang WO. */
export const FORFEIT_MS = 30_000;

export type Player = 'host' | 'guest';
export const other = (p: Player): Player => (p === 'host' ? 'guest' : 'host');

export type BattleMode = 'math' | 'count' | 'span';
/** start: tingkat yang dipilih saat mode ini dipilih, supaya pilihan mode lain tidak terbawa diam-diam. */
export const BATTLE_MODES: { id: BattleMode; name: string; levels: string[]; start: number }[] = [
  { id: 'math', name: 'Math', levels: ['Mudah', 'Sedang', 'Sulit'], start: 2 },
  { id: 'count', name: 'Hitung kubus', levels: ['1', '2', '3', '4', '5'], start: 1 },
  { id: 'span', name: 'Digit span', levels: ['Maju', 'Mundur'], start: 1 },
];

export interface BattleSettings {
  mode: BattleMode;
  /** Math: 1 mudah, 2 sedang, 3 sulit. Hitung kubus: level 1 sampai 5. Digit span: 1 maju, 2 mundur. */
  level: number;
}

/* ---------- digit span gugur ---------- */

/** Sama dengan latihan digit span: jeda awal, tiap angka tampil 0,8 detik, berganti tiap 1 detik. */
export const SPAN_TIMING = { start: 600, show: 800, step: 1000 };
export const SPAN_START_LENGTH = 4;

/** Lama deret tampil sampai angka terakhir hilang. */
export const spanShowMs = (length: number) => SPAN_TIMING.start + (length - 1) * SPAN_TIMING.step + SPAN_TIMING.show;
/** Waktu mengetik, dihitung setelah angka terakhir hilang. */
export const spanRecallMs = (length: number) => 4_000 + length * 1_000;

export function spanDigits(seed: number, round: number, length: number): number[] {
  return digitSequence(length, seededRng((seed ^ Math.imul(round + 1, 0x85ebca6b)) >>> 0));
}

export const spanExpected = (seed: number, round: number, length: number, backward: boolean) =>
  spanAnswer(spanDigits(seed, round, length), backward);

/**
 * Batas waktu hanya jaring pengaman agar pertandingan tidak macet saat keduanya buntu; tekanan utamanya
 * tetap siapa yang lebih dulu benar. Soal sulit butuh waktu berpikir lebih lama.
 */
export function questionMs({ mode, level }: BattleSettings): number {
  if (mode === 'math') return [15_000, 25_000, 45_000][level - 1];
  if (mode === 'span') return 0;
  return level <= 2 ? 20_000 : level === 3 ? 30_000 : 45_000;
}

/* ---------- soal ---------- */

export type BattleQuestion =
  | { mode: 'math'; text: string; options: string[]; answer: number }
  | { mode: 'count'; heights: Heights; maxHeight: number; options: string[]; answer: number };

/** Level Math per tingkat: mudah 1-2, sedang 3, sulit 4-5. */
const MATH_BANDS = [
  [1, 2],
  [3, 3],
  [4, 5],
];

/** Tiga pengecoh yang masuk akal: meleset sedikit, salah puluhan, atau salah satu faktor. */
export function mathOptions(answer: number, a: number, b: number, mul: boolean, rng: Rng): number[] {
  const near = [answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10];
  if (mul) near.push(answer + a, answer - a, answer + b, answer - b);
  const wrong = [...new Set(near)].filter((n) => n >= 0 && n !== answer);
  return shuffled([answer, ...shuffled(wrong, rng).slice(0, 3)], rng);
}

/** Soal ke-index dari satu benih: kedua pemain membuat soal yang sama tanpa mengirim soalnya. */
export function battleQuestion(seed: number, index: number, settings: BattleSettings): BattleQuestion {
  const rng = seededRng((seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0);
  if (settings.mode === 'count') {
    const p = countPuzzle(settings.level, rng);
    return {
      mode: 'count',
      heights: p.heights,
      maxHeight: p.maxHeight,
      options: p.options.map(String),
      answer: p.answer,
    };
  }
  const [low, high] = MATH_BANDS[settings.level - 1];
  const q = generate(pick(rng, OPS), low + Math.floor(rng() * (high - low + 1)), rng);
  const options = mathOptions(q.answer, q.a, q.b, q.op === 'mul', rng);
  return { mode: 'math', text: q.text, options: options.map(formatNumber), answer: options.indexOf(q.answer) };
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/** Kode ruang 4 angka; 0 di depan tetap ditulis. */
export const roomCode = (rng: Rng = Math.random) => String(Math.floor(rng() * 10_000)).padStart(4, '0');
export const isRoomCode = (s: string) => /^\d{4}$/.test(s);

/* ---------- jalannya pertandingan (dipegang wasit, yaitu HP pembuat ruang) ---------- */

export interface SpanReveal {
  digits: number[];
  answers: Record<Player, string>;
  ok: Record<Player, boolean>;
}

export interface Verdict {
  scorer: Player | null;
  answer: number;
  /** Hanya digit span: jawaban kedua pemain, dibuka setelah ronde selesai. */
  span?: SpanReveal;
}

export interface BattleState {
  phase: 'lobby' | 'countdown' | 'question' | 'reveal' | 'over';
  names: { host: string; guest: string | null };
  settings: BattleSettings;
  seed: number;
  index: number;
  scores: Record<Player, number>;
  /** Sudah menjawab soal ini, benar atau salah. */
  answered: Player[];
  /** Salah di soal ini, tidak boleh menjawab lagi. */
  locked: Player[];
  verdict: Verdict | null;
  winner: Player | null;
  /** Menang karena lawan hilang. */
  forfeit: boolean;
  /** Digit span: panjang deret ronde ini dan deret terpanjang yang berhasil tiap pemain. */
  span: { length: number; best: Record<Player, number> };
}

export const newBattle = (host: string, settings: BattleSettings): BattleState => ({
  phase: 'lobby',
  names: { host, guest: null },
  settings,
  seed: 0,
  index: 0,
  scores: { host: 0, guest: 0 },
  answered: [],
  locked: [],
  verdict: null,
  winner: null,
  forfeit: false,
  span: { length: SPAN_START_LENGTH, best: { host: 0, guest: 0 } },
});

export const startCountdown = (s: BattleState, seed: number): BattleState => ({
  ...newBattle(s.names.host, s.settings),
  names: s.names,
  phase: 'countdown',
  seed,
});

export const firstQuestion = (s: BattleState): BattleState => ({ ...s, phase: 'question', index: 0 });

/** Catat jawaban; yang salah dikunci. Jawaban kedua dari pemain yang sama diabaikan. */
export function recordAnswer(s: BattleState, player: Player, correct: boolean): BattleState {
  if (s.phase !== 'question' || s.answered.includes(player)) return s;
  return {
    ...s,
    answered: [...s.answered, player],
    locked: correct ? s.locked : [...s.locked, player],
  };
}

export const bothLocked = (s: BattleState) => s.locked.length === 2;

export interface Claim {
  player: Player;
  /** Waktu dari soal tampil sampai dijawab, diukur di HP pemain itu sendiri. */
  reactionMs: number;
}

/** Poin untuk jawaban benar dengan reaksi tercepat; tanpa klaim, tidak ada yang dapat poin. */
export function judge(s: BattleState, claims: Claim[], answer: number): BattleState {
  const valid = claims.filter((c) => !s.locked.includes(c.player));
  const best = valid.reduce<Claim | null>((top, c) => (!top || c.reactionMs < top.reactionMs ? c : top), null);
  const scorer = best?.player ?? null;
  const scores = scorer ? { ...s.scores, [scorer]: s.scores[scorer] + 1 } : s.scores;
  const winner = scorer && scores[scorer] >= BATTLE_TARGET ? scorer : null;
  return { ...s, phase: 'reveal', scores, verdict: { scorer, answer }, winner };
}

export function nextQuestion(s: BattleState): BattleState {
  if (s.winner) return { ...s, phase: 'over' };
  return { ...s, phase: 'question', index: s.index + 1, answered: [], locked: [], verdict: null };
}

/**
 * Akhir ronde digit span. Keduanya benar: deret bertambah satu. Satu salah: yang benar menang.
 * Keduanya salah (termasuk tidak menjawab): ronde diulang dengan deret baru sepanjang itu.
 */
export function judgeSpan(s: BattleState, answers: Partial<Record<Player, string>>): BattleState {
  const backward = s.settings.level === 2;
  const digits = spanDigits(s.seed, s.index, s.span.length);
  const expected = spanAnswer(digits, backward);
  const text = { host: answers.host ?? '', guest: answers.guest ?? '' };
  const ok = { host: text.host === expected, guest: text.guest === expected };
  const best = {
    host: ok.host ? Math.max(s.span.best.host, s.span.length) : s.span.best.host,
    guest: ok.guest ? Math.max(s.span.best.guest, s.span.length) : s.span.best.guest,
  };
  const winner: Player | null = ok.host && !ok.guest ? 'host' : ok.guest && !ok.host ? 'guest' : null;
  return {
    ...s,
    phase: 'reveal',
    winner,
    verdict: { scorer: winner, answer: -1, span: { digits, answers: text, ok } },
    span: { length: ok.host && ok.guest ? s.span.length + 1 : s.span.length, best },
  };
}

export const forfeitTo = (s: BattleState, winner: Player): BattleState => ({
  ...s,
  phase: 'over',
  winner,
  forfeit: true,
});

/* ---------- riwayat di perangkat ---------- */

export interface BattleRecord {
  t: number;
  mode: BattleMode;
  opponent: string;
  me: number;
  them: number;
  won: boolean;
}

export const MAX_BATTLES = 200;

export interface BattleData {
  name: string;
  records: BattleRecord[];
}

export const emptyBattle = (): BattleData => ({ name: '', records: [] });

export const addBattleRecord = (data: BattleData, record: BattleRecord): BattleData => ({
  ...data,
  records: [...data.records, record].slice(-MAX_BATTLES),
});

export const NAME_MAX = 16;
export const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
