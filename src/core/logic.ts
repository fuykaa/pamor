import { dayKey, TREND_DAYS } from './daily';
import { median } from './progress';
import { shuffled } from './names';
import { pick, randInt, type Rng } from './rng';

export const LOGIC_KINDS = ['knights', 'order'] as const;
export type LogicKind = (typeof LOGIC_KINDS)[number];

export const LOGIC_NAME: Record<LogicKind, string> = {
  knights: 'Ksatria vs pembohong',
  order: 'Puzzle urutan',
};

/** Inisialnya berbeda semua, supaya jawaban cukup diketik satu huruf per orang. */
export const PEOPLE = ['Andi', 'Budi', 'Citra', 'Dedi', 'Eka', 'Fajar'] as const;

export const LOGIC_LEVELS = 5;
export const SESSION_LENGTH = 5;

/* ---------- ksatria vs pembohong ---------- */

export type Statement =
  | { type: 'is'; who: number; knight: boolean }
  | { type: 'same'; a: number; b: number; same: boolean }
  | { type: 'exact' | 'atleast'; group: number[]; count: number; knight: boolean };

export interface KnightsPuzzle {
  kind: 'knights';
  level: number;
  /** Pernyataan orang ke-i. */
  statements: Statement[];
  /** true = ksatria. */
  solution: boolean[];
}

export function holds(statement: Statement, knights: readonly boolean[]): boolean {
  if (statement.type === 'is') return knights[statement.who] === statement.knight;
  if (statement.type === 'same') {
    return (knights[statement.a] === knights[statement.b]) === statement.same;
  }
  const found = statement.group.filter((i) => knights[i] === statement.knight).length;
  return statement.type === 'exact' ? found === statement.count : found >= statement.count;
}

/** Orang yang ucapannya tidak cocok dengan jenisnya pada tebakan ini. */
export const contradictions = (statements: Statement[], knights: readonly boolean[]) =>
  statements.flatMap((s, i) => (holds(s, knights) === knights[i] ? [] : [i]));

export function solveKnights(statements: Statement[]): boolean[][] {
  const n = statements.length;
  const solutions: boolean[][] = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const knights = Array.from({ length: n }, (_, i) => !!(mask & (1 << i)));
    if (contradictions(statements, knights).length === 0) solutions.push(knights);
  }
  return solutions;
}

const KNIGHT_LEVELS: { people: number; types: Statement['type'][] }[] = [
  { people: 2, types: ['is', 'same'] },
  { people: 3, types: ['is', 'same'] },
  { people: 4, types: ['is', 'same', 'exact'] },
  { people: 5, types: ['is', 'same', 'exact', 'atleast'] },
  { people: 6, types: ['is', 'same', 'exact', 'atleast'] },
];

function randomStatement(speaker: number, n: number, types: Statement['type'][], rng: Rng): Statement {
  const all = Array.from({ length: n }, (_, i) => i);
  const others = all.filter((i) => i !== speaker);
  const type = pick(rng, types);
  // "Aku ksatria" tidak memberi informasi dan "aku pembohong" mustahil, jadi 'is' selalu tentang orang lain.
  if (type === 'is') return { type, who: pick(rng, others), knight: rng() < 0.5 };
  if (type === 'same') {
    const [a, b] = shuffled(all, rng);
    return { type, a: Math.min(a, b), b: Math.max(a, b), same: rng() < 0.5 };
  }
  const group = shuffled(all, rng)
    .slice(0, randInt(rng, 2, Math.min(3, n)))
    .sort((a, b) => a - b);
  return { type, group, count: randInt(rng, 1, group.length - 1), knight: rng() < 0.5 };
}

export function knightsPuzzle(level: number, rng: Rng = Math.random): KnightsPuzzle {
  const { people, types } = KNIGHT_LEVELS[level - 1];
  for (;;) {
    const statements = Array.from({ length: people }, (_, i) =>
      randomStatement(i, people, types, rng),
    );
    const solutions = solveKnights(statements);
    if (solutions.length === 1) {
      return { kind: 'knights', level, statements, solution: solutions[0] };
    }
  }
}

const listNames = (names: string[]) =>
  names.length === 2 ? names.join(' dan ') : `${names.slice(0, -1).join(', ')}, dan ${names.at(-1)}`;

const NUMBER = ['nol', 'satu', 'dua', 'tiga', 'empat'];
const role = (knight: boolean) => (knight ? 'ksatria' : 'pembohong');

