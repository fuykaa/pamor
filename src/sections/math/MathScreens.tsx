import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { DAILY_LENGTH, dayKey, isDailyDone, streak } from '../../core/daily';
import { LEVEL_INFO, MAX_LEVEL, OPS, OP_NAME, OP_SYMBOL, formatNumber } from '../../core/generator';
import { FORMATS, type Format } from '../../core/store';
import { Kbd, ModeButton, Notice, ResultLayout, goHome, seconds } from '../../app/common';
import { ignorable, useKeys } from '../../app/keys';
import { getData, show, useAppState } from '../../app/state';
import {
  DRILL_LENGTH,
  FORMAT_INFO,
  MODE_NAME,
  adoptLevels,
  advance,
  answerQuestion,
  answered,
  bestRush,
  customSettings,
  finish,
  saveCustom,
  score,
  start,
  toggleOp,
  type Play,
} from './play';

/* ---------- beranda ---------- */

export function MathHome() {
  const { data } = useAppState();
  const best = bestRush(data.ops);
  const today = data.dailies.find((d) => d.date === dayKey());
  const days = streak(data.dailies, dayKey());
  const dailyText = !today
    ? `${DAILY_LENGTH} soal campuran 4 operasi`
    : isDailyDone(today)
      ? `Hari ini selesai: ${today.correct} dari ${today.total}`
      : `Lanjutkan, ${today.total} dari ${DAILY_LENGTH} terjawab`;
  return (
    <>
      <section aria-labelledby="ops-title">
        <h2 id="ops-title">Operasi</h2>
        <div className="ops">
          {OPS.map((op, i) => {
            const level = data.adapt[op].level;
            return (
              <button
                key={op}
                className="op"
                data-action="toggle"
                data-op={op}
                aria-pressed={data.ops.includes(op)}
                onClick={() => toggleOp(op)}
              >
                <Kbd>{i + 1}</Kbd>
                <span className="symbol" aria-hidden="true">
                  {OP_SYMBOL[op]}
                </span>
                <span>{OP_NAME[op]}</span>
                <span className="level">
                  Level {level} dari {MAX_LEVEL}
                </span>
                <span className="about">{LEVEL_INFO[op][level - 1].about}</span>
                <span className="about">cth. {LEVEL_INFO[op][level - 1].example}</span>
              </button>
            );
          })}
        </div>
        <p className="rule muted">
          Level dinilai tiap 10 jawaban: naik kalau minimal 9 benar dan cukup cepat, turun kalau kurang dari 7 benar.
        </p>
      </section>
      <nav className="modes" aria-label="Mode latihan">
        <ModeButton
          primary
          hotkey="H"
          title="Daily"
          about={`${dailyText}${days ? `. Streak: ${days} hari` : ''}`}
          action="daily"
          onClick={() => start('daily')}
        />
        <ModeButton
          hotkey="R"
          title="Rush"
          about={`60 detik, sebanyak mungkin${best ? `. Rekor: ${best}` : ''}`}
          action="rush"
          onClick={() => start('rush')}
        />
        <ModeButton
          hotkey="D"
          title="Weakness drill"
          about={`${DRILL_LENGTH} soal, tanpa timer, dari yang sering salah atau lambat`}
          action="drill"
          onClick={() => start('drill')}
        />
        <ModeButton
          hotkey="C"
          title="Custom"
          about="Pilih sendiri operasi, level, dan lama latihan"
          action="custom"
          onClick={() => show({ name: 'custom' })}
        />
        <ModeButton
          hotkey="P"
          title="Progress"
          about="Grafik dari hari ke hari dan streak"
          action="progress"
          onClick={() => show({ name: 'progress' })}
        />
        <ModeButton
          hotkey="S"
          title="Statistik"
          about="Akurasi, waktu, dan cadangan data"
          action="stats"
          onClick={() => show({ name: 'stats' })}
        />
      </nav>
    </>
  );
}

/** Tombol beranda Math; true kalau tombolnya dipakai. */
export function mathHomeKey(event: KeyboardEvent, pressed: string): boolean {
  const mode = ({ h: 'daily', r: 'rush', d: 'drill' } as const)[pressed as 'h' | 'r' | 'd'];
  const index = ['1', '2', '3', '4'].indexOf(pressed);
  if (index >= 0) toggleOp(OPS[index]);
  else if (mode) {
    // Supaya huruf pintasan tidak ikut terketik ke kolom jawaban.
    event.preventDefault();
    start(mode);
  } else if (pressed === 'c') show({ name: 'custom' });
  else if (pressed === 'p') show({ name: 'progress' });
  else if (pressed === 's') show({ name: 'stats' });
  else return false;
  return true;
}

