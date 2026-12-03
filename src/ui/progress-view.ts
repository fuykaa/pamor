import { DAILY_LENGTH, dayKey, streak, trend, type Daily, type DayPoint } from '../core/daily';
import { OPS, OP_NAME } from '../core/generator';
import {
  LOGIC_KINDS,
  LOGIC_NAME,
  logicTrend,
  type LogicAttempt,
} from '../core/logic';
import {
  SPATIAL_KINDS,
  SPATIAL_NAME,
  spatialTrend,
  type SpatialAttempt,
} from '../core/spatial';
import { MEMORY_KINDS, MEMORY_NAME, memoryTrend, type MemoryKind, type MemorySession } from '../core/memory';
import type { Attempt } from '../core/progress';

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
  /** Teks saat hover, tanpa tanggal. */
  tip: string;
}

function chart(points: Point[], title: string, label: string, axis: Axis): string {
  const plotW = W - LEFT - RIGHT;
  const plotH = H - TOP - BOTTOM;
  const step = points.length > 1 ? plotW / (points.length - 1) : 0;
  const x = (i: number) => (points.length > 1 ? LEFT + i * step : LEFT + plotW / 2);
  const y = (v: number) => TOP + plotH - ((v - axis.min) / (axis.max - axis.min)) * plotH;

  const grid = [axis.min, (axis.min + axis.max) / 2, axis.max]
    .map(
      (v) => `<line class="grid" x1="${LEFT}" x2="${W - RIGHT}" y1="${y(v)}" y2="${y(v)}" />
        <text class="tick" x="${LEFT - 6}" y="${y(v) + 3}" text-anchor="end">${axis.tick(v)}</text>`,
    )
    .join('');

  // Garis putus di hari level berubah: waktu yang melambat sesudahnya itu wajar.
  const marks = points
    .map((p, i) => {
      if (p.level === null || (i > 0 && points[i - 1].level === p.level)) return '';
      const line = i > 0 ? `<line class="level-line" x1="${x(i)}" x2="${x(i)}" y1="${TOP}" y2="${TOP + plotH}" />` : '';
      // Di atas area plot supaya tidak tertimpa titik, dan dibalik di tepi kanan supaya tidak terpotong.
      const edge = x(i) > W - 30;
      return `${line}<text class="tick" x="${x(i)}" y="${TOP - 7}" text-anchor="${edge ? 'end' : 'start'}">L${p.level}</text>`;
    })
    .join('');

  let path = '';
  let pen = 'M';
  points.forEach((p, i) => {
    const v = p.value;
    if (v === null) {
      pen = 'M';
      return;
    }
    path += `${pen}${x(i)} ${y(v)} `;
    pen = 'L';
  });

  const hitWidth = Math.max(step, 16);
  const dots = points
    .map((p, i) => {
      const v = p.value;
      const anchor = x(i) < W / 3 ? 'start' : x(i) > (W * 2) / 3 ? 'end' : 'middle';
      return `<g class="point">
        <rect x="${x(i) - hitWidth / 2}" y="0" width="${hitWidth}" height="${H}" fill="transparent" />
        <line class="cursor" x1="${x(i)}" x2="${x(i)}" y1="${TOP}" y2="${TOP + plotH}" />
        ${v === null ? '' : `<circle class="dot" cx="${x(i)}" cy="${y(v)}" r="4" />`}
        <text class="tip" x="${x(i)}" y="11" text-anchor="${anchor}">${shortDate(p.date)}: ${p.tip}</text>
      </g>`;
    })
    .join('');

  const first = points[0].date;
  const last = points[points.length - 1].date;
  const dates =
    first === last
      ? `<text class="tick" x="${x(0)}" y="${H - 6}" text-anchor="middle">${shortDate(first)}</text>`
      : `<text class="tick" x="${LEFT}" y="${H - 6}">${shortDate(first)}</text>
         <text class="tick" x="${W - RIGHT}" y="${H - 6}" text-anchor="end">${shortDate(last)}</text>`;

  return `<figure>
    <figcaption>${title}</figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
      ${grid}${marks}<path class="series" d="${path}" />${dates}${dots}
    </svg>
  </figure>`;
}