export function statementText(statement: Statement, speaker: number): string {
  // "Aku" disebut paling depan supaya kalimatnya wajar.
  const names = (ids: number[]) =>
    listNames(
      [...ids]
        .sort((a, b) => Number(b === speaker) - Number(a === speaker))
        .map((i) => (i === speaker ? 'aku' : PEOPLE[i])),
    );
  const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
  if (statement.type === 'is') return `${PEOPLE[statement.who]} ${role(statement.knight)}.`;
  if (statement.type === 'same') {
    const pair = capital(names([statement.a, statement.b]));
    return `${pair} ${statement.same ? 'sejenis' : 'berbeda jenis'}.`;
  }
  const quantity = statement.type === 'exact' ? 'Tepat' : 'Minimal';
  return `${quantity} ${NUMBER[statement.count]} di antara ${names(statement.group)} adalah ${role(statement.knight)}.`;
}

/* ---------- puzzle urutan ---------- */

export type Clue =
  | { type: 'before' | 'behind' | 'adjacent' | 'apart'; a: number; b: number }
  | { type: 'gap'; a: number; b: number; between: number }
  // Dipisah per jenis supaya TypeScript bisa menyempitkan tipenya.
  | { type: 'at'; a: number; position: number }
  | { type: 'notAt'; a: number; position: number };

export interface OrderPuzzle {
  kind: 'order';
  level: number;
  people: number;
  clues: Clue[];
  /** Indeks orang dari urutan paling depan. */
  solution: number[];
}

export function satisfies(clue: Clue, order: readonly number[]): boolean {
  const a = order.indexOf(clue.a);
  if (clue.type === 'at') return a === clue.position;
  if (clue.type === 'notAt') return a !== clue.position;
  const b = order.indexOf(clue.b);
  if (clue.type === 'gap') return Math.abs(a - b) === clue.between + 1;
  if (clue.type === 'before') return a < b;
  // behind: a tepat di belakang b.
  if (clue.type === 'behind') return a === b + 1;
  if (clue.type === 'adjacent') return Math.abs(a - b) === 1;
  return Math.abs(a - b) > 1;
}

export function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  return permutations(n - 1).flatMap((p) =>
    Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)]),
  );
}

export const solveOrder = (people: number, clues: Clue[]) =>
  permutations(people).filter((order) => clues.every((c) => satisfies(c, order)));

const ORDER_LEVELS: { people: number; types: Clue['type'][] }[] = [
  { people: 3, types: ['before', 'notAt', 'at'] },
  { people: 4, types: ['before', 'behind', 'notAt', 'at'] },
  { people: 5, types: ['before', 'behind', 'notAt', 'adjacent'] },
  { people: 5, types: ['before', 'notAt', 'adjacent', 'apart', 'gap'] },
  { people: 6, types: ['before', 'notAt', 'adjacent', 'apart', 'gap'] },
];

/** Semua petunjuk yang benar untuk urutan ini. */
function trueClues(order: number[], types: Clue['type'][]): Clue[] {
  const n = order.length;
  const clues: Clue[] = [];
  for (let a = 0; a < n; a++) {
    for (let position = 0; position < n; position++) {
      clues.push({ type: 'at', a, position }, { type: 'notAt', a, position });
    }
    for (let b = 0; b < n; b++) {
      if (a === b) continue;
      clues.push({ type: 'before', a, b }, { type: 'behind', a, b });
      if (a < b) {
        clues.push({ type: 'adjacent', a, b }, { type: 'apart', a, b });
        for (let between = 1; between <= n - 2; between++) {
          clues.push({ type: 'gap', a, b, between });
        }
      }
    }
  }
  return clues.filter((c) => types.includes(c.type) && satisfies(c, order));
}

export function orderPuzzle(level: number, rng: Rng = Math.random): OrderPuzzle {
  const { people, types } = ORDER_LEVELS[level - 1];
  const all = permutations(people);
  for (;;) {
    const solution = pick(rng, all);
    let left = all;
    let clues: Clue[] = [];
    // Pilih jenis dulu, supaya jenis yang kandidatnya sedikit tetap sering muncul.
    const pool = shuffled(trueClues(solution, types), rng);
    while (left.length > 1 && pool.length > 0) {
      const type = pick(rng, types);
      const found = pool.findIndex((c) => c.type === type);
      if (found < 0) {
        if (!pool.some((c) => types.includes(c.type))) break;
        continue;
      }
      const [clue] = pool.splice(found, 1);
      const narrowed = left.filter((order) => satisfies(clue, order));
      if (narrowed.length < left.length) {
        clues.push(clue);
        left = narrowed;
      }
    }
    if (left.length !== 1) continue;
    // Buang petunjuk yang ternyata tidak diperlukan.
    for (const clue of [...clues]) {
      const without = clues.filter((c) => c !== clue);
      if (solveOrder(people, without).length === 1) clues = without;
    }
    return { kind: 'order', level, people, clues: shuffled(clues, rng), solution };
  }
}

