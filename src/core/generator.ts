import { randInt, type Rng } from './rng';

export const OPS = ['add', 'sub', 'mul', 'div'] as const;
export type Op = (typeof OPS)[number];

export const MAX_LEVEL = 5;

export const OP_NAME: Record<Op, string> = {
  add: 'Tambah',
  sub: 'Kurang',
  mul: 'Kali',
  div: 'Bagi',
};

export const OP_SYMBOL: Record<Op, string> = { add: '+', sub: '−', mul: '×', div: '÷' };

/** Isi tiap level (urutan 1 sampai 5) beserta contohnya, untuk ditampilkan. */
export const LEVEL_INFO: Record<Op, { about: string; example: string }[]> = {
  add: [
    { about: '1 angka + 1 angka', example: '7 + 5' },
    { about: '2 angka + 1 angka', example: '34 + 5' },
    { about: '2 angka, menyimpan', example: '47 + 38' },
    { about: '3 angka, menyimpan', example: '468 + 275' },
    { about: '4 angka', example: '4.768 + 1.989' },
  ],
  sub: [
    { about: 'Hasil 1 angka', example: '12 − 5' },
    { about: '2 angka − 1 angka', example: '43 − 7' },
    { about: '2 angka, meminjam', example: '82 − 47' },
    { about: '3 angka, meminjam', example: '724 − 268' },
    { about: '4 angka', example: '4.768 − 1.989' },
  ],
  mul: [
    { about: 'Ada faktor 2 sampai 5', example: '4 × 3' },
    { about: 'Tabel sampai 9', example: '7 × 8' },
    { about: '2 angka × 1 angka', example: '47 × 6' },
    { about: 'Bilangan 11 sampai 29', example: '23 × 14' },
    { about: 'Bilangan 31 sampai 99', example: '87 × 96' },
  ],
  div: [
    { about: 'Pembagi 2 sampai 5', example: '12 ÷ 3' },
    { about: 'Pembagi 3 sampai 9', example: '56 ÷ 7' },
    { about: 'Hasil 2 angka', example: '282 ÷ 6' },
    { about: 'Pembagi 11 sampai 29', example: '322 ÷ 14' },
    { about: 'Pembagi 31 sampai 99', example: '8.352 ÷ 96' },
  ],
};

export interface Question {
  op: Op;
  level: number;
  a: number;
  b: number;
  answer: number;
  text: string;
  /** Satuan kemampuan yang dilacak untuk weakness drill. */
  skill: string;
}

export const formatNumber = (n: number) => n.toLocaleString('id-ID');

function build(op: Op, level: number, a: number, b: number, skill: string): Question {
  const answer = op === 'add' ? a + b : op === 'sub' ? a - b : op === 'mul' ? a * b : a / b;
  const text = `${formatNumber(a)} ${OP_SYMBOL[op]} ${formatNumber(b)}`;
  return { op, level, a, b, answer, text, skill };
}

/** Banyaknya "menyimpan" pada penjumlahan bersusun. */
export function countCarries(a: number, b: number): number {
  let carry = 0;
  let count = 0;
  while (a > 0 || b > 0) {
    carry = (a % 10) + (b % 10) + carry >= 10 ? 1 : 0;
    count += carry;
    a = Math.floor(a / 10);
    b = Math.floor(b / 10);
  }
  return count;
}

/** Banyaknya "meminjam" pada pengurangan bersusun (a >= b). */
export function countBorrows(a: number, b: number): number {
  let borrow = 0;
  let count = 0;
  while (a > 0 || b > 0) {
    borrow = (a % 10) - borrow < b % 10 ? 1 : 0;
    count += borrow;
    a = Math.floor(a / 10);
    b = Math.floor(b / 10);
  }
  return count;
}

/** Angka acak yang tidak bulat puluhan, karena 40 + 30 terlalu gratis. */
function nonRound(rng: Rng, min: number, max: number): number {
  let n = randInt(rng, min, max);
  while (n % 10 === 0) n = randInt(rng, min, max);
  return n;
}

function until<T>(make: () => T, accept: (value: T) => boolean): T {
  let value = make();
  while (!accept(value)) value = make();
  return value;
}

function addition(level: number, rng: Rng): Question {
  if (level === 1) return build('add', 1, randInt(rng, 2, 9), randInt(rng, 2, 9), 'add:1');
  if (level === 2) {
    const a = nonRound(rng, 11, 99);
    const b = randInt(rng, 2, 9);
    return build('add', 2, a, b, countCarries(a, b) ? 'add:2:carry' : 'add:2:plain');
  }
  const [min, max] = level === 3 ? [12, 99] : level === 4 ? [112, 999] : [1112, 9999];
  const [a, b] = until(
    () => [nonRound(rng, min, max), nonRound(rng, min, max)],
    ([x, y]) =>
      level === 3 ? (x % 10) + (y % 10) >= 10 : countCarries(x, y) >= (level === 4 ? 1 : 2),
  );
  return build('add', level, a, b, `add:${level}`);
}

