// Tes Kraepelin versi latihan: jumlahkan dua angka bersebelahan, tulis digit terakhirnya,
// pindah lajur setiap 15 detik. Bukan alat ukur resmi; norma psikolog tidak ditiru.
import { dayKey, TREND_DAYS } from './daily';
import { randInt, type Rng } from './rng';

export const COLUMN_SECONDS = 15;
/** Lebih banyak dari yang sanggup dikerjakan dalam 15 detik, jadi lajur tidak pernah habis. */
export const COLUMN_DIGITS = 60;

export const KRAEPELIN_PRESETS = [
  { id: 'short', name: 'Singkat', columns: 10 },
  { id: 'medium', name: 'Sedang', columns: 25 },
  { id: 'full', name: 'Simulasi penuh', columns: 50 },
] as const;
export type KraepelinPreset = (typeof KRAEPELIN_PRESETS)[number]['id'];

export const presetColumns = (id: KraepelinPreset) => KRAEPELIN_PRESETS.find((p) => p.id === id)!.columns;

/** Satu lajur; indeks 0 paling bawah, dikerjakan ke atas seperti lembar tes. */
export function kraepelinColumn(rng: Rng = Math.random, length = COLUMN_DIGITS): number[] {
  return Array.from({ length }, () => randInt(rng, 0, 9));
}

/** Digit terakhir dari jumlah dua angka bersebelahan. */
export const pairAnswer = (column: number[], index: number) => (column[index] + column[index + 1]) % 10;

export interface KraepelinSession {
  t: number;
  preset: KraepelinPreset;
  /** Banyaknya jawaban di tiap lajur, berurutan. */
  counts: number[];
  /** Banyaknya jawaban salah di tiap lajur. */
  errors: number[];
}

export interface KraepelinData {
  sessions: KraepelinSession[];
  preset: KraepelinPreset;
  /** Bunyi saat pindah lajur. Getar di ponsel selalu ada. */
  sound: boolean;
}

export const MAX_KRAEPELIN_SESSIONS = 1000;

export const emptyKraepelin = (): KraepelinData => ({ sessions: [], preset: 'short', sound: true });

export function addKraepelinSession(data: KraepelinData, session: KraepelinSession): KraepelinData {
  return { ...data, sessions: [...data.sessions, session].slice(-MAX_KRAEPELIN_SESSIONS) };
}

/** Kemiringan garis lurus terbaik: perubahan jumlah jawaban per lajur. */
export function slope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((s, v) => s + v, 0) / n;
  let top = 0;
  let bottom = 0;
  values.forEach((v, x) => {
    top += (x - meanX) * (v - meanY);
    bottom += (x - meanX) ** 2;
  });
  return top / bottom;
}

export interface KraepelinSummary {
  total: number;
  wrong: number;
  /** Kecepatan: rata-rata jawaban per lajur. */
  speed: number;
  /** Ketelitian: bagian jawaban yang benar, 0..1. Tanpa jawaban dianggap 0. */
  accuracy: number;
  /** Keajegan: selisih lajur terbanyak dan tersedikit. Makin kecil makin stabil. */
  range: number;
  /** Ketahanan: perubahan jawaban per lajur dari awal ke akhir. Negatif berarti melambat. */
  trend: number;
}

export function summarize(session: Pick<KraepelinSession, 'counts' | 'errors'>): KraepelinSummary {
  const { counts, errors } = session;
  const total = counts.reduce((s, v) => s + v, 0);
  const wrong = errors.reduce((s, v) => s + v, 0);
  return {
    total,
    wrong,
    speed: counts.length ? total / counts.length : 0,
    accuracy: total ? (total - wrong) / total : 0,
    range: counts.length ? Math.max(...counts) - Math.min(...counts) : 0,
    trend: slope(counts),
  };
}

export interface KraepelinDay {
  date: string;
  speed: number;
  accuracy: number;
  sessions: number;
}

/** Kecepatan dan ketelitian per hari dari semua sesi hari itu, untuk Progress. */
export function kraepelinTrend(sessions: KraepelinSession[]): KraepelinDay[] {
  const days = new Map<string, KraepelinSession[]>();
  for (const s of sessions) {
    const key = dayKey(new Date(s.t));
    days.set(key, [...(days.get(key) ?? []), s]);
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-TREND_DAYS)
    .map(([date, list]) => {
      const all = summarize({ counts: list.flatMap((s) => s.counts), errors: list.flatMap((s) => s.errors) });
      return { date, speed: all.speed, accuracy: all.accuracy, sessions: list.length };
    });
}
