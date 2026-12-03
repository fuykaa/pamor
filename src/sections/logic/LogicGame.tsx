import { useRef, useState, type ReactNode } from 'react';
import {
  LOGIC_NAME,
  PEOPLE,
  SESSION_LENGTH,
  addLogicAttempt,
  clueText,
  contradictions,
  knightsPuzzle,
  orderPuzzle,
  parseOrder,
  satisfies,
  statementText,
  type KnightsPuzzle,
  type LogicAttempt,
  type LogicKind,
  type OrderPuzzle,
} from '../../core/logic';
import { Kbd } from '../../app/common';
import { nextGameId } from '../../app/screens';
import { commit, getData, show } from '../../app/state';
import { TouchButton, useTouch } from '../../app/touch';
import { PuzzleFrame, usePuzzleKeys } from '../puzzle';

export interface LogicResult {
  kind: LogicKind;
  correct: number;
  attempts: LogicAttempt[];
}

export function startLogic(kind: LogicKind) {
  show({ name: 'logic', id: nextGameId(), kind });
}

const makePuzzle = (kind: LogicKind) => {
  const level = getData().logic.levels[kind].level;
  return kind === 'knights' ? knightsPuzzle(level) : orderPuzzle(level);
};

type Verdict = { ok: boolean; body: ReactNode } | null;

interface RoundProps {
  number: number;
  touch: boolean;
  last: boolean;
  /** Dicatat per soal, jadi berhenti di tengah tidak menghapus yang sudah dijawab. */
  onAnswer: (ok: boolean, ms: number) => void;
  onNext: () => void;
}

export function LogicGame({ kind }: { kind: LogicKind }) {
  const touch = useTouch();
  const [round, setRound] = useState(() => ({ number: 1, puzzle: makePuzzle(kind) }));
  const done = useRef<LogicAttempt[]>([]);

  function onAnswer(ok: boolean, ms: number) {
    const attempt = { t: Date.now(), kind, level: round.puzzle.level, ms, ok };
    done.current.push(attempt);
    commit({ ...getData(), logic: addLogicAttempt(getData().logic, attempt) });
  }

  function onNext() {
    const attempts = done.current;
    if (attempts.length >= SESSION_LENGTH) {
      const result = { kind, correct: attempts.filter((a) => a.ok).length, attempts };
      return show({ name: 'logic-result', result, shownAt: performance.now() });
    }
    // Level dibaca ulang: bisa sudah naik atau turun karena soal tadi.
    setRound({ number: round.number + 1, puzzle: makePuzzle(kind) });
  }

  const props = { number: round.number, touch, last: round.number >= SESSION_LENGTH, onAnswer, onNext };
  return round.puzzle.kind === 'knights' ? (
    <Knights key={round.number} puzzle={round.puzzle} {...props} />
  ) : (
    <Order key={round.number} puzzle={round.puzzle} {...props} />
  );
}

const nextLabel = (last: boolean) => (last ? 'Lihat hasil' : 'Soal berikutnya');
const settledHint = (last: boolean) => `Enter untuk ${last ? 'lihat hasil' : 'soal berikutnya'}, Esc untuk berhenti`;

/* ---------- ksatria dan pembohong ---------- */

function Knights({ puzzle, number, touch, last, onAnswer, onNext }: RoundProps & { puzzle: KnightsPuzzle }) {
  const n = puzzle.statements.length;
  const [guess, setGuess] = useState<(boolean | null)[]>(() => Array(n).fill(null));
  const [verdict, setVerdict] = useState<Verdict>(null);
  const [warning, setWarning] = useState('');
  const [startedAt] = useState(() => performance.now());

  function toggle(i: number) {
    if (verdict) return;
    setGuess((g) => g.map((v, j) => (j === i ? v !== true : v)));
    setWarning('');
  }

  function enter() {
    if (verdict) return onNext();
    if (guess.includes(null)) return setWarning('Tentukan jenis semua orang dulu');
    const values = guess as boolean[];
    const wrong = contradictions(puzzle.statements, values);
    const ok = wrong.length === 0;
    onAnswer(ok, performance.now() - startedAt);
    const kind = (k: boolean) => (k ? 'ksatria' : 'pembohong');
    setVerdict({
      ok,
      body: ok ? (
        'Benar'
      ) : (
        <>
          <p>Belum tepat.</p>
          <ul>
            {wrong.map((i) => (
              <li key={i}>
                Kalau {PEOPLE[i]} {kind(values[i])}, ucapannya seharusnya {values[i] ? 'benar' : 'salah'}, padahal
                pada tebakanmu {values[i] ? 'salah' : 'benar'}.
              </li>
            ))}
          </ul>
          <p>Jawaban: {puzzle.solution.map((k, i) => `${PEOPLE[i]} ${kind(k)}`).join(', ')}.</p>
        </>
      ),
    });
  }

  usePuzzleKeys((e) => {
    const index = Number(e.key) - 1;
    if (Number.isInteger(index) && index >= 0 && index < n) toggle(index);
    else if (e.key === 'Enter') enter();
  });

  return (
    <PuzzleFrame
      name={LOGIC_NAME.knights}
      level={puzzle.level}
      number={number}
      total={SESSION_LENGTH}
      touch={touch}
      settled={!!verdict}
      feedback={verdict ? verdict.body : warning}
      ok={verdict ? verdict.ok : warning ? false : undefined}
      hint={verdict ? settledHint(last) : `Tombol 1 sampai ${n} mengganti tebakan, Enter untuk jawab, Esc untuk berhenti`}
      below={
        touch && (
          <TouchButton action="puzzle-next" primary onPress={enter}>
            {verdict ? nextLabel(last) : 'Jawab'}
          </TouchButton>
        )
      }
    >
      <p className="muted">
        Ksatria selalu jujur, pembohong selalu bohong. Tentukan jenis tiap orang
        {touch ? '; ketuk tombolnya untuk mengganti.' : '.'}
      </p>
      <ol className="people-list">
        {puzzle.statements.map((s, i) => (
          <li key={i}>
            <button
              className="guess"
              data-guess={i}
              data-value={guess[i] === null ? undefined : guess[i] ? 'knight' : 'knave'}
              disabled={!!verdict}
              onClick={() => toggle(i)}
            >
              <Kbd>{i + 1}</Kbd> <span>{guess[i] === null ? '?' : guess[i] ? 'ksatria' : 'pembohong'}</span>
            </button>
            <p>
              <strong>{PEOPLE[i]}:</strong> "{statementText(s, i)}"
            </p>
          </li>
        ))}
      </ol>
    </PuzzleFrame>
  );
}

