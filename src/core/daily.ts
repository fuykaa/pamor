import { OPS, type Op } from './generator';
import { median, type Attempt } from './progress';
import { pick, type Rng } from './rng';

export const DAILY_LENGTH = 30;
export const MAX_DAILIES = 730;
export const TREND_DAYS = 30;

export interface Daily {
  /** Tanggal lokal, YYYY-MM-DD. */
  date: string;
  total: number;
  correct: number;
  ms: number;
  /** Banyaknya soal campuran per operasi, supaya porsinya seimbang walau dilanjutkan. */
  mixed: Record<Op, number>;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const dayKey = (date: Date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const dayNumber = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

export const emptyDaily = (date: string): Daily => ({
  date,
  total: 0,
  correct: 0,
  ms: 0,
  mixed: { add: 0, sub: 0, mul: 0, div: 0 },
});

export const isDailyDone = (daily: Daily) => daily.total >= DAILY_LENGTH;

/** Setiap soal ketiga diambil dari kelemahan: 10 dari 30. */
export const isWeakSlot = (index: number) => index % 3 === 2;

/** Operasi untuk soal campuran: acak di antara yang paling sedikit muncul. */
export function mixedOp(daily: Daily, rng: Rng = Math.random): Op {
  const least = Math.min(...OPS.map((op) => daily.mixed[op]));
  return pick(
    rng,
    OPS.filter((op) => daily.mixed[op] === least),
  );
}

export function addDailyAnswer(
  daily: Daily,
  op: Op,
  ok: boolean,
  ms: number,
  fromMix: boolean,
): Daily {
  return {
    ...daily,
    total: daily.total + 1,
    correct: daily.correct + (ok ? 1 : 0),
    ms: daily.ms + Math.round(ms),
    mixed: fromMix ? { ...daily.mixed, [op]: daily.mixed[op] + 1 } : daily.mixed,
  };
}

export function upsertDaily(list: Daily[], daily: Daily): Daily[] {
  return [...list.filter((d) => d.date !== daily.date), daily]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_DAILIES);
}

/** Banyaknya hari daily selesai dalam satu rangkaian. Boleh bolong satu hari. */
export function streak(list: Daily[], today: string): number {
  const days = list
    .filter(isDailyDone)
    .map((d) => dayNumber(d.date))
    .sort((a, b) => b - a);
  let previous = dayNumber(today);
  let count = 0;
  for (const day of days) {
    if (previous - day > 2) break;
    count++;
    previous = day;
  }
  return count;
}

export interface DayPoint {
  date: string;
  count: number;
  accuracy: number;
  /** null kalau hari itu tidak ada jawaban benar. */
  medianMs: number | null;
  level: number;
}

/**
 * Ringkasan per hari untuk satu operasi, dari Rush dan Daily saja.
 * Drill condong ke kelemahan dan Custom memakai level bebas, jadi tidak sebanding.
 */
export function trend(attempts: Attempt[], op: Op): DayPoint[] {
  const byDay = new Map<string, Attempt[]>();
  for (const a of attempts) {
    if (a.op !== op || (a.mode !== 'rush' && a.mode !== 'daily')) continue;
    const key = dayKey(new Date(a.t));
    const list = byDay.get(key);
    if (list) list.push(a);
    else byDay.set(key, [a]);
  }
  return [...byDay]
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
