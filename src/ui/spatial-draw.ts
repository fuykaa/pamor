import {
  VIEW,
  apply,
  foldRegion,
  type Cell,
  type Fold,
  type Hole,
  type Region,
} from '../core/spatial';

const f = (n: number) => Math.round(n * 100) / 100;

/** Bentuk datar: dipusatkan pada titik beratnya, lalu dicerminkan dan diputar. */
export function flatSvg(cells: Cell[], mirrored: boolean, angle: number, label: string): string {
  const cx = cells.reduce((sum, c) => sum + c[0], 0) / cells.length;
  const cy = cells.reduce((sum, c) => sum + c[1], 0) / cells.length;
  const radius = Math.max(...cells.map((c) => Math.hypot(c[0] - cx, c[1] - cy))) + 0.9;
  const squares = cells
    .map((c) => `<rect x="${f(c[0] - cx - 0.5)}" y="${f(c[1] - cy - 0.5)}" width="1" height="1" />`)
    .join('');
  const size = f(radius * 2);
  return `<svg class="shape" viewBox="${f(-radius)} ${f(-radius)} ${size} ${size}" role="img" aria-label="${label}">
    <g class="flat" transform="rotate(${angle}) scale(${mirrored ? -1 : 1} 1)">${squares}</g>
  </svg>`;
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

/** Susunan kubus: kubus terjauh digambar dulu, hanya sisi yang menghadap penonton. */
export function cubeSvg(cells: Cell[], label: string): string {
  const centers = cells.map((c) => apply(VIEW, c));
  const middle = [0, 1].map(
    (i) => (Math.min(...centers.map((c) => c[i])) + Math.max(...centers.map((c) => c[i]))) / 2,
  );
  const order = cells.map((_, i) => i).sort((a, b) => centers[a][2] - centers[b][2]);
  const polygons = order
    .flatMap((i) =>
      FACES.map(({ normal, corners }) => {
        if (apply(VIEW, normal)[2] <= 0) return '';
        const [x, y, z] = cells[i];
        const hidden = cells.some(
          (c) => c[0] === x + normal[0] && c[1] === y + normal[1] && c[2] === z + normal[2],
        );
        if (hidden) return '';
        const points = corners
          .map((c) => {
            const p = apply(VIEW, [x + c[0], y + c[1], z + c[2]]);
            return `${f(p[0] - middle[0])},${f(middle[1] - p[1])}`;
          })
          .join(' ');
        // Tiga arah sisi diberi terang berbeda supaya kedalamannya terbaca.
        const shade = normal[1] ? 'top' : normal[0] ? 'side' : 'front';
        return `<polygon class="${shade}" points="${points}" />`;
      }),
    )
    .join('');
  // Skala tetap, jadi ukuran kubus sama di kedua gambar.
  return `<svg class="shape" viewBox="-4.5 -4.5 9 9" role="img" aria-label="${label}">${polygons}</svg>`;
}

const paper = (r: Region) =>
  `<rect class="paper" x="${r.x0}" y="${r.y0}" width="${r.x1 - r.x0}" height="${r.y1 - r.y0}" />`;

const dots = (holes: Hole[], grid: number) =>
  holes.map(([x, y]) => `<circle class="hole" cx="${x + 0.5}" cy="${y + 0.5}" r="${grid / 16}" />`).join('');

const sheet = (grid: number, body: string, label: string) =>
  `<svg class="sheet" viewBox="${-grid * 0.03} ${-grid * 0.03} ${grid * 1.06} ${grid * 1.06}" role="img" aria-label="${label}">
    <rect class="outline" x="0" y="0" width="${grid}" height="${grid}" />${body}
  </svg>`;

const FOLD_WORDS: Record<Fold, string> = {
  left: 'kiri ke kanan',
  right: 'kanan ke kiri',
  top: 'atas ke bawah',
  bottom: 'bawah ke atas',
};

/** Satu gambar per lipatan, lalu kertas terlipat dengan lubangnya. */
export function foldSteps(grid: number, folds: Fold[], punched: Hole[]): string {
  let region: Region = { x0: 0, x1: grid, y0: 0, y1: grid };
  const steps = folds.map((fold, i) => {
    const r = region;
    const next = foldRegion(r, fold);
    region = next;
    const mx = (r.x0 + r.x1) / 2;
    const my = (r.y0 + r.y1) / 2;
    const vertical = fold === 'left' || fold === 'right';
    const crease = vertical
      ? `<line class="crease" x1="${mx}" x2="${mx}" y1="${r.y0}" y2="${r.y1}" />`
      : `<line class="crease" x1="${r.x0}" x2="${r.x1}" y1="${my}" y2="${my}" />`;
    // Panah dari bagian yang dilipat menuju sisa kertas.
    const cx = (r.x0 + r.x1) / 2;
    const cy = (r.y0 + r.y1) / 2;
    const dx = vertical ? ((r.x1 - r.x0) / 4) * (fold === 'left' ? 1 : -1) : 0;
    const dy = vertical ? 0 : ((r.y1 - r.y0) / 4) * (fold === 'top' ? 1 : -1);
    const head = grid / 14;
    const [ex, ey] = [cx + dx, cy + dy];
    const [ux, uy] = [Math.sign(dx), Math.sign(dy)];
    const arrow = `<line class="arrow" x1="${cx - dx}" y1="${cy - dy}" x2="${ex}" y2="${ey}" />
      <path class="arrow" d="M${ex - ux * head - uy * head} ${ey - uy * head - ux * head} L${ex} ${ey} L${ex - ux * head + uy * head} ${ey - uy * head + ux * head}" />`;
    return `<figure>${sheet(grid, paper(r) + crease + arrow, `Lipatan ${i + 1}: ${FOLD_WORDS[fold]}`)}
      <figcaption>${i + 1}. ${FOLD_WORDS[fold]}</figcaption></figure>`;
  });
  steps.push(
    `<figure>${sheet(grid, paper(region) + dots(punched, grid), 'Kertas terlipat dilubangi')}
      <figcaption>Dilubangi</figcaption></figure>`,
  );
  return steps.join('');
}

export const unfolded = (grid: number, holes: Hole[], label: string) =>
  sheet(grid, paper({ x0: 0, x1: grid, y0: 0, y1: grid }) + dots(holes, grid), label);
