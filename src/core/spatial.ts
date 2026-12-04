import { dayKey, TREND_DAYS } from './daily';
import { shuffled } from './names';
import { median } from './progress';
import { pick, randInt, type Rng } from './rng';

export const SPATIAL_KINDS = ['rotate2d', 'rotate3d', 'fold', 'count'] as const;
export type SpatialKind = (typeof SPATIAL_KINDS)[number];

export const SPATIAL_NAME: Record<SpatialKind, string> = {
  rotate2d: 'Rotasi 2D',
  rotate3d: 'Rotasi 3D',
  fold: 'Lipat kertas',
  count: 'Hitung kubus',
};

export const SPATIAL_LEVELS = 5;
export const SPATIAL_SESSION = 10;

/** [x, y, z]; bentuk 2D memakai z = 0. */
export type Cell = [number, number, number];
export type Matrix = [Cell, Cell, Cell];

/* ---------- bentuk dan simetri ---------- */

export const apply = (m: Matrix, [x, y, z]: Cell): Cell => [
  m[0][0] * x + m[0][1] * y + m[0][2] * z,
  m[1][0] * x + m[1][1] * y + m[1][2] * z,
  m[2][0] * x + m[2][1] * y + m[2][2] * z,
];

const multiply = (a: Matrix, b: Matrix): Matrix =>
  a.map((row) =>
    [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]),
  ) as Matrix;

export const IDENTITY: Matrix = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
/** Putaran 90 derajat pada sumbu x, y (tegak), dan z. */
export const TURN_X: Matrix = [
  [1, 0, 0],
  [0, 0, -1],
  [0, 1, 0],
];
export const TURN_Y: Matrix = [
  [0, 0, 1],
  [0, 1, 0],
  [-1, 0, 0],
];
export const TURN_Z: Matrix = [
  [0, -1, 0],
  [1, 0, 0],
  [0, 0, 1],
];

function closure(generators: Matrix[]): Matrix[] {
  const found = new Map([[JSON.stringify(IDENTITY), IDENTITY]]);
  const queue = [IDENTITY];
  while (queue.length) {
    const m = queue.pop()!;
    for (const g of generators) {
      const next = multiply(g, m);
      // -0 dan 0 harus dianggap sama.
      const key = JSON.stringify(next.map((row) => row.map((v) => v + 0)));
      if (!found.has(key)) {
        found.set(key, next);
        queue.push(next);
      }
    }
  }
  return [...found.values()];
}

/** 24 cara memutar kubus. */
export const ROTATIONS_3D = closure([TURN_X, TURN_Y, TURN_Z]);
export const ROTATIONS_2D = closure([TURN_Z]);

/** Bentuk yang digeser ke titik asal, untuk dibandingkan. */
export function shapeKey(cells: Cell[]): string {
  const low = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i])));
  return cells
    .map((c) => c.map((v, i) => v - low[i]).join(','))
    .sort()
    .join(' ');
}

export const mirror = (cells: Cell[]): Cell[] => cells.map(([x, y, z]) => [-x + 0, y, z]);
export const rotate = (cells: Cell[], m: Matrix) => cells.map((c) => apply(m, c));

/** Tidak punya simetri putar, dan bayangan cerminnya tidak bisa diperoleh dengan memutar. */
export function isChiral(cells: Cell[], rotations: Matrix[]): boolean {
  const turned = new Set(rotations.map((m) => shapeKey(rotate(cells, m))));
  return turned.size === rotations.length && !turned.has(shapeKey(mirror(cells)));
}

