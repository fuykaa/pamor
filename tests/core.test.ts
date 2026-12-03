import { describe, expect, it } from 'vitest';
import {
  OPS,
  countBorrows,
  countCarries,
  generate,
  generateForSkill,
  isSkill,
  skillLabel,
} from '../src/core/generator';
import {
  DEFAULT_TARGET,
  adapt,
  findWeaknesses,
  freshQuestion,
  nextDrillQuestion,
  targetMs,
  type Adapt,
  type Attempt,
} from '../src/core/progress';
import { seededRng } from '../src/core/rng';
import {
  BROKEN_KEY,
  MAX_ANSWER_MS,
  STORAGE_KEY,
  emptyData,
  loadData,
  parseData,
  recordAttempt,
  saveData,
} from '../src/core/store';

const LEVELS = [1, 2, 3, 4, 5];
const SAMPLES = 2000;

describe('generator', () => {
  for (const op of OPS) {
    for (const level of LEVELS) {
      it(`${op} level ${level}: jawaban benar, bulat, tidak gratis`, () => {
        const rng = seededRng(level * 100 + OPS.indexOf(op));
        for (let i = 0; i < SAMPLES; i++) {
          const q = generate(op, level, rng);
          const expected = { add: q.a + q.b, sub: q.a - q.b, mul: q.a * q.b, div: q.a / q.b }[op];
          expect(q.answer).toBe(expected);
          expect(Number.isInteger(q.answer)).toBe(true);
          expect(q.answer).toBeGreaterThanOrEqual(2);
          expect(q.b).toBeGreaterThanOrEqual(2);
          expect(q.a).toBeGreaterThanOrEqual(2);
          expect(isSkill(q.skill), q.skill).toBe(true);
          expect(skillLabel(q.skill)).not.toContain('undefined');
        }
      });

      it(`${op} level ${level}: soal per skill tetap pada skill itu`, () => {
        const rng = seededRng(7);
        for (let i = 0; i < 100; i++) {
          const q = generate(op, level, rng);
          const again = generateForSkill(q.skill, level, rng);
          expect(again.skill).toBe(q.skill);
          expect(again.op).toBe(op);
          expect(Number.isInteger(again.answer)).toBe(true);
        }
      });
    }
  }

  it('level 3 ke atas selalu menyimpan atau meminjam', () => {
    const rng = seededRng(3);
    for (let i = 0; i < SAMPLES; i++) {
      for (const [level, min] of [[3, 1], [4, 1], [5, 2]]) {
        const add = generate('add', level, rng);
        const sub = generate('sub', level, rng);
        expect(countCarries(add.a, add.b)).toBeGreaterThanOrEqual(min);
        expect(countBorrows(sub.a, sub.b)).toBeGreaterThanOrEqual(min);
      }
    }
  });

  it('menghitung menyimpan dan meminjam berantai', () => {
    expect(countCarries(95, 7)).toBe(2);
    expect(countCarries(34, 5)).toBe(0);
    expect(countBorrows(100, 1)).toBe(2);
    expect(countBorrows(47, 5)).toBe(0);
  });
});

const attempt = (over: Partial<Attempt> = {}): Attempt => ({
  t: 1,
  op: 'mul',
  level: 2,
  skill: 'mul:fact:7x8',
  ms: 1500,
  ok: true,
  mode: 'rush',
  ...over,
});

function run(state: Adapt, results: boolean[], ms: number): Adapt {
  return results.reduce((s, ok) => adapt(s, ok, ms, 3000), state);
}

describe('penyesuaian level', () => {
  const start: Adapt = { level: 3, window: [] };
  const mix = (right: number) => Array.from({ length: 10 }, (_, i) => i < right);

  it('naik kalau akurat dan cepat', () => expect(run(start, mix(9), 2000).level).toBe(4));
  it('tetap kalau akurat tapi lambat', () => expect(run(start, mix(10), 5000).level).toBe(3));
  it('tetap pada 70 sampai 80 persen', () => expect(run(start, mix(7), 2000).level).toBe(3));
  it('turun kalau akurasi di bawah 70 persen', () =>
    expect(run(start, mix(6), 2000).level).toBe(2));
  it('tidak berubah sebelum 10 jawaban', () =>
    expect(run(start, mix(10).slice(0, 9), 100).level).toBe(3));
  it('berhenti di batas', () => {
    expect(run({ level: 5, window: [] }, mix(10), 100).level).toBe(5);
    expect(run({ level: 1, window: [] }, mix(0), 100).level).toBe(1);
  });

  it('batas cepat mengikuti datamu setelah 30 sampel, dalam batas wajar', () => {
    const many = (ms: number, n: number) => Array.from({ length: n }, () => attempt({ ms }));
    const base = DEFAULT_TARGET.mul[1];
    expect(targetMs('mul', 2, many(3000, 29))).toBe(base);
    expect(targetMs('mul', 2, many(3000, 30))).toBe(3000);
    expect(targetMs('mul', 2, many(60_000, 30))).toBe(base * 1.5);
    expect(targetMs('mul', 2, many(10, 30))).toBe(base * 0.5);
  });
});

