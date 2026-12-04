// Kraepelin: layar siap (durasi dan bunyi), layar tes, dan layar hasil dengan kurva per lajur.
import { useEffect, useRef, useState } from 'react';
import {
  COLUMN_SECONDS,
  KRAEPELIN_PRESETS,
  addKraepelinSession,
  kraepelinColumn,
  pairAnswer,
  presetColumns,
  summarize,
  type KraepelinPreset,
  type KraepelinSession,
} from '../../core/kraepelin';
import { Kbd, ResultLayout, goHome } from '../../app/common';
import { ignorable, useKeys } from '../../app/keys';
import { nextGameId } from '../../app/screens';
import { commit, getData, show, useAppState } from '../../app/state';
import { PlayHint, TouchButton, useTouch } from '../../app/touch';

export const startKraepelin = () => show({ name: 'kraepelin', id: nextGameId() });

const num = (n: number, digits = 1) => n.toLocaleString('id-ID', { maximumFractionDigits: digits });

function setKraepelin(change: Partial<{ preset: KraepelinPreset; sound: boolean }>) {
  const data = getData();
  commit({ ...data, kraepelin: { ...data.kraepelin, ...change } });
}

/** Bunyi pendek saat pindah lajur. Konteks audio dibuat saat tombol Mulai ditekan, sesuai aturan browser. */
function beep(audio: AudioContext | null) {
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.0001, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.15);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.16);
}

export function KraepelinGame() {
  const touch = useTouch();
  const [audio, setAudio] = useState<AudioContext | null | undefined>(undefined);
  if (audio === undefined) return <KraepelinReady touch={touch} onStart={setAudio} />;
  return <KraepelinRun touch={touch} audio={audio} />;
}

/* ---------- siap ---------- */

function KraepelinReady({ touch, onStart }: { touch: boolean; onStart: (audio: AudioContext | null) => void }) {
  const { data } = useAppState();
  const { preset, sound } = data.kraepelin;

  function begin() {
    let audio: AudioContext | null = null;
    if (getData().kraepelin.sound && typeof AudioContext !== 'undefined') {
      try {
        audio = new AudioContext();
      } catch {
        audio = null;
      }
    }
    onStart(audio);
  }

  useKeys((event) => {
    if (event.key === 'Escape') return goHome();
    if (ignorable(event)) return;
    const index = ['1', '2', '3'].indexOf(event.key);
    if (index >= 0) setKraepelin({ preset: KRAEPELIN_PRESETS[index].id });
    else if (event.key.toLowerCase() === 'b') setKraepelin({ sound: !getData().kraepelin.sound });
    else if (event.key === 'Enter') {
      event.preventDefault();
      begin();
    }
  });

  return (
    <>
      <div className="hud">
        <span>Kraepelin</span>
        <span id="status">siap</span>
      </div>
      <div className="stage kraepelin-ready">
        <p className="instruction">
          Jumlahkan dua angka yang bersebelahan, dari bawah ke atas, lalu tulis <strong>digit terakhirnya</strong>.
          Contoh: 7 + 5 = 12, tulis <strong>2</strong>. Setiap {COLUMN_SECONDS} detik kamu pindah ke lajur berikutnya,
          selesai atau belum. Salah tidak ditandai sampai tes selesai.
        </p>
        <div className="presets" role="group" aria-label="Durasi">
          {KRAEPELIN_PRESETS.map((p, i) => (
            <button
              key={p.id}
              data-action="kraepelin-preset"
              data-preset={p.id}
              aria-pressed={preset === p.id}
              onClick={() => setKraepelin({ preset: p.id })}
            >
              <Kbd>{i + 1}</Kbd>
              <strong>{p.name}</strong>
              <span className="muted">
                {p.columns} lajur, ±{num((p.columns * COLUMN_SECONDS) / 60)} menit
              </span>
            </button>
          ))}
        </div>
        <button data-action="kraepelin-sound" aria-pressed={sound} onClick={() => setKraepelin({ sound: !sound })}>
          <Kbd>B</Kbd> Bunyi saat pindah lajur: {sound ? 'nyala' : 'mati'}
        </button>
        {touch && (
          <TouchButton action="kraepelin-begin" primary onPress={begin}>
            Mulai
          </TouchButton>
        )}
      </div>
      <PlayHint touch={touch} text="1 sampai 3 memilih durasi, B bunyi, Enter mulai, Esc batal" />
    </>
  );
}