const DIRECTIONS: Cell[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const add = (a: Cell, b: Cell): Cell => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const has = (cells: Cell[], c: Cell) => cells.some((d) => d[0] === c[0] && d[1] === c[1] && d[2] === c[2]);

/** Bentuk datar tersambung, diperiksa kiral. */
export function flatShape(size: number, rng: Rng): Cell[] {
  for (;;) {
    const cells: Cell[] = [[0, 0, 0]];
    while (cells.length < size) {
      const next = add(pick(rng, cells), DIRECTIONS[randInt(rng, 0, 3)]);
      if (!has(cells, next)) cells.push(next);
    }
    if (isChiral(cells, ROTATIONS_2D)) return cells;
  }
}

/** Rangkaian lengan kubus yang berbelok, seperti soal rotasi mental klasik. */
export function cubeShape(arms: number, size: number, rng: Rng): Cell[] {
  for (;;) {
    const lengths = Array(arms).fill(1);
    for (let extra = size - 1 - arms; extra > 0; extra--) lengths[randInt(rng, 0, arms - 1)]++;
    const cells: Cell[] = [[0, 0, 0]];
    let direction = pick(rng, DIRECTIONS);
    let ok = true;
    for (const length of lengths) {
      for (let step = 0; step < length && ok; step++) {
        const next = add(cells[cells.length - 1], direction);
        ok = !has(cells, next);
        if (ok) cells.push(next);
      }
      const previous = direction;
      direction = pick(
        rng,
        DIRECTIONS.filter((d) => d[0] * previous[0] + d[1] * previous[1] + d[2] * previous[2] === 0),
      );
    }
    if (ok && isChiral(cells, ROTATIONS_3D)) return cells;
  }
}

/* ---------- sudut pandang 3D ---------- */

const radians = (deg: number) => (deg * Math.PI) / 180;
const YAW = radians(35);
const PITCH = radians(28);

/** Putaran kamera: x ke kanan, y ke atas, z menuju penonton. */
export const VIEW: Matrix = [
  [Math.cos(YAW), 0, -Math.sin(YAW)],
  [-Math.sin(PITCH) * Math.sin(YAW), Math.cos(PITCH), -Math.sin(PITCH) * Math.cos(YAW)],
  [Math.cos(PITCH) * Math.sin(YAW), Math.sin(PITCH), Math.cos(PITCH) * Math.cos(YAW)],
];

/** Arah menuju penonton dalam koordinat benda. */
const TOWARD = VIEW[2];

function blocked(from: Cell, cube: Cell): boolean {
  let near = 1e-6;
  let far = Infinity;
  for (let i = 0; i < 3; i++) {
    const a = (cube[i] - 0.5 - from[i]) / TOWARD[i];
    const b = (cube[i] + 0.5 - from[i]) / TOWARD[i];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near < far;
}

/** Setiap kubus punya sisi yang kelihatan, supaya gambarnya tidak menyembunyikan informasi. */
export function allVisible(cells: Cell[]): boolean {
  return cells.every((cell) =>
    DIRECTIONS.some((normal) => {
      const facing = normal[0] * TOWARD[0] + normal[1] * TOWARD[1] + normal[2] * TOWARD[2];
      if (facing <= 0 || has(cells, add(cell, normal))) return false;
      const center: Cell = [cell[0] + normal[0] / 2, cell[1] + normal[1] / 2, cell[2] + normal[2] / 2];
      return !cells.some((other) => other !== cell && blocked(center, other));
    }),
  );
}

/* ---------- soal rotasi ---------- */

export interface Rotation2D {
  kind: 'rotate2d';
  level: number;
  cells: Cell[];
  mirrored: boolean;
  /** Derajat, tidak pernah 0. */
  angle: number;
}

const ROTATE_2D = [
  { size: 5, step: 90 },
  { size: 6, step: 90 },
  { size: 6, step: 45 },
  { size: 7, step: 15 },
  { size: 9, step: 15 },
];

export function rotation2d(level: number, rng: Rng = Math.random): Rotation2D {
  const { size, step } = ROTATE_2D[level - 1];
  return {
    kind: 'rotate2d',
    level,
    cells: flatShape(size, rng),
    mirrored: rng() < 0.5,
    angle: step * randInt(rng, 1, 360 / step - 1),
  };
}

export interface Rotation3D {
  kind: 'rotate3d';
  level: number;
  /** Gambar kiri dan kanan, sudah dalam orientasi yang ditampilkan. */
  left: Cell[];
  right: Cell[];
  mirrored: boolean;
}

const ROTATE_3D = [
  { arms: 3, size: 6, axes: 'upright' },
  { arms: 3, size: 8, axes: 'upright' },
  { arms: 4, size: 8, axes: 'single' },
  { arms: 4, size: 9, axes: 'any' },
  { arms: 4, size: 10, axes: 'any' },
] as const;

const power = (m: Matrix, times: number) =>
  Array.from({ length: times }).reduce<Matrix>((out) => multiply(m, out), IDENTITY);

export function rotation3d(level: number, rng: Rng = Math.random): Rotation3D {
  const { arms, size, axes } = ROTATE_3D[level - 1];
  for (;;) {
    const left = cubeShape(arms, size, rng);
    if (!allVisible(left)) continue;
    const mirrored = rng() < 0.5;
    const base = mirrored ? mirror(left) : left;
    // Beberapa percobaan sampai dapat orientasi yang terbaca jelas.
    for (let tries = 0; tries < 12; tries++) {
      const turn =
        axes === 'any'
          ? pick(rng, ROTATIONS_3D.slice(1))
          : power(axes === 'upright' ? TURN_Y : pick(rng, [TURN_X, TURN_Y, TURN_Z]), randInt(rng, 1, 3));
      const right = rotate(base, turn);
      if (allVisible(right) && shapeKey(right) !== shapeKey(left)) {
        return { kind: 'rotate3d', level, left, right, mirrored };
      }
    }
  }
}

/* ---------- lipat kertas ---------- */

/** Bagian kertas yang dilipat ke atas sisanya. */
export type Fold = 'left' | 'right' | 'top' | 'bottom';

export interface Region {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export type Hole = [number, number];

export interface FoldPuzzle {
  kind: 'fold';
  level: number;
  grid: number;
  folds: Fold[];
  /** Lubang pada kertas yang masih terlipat. */
  punched: Hole[];
  options: Hole[][];
  answer: number;
}

const FOLD_LEVELS = [
  { grid: 4, folds: 1, holes: 1 },
  { grid: 4, folds: 1, holes: 2 },
  { grid: 4, folds: 2, holes: 1 },
  { grid: 4, folds: 2, holes: 2 },
  { grid: 8, folds: 3, holes: 2 },
];

/** Sisa kertas setelah bagian `fold` dilipat ke sisi seberang. */
export function foldRegion(r: Region, fold: Fold): Region {
  const mx = (r.x0 + r.x1) / 2;
  const my = (r.y0 + r.y1) / 2;
  if (fold === 'left') return { ...r, x0: mx };
  if (fold === 'right') return { ...r, x1: mx };
  if (fold === 'top') return { ...r, y0: my };
  return { ...r, y1: my };
}

export const holesKey = (holes: Hole[]) =>
  holes
    .map((h) => h.join(','))
    .sort()
    .join(' ');

const unique = (holes: Hole[]) => [...new Map(holes.map((h) => [h.join(','), h])).values()];

/** Buka lipatan dari yang terakhir; tiap lubang tercermin pada garis lipat. */
export function unfold(grid: number, folds: Fold[], punched: Hole[], skip = -1): Hole[] {
  const regions: Region[] = [{ x0: 0, x1: grid, y0: 0, y1: grid }];
  for (const fold of folds) regions.push(foldRegion(regions[regions.length - 1], fold));
  let holes = punched;
  for (let i = folds.length - 1; i >= 0; i--) {
    if (i === skip) continue;
    const r = regions[i];
    const horizontal = folds[i] === 'left' || folds[i] === 'right';
    const mirrored = holes.map(
      ([x, y]): Hole => (horizontal ? [r.x0 + r.x1 - 1 - x, y] : [x, r.y0 + r.y1 - 1 - y]),
    );
    holes = unique([...holes, ...mirrored]);
  }
  return holes;
}

/**
 * Dua pengecoh adalah hasil bukaan dari posisi lubang yang lain: jumlah lubang dan simetrinya sama,
 * jadi tidak bisa dicoret hanya dengan menghitung. Satu lagi meniru kesalahan membuka lipatan.
 */
function distractors(
  grid: number,
  folds: Fold[],
  punched: Hole[],
  free: Hole[],
  rng: Rng,
): Hole[][] {
  const answer = unfold(grid, folds, punched);
  const seen = new Set([holesKey(answer)]);
  const chosen: Hole[][] = [];
  const offer = (holes: Hole[]) => {
    if (chosen.length < 3 && !seen.has(holesKey(holes))) {
      seen.add(holesKey(holes));
      chosen.push(holes);
    }
  };
  const elsewhere = () => unfold(grid, folds, shuffled(free, rng).slice(0, punched.length));

  for (let tries = 0; chosen.length < 2 && tries < 100; tries++) offer(elsewhere());
  const mistakes: Hole[][] = [
    // Lupa membuka salah satu lipatan.
    unfold(grid, folds, punched, randInt(rng, 0, folds.length - 1)),
    // Lubang digeser, bukan dicerminkan.
    unique([
      ...punched,
      ...punched.flatMap(([x, y]): Hole[] => [
        [(x + grid / 2) % grid, y],
        [x, (y + grid / 2) % grid],
      ]),
    ]),
  ];
  shuffled(mistakes, rng).forEach(offer);
  for (let tries = 0; chosen.length < 3 && tries < 100; tries++) offer(elsewhere());
  return chosen;
}

export function foldPuzzle(level: number, rng: Rng = Math.random): FoldPuzzle {
  const { grid, folds: count, holes } = FOLD_LEVELS[level - 1];
  for (;;) {
    let region: Region = { x0: 0, x1: grid, y0: 0, y1: grid };
    const folds: Fold[] = [];
    while (folds.length < count) {
      const choices: Fold[] = [];
      if (region.x1 - region.x0 > 1) choices.push('left', 'right');
      if (region.y1 - region.y0 > 1) choices.push('top', 'bottom');
      const fold = pick(rng, choices);
      folds.push(fold);
      region = foldRegion(region, fold);
    }
    const free: Hole[] = [];
    for (let x = region.x0; x < region.x1; x++) {
      for (let y = region.y0; y < region.y1; y++) free.push([x, y]);
    }
    const punched = shuffled(free, rng).slice(0, holes);
    const correct = unfold(grid, folds, punched);
    const wrong = distractors(grid, folds, punched, free, rng);
    if (wrong.length < 3) continue;
    const options = shuffled([correct, ...wrong], rng);
    return { kind: 'fold', level, grid, folds, punched, options, answer: options.indexOf(correct) };
  }
}

/* ---------- hitung kubus dari tiga tampak ---------- */

/**
 * Tinggi tumpukan kubus per petak lantai: heights[baris][kolom]. Baris 0 paling belakang,
 * kolom 0 paling kiri. Kubus selalu ditumpuk dari lantai, jadi tidak ada yang melayang.
 */
export type Heights = number[][];

export interface CubeViews {
  /** Tampak atas: petak lantai yang ada kubusnya. */
  top: boolean[][];
  /** Tampak depan: tumpukan tertinggi tiap kolom. */
  front: number[];
  /** Tampak kanan: tumpukan tertinggi tiap baris (baris 0 paling belakang). */
  side: number[];
}

export function cubeViews(h: Heights): CubeViews {
  return {
    top: h.map((row) => row.map((v) => v > 0)),
    front: h[0].map((_, c) => Math.max(...h.map((row) => row[c]))),
    side: h.map((row) => Math.max(...row)),
  };
}

const sameHeights = (a: Heights, b: Heights) => a.every((row, r) => row.every((v, c) => v === b[r][c]));

/**
 * Jawaban pasti satu kalau tidak ada susunan lain yang tiga tampaknya sama. Susunan apa pun yang cocok
 * tidak bisa lebih tinggi dari min(tampak depan, tampak kanan) di tiap petak, jadi cukup diperiksa:
 * susunan ini memang yang tertinggi itu, dan tiap tumpukan setinggi 2 atau lebih adalah satu-satunya
 * puncak di baris atau kolomnya (kalau diturunkan, salah satu tampak pasti berubah).
 */
export function hasOneCount(h: Heights): boolean {
  const { top, front, side } = cubeViews(h);
  const highest = top.map((row, r) => row.map((filled, c) => (filled ? Math.min(front[c], side[r]) : 0)));
  if (!sameHeights(h, highest)) return false;
  return h.every((row, r) =>
    row.every((v, c) => {
      if (v < 2) return true;
      const onlyInColumn = v === front[c] && h.filter((other) => other[c] === v).length === 1;
      const onlyInRow = v === side[r] && row.filter((x) => x === v).length === 1;
      return onlyInColumn || onlyInRow;
    }),
  );
}

export const cubeCount = (h: Heights) => h.flat().reduce((sum, v) => sum + v, 0);

/** Petak lantai menjadi kubus untuk digambar 3D: x ke kanan, y ke atas, z ke depan. */
export const heightCells = (h: Heights): Cell[] =>
  h.flatMap((row, r) => row.flatMap((v, c) => Array.from({ length: v }, (_, y): Cell => [c, y, r])));

export interface CountPuzzle {
  kind: 'count';
  level: number;
  heights: Heights;
  /** Tinggi gambar tampak depan dan kanan. */
  maxHeight: number;
  /** Empat angka berurutan; jawaban ada di posisi acak. */
  options: number[];
  answer: number;
}

const COUNT_LEVELS = [
  { cols: 3, rows: 2, height: 2 },
  { cols: 3, rows: 3, height: 2 },
  { cols: 3, rows: 3, height: 3 },
  { cols: 4, rows: 3, height: 3 },
  { cols: 4, rows: 4, height: 4 },
];

export function countPuzzle(level: number, rng: Rng = Math.random): CountPuzzle {
  const { cols, rows, height } = COUNT_LEVELS[level - 1];
  for (;;) {
    const random: Heights = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => (rng() < 0.3 ? 0 : randInt(rng, 1, height))),
    );
    // Ambil susunan tertinggi yang cocok dengan tampaknya; acak murni jarang punya jawaban pasti.
    const { top, front, side } = cubeViews(random);
    const heights = top.map((row, r) => row.map((filled, c) => (filled ? Math.min(front[c], side[r]) : 0)));
    const filled = heights.flat().filter((v) => v > 0).length;
    const tall = heights.flat().filter((v) => v >= 2).length;
    if (filled < Math.ceil((rows * cols) / 2) || tall < (level === 1 ? 1 : 2)) continue;
    if (Math.max(...heights.flat()) < height || !hasOneCount(heights)) continue;
    const count = cubeCount(heights);
    const first = Math.max(1, count - randInt(rng, 0, 3));
    const options = [0, 1, 2, 3].map((i) => first + i);
    return { kind: 'count', level, heights, maxHeight: height, options, answer: options.indexOf(count) };
  }
}

/* ---------- level dan catatan ---------- */

export interface SpatialAttempt {
  t: number;
  kind: SpatialKind;
  level: number;
  ms: number;
  ok: boolean;
}

export interface SpatialData {
  attempts: SpatialAttempt[];
  levels: Record<SpatialKind, number>;
}

export const MAX_SPATIAL_ATTEMPTS = 5000;
export const MAX_SPATIAL_MS = 120_000;

export const emptySpatial = (): SpatialData => ({
  attempts: [],
  levels: { rotate2d: 1, rotate3d: 1, fold: 1, count: 1 },
});

export function addSpatialAttempt(data: SpatialData, attempt: SpatialAttempt): SpatialData {
  const ms = Math.min(MAX_SPATIAL_MS, Math.max(0, Math.round(attempt.ms)));
  return { ...data, attempts: [...data.attempts, { ...attempt, ms }].slice(-MAX_SPATIAL_ATTEMPTS) };
}

/** Dinilai di akhir sesi: 9 atau 10 benar naik, 6 ke bawah turun. */
export function nextSpatialLevel(level: number, correct: number): number {
  if (correct >= 9) return Math.min(SPATIAL_LEVELS, level + 1);
  if (correct <= 6) return Math.max(1, level - 1);
  return level;
}

export function spatialTrend(attempts: SpatialAttempt[], kind: SpatialKind) {
  const days = new Map<string, SpatialAttempt[]>();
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
