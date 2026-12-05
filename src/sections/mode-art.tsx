// Gambar kecil di kartu mode. Spasial memakai soal asli versi mini; Memori dan Logic memakai simbol,
// karena soal berbentuk teks tidak terbaca kalau diperkecil. Diacak sekali tiap beranda dibuka.
import { useState, type ReactNode } from 'react';
import { PEOPLE, type LogicKind } from '../core/logic';
import type { MemoryKind } from '../core/memory';
import { NAMES } from '../core/names';
import { pick } from '../core/rng';
import { countPuzzle, cubeShape, flatShape, type SpatialKind } from '../core/spatial';
import { WORDS } from '../core/words';
import { FACE_IDS, faceUrl } from './memory/faces';
import { CubeShape, CubeViews, FlatShape } from './spatial/draw';

const rand = Math.random;

function Art({ children, size }: { children: ReactNode; size?: 'wide' | 'widest' }) {
  return (
    <span className={size ? `art ${size}` : 'art'} aria-hidden="true">
      {children}
    </span>
  );
}

/* ---------- memori ---------- */

function Digits({ backward }: { backward: boolean }) {
  const [digits] = useState(() => [pick(rand, [2, 3, 4]), pick(rand, [5, 6, 7]), pick(rand, [8, 9, 1])]);
  const shown = backward ? [...digits].reverse() : digits;
  return (
    <Art size="wide">
      <span className="glyph">
        {backward && '← '}
        {shown.join(' ')}
        {!backward && ' →'}
      </span>
    </Art>
  );
}

function NBack() {
  const [[a, b]] = useState(() => {
    const first = pick(rand, ['K', 'R', 'S', 'T']);
    return [first, pick(rand, ['C', 'H', 'L', 'Q'])];
  });
  return (
    <Art size="wide">
      <svg viewBox="0 0 60 30">
        <path className="stroke" d="M10 12 Q30 -4 50 12" />
        <path className="stroke" d="M46 7 L50 12 L44 13" />
        {[a, b, a].map((letter, i) => (
          <text key={i} className="letter" x={10 + i * 20} y="26" textAnchor="middle">
            {letter}
          </text>
        ))}
      </svg>
    </Art>
  );
}

function Words() {
  const [words] = useState(() => [...WORDS].sort(() => rand() - 0.5).slice(0, 3));
  return (
    <Art size="wide">
      <span className="word-stack">
        {words.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </span>
    </Art>
  );
}

function Names() {
  const [person] = useState(() => ({ face: pick(rand, FACE_IDS), name: pick(rand, NAMES) }));
  return (
    <Art size="wide">
      <span className="name-card">
        <img src={faceUrl(person.face)} alt="" />
        <span>{person.name}</span>
      </span>
    </Art>
  );
}

export function memoryArt(kind: MemoryKind): ReactNode {
  if (kind === 'span-f') return <Digits backward={false} />;
  if (kind === 'span-b') return <Digits backward />;
  if (kind === 'nback') return <NBack />;
  if (kind === 'words') return <Words />;
  return <Names />;
}

/* ---------- logic ---------- */

function Knights() {
  return (
    <Art>
      <svg viewBox="0 0 64 34">
        <path className="stroke" d="M3 3 h24 a3 3 0 0 1 3 3 v12 a3 3 0 0 1 -3 3 h-15 l-5 5 v-5 h-4 a3 3 0 0 1 -3 -3 v-12 a3 3 0 0 1 3 -3 z" />
        <path className="stroke" d="M34 9 h24 a3 3 0 0 1 3 3 v12 a3 3 0 0 1 -3 3 h-4 v5 l-5 -5 h-15 a3 3 0 0 1 -3 -3 v-12 a3 3 0 0 1 3 -3 z" />
        <path className="stroke" d="M10 12 l4 4 l7 -8" />
        <path className="stroke" d="M42 14 l8 8 M50 14 l-8 8" />
      </svg>
    </Art>
  );
}

function Order() {
  const [people] = useState(() => [...PEOPLE].sort(() => rand() - 0.5).slice(0, 3));
  return (
    <Art size="wide">
      <span className="queue">
        {people.map((p, i) => (
          <span key={p} className={i === 0 ? 'first' : undefined}>
            {p[0]}
          </span>
        ))}
      </span>
    </Art>
  );
}

export const logicArt = (kind: LogicKind): ReactNode => (kind === 'knights' ? <Knights /> : <Order />);

/* ---------- spasial: soal asli, diperkecil ---------- */

function Rotate2D() {
  const [cells] = useState(() => flatShape(5, rand));
  const [angle] = useState(() => pick(rand, [0, 90, 180, 270]));
  return (
    <Art>
      <FlatShape cells={cells} mirrored={false} angle={angle} label="" />
    </Art>
  );
}

function Rotate3D() {
  const [cells] = useState(() => cubeShape(3, 6, rand));
  return (
    <Art>
      <CubeShape cells={cells} label="" fit />
    </Art>
  );
}

function Fold() {
  // Kertas dilipat kiri ke kanan, lalu dilubangi.
  return (
    <Art>
      <svg viewBox="-0.2 -0.2 4.4 4.4" className="sheet">
        <rect className="outline" x="0" y="0" width="4" height="4" />
        <rect className="paper" x="2" y="0" width="2" height="4" />
        <circle className="hole" cx="2.5" cy="1.5" r="0.3" />
        <circle className="hole" cx="3.5" cy="2.5" r="0.3" />
      </svg>
    </Art>
  );
}

function Count() {
  const [heights] = useState(() => countPuzzle(1, rand).heights);
  return (
    <Art size="widest">
      <span className="views mini">
        <CubeViews heights={heights} maxHeight={2} />
      </span>
    </Art>
  );
}

export function spatialArt(kind: SpatialKind): ReactNode {
  if (kind === 'rotate2d') return <Rotate2D />;
  if (kind === 'rotate3d') return <Rotate3D />;
  if (kind === 'fold') return <Fold />;
  return <Count />;
}

/* ---------- Kraepelin ---------- */

/** Potongan lajur tes koran: tiap dua angka bersebelahan dijumlahkan, yang ditulis digit terakhirnya. */
export function kraepelinArt(): ReactNode {
  const digits = [3, 8, 7];
  return (
    <Art size="wide">
      <svg viewBox="0 0 64 56">
        {digits.map((d, i) => (
          <text key={i} className="letter faint" x="16" y={13 + i * 18} textAnchor="middle">
            {d}
          </text>
        ))}
        {[0, 1].map((i) => (
          <g key={i}>
            <path className="stroke thin" d={`M24 ${8 + i * 18} q5 9 0 18`} />
            <text className="letter" x="42" y={22 + i * 18} textAnchor="middle">
              {(digits[i] + digits[i + 1]) % 10}
            </text>
          </g>
        ))}
      </svg>
    </Art>
  );
}