const positionName = (position: number, people: number) =>
  position === 0 ? 'yang pertama' : position === people - 1 ? 'yang terakhir' : `di urutan ke-${position + 1}`;

export function clueText(clue: Clue, people: number): string {
  const a = PEOPLE[clue.a];
  if (clue.type === 'at') return `${a} ${positionName(clue.position, people)}.`;
  if (clue.type === 'notAt') return `${a} bukan ${positionName(clue.position, people).replace('di ', '')}.`;
  const b = PEOPLE[clue.b];
  if (clue.type === 'gap') {
    return `Ada tepat ${NUMBER[clue.between]} orang di antara ${a} dan ${b}.`;
  }
  if (clue.type === 'before') return `${a} di depan ${b}.`;
  if (clue.type === 'behind') return `${a} tepat di belakang ${b}.`;
  if (clue.type === 'adjacent') return `${a} dan ${b} bersebelahan.`;
  return `${a} dan ${b} tidak bersebelahan.`;
}

/** "c a b" menjadi [2, 0, 1]; null kalau bukan susunan semua inisial sekali. */
export function parseOrder(typed: string, people: number): number[] | null {
  const letters = typed.toUpperCase().replace(/[^A-Z]/g, '');
  const order = [...letters].map((l) => PEOPLE.slice(0, people).findIndex((p) => p[0] === l));
  return letters.length === people && !order.includes(-1) && new Set(order).size === people
    ? order
    : null;
}

/* ---------- level dan catatan ---------- */

export interface LogicLevel {
  level: number;
  /** Benar atau salah berturut-turut sejak level berubah. */
  right: number;
  wrong: number;
}

export interface LogicAttempt {
  t: number;
  kind: LogicKind;
  level: number;
  ms: number;
  ok: boolean;
}

export interface LogicData {
  attempts: LogicAttempt[];
  levels: Record<LogicKind, LogicLevel>;
}

export const MAX_LOGIC_ATTEMPTS = 3000;
export const MAX_PUZZLE_MS = 600_000;

const freshLevel = (level = 1): LogicLevel => ({ level, right: 0, wrong: 0 });

export const emptyLogic = (): LogicData => ({
  attempts: [],
  levels: { knights: freshLevel(), order: freshLevel() },
});

/** Naik setelah 3 benar beruntun, turun setelah 2 salah beruntun. */
export function adaptLogic(state: LogicLevel, ok: boolean): LogicLevel {
  const right = ok ? state.right + 1 : 0;
  const wrong = ok ? 0 : state.wrong + 1;
  if (right >= 3) return freshLevel(Math.min(LOGIC_LEVELS, state.level + 1));
  if (wrong >= 2) return freshLevel(Math.max(1, state.level - 1));
  return { level: state.level, right, wrong };
}

export function addLogicAttempt(data: LogicData, attempt: LogicAttempt): LogicData {
  const ms = Math.min(MAX_PUZZLE_MS, Math.max(0, Math.round(attempt.ms)));
  return {
    attempts: [...data.attempts, { ...attempt, ms }].slice(-MAX_LOGIC_ATTEMPTS),
    levels: { ...data.levels, [attempt.kind]: adaptLogic(data.levels[attempt.kind], attempt.ok) },
  };
}

export function logicTrend(attempts: LogicAttempt[], kind: LogicKind) {
  const days = new Map<string, LogicAttempt[]>();
  for (const a of attempts) {
    if (a.kind !== kind) continue;
    const key = dayKey(new Date(a.t));
    const list = days.get(key);
    if (list) list.push(a);
    else days.set(key, [a]);
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-TREND_DAYS)
    .map(([date, list]) => {
      const correct = list.filter((a) => a.ok);
      return {
        date,
        count: list.length,
        accuracy: correct.length / list.length,
        medianMs: correct.length ? median(correct.map((a) => a.ms)) : null,
        level: list[list.length - 1].level,
      };
    });
}

export const levelSize = (kind: LogicKind, level: number) =>
  (kind === 'knights' ? KNIGHT_LEVELS : ORDER_LEVELS)[level - 1].people;