function pairCharts(name: string, points: DayPoint[]): string {
  if (points.length === 0) {
    return `<h2>${name}</h2><p class="muted">Belum ada data.</p>`;
  }
  const lowest = Math.min(...points.map((p) => p.accuracy)) * 100;
  const floor = Math.max(0, Math.min(50, Math.floor(lowest / 25) * 25));
  const times = points.flatMap((p) => (p.medianMs === null ? [] : [p.medianMs / 1000]));
  const ceiling = Math.max(2, Math.ceil(Math.max(0, ...times) / 2) * 2);

  const series = (value: (p: DayPoint) => number | null, read: (v: number) => string): Point[] =>
    points.map((p) => {
      const v = value(p);
      const reading = v === null ? 'tidak ada' : read(v);
      return {
        date: p.date,
        value: v,
        level: p.level,
        tip: `${reading}, level ${p.level}, ${p.count} soal`,
      };
    });

  return `<h2>${name}</h2>
    <div class="charts">
      ${chart(
        series(
          (p) => p.accuracy * 100,
          (v) => `${Math.round(v)}%`,
        ),
        'Akurasi',
        `Akurasi ${name} per hari`,
        { min: floor, max: 100, tick: (v) => `${num(Math.round(v))}%` },
      )}
      ${chart(
        series(
          (p) => (p.medianMs === null ? null : p.medianMs / 1000),
          (v) => `${num(v)} dtk`,
        ),
        'Waktu tengah (detik)',
        `Waktu tengah ${name} per hari`,
        { min: 0, max: ceiling, tick: num },
      )}
    </div>`;
}

export function logicProgressBody(attempts: LogicAttempt[]): string {
  const charts = LOGIC_KINDS.map(
    (kind) => `<section>${pairCharts(LOGIC_NAME[kind], logicTrend(attempts, kind))}</section>`,
  ).join('');
  const rows = attempts.slice(-10).reverse();
  const table = rows.length
    ? `<section><h2>10 soal terakhir</h2><table>
        <thead><tr><th scope="col">Waktu</th><th scope="col">Latihan</th><th scope="col">Level</th><th scope="col">Hasil</th><th scope="col">Lama</th></tr></thead>
        <tbody>${rows
          .map((a) => {
            const when = new Date(a.t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
            return `<tr><th scope="row">${when}</th><td>${LOGIC_NAME[a.kind]}</td><td>${a.level}</td>
              <td>${a.ok ? 'Benar' : 'Salah'}</td><td>${num(a.ms / 1000)} dtk</td></tr>`;
          })
          .join('')}</tbody>
      </table></section>`
    : '';
  return `<p class="muted">Garis putus menandai level berubah.</p>${charts}${table}`;
}

export function spatialProgressBody(attempts: SpatialAttempt[]): string {
  const charts = SPATIAL_KINDS.map(
    (kind) => `<section>${pairCharts(SPATIAL_NAME[kind], spatialTrend(attempts, kind))}</section>`,
  ).join('');
  return `<p class="muted">Garis putus menandai level berubah.</p>${charts}`;
}

const MEMORY_AXIS: Record<MemoryKind, { title: string; step: number; unit: (v: number) => string }> = {
  'span-f': { title: 'Angka terpanjang', step: 4, unit: (v) => `${v} angka` },
  'span-b': { title: 'Angka terpanjang', step: 4, unit: (v) => `${v} angka` },
  nback: { title: 'N tertinggi', step: 2, unit: (v) => `${v}-back` },
  words: { title: 'Kata teringat', step: 4, unit: (v) => `${v} kata` },
  names: { title: 'Nama teringat', step: 4, unit: (v) => `${v} nama` },
};