/* ---------- urutan antrean ---------- */

function Order({ puzzle, number, touch, last, onAnswer, onNext }: RoundProps & { puzzle: OrderPuzzle }) {
  const names = PEOPLE.slice(0, puzzle.people);
  const initials = names.map((p) => p[0]);
  const [value, setValue] = useState('');
  const [verdict, setVerdict] = useState<Verdict>(null);
  const [warning, setWarning] = useState('');
  const [startedAt] = useState(() => performance.now());
  const picked = value.toUpperCase();

  function enter() {
    if (verdict) return onNext();
    const typed = parseOrder(value, puzzle.people);
    if (!typed) {
      return setWarning(
        touch ? `Ketuk ${puzzle.people} nama, masing-masing sekali` : `Ketik ${puzzle.people} inisial, masing-masing sekali`,
      );
    }
    const broken = puzzle.clues.filter((c) => !satisfies(c, typed));
    const ok = broken.length === 0;
    onAnswer(ok, performance.now() - startedAt);
    setVerdict({
      ok,
      body: ok ? (
        'Benar'
      ) : (
        <>
          <p>Belum tepat. Urutanmu melanggar:</p>
          <ul>
            {broken.map((c, i) => (
              <li key={i}>{clueText(c, puzzle.people)}</li>
            ))}
          </ul>
          <p>Jawaban: {puzzle.solution.map((i) => PEOPLE[i]).join(', ')}.</p>
        </>
      ),
    });
  }

  function edit(next: string) {
    if (verdict) return;
    setValue(next);
    setWarning('');
  }

  usePuzzleKeys((e) => {
    if (e.key === 'Enter') enter();
  });

  return (
    <PuzzleFrame
      name={LOGIC_NAME.order}
      level={puzzle.level}
      number={number}
      total={SESSION_LENGTH}
      touch={touch}
      settled={!!verdict}
      feedback={verdict ? verdict.body : warning}
      ok={verdict ? verdict.ok : warning ? false : undefined}
      hint={verdict ? settledHint(last) : 'Enter untuk jawab, Esc untuk berhenti'}
      below={
        touch && (
          <TouchButton action="puzzle-next" primary onPress={enter}>
            {verdict ? nextLabel(last) : 'Jawab'}
          </TouchButton>
        )
      }
    >
      <p className="muted">{names.join(', ')} mengantre. Urutan pertama paling depan.</p>
      <ul className="clues">
        {puzzle.clues.map((c, i) => (
          <li key={i}>{clueText(c, puzzle.people)}</li>
        ))}
      </ul>
      <label htmlFor="answer">
        {touch ? 'Ketuk nama dari depan ke belakang' : `Ketik inisial dari depan ke belakang (${initials.join(' ')})`}
      </label>
      <input
        id="answer"
        className="memory-input"
        value={value}
        onChange={(e) => edit(e.target.value)}
        readOnly={touch || !!verdict}
        data-ok={verdict ? String(verdict.ok) : undefined}
        inputMode={touch ? 'none' : undefined}
        autoComplete="off"
        spellCheck={false}
        maxLength={puzzle.people * 2}
        autoFocus={!touch}
      />
      {touch && (
        <div className="name-picks">
          {names.map((name, i) => (
            <button
              key={name}
              data-action="order-pick"
              disabled={!!verdict || picked.includes(initials[i])}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => edit(picked + initials[i])}
            >
              {name}
            </button>
          ))}
          <button
            data-action="order-undo"
            disabled={!!verdict || !value}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => edit(picked.slice(0, -1))}
          >
            Hapus
          </button>
        </div>
      )}
    </PuzzleFrame>
  );
}