/* ---------- bermain ---------- */

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'hapus', '0', 'ok'] as const;
const MAX_DIGITS = 12;

export function PlayScreen({ play }: { play: Play }) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [value, setValue] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Di layar sentuh, keyboard bawaan ponsel diganti keypad sendiri yang selalu punya tombol OK.
  const touch = useMemo(() => window.matchMedia('(pointer: coarse)').matches, []);

  useEffect(() => {
    if (!play.durationMs) return;
    const timer = window.setInterval(() => {
      if (performance.now() >= play.endsAt) finish(play);
      else redraw();
    }, 100);
    return () => window.clearInterval(timer);
  }, [play]);

  function next() {
    const wasPaused = play.paused;
    if (!advance(play)) return;
    setValue('');
    // Setelah jeda, koreksi lama dibersihkan agar tidak tertukar dengan soal baru.
    if (wasPaused) setFeedback(null);
    input.current?.focus();
    redraw();
  }

  function submit() {
    if (play.paused) return next();
    const outcome = answerQuestion(play, input.current?.value ?? value);
    if (!outcome) return;
    setFeedback({ text: outcome.message, ok: outcome.ok });
    if (outcome.pause) {
      play.paused = true;
      redraw();
      return;
    }
    next();
  }

  function tap(key: (typeof KEYPAD)[number]) {
    if (key === 'ok') return submit();
    if (play.paused) return;
    if (key === 'hapus') setValue((v) => v.slice(0, -1));
    else setValue((v) => (v + key).slice(0, MAX_DIGITS));
  }

  useKeys((event) => {
    const pressed = event.key.toLowerCase();
    if (pressed === 'escape') goHome();
    else if (pressed === 'enter') {
      event.preventDefault();
      if (!event.repeat) submit();
    } else if (document.activeElement !== input.current && pressed !== 'tab') {
      input.current?.focus();
    }
  });

  const timed = !!play.durationMs;
  const left = timed ? Math.max(0, play.endsAt - performance.now()) : 0;
  // Saat jeda, nomor soal belum maju, sama seperti sebelum jawaban dikirim.
  const shownNumber = answered(play) + (play.paused ? 0 : 1);
  return (
    <>
      <div className="hud">
        <span>
          <span id="clock">{timed ? Math.ceil(left / 1000) : `${shownNumber} / ${play.limit}`}</span>
          {timed ? ' dtk' : ''}
        </span>
        <span id="level">
          {OP_NAME[play.question.op]} level {play.question.level}
        </span>
        <span>
          benar <span id="score">{score(play)}</span>
        </span>
      </div>
      {timed && (
        <div className="track">
          <div id="bar" style={{ transform: `scaleX(${left / play.durationMs!})` }} />
        </div>
      )}
      <div className="stage">
        <label htmlFor="answer" id="question">
          {play.question.text}
        </label>
        <input
          id="answer"
          ref={input}
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, MAX_DIGITS))}
          inputMode={touch ? 'none' : 'numeric'}
          readOnly={play.paused}
          autoComplete="off"
          spellCheck={false}
          maxLength={MAX_DIGITS}
          autoFocus
        />
        <p id="feedback" role="status" aria-live="polite" data-ok={feedback ? String(feedback.ok) : undefined}>
          {feedback?.text}
        </p>
        {touch && (
          <div className="keypad">
            {KEYPAD.map((key) => (
              <button
                key={key}
                className={key === 'ok' ? 'primary' : undefined}
                // Fokus tetap di kolom jawaban.
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => tap(key)}
              >
                {key === 'hapus' ? 'Hapus' : key === 'ok' ? (play.paused ? 'Lanjut' : 'OK') : key}
              </button>
            ))}
          </div>
        )}
      </div>
      {touch ? (
        // Ponsel tidak punya Esc, jadi berhenti lewat tombol.
        <p id="hint">
          <button data-action="home" onClick={goHome}>
            Berhenti
          </button>
        </p>
      ) : (
        <p id="hint" className="muted">
          {play.paused ? 'Enter untuk lanjut, Esc untuk berhenti' : 'Enter untuk jawab, Esc untuk berhenti'}
        </p>
      )}
    </>
  );
}

/* ---------- hasil ---------- */

interface MathResultProps {
  play: Play;
  best: number;
  previousBest: number;
  shownAt: number;
}

