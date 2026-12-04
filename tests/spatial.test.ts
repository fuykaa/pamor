import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/core/rng';
import {
  ROTATIONS_2D,
  ROTATIONS_3D,
  TURN_Y,
  VIEW,
  addSpatialAttempt,
  allVisible,
  countPuzzle,
  cubeCount,
  cubeViews,
  hasOneCount,
  heightCells,
  emptySpatial,
  foldPuzzle,
  foldRegion,
  holesKey,
  mirror,
  nextSpatialLevel,
  rotate,
  rotation2d,
  rotation3d,
  shapeKey,
  unfold,
  type Cell,
  type Fold,
  type Heights,
  type Hole,
  type Region,
} from '../src/core/spatial';
import { emptyData, parseData } from '../src/core/store';

const LEVELS = [1, 2, 3, 4, 5];

function connected(cells: Cell[]): boolean {
  const reached = new Set([0]);
  for (const i of reached) {
    cells.forEach((c, j) => {
      const distance = [0, 1, 2].reduce((sum, k) => sum + Math.abs(c[k] - cells[i][k]), 0);
      if (distance === 1) reached.add(j);
    });
  }
  return reached.size === cells.length;
}
const turned = (cells: Cell[], rotations = ROTATIONS_3D) =>
  new Set(rotations.map((m) => shapeKey(rotate(cells, m))));

describe('simetri', () => {
  it('ada 4 putaran datar dan 24 putaran kubus', () => {
    expect(ROTATIONS_2D).toHaveLength(4);
    expect(ROTATIONS_3D).toHaveLength(24);
  });

  it('kamera adalah putaran murni', () => {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const dot = VIEW[i][0] * VIEW[j][0] + VIEW[i][1] * VIEW[j][1] + VIEW[i][2] * VIEW[j][2];
        expect(dot).toBeCloseTo(i === j ? 1 : 0);
      }
    }
  });

  it('kubus yang tertutup penuh terdeteksi', () => {
    const block: Cell[] = [];
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) block.push([x, y, z]);
    expect(allVisible(block)).toBe(false);
    expect(allVisible([[0, 0, 0], [1, 0, 0]])).toBe(true);
    expect(rotate([[1, 0, 0]], TURN_Y)[0].map((v) => v + 0)).toEqual([0, 0, -1]);
  });
});

describe('rotasi', () => {
  for (const level of LEVELS) {
    it(`level ${level}: jawaban 2D tidak ambigu`, () => {
      const rng = seededRng(level);
      for (let i = 0; i < 200; i++) {
        const p = rotation2d(level, rng);
        expect(connected(p.cells)).toBe(true);
        expect(turned(p.cells, ROTATIONS_2D).size).toBe(4);
        expect(turned(p.cells, ROTATIONS_2D).has(shapeKey(mirror(p.cells)))).toBe(false);
        expect(p.angle % 360).not.toBe(0);
      }
    });

    it(`level ${level}: jawaban 3D cocok dengan gambarnya`, () => {
      const rng = seededRng(level + 20);
      for (let i = 0; i < 80; i++) {
        const p = rotation3d(level, rng);
        expect(connected(p.left)).toBe(true);
        expect(connected(p.right)).toBe(true);
        expect(allVisible(p.left) && allVisible(p.right)).toBe(true);
        // Dua gambar bisa disamakan dengan memutar hanya kalau bukan cermin.
        expect(turned(p.left).has(shapeKey(p.right))).toBe(!p.mirrored);
        expect(turned(p.left).has(shapeKey(mirror(p.right)))).toBe(p.mirrored);
        expect(shapeKey(p.right)).not.toBe(shapeKey(p.left));
      }
    });
  }
});

/** Penguji mandiri: lipat setiap kotak kertas dan lihat apakah jatuh di lubang. */
function holesByFolding(grid: number, folds: Fold[], punched: Hole[]): Hole[] {
  const out: Hole[] = [];
  for (let sx = 0; sx < grid; sx++) {
    for (let sy = 0; sy < grid; sy++) {
      let [x, y] = [sx, sy];
      let r: Region = { x0: 0, x1: grid, y0: 0, y1: grid };
      for (const fold of folds) {
        const next = foldRegion(r, fold);
        if (x < next.x0 || x >= next.x1) x = r.x0 + r.x1 - 1 - x;
        if (y < next.y0 || y >= next.y1) y = r.y0 + r.y1 - 1 - y;
        r = next;
      }
      if (punched.some((h) => h[0] === x && h[1] === y)) out.push([sx, sy]);
    }
  }
  return out;
}

