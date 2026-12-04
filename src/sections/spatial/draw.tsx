// Gambar soal spasial sebagai komponen SVG.
import type { CSSProperties, ReactNode } from 'react';
import { VIEW, apply, cubeViews, foldRegion, type Cell, type Fold, type Heights, type Hole, type Region } from '../../core/spatial';

const f = (n: number) => Math.round(n * 100) / 100;

/** Bentuk datar: dipusatkan pada titik beratnya, lalu dicerminkan dan diputar. */
export function FlatShape({ cells, mirrored, angle, label }: { cells: Cell[]; mirrored: boolean; angle: number; label: string }) {
  const cx = cells.reduce((sum, c) => sum + c[0], 0) / cells.length;
  const cy = cells.reduce((sum, c) => sum + c[1], 0) / cells.length;
  const radius = Math.max(...cells.map((c) => Math.hypot(c[0] - cx, c[1] - cy))) + 0.9;
  const size = f(radius * 2);
  return (
    <svg className="shape" viewBox={`${f(-radius)} ${f(-radius)} ${size} ${size}`} role="img" aria-label={label}>
      <g className="flat" transform={`rotate(${angle}) scale(${mirrored ? -1 : 1} 1)`}>
        {cells.map((c, i) => (
          <rect key={i} x={f(c[0] - cx - 0.5)} y={f(c[1] - cy - 0.5)} width="1" height="1" />
        ))}
      </g>
    </svg>
  );
}

const FACES: { normal: Cell; corners: Cell[] }[] = [0, 1, 2].flatMap((axis) =>
  [-1, 1].map((side) => {
    const [u, v] = [0, 1, 2].filter((i) => i !== axis);
    const corner = (du: number, dv: number) => {
      const c: Cell = [0, 0, 0];
      c[axis] = side / 2;
      c[u] = du / 2;
      c[v] = dv / 2;
      return c;
    };
    const normal: Cell = [0, 0, 0];
    normal[axis] = side;
    return { normal, corners: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)] };
  }),
);

/**
 * Susunan kubus: kubus terjauh digambar dulu, hanya sisi yang menghadap penonton.
 * Tanpa `fit`, skalanya tetap supaya dua gambar rotasi bisa dibandingkan; dengan `fit`, gambar memenuhi kotaknya.
 */
export function CubeShape({ cells, label, fit = false }: { cells: Cell[]; label: string; fit?: boolean }) {
  const centers = cells.map((c) => apply(VIEW, c));
  const middle = [0, 1].map(
    (i) => (Math.min(...centers.map((c) => c[i])) + Math.max(...centers.map((c) => c[i]))) / 2,
  );
  const order = cells.map((_, i) => i).sort((a, b) => centers[a][2] - centers[b][2]);
  const outline: number[][] = [];
  const polygons = order.flatMap((i) =>
    FACES.flatMap(({ normal, corners }, face) => {
      if (apply(VIEW, normal)[2] <= 0) return [];
      const [x, y, z] = cells[i];
      const hidden = cells.some((c) => c[0] === x + normal[0] && c[1] === y + normal[1] && c[2] === z + normal[2]);
      if (hidden) return [];
      const points = corners
        .map((c) => {
          const p = apply(VIEW, [x + c[0], y + c[1], z + c[2]]);
          outline.push([p[0] - middle[0], middle[1] - p[1]]);
          return `${f(p[0] - middle[0])},${f(middle[1] - p[1])}`;
        })
        .join(' ');
      // Tiga arah sisi diberi terang berbeda supaya kedalamannya terbaca.
      const shade = normal[1] ? 'top' : normal[0] ? 'side' : 'front';
      return [<polygon key={`${i}-${face}`} className={shade} points={points} />];
    }),
  );
  // Skala tetap, jadi ukuran kubus sama di kedua gambar.
  let box = '-4.5 -4.5 9 9';
  if (fit && outline.length) {
    const half = Math.max(...outline.flat().map(Math.abs)) + 0.2;
    box = `${f(-half)} ${f(-half)} ${f(half * 2)} ${f(half * 2)}`;
  }
  return (
    <svg className="shape" viewBox={box} role="img" aria-label={label}>
      {polygons}
    </svg>
  );
}

const Paper = ({ r }: { r: Region }) => (
  <rect className="paper" x={r.x0} y={r.y0} width={r.x1 - r.x0} height={r.y1 - r.y0} />
);

const Holes = ({ holes, grid }: { holes: Hole[]; grid: number }) =>
  holes.map(([x, y]) => <circle key={`${x},${y}`} className="hole" cx={x + 0.5} cy={y + 0.5} r={grid / 16} />);

function Sheet({ grid, label, children }: { grid: number; label: string; children: ReactNode }) {
  return (
    <svg
      className="sheet"
      viewBox={`${-grid * 0.03} ${-grid * 0.03} ${grid * 1.06} ${grid * 1.06}`}
      role="img"
      aria-label={label}
    >
      <rect className="outline" x="0" y="0" width={grid} height={grid} />
      {children}
    </svg>
  );
}

const FOLD_WORDS: Record<Fold, string> = {
  left: 'kiri ke kanan',
  right: 'kanan ke kiri',
  top: 'atas ke bawah',
  bottom: 'bawah ke atas',
};

