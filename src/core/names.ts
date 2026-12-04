import { randInt, type Rng } from './rng';

export const FACES_MIN = 3;
export const FACES_MAX = 12;
export const FACES_START = 4;
/** Wajah yang baru dipakai dihindari, supaya satu wajah tidak cepat berganti nama. */
export const SEEN_LIMIT = 240;

/** Wajah yang tersedia semuanya tampak perempuan, jadi namanya nama perempuan. */
export const NAMES: readonly string[] = `
Ajeng Amel Anggi Anisa Aulia Ayu Bella Bunga Cahya Citra Clara Dewi Diah Dina Dinda Elsa Endah
Erna Farah Febri Gita Hana Hesti Indah Intan Ira Jihan Julia Kartika Kirana Laras Lestari Lia
Lina Maya Mega Melati Mira Nadia Nanda Novi Nurul Okta Puspa Putri Rani Ratih Ratna Rina Rini
Salsa Sari Sekar Sinta Siska Tari Tika Tiara Utami Vera Vina Wati Widya Winda Wulan Yanti Yuni
Zahra
`
  .trim()
  .split(/\s+/);

function take<T>(pool: T[], count: number, rng: Rng): T[] {
  return Array.from(
    { length: Math.min(count, pool.length) },
    () => pool.splice(randInt(rng, 0, pool.length - 1), 1)[0],
  );
}

export const shuffled = <T>(items: readonly T[], rng: Rng = Math.random) =>
  take([...items], items.length, rng);

export interface Person {
  face: string;
  name: string;
}

/** Pasangkan wajah (diutamakan yang belum baru dipakai) dengan nama yang berbeda-beda. */
export function makePeople(
  faces: readonly string[],
  seen: readonly string[],
  count: number,
  rng: Rng = Math.random,
): Person[] {
  const recent = new Set(seen);
  const fresh = faces.filter((f) => !recent.has(f));
  const pool = fresh.length >= count ? fresh : [...faces];
  const chosen = take(pool, count, rng);
  const names = take([...NAMES], chosen.length, rng);
  return chosen.map((face, i) => ({ face, name: names[i] }));
}

export const nameMatches = (typed: string, name: string) =>
  typed.trim().toLowerCase() === name.toLowerCase();

/**
 * Batas salah agar naik level di semua latihan memori (Kenalan, recall kata, N-back):
 * naik hanya kalau salah paling banyak 1.
 */
export const MEMORY_SLIPS = 1;

export function nextFaceCount(count: number, recalled: number): number {
  const share = recalled / count;
  if (count - recalled <= MEMORY_SLIPS) return Math.min(FACES_MAX, count + 1);
  if (share < 0.5) return Math.max(FACES_MIN, count - 1);
  return count;
}
