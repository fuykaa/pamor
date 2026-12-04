// Grafik dan tabel Progress untuk keempat bagian.
import { kraepelinTrend, type KraepelinSession } from '../../core/kraepelin';
import { useState, type ReactNode } from 'react';
import { DAILY_LENGTH, dayKey, streak, trend, type Daily, type DayPoint } from '../../core/daily';
import { OPS, OP_NAME } from '../../core/generator';
import { LOGIC_KINDS, LOGIC_NAME, logicTrend, type LogicAttempt } from '../../core/logic';
import { MEMORY_KINDS, MEMORY_NAME, memoryTrend, type MemoryKind, type MemorySession } from '../../core/memory';
import type { Attempt } from '../../core/progress';
import { SPATIAL_KINDS, SPATIAL_NAME, spatialTrend, type SpatialAttempt } from '../../core/spatial';
import { Kbd, goHome } from '../../app/common';
import { ignorable, useKeys } from '../../app/keys';
import { useAppState } from '../../app/state';

const W = 356;
const H = 140;
const LEFT = 38;
const RIGHT = 10;
const TOP = 32;
const BOTTOM = 22;

const shortDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
};
const num = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });
const when = (t: number) => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

interface Axis {
  min: number;
  max: number;
  tick: (v: number) => string;
}

interface Point {
  date: string;
  value: number | null;
  /** null: grafik ini tidak punya penanda level. */
  level: number | null;
  /** Teks saat titik disorot, tanpa tanggal. */
  tip: string;
}

