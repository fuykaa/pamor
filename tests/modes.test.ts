import { describe, expect, it } from 'vitest';
import {
  DAILY_LENGTH,
  addDailyAnswer,
  dayKey,
  emptyDaily,
  isWeakSlot,
  mixedOp,
  streak,
  trend,
  upsertDaily,
  type Daily,
} from '../src/core/daily';
import { OPS, generate } from '../src/core/generator';
import { findWeaknesses, type Attempt } from '../src/core/progress';
import { seededRng } from '../src/core/rng';
import { emptyData, parseData, recordAttempt, setLevels } from '../src/core/store';

const done = (date: string): Daily => ({ ...emptyDaily(date), total: DAILY_LENGTH });

describe('daily', () => {
  it('berisi 20 soal campuran seimbang dan 10 dari kelemahan', () => {
    const rng = seededRng(2);
    let daily = emptyDaily('2026-12-03');
    let weak = 0;
    for (let i = 0; i < DAILY_LENGTH; i++) {
      const fromMix = !isWeakSlot(i);
      if (!fromMix) weak++;
      daily = addDailyAnswer(daily, fromMix ? mixedOp(daily, rng) : 'mul', true, 1000, fromMix);
    }
    expect(weak).toBe(10);
    expect(OPS.map((op) => daily.mixed[op])).toEqual([5, 5, 5, 5]);
    expect(daily).toMatchObject({ total: 30, correct: 30, ms: 30_000 });
  });

  it('satu catatan per tanggal', () => {
    const list = upsertDaily([done('2026-12-02')], emptyDaily('2026-12-03'));
    const again = upsertDaily(list, done('2026-12-03'));
    expect(again.map((d) => [d.date, d.total])).toEqual([
      ['2026-12-02', 30],
      ['2026-12-03', 30],
    ]);
  });

  it('streak boleh bolong satu hari, tidak dua', () => {
    const list = ['2026-11-25', '2026-11-28', '2026-11-30', '2026-12-01'].map(done);
    expect(streak(list, '2026-12-01')).toBe(3);
    expect(streak(list, '2026-12-03')).toBe(3);
    expect(streak(list, '2026-12-04')).toBe(0);
    expect(streak([emptyDaily('2026-12-03')], '2026-12-03')).toBe(0);
  });

  it('streak melewati pergantian tahun', () => {
    expect(streak([done('2026-12-31'), done('2027-01-01')], '2027-01-01')).toBe(2);
  });
});

describe('tren', () => {
  const at = (day: number, over: Partial<Attempt> = {}): Attempt => ({
    t: new Date(2026, 11, day, 23, 30).getTime(),
    op: 'add',
    level: 1,
    skill: 'add:1',
    ms: 2000,
    ok: true,
    mode: 'rush',
    ...over,
  });

  it('mengelompokkan per hari lokal, tanpa drill dan custom', () => {
    const points = trend(
      [
        at(1),
        at(1, { ok: false, ms: 9000 }),
        at(1, { mode: 'drill', ok: false }),
        at(1, { mode: 'custom', ok: false }),
        at(2, { mode: 'daily', level: 2, skill: 'add:2:plain', ok: false }),
      ],
      'add',
    );
    expect(points).toEqual([
      { date: '2026-12-01', count: 2, accuracy: 0.5, medianMs: 2000, level: 1 },
      { date: '2026-12-02', count: 1, accuracy: 0, medianMs: null, level: 2 },
    ]);
    expect(dayKey(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
  });
});

describe('custom dan data lama', () => {
  const question = generate('add', 1, seededRng(1));

  it('custom tidak ikut menilai level', () => {
    const data = recordAttempt(emptyData(), question, true, 500, 'custom');
    expect(data.attempts).toHaveLength(1);
    expect(data.adapt.add.window).toHaveLength(0);
    expect(recordAttempt(emptyData(), question, true, 500, 'daily').adapt.add.window).toHaveLength(1);
  });

  it('custom di atas level sekarang tidak masuk kelemahan', () => {
    const hard = generate('mul', 5, seededRng(3));
    const easy = generate('mul', 1, seededRng(4));
    let data = emptyData();
    data = recordAttempt(data, hard, false, 900, 'custom');
    data = recordAttempt(data, easy, false, 900, 'custom');
    const levels = { add: 1, sub: 1, mul: 1, div: 1 };
    expect(findWeaknesses(data.attempts, levels).map((w) => w.skill)).toEqual([easy.skill]);
    expect(findWeaknesses(data.attempts, { ...levels, mul: 5 })).toHaveLength(2);
    // Tanpa level, perilaku lama tetap: semua ikut.
    expect(findWeaknesses(data.attempts)).toHaveLength(2);
  });

  it('jadikan level saya hanya untuk operasi terpilih', () => {
    const next = setLevels(emptyData(), ['mul'], { add: 5, sub: 5, mul: 3, div: 5 });
    expect(next.adapt.mul).toEqual({ level: 3, window: [] });
    expect(next.adapt.add.level).toBe(1);
  });

  it('data versi sebelumnya tetap terbaca utuh', () => {
    const old = recordAttempt(emptyData(), question, true, 900, 'rush') as unknown as Record<string, unknown>;
    delete old.dailies;
    delete old.custom;
    const parsed = parseData(JSON.stringify(old));
    expect(parsed.attempts).toHaveLength(1);
    expect(parsed.dailies).toEqual([]);
    expect(parsed.custom).toBeNull();
  });

  it('menolak daily atau custom yang aneh', () => {
    const bad = (extra: object) => JSON.stringify({ ...emptyData(), ...extra });
    expect(() => parseData(bad({ dailies: [{ date: '<b>' }] }))).toThrow();
    expect(() => parseData(bad({ custom: { ops: ['add'], levels: {}, format: '60s' } }))).toThrow();
  });
});