/* ---------- tes ---------- */

/** Angka di atas dan di bawah pasangan aktif yang ikut tampil. */
const ABOVE = 5;
const BELOW = 3;

interface Progress {
  column: number;
  /** Indeks angka bawah dari pasangan yang sedang dikerjakan. */
  pos: number;
  /** Jawaban di lajur ini, sesuai urutan pasangan. */
  typed: number[];
}

function KraepelinRun({ touch, audio }: { touch: boolean; audio: AudioContext | null }) {
  const [preset] = useState(() => getData().kraepelin.preset);
  const total = presetColumns(preset);
  const [columns] = useState(() => Array.from({ length: total }, () => kraepelinColumn()));
  const [progress, setProgress] = useState<Progress>({ column: 0, pos: 0, typed: [] });
  const counts = useRef<number[]>(Array(total).fill(0));
  const errors = useRef<number[]>(Array(total).fill(0));
  const current = useRef(progress);
  current.current = progress;

  // Pindah lajur dihitung dari waktu mulai, jadi tidak bergeser walau timer terlambat.
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      const column = Math.floor((performance.now() - start) / (COLUMN_SECONDS * 1000));
      if (column === current.current.column) return;
      if (column >= total) {
        window.clearInterval(timer);
        const session: KraepelinSession = { t: Date.now(), preset, counts: counts.current, errors: errors.current };
        const data = getData();
        commit({ ...data, kraepelin: addKraepelinSession(data.kraepelin, session) });
        show({ name: 'kraepelin-result', session, shownAt: performance.now() });
        return;
      }
      beep(audio);
      navigator.vibrate?.(80);
      setProgress({ column, pos: 0, typed: [] });
    }, 50);
    return () => window.clearInterval(timer);
  }, [audio, preset, total]);

  // Tes tidak bisa dijeda: tab ditinggal berarti sesi batal.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) show({ name: 'home', notice: 'Sesi Kraepelin dibatalkan karena tab ditinggal.' });
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  useEffect(() => () => void audio?.close(), [audio]);

  function answer(digit: number) {
    const { column, pos, typed } = current.current;
    const digits = columns[column];
    if (pos >= digits.length - 1) return;
    counts.current[column]++;
    if (digit !== pairAnswer(digits, pos)) errors.current[column]++;
    const next = { column, pos: pos + 1, typed: [...typed, digit] };
    current.current = next;
    setProgress(next);
  }

  useKeys((event) => {
    if (event.key === 'Escape') return goHome();
    if (event.repeat) return;
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      answer(Number(event.key));
    }
  });

  const { column, pos, typed } = progress;
  const digits = columns[column];
  // Dari atas ke bawah: angka, lalu celah jawaban di antara angka itu dan angka di bawahnya.
  const rows = [];
  for (let i = pos + 1 + ABOVE; i >= pos - BELOW; i--) {
    rows.push(
      <span key={`d${i}`} className={i === pos || i === pos + 1 ? 'digit active' : 'digit'}>
        {i >= 0 && i < digits.length ? digits[i] : ''}
      </span>,
    );
    if (i > pos - BELOW) {
      const pair = i - 1;
      rows.push(
        <span key={`a${i}`} className={pair === pos ? 'slot active' : 'slot'}>
          {pair >= 0 && pair < pos ? typed[pair] : pair === pos ? '?' : ''}
        </span>,
      );
    }
  }

  return (
    <>
      <div className="hud">
        <span>Kraepelin</span>
        <span id="status">
          Lajur {column + 1} / {total}
        </span>
      </div>
      <div className="stage kraepelin-stage">
        <div key={column} className="column-timer" style={{ animationDuration: `${COLUMN_SECONDS}s` }} />
        <div key={`strip-${column}`} className="strip" aria-label={`Lajur ${column + 1}`}>
          {rows}
        </div>
        {touch && (
          <div className="keypad digits">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
              <button
                key={d}
                data-digit={d}
                onPointerDown={(e) => {
                  // Ketukan cepat: jawab saat jari menyentuh, bukan saat diangkat.
                  e.preventDefault();
                  answer(d);
                }}
              >
                {d}
              </button>
            ))}
          </div>
        )}
      </div>
      <PlayHint touch={touch} text="Ketik digit terakhir jumlahnya. Esc untuk berhenti (sesi tidak dicatat)" />
    </>
  );
}