export function MathResult({ play, best, previousBest, shownAt }: MathResultProps) {
  const total = answered(play);
  const record =
    play.mode === 'rush'
      ? best > previousBest
        ? `Rekor baru. Sebelumnya ${previousBest}.`
        : `Rekor: ${best}.`
      : play.daily
        ? play.practice
          ? 'Latihan ulang. Hasil Daily hari ini tidak berubah.'
          : `Waktu total ${seconds(play.daily.ms)}. Streak: ${streak(getData().dailies, dayKey())} hari.`
        : play.mode === 'custom'
          ? 'Custom tidak mengubah level dan rekor.'
          : '';
  return (
    <ResultLayout
      title={`${MODE_NAME[play.mode]} selesai`}
      score={score(play)}
      unit={`benar dari ${total}`}
      note={record}
      againAction="again"
      shownAt={shownAt}
      onAgain={() => start(play.mode)}
    >
      <section>
        {play.missed.length ? (
          <>
            <h2>Yang terlewat</h2>
            <ul className="missed">
              {play.missed.map((q, i) => (
                <li key={i}>
                  {q.text} = <strong>{formatNumber(q.answer)}</strong>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="muted">{total ? 'Tidak ada yang salah.' : 'Belum ada soal yang dijawab.'}</p>
        )}
      </section>
    </ResultLayout>
  );
}

/* ---------- custom ---------- */

export function CustomScreen({ notice }: { notice?: string }) {
  const { data } = useAppState();
  const custom = customSettings();
  const update = (patch: Partial<typeof custom>) => saveCustom({ ...custom, ...patch });

  useKeys((event) => {
    if (ignorable(event)) return;
    const pressed = event.key.toLowerCase();
    if (pressed === 'escape') goHome();
    else if (pressed === 'enter') {
      event.preventDefault();
      start('custom');
    } else if (!(event.target instanceof HTMLSelectElement)) {
      const index = ['1', '2', '3', '4'].indexOf(pressed);
      if (index >= 0) {
        document.querySelector<HTMLInputElement>(`input[value="${OPS[index]}"]`)?.click();
      } else if (pressed === 'j') adoptLevels();
    }
  });

  return (
    <>
      <header>
        <h1>Custom</h1>
        <p className="muted">
          Masuk statistik. Tidak mengubah level dan rekor Rush. Soal di atas levelmu tidak masuk daftar kelemahan.
        </p>
      </header>
      <form id="custom-form" onSubmit={(e) => e.preventDefault()}>
        <fieldset>
          <legend>Operasi dan level</legend>
          {OPS.map((op, i) => (
            <div className="row" key={op}>
              <label>
                <Kbd>{i + 1}</Kbd>
                <input
                  type="checkbox"
                  name="op"
                  value={op}
                  checked={custom.ops.includes(op)}
                  onChange={(e) =>
                    update({ ops: OPS.filter((o) => (o === op ? e.target.checked : custom.ops.includes(o))) })
                  }
                />
                {OP_NAME[op]}
              </label>
              <select
                name={`level-${op}`}
                aria-label={`Level ${OP_NAME[op]}`}
                value={custom.levels[op]}
                onChange={(e) => update({ levels: { ...custom.levels, [op]: Number(e.target.value) } })}
              >
                {LEVEL_INFO[op].map((info, n) => (
                  <option key={n} value={n + 1}>
                    Level {n + 1} ({info.example})
                  </option>
                ))}
              </select>
              <span className="muted">level kamu: {data.adapt[op].level}</span>
            </div>
          ))}
        </fieldset>
        <fieldset>
          <legend>Lama latihan</legend>
          <div className="choices">
            {FORMATS.map((f: Format) => (
              <label key={f}>
                <input
                  type="radio"
                  name="format"
                  value={f}
                  checked={custom.format === f}
                  onChange={() => update({ format: f })}
                />
                {FORMAT_INFO[f].label}
              </label>
            ))}
          </div>
        </fieldset>
      </form>
      <Notice text={notice} />
      <div className="actions">
        <button className="primary" data-action="start-custom" onClick={() => start('custom')}>
          <Kbd>Enter</Kbd> Mulai
        </button>
        <button data-action="adopt" onClick={adoptLevels}>
          <Kbd>J</Kbd> Jadikan level saya
        </button>
        <button data-action="home" onClick={goHome}>
          <Kbd>Esc</Kbd> Beranda
        </button>
      </div>
    </>
  );
}