export function memoryProgressBody(sessions: MemorySession[]): string {
  const figures = MEMORY_KINDS.map((kind) => {
    const days = memoryTrend(sessions, kind);
    const axis = MEMORY_AXIS[kind];
    if (days.length === 0) {
      return `<div><h2>${MEMORY_NAME[kind]}</h2><p class="muted">Belum ada data.</p></div>`;
    }
    const max = Math.max(axis.step, Math.ceil(Math.max(...days.map((d) => d.value)) / axis.step) * axis.step);
    const points: Point[] = days.map((d) => ({
      date: d.date,
      value: d.value,
      level: null,
      tip: `${axis.unit(d.value)}${d.accuracy === undefined ? '' : `, ${Math.round(d.accuracy * 100)}%`}, ${d.sessions} sesi`,
    }));
    return `<div><h2>${MEMORY_NAME[kind]}</h2>
      ${chart(points, axis.title, `${MEMORY_NAME[kind]} per hari`, { min: 0, max, tick: num })}</div>`;
  }).join('');

  const rows = sessions.slice(-10).reverse();
  const table = rows.length
    ? `<section><h2>10 sesi terakhir</h2><table>
        <thead><tr><th scope="col">Waktu</th><th scope="col">Latihan</th><th scope="col">Hasil</th></tr></thead>
        <tbody>${rows
          .map((s) => {
            const result =
              s.kind === 'nback'
                ? `${s.level}-back, ${Math.round(s.score * 100)}%`
                : s.kind === 'words'
                  ? `${s.score} dari ${s.level} kata`
                  : s.kind === 'names'
                    ? `${s.score} dari ${s.level} nama`
                    : `${s.score} angka`;
            const when = new Date(s.t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
            return `<tr><th scope="row">${when}</th><td>${MEMORY_NAME[s.kind]}</td><td>${result}</td></tr>`;
          })
          .join('')}</tbody>
      </table></section>`
    : '';

  return `<p class="muted">Hasil terbaik tiap hari.</p><div class="charts">${figures}</div>${table}`;
}

export function progressBody(attempts: Attempt[], dailies: Daily[]): string {
  const days = streak(dailies, dayKey());
  const recent = dailies.slice(-7).reverse();
  const history = recent.length
    ? `<table>
        <thead><tr><th scope="col">Tanggal</th><th scope="col">Benar</th><th scope="col">Dijawab</th><th scope="col">Waktu total</th></tr></thead>
        <tbody>${recent
          .map(
            (d) => `<tr><th scope="row">${shortDate(d.date)}</th><td>${d.correct}</td>
              <td>${d.total} / ${DAILY_LENGTH}</td><td>${num(d.ms / 1000)} dtk</td></tr>`,
          )
          .join('')}</tbody>
      </table>`
    : '<p class="muted">Belum ada Daily. Tekan H di beranda.</p>';

  const series = OPS.map((op) => ({ op, points: trend(attempts, op) }));
  const rows = series
    .flatMap(({ op, points }) => points.map((p) => ({ op, ...p })))
    .sort((a, b) => b.date.localeCompare(a.date));
  const table = rows.length
    ? `<details>
        <summary>Lihat sebagai tabel</summary>
        <table>
          <thead><tr><th scope="col">Tanggal</th><th scope="col">Operasi</th><th scope="col">Level</th><th scope="col">Soal</th><th scope="col">Akurasi</th><th scope="col">Waktu tengah</th></tr></thead>
          <tbody>${rows
            .map(
              (r) => `<tr><th scope="row">${shortDate(r.date)}</th><td>${OP_NAME[r.op]}</td><td>${r.level}</td>
                <td>${r.count}</td><td>${Math.round(r.accuracy * 100)}%</td>
                <td>${r.medianMs === null ? '-' : `${num(r.medianMs / 1000)} dtk`}</td></tr>`,
            )
            .join('')}</tbody>
        </table>
      </details>`
    : '';

  return `
    <section>
      <h2>Streak Daily</h2>
      <p class="score">${days}<span class="muted"> hari</span></p>
      <p class="muted">Boleh bolong satu hari.</p>
    </section>
    <section><h2>7 Daily terakhir</h2>${history}</section>
    <p class="muted">Grafik dihitung dari Rush dan Daily. Garis putus menandai level berubah.</p>
    ${series.map(({ op, points }) => `<section>${pairCharts(OP_NAME[op], points)}</section>`).join('')}
    ${table}`;
}
