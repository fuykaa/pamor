import { describe, expect, it } from 'vitest';
import {
  COLUMN_DIGITS,
  MAX_KRAEPELIN_SESSIONS,
  addKraepelinSession,
  emptyKraepelin,
  kraepelinColumn,
  kraepelinTrend,
  pairAnswer,
  presetColumns,
  slope,
  summarize,
} from '../src/core/kraepelin';
import { seededRng } from '../src/core/rng';
import { STORAGE_KEY, emptyData, loadData, parseData } from '../src/core/store';

describe('lajur Kraepelin', () => {
  it('berisi angka 0 sampai 9 sepanjang lajur', () => {
    const column = kraepelinColumn(seededRng(3));
    expect(column).toHaveLength(COLUMN_DIGITS);
    expect(column.every((d) => Number.isInteger(d) && d >= 0 && d <= 9)).toBe(true);
    expect(new Set(column).size).toBeGreaterThan(5);
  });

  it('jawaban adalah digit terakhir jumlah dua angka bersebelahan', () => {
    const column = [7, 5, 9, 1, 0, 0];
    expect([0, 1, 2, 3, 4].map((i) => pairAnswer(column, i))).toEqual([2, 4, 0, 1, 0]);
  });

  it('durasi: 10, 25, dan 50 lajur', () => {
    expect([presetColumns('short'), presetColumns('medium'), presetColumns('full')]).toEqual([10, 25, 50]);
  });
});

describe('hasil Kraepelin', () => {
  it('kecepatan, ketelitian, keajegan, ketahanan', () => {
    const s = summarize({ counts: [10, 12, 14, 16], errors: [0, 1, 0, 1] });
    expect(s.total).toBe(52);
    expect(s.wrong).toBe(2);
    expect(s.speed).toBe(13);
    expect(s.accuracy).toBeCloseTo(50 / 52);
    expect(s.range).toBe(6);
    expect(s.trend).toBeCloseTo(2);
  });

  it('melambat terbaca sebagai ketahanan negatif', () => {
    expect(summarize({ counts: [15, 14, 13, 12, 11], errors: [0, 0, 0, 0, 0] }).trend).toBeCloseTo(-1);
    expect(slope([8, 8, 8])).toBe(0);
    expect(slope([9])).toBe(0);
  });

  it('tanpa jawaban sama sekali tidak menghasilkan NaN', () => {
    const s = summarize({ counts: [0, 0], errors: [0, 0] });
    expect([s.speed, s.accuracy, s.range, s.trend]).toEqual([0, 0, 0, 0]);
  });

  it('tren per hari menggabungkan semua sesi hari itu', () => {
    const day = new Date(2026, 11, 4, 10).getTime();
    const days = kraepelinTrend([
      { t: day, preset: 'short', counts: [10, 10], errors: [0, 0] },
      { t: day + 3600_000, preset: 'short', counts: [20, 20], errors: [2, 2] },
      { t: day + 86_400_000, preset: 'short', counts: [12], errors: [0] },
    ]);
    expect(days.map((d) => [d.speed, d.sessions])).toEqual([
      [15, 2],
      [12, 1],
    ]);
    expect(days[0].accuracy).toBeCloseTo(56 / 60);
  });

  it('catatan sesi dibatasi', () => {
    let data = emptyKraepelin();
    for (let i = 0; i < MAX_KRAEPELIN_SESSIONS + 5; i++) {
      data = addKraepelinSession(data, { t: i, preset: 'short', counts: [1], errors: [0] });
    }
    expect(data.sessions).toHaveLength(MAX_KRAEPELIN_SESSIONS);
    expect(data.sessions[0].t).toBe(5);
  });
});

describe('penyimpanan Kraepelin', () => {
  it('data lama tanpa Kraepelin tetap terbaca', () => {
    const old = { ...emptyData() } as Record<string, unknown>;
    delete old.kraepelin;
    const data = parseData(JSON.stringify(old));
    expect(data.kraepelin).toEqual(emptyKraepelin());
  });

  it('sesi dan pengaturan tersimpan lalu terbaca lagi', () => {
    const data = emptyData();
    data.kraepelin = {
      preset: 'full',
      sound: false,
      sessions: [{ t: 1, preset: 'medium', counts: [12, 11], errors: [0, 1] }],
    };
    const store = new Map<string, string>([[STORAGE_KEY, JSON.stringify(data)]]);
    const loaded = loadData({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) });
    expect(loaded.error).toBeNull();
    expect(loaded.data.kraepelin).toEqual(data.kraepelin);
  });

  it('cadangan rusak ditolak', () => {
    const data = emptyData() as unknown as { kraepelin: Record<string, unknown> };
    data.kraepelin = { preset: 'aneh', sound: true, sessions: [] };
    expect(() => parseData(JSON.stringify(data))).toThrow();
    data.kraepelin = { preset: 'short', sound: true, sessions: [{ t: 1, preset: 'short', counts: [1, 2], errors: [0] }] };
    expect(() => parseData(JSON.stringify(data))).toThrow();
  });
});