/* ---------- hasil ---------- */

function Curve({ counts, errors }: { counts: number[]; errors: number[] }) {
  const W = 356;
  const H = 150;
  const [left, right, top, bottom] = [30, 8, 12, 22];
  const max = Math.max(5, Math.ceil(Math.max(...counts) / 5) * 5);
  const step = counts.length > 1 ? (W - left - right) / (counts.length - 1) : 0;
  const x = (i: number) => left + i * step;
  const y = (v: number) => top + (H - top - bottom) * (1 - v / max);
  return (
    <figure className="curve">
      <figcaption>Jawaban per lajur (titik merah: ada yang salah)</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Kurva jawaban per lajur">
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line className="grid" x1={left} x2={W - right} y1={y(v)} y2={y(v)} />
            <text className="tick" x={left - 6} y={y(v) + 3} textAnchor="end">
              {num(v)}
            </text>
          </g>
        ))}
        <polyline className="series" points={counts.map((c, i) => `${x(i)},${y(c)}`).join(' ')} />
        {errors.map((e, i) => (e > 0 ? <circle key={i} className="miss" cx={x(i)} cy={y(counts[i])} r="3.5" /> : null))}
        <text className="tick" x={left} y={H - 6}>
          lajur 1
        </text>
        <text className="tick" x={W - right} y={H - 6} textAnchor="end">
          {counts.length}
        </text>
      </svg>
    </figure>
  );
}

export function KraepelinResult({ session, shownAt }: { session: KraepelinSession; shownAt: number }) {
  const s = summarize(session);
  const name = KRAEPELIN_PRESETS.find((p) => p.id === session.preset)!.name;
  const flat = Math.abs(s.trend) < 0.05;
  const trend = flat ? 'stabil sampai akhir' : `${s.trend > 0 ? 'naik' : 'turun'} ${num(Math.abs(s.trend), 2)} per lajur`;
  return (
    <ResultLayout
      title="Kraepelin selesai"
      score={num(s.speed)}
      unit="jawaban per lajur"
      note={`${name}: ${session.counts.length} lajur, ${s.total} jawaban.`}
      againAction="kraepelin-again"
      shownAt={shownAt}
      onAgain={startKraepelin}
    >
      <div className="kraepelin-summary">
        <dl className="tiles">
          <div>
            <dt>Kecepatan</dt>
            <dd>{num(s.speed)}</dd>
            <span className="muted">jawaban per lajur</span>
          </div>
          <div>
            <dt>Ketelitian</dt>
            <dd>{s.total ? `${num(s.accuracy * 100, 0)}%` : '-'}</dd>
            <span className="muted">{s.wrong} salah</span>
          </div>
          <div>
            <dt>Keajegan</dt>
            <dd>{s.range}</dd>
            <span className="muted">makin kecil makin stabil</span>
          </div>
          <div>
            <dt>Ketahanan</dt>
            <dd>{flat ? '→' : s.trend > 0 ? '↗' : '↘'}</dd>
            <span className="muted">{trend}</span>
          </div>
        </dl>
        <Curve counts={session.counts} errors={session.errors} />
      </div>
      <p className="muted">Ini versi latihan. Penilaian resmi memakai norma dari psikolog dan tidak ditiru di sini.</p>
    </ResultLayout>
  );
}
