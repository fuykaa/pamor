import { describe, expect, it } from 'vitest';
import {
  LETTERS,
  NBACK_SCORED,
  NBACK_TARGETS,
  addSession,
  digitSequence,
  emptyMemory,
  memoryTrend,
  nbackRound,
  nextN,
  nextSpan,
  nextWordCount,
  scoreNBack,
  scoreWords,
  spanAnswer,
  startSpan,
  wordList,
} from '../src/core/memory';
import { seededRng } from '../src/core/rng';
import { emptyData, parseData } from '../src/core/store';
import { WORDS } from '../src/core/words';

describe('digit span', () => {
  it('tanpa angka kembar berurutan', () => {
    const rng = seededRng(1);
    for (let i = 0; i < 500; i++) {
      const d = digitSequence(9, rng);
      expect(d).toHaveLength(9);
      expect(d.every((x, n) => x >= 0 && x <= 9 && x !== d[n - 1])).toBe(true);
    }
  });

  it('jawaban maju dan mundur, termasuk awalan nol', () => {
    expect(spanAnswer([0, 4, 7], false)).toBe('047');
    expect(spanAnswer([0, 4, 7], true)).toBe('740');
  });

  it('naik saat benar, selesai setelah gagal dua kali di panjang yang sama', () => {
    let s = nextSpan(startSpan(), true);
    expect(s).toEqual({ length: 4, fails: 0, best: 3, done: false });
    s = nextSpan(s, false);
    expect(s.done).toBe(false);
    s = nextSpan(s, true);
    expect(s).toMatchObject({ length: 5, fails: 0, best: 4 });
    s = nextSpan(nextSpan(s, false), false);
    expect(s).toMatchObject({ done: true, best: 4 });
  });
});

describe('N-back', () => {
  it('target tepat 6 dan tidak ada target tak sengaja', () => {
    const rng = seededRng(4);
    for (let n = 1; n <= 5; n++) {
      for (let i = 0; i < 300; i++) {
        const r = nbackRound(n, rng);
        expect(r.letters).toHaveLength(NBACK_SCORED + n);
        expect(r.targets.filter(Boolean)).toHaveLength(NBACK_TARGETS);
        r.letters.forEach((letter, at) => {
          expect(LETTERS).toContain(letter);
          expect(r.targets[at]).toBe(at >= n && letter === r.letters[at - n]);
        });
      }
    }
  });

  it('diam saja dan menekan terus sama-sama 50 persen', () => {
    const r = nbackRound(2, seededRng(8));
    expect(scoreNBack(r, r.letters.map(() => false)).accuracy).toBe(0.5);
    expect(scoreNBack(r, r.letters.map(() => true)).accuracy).toBe(0.5);
    expect(scoreNBack(r, r.targets).accuracy).toBe(1);
  });

  it('N naik hanya kalau salah paling banyak 1, turun kalau akurasi di bawah 70%', () => {
    expect([nextN(2, 1, 0), nextN(2, 0.92, 1), nextN(2, 0.93, 2), nextN(2, 0.75, 4), nextN(2, 0.6, 8)]).toEqual([
      3, 3, 2, 2, 1,
    ]);
    expect([nextN(1, 0, 20), nextN(9, 1, 0)]).toEqual([1, 9]);
  });

  it('skor N-back: satu terlewat atau satu salah pencet sama-sama dihitung satu kesalahan', () => {
    const r = nbackRound(2, seededRng(3));
    const missOne = [...r.targets];
    missOne[missOne.indexOf(true)] = false;
    const res = scoreNBack(r, missOne);
    expect(res.misses + res.falseAlarms).toBe(1);
    const extra = [...r.targets];
    extra[r.targets.findIndex((t, i) => !t && i >= r.n)] = true;
    const res2 = scoreNBack(r, extra);
    expect(res2.misses + res2.falseAlarms).toBe(1);
  });
});

describe('recall kata', () => {
  it('daftar kata baku: unik, huruf kecil, cukup banyak', () => {
    expect(new Set(WORDS).size).toBe(WORDS.length);
    expect(WORDS.every((w) => /^[a-z]+$/.test(w))).toBe(true);
    expect(WORDS.length).toBeGreaterThan(120);
  });

  it('satu daftar tidak berulang', () => {
    expect(new Set(wordList(20, seededRng(3))).size).toBe(20);
  });

  it('menilai tanpa peduli huruf besar, spasi, dan ulangan', () => {
    expect(scoreWords(['meja', 'kursi', 'topi'], [' Meja', 'meja', 'sapu'])).toEqual({
      recalled: ['meja'],
      missed: ['kursi', 'topi'],
      extra: ['sapu'],
    });
  });

  it('panjang daftar menyesuaikan', () => {
    // Lupa 2 kata tidak lagi naik; naik pun hanya satu kata.
    expect([nextWordCount(10, 10), nextWordCount(10, 9), nextWordCount(10, 8), nextWordCount(10, 4)]).toEqual([11, 11, 10, 8]);
    expect([nextWordCount(6, 0), nextWordCount(20, 20)]).toEqual([6, 20]);
  });
});

describe('catatan memori', () => {
  const t = new Date(2026, 11, 3, 10).getTime();

  it('memperbarui N dan panjang daftar', () => {
    let m = addSession(emptyMemory(), { t, kind: 'nback', level: 1, score: 0.92, errors: 1 });
    m = addSession(m, { t, kind: 'words', level: 8, score: 7 });
    expect([m.nback, m.words, m.sessions.length]).toEqual([2, 9, 2]);
    // Catatan N-back tanpa jumlah salah tidak pernah menaikkan N.
    expect(addSession(emptyMemory(), { t, kind: 'nback', level: 1, score: 1 }).nback).toBe(1);
  });

  it('tren mengambil yang terbaik per hari', () => {
    const sessions = [
      { t, kind: 'nback' as const, level: 2, score: 0.6 },
      { t, kind: 'nback' as const, level: 1, score: 1 },
      { t, kind: 'nback' as const, level: 2, score: 0.8 },
      { t, kind: 'span-f' as const, level: 5, score: 5 },
    ];
    expect(memoryTrend(sessions, 'nback')).toEqual([
      { date: '2026-12-03', value: 2, sessions: 3, accuracy: 0.8 },
    ]);
    expect(memoryTrend(sessions, 'span-f')[0].value).toBe(5);
  });

  it('data memori sebelum ada Kenalan tetap terbaca utuh', () => {
    const data = emptyData();
    data.memory = addSession(data.memory, { t, kind: 'words', level: 8, score: 7 });
    const old = JSON.parse(JSON.stringify(data));
    delete old.memory.names;
    delete old.memory.seen;
    expect(parseData(JSON.stringify(old)).memory).toEqual(data.memory);
  });

  it('data tanpa bagian memori tetap terbaca, isi aneh ditolak', () => {
    const old = emptyData() as unknown as Record<string, unknown>;
    delete old.memory;
    expect(parseData(JSON.stringify(old)).memory).toEqual(emptyMemory());
    const bad = { ...emptyData(), memory: { ...emptyMemory(), sessions: [{ t, kind: '<b>' }] } };
    expect(() => parseData(JSON.stringify(bad))).toThrow();
  });
});