describe('lipat kertas', () => {
  it('contoh: lipat kiri lalu lubangi', () => {
    expect(holesKey(unfold(4, ['left'], [[2, 0]]))).toBe(holesKey([[2, 0], [1, 0]]));
  });

  for (const level of LEVELS) {
    it(`level ${level}: tepat satu pilihan benar`, () => {
      const rng = seededRng(level + 40);
      for (let i = 0; i < 300; i++) {
        const p = foldPuzzle(level, rng);
        const truth = holesKey(holesByFolding(p.grid, p.folds, p.punched));
        expect(p.options).toHaveLength(4);
        expect(new Set(p.options.map(holesKey)).size).toBe(4);
        expect(p.options.map(holesKey).indexOf(truth)).toBe(p.answer);
        // Menghitung lubang saja tidak cukup: minimal tiga pilihan berjumlah sama dengan jawaban.
        const size = p.options[p.answer].length;
        expect(p.options.filter((o) => o.length === size).length).toBeGreaterThanOrEqual(3);
        for (const [x, y] of p.options.flat()) {
          expect(x >= 0 && x < p.grid && y >= 0 && y < p.grid).toBe(true);
        }
      }
    });
  }
});

describe('hitung kubus', () => {
  it('tampak atas, depan, dan kanan', () => {
    const h: Heights = [
      [0, 2, 1],
      [3, 1, 0],
    ];
    expect(cubeViews(h)).toEqual({
      top: [
        [false, true, true],
        [true, true, false],
      ],
      front: [3, 2, 1],
      side: [2, 3],
    });
    expect(cubeCount(h)).toBe(7);
    expect(heightCells(h)).toHaveLength(7);
  });

  it('aturan jawaban pasti sama dengan mencoba semua susunan 3x3 setinggi 3', () => {
    // Kelompokkan semua 4^9 susunan menurut tiga tampaknya.
    const groups = new Map<string, number>();
    const all: Heights[] = [];
    for (let code = 0; code < 4 ** 9; code++) {
      const flat = Array.from({ length: 9 }, (_, i) => Math.floor(code / 4 ** i) % 4);
      const h = [flat.slice(0, 3), flat.slice(3, 6), flat.slice(6, 9)];
      const key = JSON.stringify(cubeViews(h));
      groups.set(key, (groups.get(key) ?? 0) + 1);
      all.push(h);
    }
    let unique = 0;
    for (const h of all) {
      const alone = groups.get(JSON.stringify(cubeViews(h))) === 1;
      expect(hasOneCount(h)).toBe(alone);
      if (alone) unique++;
    }
    expect(unique).toBeGreaterThan(100);
  }, 30_000);

  it('soal setiap level: jawaban pasti, ada di pilihan, pilihan berurutan', () => {
    const rng = seededRng(21);
    for (let level = 1; level <= 5; level++) {
      for (let i = 0; i < 40; i++) {
        const p = countPuzzle(level, rng);
        expect(hasOneCount(p.heights)).toBe(true);
        expect(p.options[p.answer]).toBe(cubeCount(p.heights));
        expect(p.options).toEqual(p.options.map((_, k) => p.options[0] + k));
        expect(Math.max(...p.heights.flat())).toBe(p.maxHeight);
      }
    }
  });

  it('jawaban tidak selalu di posisi yang sama', () => {
    const rng = seededRng(5);
    const spots = new Set(Array.from({ length: 60 }, () => countPuzzle(3, rng).answer));
    expect(spots.size).toBe(4);
  });
});

describe('level spasial', () => {
  it('dinilai per sesi', () => {
    expect([nextSpatialLevel(2, 10), nextSpatialLevel(2, 9), nextSpatialLevel(2, 7), nextSpatialLevel(2, 6)]).toEqual([3, 3, 2, 1]);
    expect([nextSpatialLevel(5, 10), nextSpatialLevel(1, 0)]).toEqual([5, 1]);
  });

  it('data lama tanpa spasial tetap terbaca, isi aneh ditolak', () => {
    const old = emptyData() as unknown as Record<string, unknown>;
    delete old.spatial;
    expect(parseData(JSON.stringify(old)).spatial).toEqual(emptySpatial());
    const data = emptyData();
    data.spatial = addSpatialAttempt(data.spatial, { t: 1, kind: 'fold', level: 1, ms: 9e9, ok: true });
    expect(parseData(JSON.stringify(data)).spatial.attempts[0].ms).toBe(120_000);
    const bad = { ...data, spatial: { ...data.spatial, levels: { rotate2d: 9, rotate3d: 1, fold: 1 } } };
    expect(() => parseData(JSON.stringify(bad))).toThrow();
  });
});
