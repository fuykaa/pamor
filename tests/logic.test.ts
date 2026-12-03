import { describe, expect, it } from 'vitest';
import {
  PEOPLE,
  adaptLogic,
  addLogicAttempt,
  clueText,
  contradictions,
  emptyLogic,
  holds,
  knightsPuzzle,
  orderPuzzle,
  parseOrder,
  permutations,
  satisfies,
  solveKnights,
  solveOrder,
  statementText,
  type Statement,
} from '../src/core/logic';
import { seededRng } from '../src/core/rng';
import { emptyData, parseData } from '../src/core/store';

const LEVELS = [1, 2, 3, 4, 5];

describe('ksatria vs pembohong', () => {
  it('contoh klasik diselesaikan dengan benar', () => {
    // A: "B pembohong." B: "Kami sejenis."
    const statements: Statement[] = [
      { type: 'is', who: 1, knight: false },
      { type: 'same', a: 0, b: 1, same: true },
    ];
    expect(solveKnights(statements)).toEqual([[true, false]]);
    expect(contradictions(statements, [false, true])).toEqual([1]);
  });

  for (const level of LEVELS) {
    it(`level ${level}: solusi tepat satu`, () => {
      const rng = seededRng(level);
      for (let i = 0; i < 300; i++) {
        const p = knightsPuzzle(level, rng);
        const n = p.statements.length;
        // Dicek ulang tanpa memakai solver.
        let found = 0;
        for (let mask = 0; mask < 2 ** n; mask++) {
          const guess = p.statements.map((_, k) => !!(mask & (1 << k)));
          if (p.statements.every((s, k) => holds(s, guess) === guess[k])) {
            found++;
            expect(guess).toEqual(p.solution);
          }
        }
        expect(found).toBe(1);
        p.statements.forEach((s, speaker) => {
          expect(s.type === 'is' && s.who === speaker).toBe(false);
          const text = statementText(s, speaker);
          expect(text).not.toContain('undefined');
          expect(text).not.toContain(PEOPLE[speaker]);
        });
      }
    });
  }

  it('kalimatnya wajar', () => {
    expect(statementText({ type: 'same', a: 0, b: 2, same: false }, 2)).toBe(
      'Aku dan Andi berbeda jenis.',
    );
    expect(statementText({ type: 'exact', group: [0, 1, 2], count: 1, knight: false }, 0)).toBe(
      'Tepat satu di antara aku, Budi, dan Citra adalah pembohong.',
    );
  });
});

describe('puzzle urutan', () => {
  it('permutasi lengkap tanpa kembar', () => {
    expect(new Set(permutations(6).map((p) => p.join(''))).size).toBe(720);
  });

  for (const level of LEVELS) {
    it(`level ${level}: solusi tepat satu dan tidak ada petunjuk mubazir`, () => {
      const rng = seededRng(level + 10);
      for (let i = 0; i < 60; i++) {
        const p = orderPuzzle(level, rng);
        expect(solveOrder(p.people, p.clues)).toEqual([p.solution]);
        for (const clue of p.clues) {
          expect(satisfies(clue, p.solution)).toBe(true);
          expect(
            solveOrder(
              p.people,
              p.clues.filter((c) => c !== clue),
            ).length,
          ).toBeGreaterThan(1);
          expect(clueText(clue, p.people)).not.toContain('undefined');
        }
      }
    });
  }

  it('arti dan kalimat petunjuk selaras', () => {
    expect(satisfies({ type: 'behind', a: 1, b: 0 }, [0, 1, 2])).toBe(true);
    expect(clueText({ type: 'behind', a: 1, b: 0 }, 3)).toBe('Budi tepat di belakang Andi.');
    expect(clueText({ type: 'notAt', a: 1, position: 0 }, 4)).toBe('Budi bukan yang pertama.');
    expect(clueText({ type: 'notAt', a: 1, position: 2 }, 4)).toBe('Budi bukan urutan ke-3.');
    expect(clueText({ type: 'gap', a: 0, b: 2, between: 1 }, 4)).toBe(
      'Ada tepat satu orang di antara Andi dan Citra.',
    );
  });

  it('jarak terjauh tetap ditulis dengan kata', () => {
    expect(clueText({ type: 'gap', a: 0, b: 5, between: 4 }, 6)).toBe(
      'Ada tepat empat orang di antara Andi dan Fajar.',
    );
  });

  it('membaca jawaban inisial', () => {
    expect(parseOrder('c a-b', 3)).toEqual([2, 0, 1]);
    expect(parseOrder('CAA', 3)).toBeNull();
    expect(parseOrder('CA', 3)).toBeNull();
    expect(parseOrder('CAD', 3)).toBeNull();
  });
});

describe('level logic', () => {
  const run = (results: boolean[], start = 3) =>
    results.reduce(adaptLogic, { level: start, right: 0, wrong: 0 }).level;

  it('naik setelah 3 benar beruntun, turun setelah 2 salah beruntun', () => {
    expect(run([true, true, true])).toBe(4);
    expect(run([true, true, false, true, true])).toBe(3);
    expect(run([false, false])).toBe(2);
    expect(run([false, true, false])).toBe(3);
    expect(run([true, true, true], 5)).toBe(5);
    expect(run([false, false], 1)).toBe(1);
  });

  it('data lama tanpa logic tetap terbaca, isi aneh ditolak', () => {
    const old = emptyData() as unknown as Record<string, unknown>;
    delete old.logic;
    expect(parseData(JSON.stringify(old)).logic).toEqual(emptyLogic());
    const data = emptyData();
    data.logic = addLogicAttempt(data.logic, { t: 1, kind: 'order', level: 1, ms: 9e9, ok: true });
    expect(parseData(JSON.stringify(data)).logic.attempts[0].ms).toBe(600_000);
    const bad = { ...data, logic: { ...data.logic, attempts: [{ t: 1, kind: '<b>' }] } };
    expect(() => parseData(JSON.stringify(bad))).toThrow();
  });
});