function Chart({ points, title, label, axis }: { points: Point[]; title: string; label: string; axis: Axis }) {
  // Layar sentuh tidak punya hover: titik diketuk untuk menampilkan angkanya.
  const [active, setActive] = useState<number | null>(null);
  const plotW = W - LEFT - RIGHT;
  const plotH = H - TOP - BOTTOM;
  const step = points.length > 1 ? plotW / (points.length - 1) : 0;
  const x = (i: number) => (points.length > 1 ? LEFT + i * step : LEFT + plotW / 2);
  const y = (v: number) => TOP + plotH - ((v - axis.min) / (axis.max - axis.min)) * plotH;

  let path = '';
  let pen = 'M';
  points.forEach((p, i) => {
    if (p.value === null) {
      pen = 'M';
      return;
    }
    path += `${pen}${x(i)} ${y(p.value)} `;
    pen = 'L';
  });

  const hitWidth = Math.max(step, 16);
  const first = points[0].date;
  const last = points[points.length - 1].date;
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[axis.min, (axis.min + axis.max) / 2, axis.max].map((v) => (
          <g key={v}>
            <line className="grid" x1={LEFT} x2={W - RIGHT} y1={y(v)} y2={y(v)} />
            <text className="tick" x={LEFT - 6} y={y(v) + 3} textAnchor="end">
              {axis.tick(v)}
            </text>
          </g>
        ))}
        {/* Garis putus di hari level berubah: waktu yang melambat sesudahnya itu wajar. */}
        {points.map((p, i) => {
          if (p.level === null || (i > 0 && points[i - 1].level === p.level)) return null;
          // Di atas area plot supaya tidak tertimpa titik, dan dibalik di tepi kanan supaya tidak terpotong.
          const edge = x(i) > W - 30;
          return (
            <g key={`level-${i}`}>
              {i > 0 && <line className="level-line" x1={x(i)} x2={x(i)} y1={TOP} y2={TOP + plotH} />}
              <text className="tick" x={x(i)} y={TOP - 7} textAnchor={edge ? 'end' : 'start'}>
                L{p.level}
              </text>
            </g>
          );
        })}
        <path className="series" d={path} />
        {first === last ? (
          <text className="tick" x={x(0)} y={H - 6} textAnchor="middle">
            {shortDate(first)}
          </text>
        ) : (
          <>
            <text className="tick" x={LEFT} y={H - 6}>
              {shortDate(first)}
            </text>
            <text className="tick" x={W - RIGHT} y={H - 6} textAnchor="end">
              {shortDate(last)}
            </text>
          </>
        )}
        {points.map((p, i) => {
          const anchor = x(i) < W / 3 ? 'start' : x(i) > (W * 2) / 3 ? 'end' : 'middle';
          return (
            <g
              key={`point-${i}`}
              className={active === i ? 'point active' : 'point'}
              onPointerUp={(e) => {
                if (e.pointerType !== 'mouse') setActive(active === i ? null : i);
              }}
            >
              <rect x={x(i) - hitWidth / 2} y="0" width={hitWidth} height={H} fill="transparent" />
              <line className="cursor" x1={x(i)} x2={x(i)} y1={TOP} y2={TOP + plotH} />
              {p.value !== null && <circle className="dot" cx={x(i)} cy={y(p.value)} r="4" />}
              <text className="tip" x={x(i)} y="11" textAnchor={anchor}>
                {shortDate(p.date)}: {p.tip}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** Akurasi dan waktu tengah per hari untuk satu jenis latihan. */
function PairCharts({ name, points }: { name: string; points: DayPoint[] }) {
  if (points.length === 0) {
    return (
      <section>
        <h2>{name}</h2>
        <p className="muted">Belum ada data.</p>
      </section>
    );
  }
  const lowest = Math.min(...points.map((p) => p.accuracy)) * 100;
  const floor = Math.max(0, Math.min(50, Math.floor(lowest / 25) * 25));
  const times = points.flatMap((p) => (p.medianMs === null ? [] : [p.medianMs / 1000]));
  const ceiling = Math.max(2, Math.ceil(Math.max(0, ...times) / 2) * 2);
  const series = (value: (p: DayPoint) => number | null, read: (v: number) => string): Point[] =>
    points.map((p) => {
      const v = value(p);
      return {
        date: p.date,
        value: v,
        level: p.level,
        tip: `${v === null ? 'tidak ada' : read(v)}, level ${p.level}, ${p.count} soal`,
      };
    });
  return (
    <section>
      <h2>{name}</h2>
      <div className="charts">
        <Chart
          points={series(
            (p) => p.accuracy * 100,
            (v) => `${Math.round(v)}%`,
          )}
          title="Akurasi"
          label={`Akurasi ${name} per hari`}
          axis={{ min: floor, max: 100, tick: (v) => `${num(Math.round(v))}%` }}
        />
        <Chart
          points={series(
            (p) => (p.medianMs === null ? null : p.medianMs / 1000),
            (v) => `${num(v)} dtk`,
          )}
          title="Waktu tengah (detik)"
          label={`Waktu tengah ${name} per hari`}
          axis={{ min: 0, max: ceiling, tick: num }}
        />
      </div>
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <table>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([first, ...rest], i) => (
          <tr key={i}>
            <th scope="row">{first}</th>
            {rest.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const LEVEL_NOTE = <p className="muted">Garis putus menandai level berubah.</p>;

function KraepelinProgress({ sessions }: { sessions: KraepelinSession[] }) {
  const days = kraepelinTrend(sessions);
  if (days.length === 0) {
    return (
      <section>
        <h2>Kraepelin</h2>
        <p className="muted">Belum ada sesi Kraepelin.</p>
      </section>
    );
  }
  const fastest = Math.max(...days.map((d) => d.speed));
  const lowest = Math.min(...days.map((d) => d.accuracy)) * 100;
  const tip = (d: (typeof days)[number]) => `${d.sessions} sesi`;
  return (
    <section>
      <h2>Kraepelin</h2>
      <div className="charts">
        <Chart
          points={days.map((d) => ({ date: d.date, value: d.speed, level: null, tip: `${num(d.speed)} per lajur, ${tip(d)}` }))}
          title="Kecepatan (jawaban per lajur)"
          label="Kecepatan Kraepelin per hari"
          axis={{ min: 0, max: Math.max(5, Math.ceil(fastest / 5) * 5), tick: num }}
        />
        <Chart
          points={days.map((d) => ({
            date: d.date,
            value: d.accuracy * 100,
            level: null,
            tip: `${Math.round(d.accuracy * 100)}% benar, ${tip(d)}`,
          }))}
          title="Ketelitian"
          label="Ketelitian Kraepelin per hari"
          axis={{ min: Math.max(0, Math.min(50, Math.floor(lowest / 25) * 25)), max: 100, tick: (v) => `${num(Math.round(v))}%` }}
        />
      </div>
    </section>
  );
}

function MathProgress({ attempts, dailies, kraepelin }: { attempts: Attempt[]; dailies: Daily[]; kraepelin: KraepelinSession[] }) {
  const recent = dailies.slice(-7).reverse();
  const series = OPS.map((op) => ({ op, points: trend(attempts, op) }));
  const rows = series
    .flatMap(({ op, points }) => points.map((p) => ({ op, ...p })))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <section>
        <h2>Streak Daily</h2>
        <p className="score">
          {streak(dailies, dayKey())}
          <span className="muted"> hari</span>
        </p>
        <p className="muted">Boleh bolong satu hari.</p>
      </section>
      <section>
        <h2>7 Daily terakhir</h2>
        {recent.length ? (
          <Table
            head={['Tanggal', 'Benar', 'Dijawab', 'Waktu total']}
            rows={recent.map((d) => [shortDate(d.date), d.correct, `${d.total} / ${DAILY_LENGTH}`, `${num(d.ms / 1000)} dtk`])}
          />
        ) : (
          <p className="muted">Belum ada Daily. Mulai dari Daily di beranda.</p>
        )}
      </section>
      <KraepelinProgress sessions={kraepelin} />
      <p className="muted">Grafik operasi dihitung dari Rush dan Daily. Garis putus menandai level berubah.</p>
      {series.map(({ op, points }) => (
        <PairCharts key={op} name={OP_NAME[op]} points={points} />
      ))}
      {rows.length > 0 && (
        <details>
          <summary>Lihat sebagai tabel</summary>
          <Table
            head={['Tanggal', 'Operasi', 'Level', 'Soal', 'Akurasi', 'Waktu tengah']}
            rows={rows.map((r) => [
              shortDate(r.date),
              OP_NAME[r.op],
              r.level,
              r.count,
              `${Math.round(r.accuracy * 100)}%`,
              r.medianMs === null ? '-' : `${num(r.medianMs / 1000)} dtk`,
            ])}
          />
        </details>
      )}
    </>
  );
}

const MEMORY_AXIS: Record<MemoryKind, { title: string; step: number; unit: (v: number) => string }> = {
  'span-f': { title: 'Angka terpanjang', step: 4, unit: (v) => `${v} angka` },
  'span-b': { title: 'Angka terpanjang', step: 4, unit: (v) => `${v} angka` },
  nback: { title: 'N tertinggi', step: 2, unit: (v) => `${v}-back` },
  words: { title: 'Kata teringat', step: 4, unit: (v) => `${v} kata` },
  names: { title: 'Nama teringat', step: 4, unit: (v) => `${v} nama` },
};

function memoryResult(s: MemorySession) {
  if (s.kind === 'nback') return `${s.level}-back, ${Math.round(s.score * 100)}%`;
  if (s.kind === 'words') return `${s.score} dari ${s.level} kata`;
  if (s.kind === 'names') return `${s.score} dari ${s.level} nama`;
  return `${s.score} angka`;
}

function MemoryProgress({ sessions }: { sessions: MemorySession[] }) {
  const rows = sessions.slice(-10).reverse();
  return (
    <>
      <p className="muted">Hasil terbaik tiap hari.</p>
      <div className="charts">
        {MEMORY_KINDS.map((kind) => {
          const days = memoryTrend(sessions, kind);
          const axis = MEMORY_AXIS[kind];
          if (days.length === 0) {
            return (
              <div key={kind}>
                <h2>{MEMORY_NAME[kind]}</h2>
                <p className="muted">Belum ada data.</p>
              </div>
            );
          }
          const max = Math.max(axis.step, Math.ceil(Math.max(...days.map((d) => d.value)) / axis.step) * axis.step);
          const points: Point[] = days.map((d) => ({
            date: d.date,
            value: d.value,
            level: null,
            tip: `${axis.unit(d.value)}${d.accuracy === undefined ? '' : `, ${Math.round(d.accuracy * 100)}%`}, ${d.sessions} sesi`,
          }));
          return (
            <div key={kind}>
              <h2>{MEMORY_NAME[kind]}</h2>
              <Chart points={points} title={axis.title} label={`${MEMORY_NAME[kind]} per hari`} axis={{ min: 0, max, tick: num }} />
            </div>
          );
        })}
      </div>
      {rows.length > 0 && (
        <section>
          <h2>10 sesi terakhir</h2>
          <Table head={['Waktu', 'Latihan', 'Hasil']} rows={rows.map((s) => [when(s.t), MEMORY_NAME[s.kind], memoryResult(s)])} />
        </section>
      )}
    </>
  );
}

function LogicProgress({ attempts }: { attempts: LogicAttempt[] }) {
  const rows = attempts.slice(-10).reverse();
  return (
    <>
      {LEVEL_NOTE}
      {LOGIC_KINDS.map((kind) => (
        <PairCharts key={kind} name={LOGIC_NAME[kind]} points={logicTrend(attempts, kind)} />
      ))}
      {rows.length > 0 && (
        <section>
          <h2>10 soal terakhir</h2>
          <Table
            head={['Waktu', 'Latihan', 'Level', 'Hasil', 'Lama']}
            rows={rows.map((a) => [when(a.t), LOGIC_NAME[a.kind], a.level, a.ok ? 'Benar' : 'Salah', `${num(a.ms / 1000)} dtk`])}
          />
        </section>
      )}
    </>
  );
}

function SpatialProgress({ attempts }: { attempts: SpatialAttempt[] }) {
  return (
    <>
      {LEVEL_NOTE}
      {SPATIAL_KINDS.map((kind) => (
        <PairCharts key={kind} name={SPATIAL_NAME[kind]} points={spatialTrend(attempts, kind)} />
      ))}
    </>
  );
}

const TITLE = { math: 'math', memory: 'memori', logic: 'logic', spatial: 'spasial' };

export function ProgressScreen() {
  const { data, section } = useAppState();
  useKeys((event) => {
    if (!ignorable(event) && event.key === 'Escape') goHome();
  });
  return (
    <>
      <header>
        <h1>Progress {TITLE[section]}</h1>
      </header>
      {section === 'spatial' ? (
        <SpatialProgress attempts={data.spatial.attempts} />
      ) : section === 'memory' ? (
        <MemoryProgress sessions={data.memory.sessions} />
      ) : section === 'logic' ? (
        <LogicProgress attempts={data.logic.attempts} />
      ) : (
        <MathProgress attempts={data.attempts} dailies={data.dailies} kraepelin={data.kraepelin.sessions} />
      )}
      <div className="actions">
        <button data-action="home" onClick={goHome}>
          <Kbd>Esc</Kbd> Beranda
        </button>
      </div>
    </>
  );
}