describe('kelemahan', () => {
  it('memuat yang salah dan lambat, mengabaikan yang lancar', () => {
    const weak = findWeaknesses([
      attempt({ skill: 'mul:fact:2x3' }),
      attempt({ skill: 'mul:fact:7x8', ok: false }),
      attempt({ skill: 'mul:fact:6x9', ms: 9000 }),
    ]);
    expect(weak.map((w) => w.skill)).toEqual(['mul:fact:7x8', 'mul:fact:6x9']);
  });

  it('selalu salah tetap di atas selambat apa pun', () => {
    const weak = findWeaknesses([
      attempt({ skill: 'mul:fact:6x9', ms: 60_000 }),
      attempt({ skill: 'mul:fact:7x8', ok: false }),
    ]);
    expect(weak[0].skill).toBe('mul:fact:7x8');
  });

  it('hilang setelah 10 jawaban terakhir bersih', () => {
    const history = [attempt({ ok: false }), ...Array.from({ length: 10 }, () => attempt())];
    expect(findWeaknesses(history)).toEqual([]);
  });

  it('drill berisi sekitar 70 persen kelemahan', () => {
    const weak = findWeaknesses([
      attempt({ skill: 'mul:fact:7x8', ok: false }),
      attempt({ skill: 'mul:fact:6x9', ok: false }),
    ]);
    const rng = seededRng(11);
    const levels = { add: 3, sub: 3, mul: 4, div: 3 };
    let fromWeak = 0;
    for (let i = 0; i < 4000; i++) {
      const q = nextDrillQuestion(weak, levels, [...OPS], null, rng);
      if (q.skill.startsWith('mul:fact')) fromWeak++;
    }
    expect(fromWeak / 4000).toBeGreaterThan(0.66);
    expect(fromWeak / 4000).toBeLessThan(0.74);
  });

  it('drill menghormati operasi pilihan dan tidak mengulang skill beruntun', () => {
    const weak = findWeaknesses([attempt({ ok: false })]);
    const rng = seededRng(5);
    const levels = { add: 1, sub: 1, mul: 3, div: 1 };
    for (let i = 0; i < 200; i++) {
      expect(nextDrillQuestion(weak, levels, ['add'], null, rng).op).toBe('add');
      expect(nextDrillQuestion(weak, levels, ['mul'], 'mul:fact:7x8', rng).skill).not.toBe(
        'mul:fact:7x8',
      );
    }
  });

  it('freshQuestion menghindari soal yang baru muncul', () => {
    const rng = seededRng(9);
    const first = generate('add', 4, seededRng(9));
    const next = freshQuestion(() => generate('add', 4, rng), [first.text]);
    expect(next.text).not.toBe(first.text);
  });
});

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

describe('penyimpanan', () => {
  const question = generate('add', 1, seededRng(1));

  it('menyimpan lalu membaca lagi', () => {
    const storage = memory();
    const data = recordAttempt(emptyData(), question, true, 900, 'rush', 123);
    expect(saveData(storage, data)).toBeNull();
    expect(loadData(storage)).toEqual({ data, error: null });
  });

  it('membatasi waktu dan hanya menyesuaikan level yang sedang aktif', () => {
    const slow = recordAttempt(emptyData(), question, true, 999_999, 'drill');
    expect(slow.attempts[0].ms).toBe(MAX_ANSWER_MS);
    expect(slow.adapt.add.window).toHaveLength(1);
    const other = recordAttempt(emptyData(), generate('add', 3, seededRng(1)), true, 900, 'drill');
    expect(other.adapt.add.window).toHaveLength(0);
  });

  it('data rusak tidak hilang diam-diam', () => {
    const storage = memory({ [STORAGE_KEY]: '{bukan json' });
    const { data, error } = loadData(storage);
    expect(data).toEqual(emptyData());
    expect(error).toContain('tidak bisa dibaca');
    expect(storage.map.get(BROKEN_KEY)).toBe('{bukan json');
  });

  it('menolak impor dengan isi aneh', () => {
    const bad = recordAttempt(emptyData(), question, true, 900, 'rush');
    bad.attempts[0].skill = '<img src=x onerror=alert(1)>';
    expect(() => parseData(JSON.stringify(bad))).toThrow();
    expect(() => parseData('{"version":2}')).toThrow();
    expect(() => parseData(JSON.stringify({ ...emptyData(), ops: [] }))).toThrow();
  });

  it('melaporkan kegagalan simpan', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(saveData(full, emptyData())).toContain('gagal disimpan');
  });
});