function subtraction(level: number, rng: Rng): Question {
  if (level === 1) {
    const x = randInt(rng, 2, 9);
    const y = randInt(rng, 2, 9);
    return build('sub', 1, x + y, x, 'sub:1');
  }
  if (level === 2) {
    const a = nonRound(rng, 11, 99);
    const b = randInt(rng, 2, 9);
    return build('sub', 2, a, b, countBorrows(a, b) ? 'sub:2:borrow' : 'sub:2:plain');
  }
  const [min, max, gap] =
    level === 3 ? [12, 99, 2] : level === 4 ? [112, 999, 11] : [1112, 9999, 101];
  const [a, b] = until(
    () => [nonRound(rng, min, max), nonRound(rng, min, max)],
    ([x, y]) =>
      x - y >= gap &&
      (level === 3 ? x % 10 < y % 10 : countBorrows(x, y) >= (level === 4 ? 1 : 2)),
  );
  return build('sub', level, a, b, `sub:${level}`);
}

/** Pasangan faktor untuk kali dan bagi, aturannya sama per level. */
function factors(level: number, rng: Rng): [number, number] {
  if (level === 1) return [randInt(rng, 2, 5), randInt(rng, 2, 9)];
  if (level === 2) {
    return until<[number, number]>(
      () => [randInt(rng, 3, 9), randInt(rng, 3, 9)],
      ([x, y]) => Math.max(x, y) >= 6,
    );
  }
  if (level === 3) return [randInt(rng, 3, 9), nonRound(rng, 12, 99)];
  const [min, max] = level === 4 ? [11, 29] : [31, 99];
  return [nonRound(rng, min, max), nonRound(rng, min, max)];
}

const factKey = (x: number, y: number) => `mul:fact:${Math.min(x, y)}x${Math.max(x, y)}`;

function multiplication(level: number, rng: Rng): Question {
  const [x, y] = factors(level, rng);
  if (level <= 2) {
    const [a, b] = rng() < 0.5 ? [x, y] : [y, x];
    return build('mul', level, a, b, factKey(x, y));
  }
  if (level === 3) return build('mul', 3, y, x, `mul:3:${x}`);
  return build('mul', level, x, y, `mul:${level}`);
}

function division(level: number, rng: Rng): Question {
  // Dibangun terbalik dari pembagi dan hasil, jadi selalu bulat.
  const [divisor, quotient] = factors(level, rng);
  const dividend = divisor * quotient;
  const skill =
    level <= 2
      ? `div:fact:${dividend}/${divisor}`
      : level === 3
        ? `div:3:${divisor}`
        : `div:${level}`;
  return build('div', level, dividend, divisor, skill);
}

const MAKERS: Record<Op, (level: number, rng: Rng) => Question> = {
  add: addition,
  sub: subtraction,
  mul: multiplication,
  div: division,
};

export function generate(op: Op, level: number, rng: Rng = Math.random): Question {
  const clamped = Math.min(MAX_LEVEL, Math.max(1, Math.round(level)));
  return MAKERS[op](clamped, rng);
}

const SKILL_PATTERN =
  /^(?:(?:add|sub):(?:1|2:(?:carry|borrow|plain)|[345])|mul:(?:fact:[2-9]x[2-9]|3:[3-9]|[45])|div:(?:fact:\d{1,2}\/[2-9]|3:[3-9]|[45]))$/;

export const isSkill = (skill: string) => SKILL_PATTERN.test(skill);

/** Soal baru untuk satu skill tertentu. */
export function generateForSkill(skill: string, level: number, rng: Rng = Math.random): Question {
  const [op, kind, detail] = skill.split(':') as [Op, string, string | undefined];
  if (kind === 'fact' && detail) {
    if (op === 'mul') {
      const [x, y] = detail.split('x').map(Number);
      const [a, b] = rng() < 0.5 ? [x, y] : [y, x];
      return build('mul', level, a, b, skill);
    }
    const [dividend, divisor] = detail.split('/').map(Number);
    return build('div', level, dividend, divisor, skill);
  }
  let question = generate(op, level, rng);
  for (let tries = 0; question.skill !== skill && tries < 2000; tries++) {
    question = generate(op, level, rng);
  }
  return question;
}

const DIGITS = ['', '1 angka', '2 angka dan 1 angka', '2 angka', '3 angka', '4 angka'];

export function skillLabel(skill: string): string {
  const [op, kind, detail] = skill.split(':') as [Op, string, string | undefined];
  const name = OP_NAME[op];
  if (kind === 'fact' && detail) {
    return detail.replace('x', ' × ').replace('/', ' ÷ ');
  }
  if (op === 'add' || op === 'sub') {
    const base = `${name} ${DIGITS[Number(kind)]}`;
    if (detail === 'carry') return `${base}, menyimpan`;
    if (detail === 'borrow') return `${base}, meminjam`;
    if (detail === 'plain') return `${base}, tanpa ${op === 'add' ? 'menyimpan' : 'meminjam'}`;
    return base;
  }
  if (kind === '3') {
    return op === 'mul' ? `Kali 2 angka dengan ${detail}` : `Bagi dengan ${detail}, hasil 2 angka`;
  }
  const size = kind === '4' ? '11 sampai 29' : '31 sampai 99';
  return op === 'mul' ? `Kali dua bilangan ${size}` : `Bagi dengan pembagi ${size}`;
}