/** Satu gambar per lipatan, lalu kertas terlipat dengan lubangnya. */
export function FoldSteps({ grid, folds, punched }: { grid: number; folds: Fold[]; punched: Hole[] }) {
  const regions = folds.reduce<Region[]>((all, fold) => [...all, foldRegion(all.at(-1)!, fold)], [
    { x0: 0, x1: grid, y0: 0, y1: grid },
  ]);
  return (
    <>
      {folds.map((fold, i) => {
        const r = regions[i];
        const mx = (r.x0 + r.x1) / 2;
        const my = (r.y0 + r.y1) / 2;
        const vertical = fold === 'left' || fold === 'right';
        // Panah dari bagian yang dilipat menuju sisa kertas.
        const dx = vertical ? ((r.x1 - r.x0) / 4) * (fold === 'left' ? 1 : -1) : 0;
        const dy = vertical ? 0 : ((r.y1 - r.y0) / 4) * (fold === 'top' ? 1 : -1);
        const head = grid / 14;
        const [ex, ey] = [mx + dx, my + dy];
        const [ux, uy] = [Math.sign(dx), Math.sign(dy)];
        return (
          <figure key={i}>
            <Sheet grid={grid} label={`Lipatan ${i + 1}: ${FOLD_WORDS[fold]}`}>
              <Paper r={r} />
              {vertical ? (
                <line className="crease" x1={mx} x2={mx} y1={r.y0} y2={r.y1} />
              ) : (
                <line className="crease" x1={r.x0} x2={r.x1} y1={my} y2={my} />
              )}
              <line className="arrow" x1={mx - dx} y1={my - dy} x2={ex} y2={ey} />
              <path
                className="arrow"
                d={`M${ex - ux * head - uy * head} ${ey - uy * head - ux * head} L${ex} ${ey} L${ex - ux * head + uy * head} ${ey - uy * head + ux * head}`}
              />
            </Sheet>
            <figcaption>
              {i + 1}. {FOLD_WORDS[fold]}
            </figcaption>
          </figure>
        );
      })}
      <figure>
        <Sheet grid={grid} label="Kertas terlipat dilubangi">
          <Paper r={regions.at(-1)!} />
          <Holes holes={punched} grid={grid} />
        </Sheet>
        <figcaption>Dilubangi</figcaption>
      </figure>
    </>
  );
}

export function Unfolded({ grid, holes, label }: { grid: number; holes: Hole[]; label: string }) {
  return (
    <Sheet grid={grid} label={label}>
      <Paper r={{ x0: 0, x1: grid, y0: 0, y1: grid }} />
      <Holes holes={holes} grid={grid} />
    </Sheet>
  );
}

/* ---------- tampak untuk hitung kubus ---------- */

/** Satu tampak: petak terisi diberi warna, sisi depan susunan ditandai garis tebal. */
function ViewGrid({
  cols,
  rows,
  filled,
  front,
  label,
}: {
  cols: number;
  rows: number;
  filled: (col: number, row: number) => boolean;
  front: 'bottom' | 'left' | null;
  label: string;
}) {
  const cells = Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) => [col, row]))
    .flat()
    .map(([col, row]) => (
      <rect key={`${col},${row}`} className={filled(col, row) ? 'block' : 'slot'} x={col} y={row} width="1" height="1" />
    ));
  return (
    <svg
      className="view"
      style={{ '--cols': cols } as CSSProperties}
      viewBox={`-0.12 -0.12 ${cols + 0.24} ${rows + 0.24}`}
      role="img"
      aria-label={label}
    >
      {cells}
      {front === 'bottom' && <line className="front-edge" x1="0" x2={cols} y1={rows} y2={rows} />}
      {front === 'left' && <line className="front-edge" x1="0" x2="0" y1="0" y2={rows} />}
    </svg>
  );
}

/** Tampak atas, depan, dan kanan. Ukuran petak sama di ketiganya supaya bisa dicocokkan. */
export function CubeViews({ heights, maxHeight }: { heights: Heights; maxHeight: number }) {
  const { top, front, side } = cubeViews(heights);
  const rows = heights.length;
  const cols = heights[0].length;
  return (
    <>
      <figure>
        <ViewGrid cols={cols} rows={rows} filled={(c, r) => top[r][c]} front="bottom" label="Tampak atas, sisi depan di bawah" />
        <figcaption>Atas</figcaption>
      </figure>
      <figure>
        <ViewGrid
          cols={cols}
          rows={maxHeight}
          filled={(c, y) => front[c] >= maxHeight - y}
          front={null}
          label="Tampak depan"
        />
        <figcaption>Depan</figcaption>
      </figure>
      <figure>
        {/* Dilihat dari kanan, sisi depan susunan ada di kiri gambar. */}
        <ViewGrid
          cols={rows}
          rows={maxHeight}
          filled={(j, y) => side[rows - 1 - j] >= maxHeight - y}
          front="left"
          label="Tampak kanan, sisi depan di kiri"
        />
        <figcaption>Kanan</figcaption>
      </figure>
    </>
  );
}
