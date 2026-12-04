// Permainan memori. Tiap langkah (siap, tampil, jawab) adalah komponen sendiri dengan
// penangan tombolnya sendiri, karena hanya satu penangan useKeys yang aktif.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { generate } from '../../core/generator';
import {
  MEMORY_NAME,
  SPAN_TRIES,
  digitSequence,
  nbackRound,
  nextSpan,
  normalizeWord,
  scoreNBack,
  scoreWords,
  spanAnswer,
  startSpan,
  wordList,
  type MemoryKind,
  type SpanState,
} from '../../core/memory';
import { makePeople, nameMatches, shuffled, type Person } from '../../core/names';
import { goHome } from '../../app/common';
import { useKeys } from '../../app/keys';
import { getData, show } from '../../app/state';
import { Keypad, PlayHint, TouchButton, applyKeypad, useTouch, type KeypadKey } from '../../app/touch';
import { FACE_IDS, faceUrl } from './faces';
import { finishMemory } from './session';

interface Timing {
  /** Jeda sebelum item pertama. */
  start: number;
  /** Lama item tampil. */
  show: number;
  /** Jarak antara awal dua item. */
  step: number;
}

const DIGITS: Timing = { start: 500, show: 800, step: 1000 };
const WORDS: Timing = { start: 500, show: 2000, step: 2200 };
const LETTERS: Timing = { start: 500, show: 500, step: 2500 };
const FACES: Timing = { start: 300, show: 5000, step: 5500 };
const DISTRACTORS = 5;
const SPAN_DIGITS = 24;

type Feedback = { text: string; ok: boolean } | null;

const isEnter = (e: KeyboardEvent) => e.key === 'Enter' && !e.repeat;

/** Esc membatalkan; tombol lain diteruskan ke langkah yang sedang tampil. */
function useGameKeys(handler: (event: KeyboardEvent) => void) {
  useKeys((event) => {
    if (event.key === 'Escape') return goHome();
    const onButton = event.target instanceof HTMLButtonElement;
    // Enter atau spasi pada tombol terfokus sudah diubah jadi klik oleh browser.
    if (onButton && (event.key === 'Enter' || event.key === ' ')) return;
    // Spasi di kolom ketik tetap spasi biasa.
    if (event.key === 'Enter' || (event.key === ' ' && !(event.target instanceof HTMLInputElement))) {
      event.preventDefault();
    }
    // Ketikan saat fokus lepas dari kolom jawaban tetap masuk ke kolom itu.
    const input = document.querySelector<HTMLInputElement>('#answer');
    if (input && event.key.length === 1 && event.key !== ' ' && document.activeElement !== input) input.focus();
    handler(event);
  });
}

/** Tampilkan item satu per satu; kembalikan item ke berapa yang terakhir muncul dan apakah masih tampil. */
function useSequence(count: number, timing: Timing, onDone: () => void) {
  const [shown, setShown] = useState({ index: -1, visible: false });
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const { start, show, step } = timing;
    const timers: number[] = [];
    const at = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    for (let i = 0; i < count; i++) {
      at(start + i * step, () => setShown({ index: i, visible: true }));
      at(start + i * step + show, () => setShown({ index: i, visible: false }));
    }
    at(start + count * step, () => done.current());
    return () => timers.forEach(window.clearTimeout);
  }, [count, timing]);
  return shown;
}

/** Timer diperlambat di tab tersembunyi, jadi sesi yang sedang menampilkan soal dibatalkan. */
function useCancelOnHide() {
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) {
        show({ name: 'home', notice: 'Sesi memori dibatalkan karena tab ditinggal saat soal tampil.' });
      }
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);
}

interface FrameProps {
  kind: MemoryKind;
  status: string;
  hint: string;
  touch: boolean;
  feedback?: Feedback;
  /** Tombol sentuh di bawah koreksi. */
  below?: ReactNode;
  children: ReactNode;
}

function Frame({ kind, status, hint, touch, feedback, below, children }: FrameProps) {
  return (
    <>
      <div className="hud">
        <span>{MEMORY_NAME[kind]}</span>
        <span id="status">{status}</span>
      </div>
      <div className="stage">
        {children}
        <p id="feedback" role="status" aria-live="polite" data-ok={feedback ? String(feedback.ok) : undefined}>
          {feedback?.text}
        </p>
        {below}
      </div>
      <PlayHint touch={touch} text={hint} />
    </>
  );
}

/* ---------- langkah bersama ---------- */

interface StepProps {
  kind: MemoryKind;
  status: string;
  touch: boolean;
}

function Ready({ kind, status, touch, onStart, children }: StepProps & { onStart: () => void; children: ReactNode }) {
  useGameKeys((e) => {
    if (isEnter(e)) onStart();
  });
  return (
    <Frame
      kind={kind}
      status={status}
      touch={touch}
      hint="Enter untuk mulai, Esc untuk batal"
      below={
        touch && (
          <TouchButton action="memory-begin" primary onPress={onStart}>
            Mulai
          </TouchButton>
        )
      }
    >
      <p className="instruction">{children}</p>
    </Frame>
  );
}

interface ShowProps extends StepProps {
  hint: string;
  items: string[];
  timing: Timing;
  className: string;
  onDone: () => void;
}

function Show({ kind, status, touch, hint, items, timing, className, onDone }: ShowProps) {
  useGameKeys(() => {});
  useCancelOnHide();
  const { index, visible } = useSequence(items.length, timing, onDone);
  return (
    <Frame kind={kind} status={status} touch={touch} hint={hint}>
      <p className={className} id="stimulus">
        {visible ? items[index] : ''}
      </p>
    </Frame>
  );
}

/* ---------- digit span ---------- */

type Round = { step: 'show' | 'ask'; digits: number[]; round: number };

function SpanGame({ kind }: { kind: 'span-f' | 'span-b' }) {
  const backward = kind === 'span-b';
  const touch = useTouch();
  const [span, setSpan] = useState(startSpan);
  const [phase, setPhase] = useState<Round | null>(null);
  const rounds = useRef(0);

  const begin = (state: SpanState) =>
    setPhase({ step: 'show', digits: digitSequence(state.length), round: ++rounds.current });

  function next(state: SpanState) {
    setSpan(state);
    if (!state.done) return begin(state);
    finishMemory({
      session: { t: Date.now(), kind, score: state.best, level: state.best },
      headline: String(state.best),
      unit: 'angka terpanjang',
      detail: { type: 'none' },
    });
  }

  const step = { kind, touch, status: `${phase ? phase.digits.length : span.length} angka` };
  if (!phase) {
    return (
      <Ready {...step} onStart={() => begin(span)}>
        Angka muncul satu per satu. Setelah itu ketik{' '}
        {backward ? <strong>dari belakang ke depan</strong> : 'sesuai urutan'}.
      </Ready>
    );
  }
  if (phase.step === 'show') {
    return (
      <Show
        {...step}
        key={phase.round}
        hint="Perhatikan angkanya. Esc untuk batal"
        items={phase.digits.map(String)}
        timing={DIGITS}
        className="stimulus"
        onDone={() => setPhase({ ...phase, step: 'ask' })}
      />
    );
  }
  return <SpanAsk {...step} key={phase.round} digits={phase.digits} span={span} onNext={next} />;
}

function SpanAsk({
  kind,
  status,
  touch,
  digits,
  span,
  onNext,
}: StepProps & { digits: number[]; span: SpanState; onNext: (state: SpanState) => void }) {
  const backward = kind === 'span-b';
  const [value, setValue] = useState('');
  const [after, setAfter] = useState<{ next: SpanState; feedback: Feedback } | null>(null);

  function enter() {
    if (after) return onNext(after.next);
    if (!value) return;
    const expected = spanAnswer(digits, backward);
    const ok = value === expected;
    const next = nextSpan(span, ok);
    const left = SPAN_TRIES - next.fails;
    const text = ok
      ? 'Benar'
      : `Salah. Seharusnya ${expected.split('').join(' ')}${next.done ? '' : `. Sisa kesempatan: ${left}`}`;
    setAfter({ next, feedback: { text, ok } });
  }

  useGameKeys((e) => {
    if (isEnter(e)) enter();
  });

  const tap = (key: KeypadKey) => {
    if (key === 'ok') enter();
    else if (!after) setValue((v) => applyKeypad(v, key, SPAN_DIGITS));
  };
  const last = after?.next.done;
  return (
    <Frame
      kind={kind}
      status={status}
      touch={touch}
      feedback={after?.feedback}
      hint={after ? `Enter untuk ${last ? 'lihat hasil' : 'lanjut'}` : 'Enter untuk jawab, Esc untuk batal'}
      below={touch && <Keypad okLabel={after ? (last ? 'Hasil' : 'Lanjut') : 'OK'} onKey={tap} />}
    >
      <label htmlFor="answer" className="instruction">
        Ketik {backward ? 'dari belakang' : 'sesuai urutan'}
      </label>
      <input
        id="answer"
        className="memory-input"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, SPAN_DIGITS))}
        inputMode={touch ? 'none' : 'numeric'}
        readOnly={!!after}
        data-ok={after ? String(after.feedback!.ok) : undefined}
        autoComplete="off"
        maxLength={SPAN_DIGITS}
        autoFocus
      />
    </Frame>
  );
}

/* ---------- N-back ---------- */

function NBackGame() {
  const touch = useTouch();
  const [n] = useState(() => getData().memory.nback);
  const [running, setRunning] = useState(false);
  const step = { kind: 'nback' as const, touch, status: `${n}-back` };
  if (running) return <NBackRun {...step} n={n} />;
  return (
    <Ready {...step} onStart={() => setRunning(true)}>
      <strong>{n}-back.</strong> Huruf muncul bergantian. {touch ? 'Ketuk Sama' : 'Tekan spasi'} kalau huruf sekarang
      sama dengan huruf {n} langkah sebelumnya.
    </Ready>
  );
}

function NBackRun({ kind, status, touch, n }: StepProps & { n: number }) {
  const [round] = useState(() => nbackRound(n));
  const pressed = useRef<boolean[]>([]);
  // Koreksi hanya berlaku untuk huruf yang sedang berjalan.
  const [feedback, setFeedback] = useState<{ index: number; text: string; ok: boolean } | null>(null);
  useCancelOnHide();
  const { index, visible } = useSequence(round.letters.length, LETTERS, () => {
    const result = scoreNBack(round, round.letters.map((_, i) => !!pressed.current[i]));
    finishMemory({
      session: { t: Date.now(), kind, score: result.accuracy, level: n, errors: result.misses + result.falseAlarms },
      headline: `${Math.round(result.accuracy * 100)}%`,
      unit: `akurasi ${n}-back`,
      detail: { type: 'nback', hits: result.hits, misses: result.misses, falseAlarms: result.falseAlarms },
    });
  });

  function mark() {
    if (index < 0 || pressed.current[index]) return;
    pressed.current[index] = true;
    const ok = round.targets[index];
    setFeedback({ index, ok, text: ok ? 'Tepat' : 'Bukan' });
  }

  useGameKeys((e) => {
    if (e.key === ' ' && !e.repeat) mark();
  });

  return (
    <Frame
      kind={kind}
      status={status}
      touch={touch}
      feedback={feedback?.index === index ? feedback : null}
      hint={`Spasi kalau sama dengan ${n} huruf sebelumnya. Esc untuk batal`}
      below={
        touch && (
          <button
            className="match primary"
            data-action="nback-match"
            // Saat jari menyentuh, bukan saat dilepas: waktu per huruf singkat.
            onPointerDown={(e) => {
              e.preventDefault();
              mark();
            }}
          >
            Sama
          </button>
        )
      }
    >
      <p className="stimulus" id="stimulus">
        {visible ? round.letters[index] : ''}
      </p>
    </Frame>
  );
}

/* ---------- recall kata ---------- */

function WordsGame() {
  const touch = useTouch();
  const [count] = useState(() => getData().memory.words);
  const [list, setList] = useState<string[] | null>(null);
  const [recalling, setRecalling] = useState(false);
  const step = { kind: 'words' as const, touch, status: `${count} kata` };
  if (!list) {
    return (
      <Ready {...step} onStart={() => setList(wordList(count))}>
        {count} kata muncul satu per satu, {WORDS.show / 1000} detik tiap kata. Setelah itu tulis yang kamu ingat.
      </Ready>
    );
  }
  if (!recalling) {
    return (
      <Show
        {...step}
        hint="Ingat sebanyak mungkin. Esc untuk batal"
        items={list}
        timing={WORDS}
        className="stimulus word"
        onDone={() => setRecalling(true)}
      />
    );
  }
  return <WordsRecall {...step} list={list} />;
}

function WordsRecall({ kind, touch, list }: StepProps & { list: string[] }) {
  const [typed, setTyped] = useState<string[]>([]);
  const [value, setValue] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  /** Simpan isi kolom; false kalau kolomnya kosong. */
  function save() {
    const word = normalizeWord(value);
    if (!word) return false;
    setConfirming(false);
    setValue('');
    if (typed.includes(word)) setFeedback({ text: 'Sudah ditulis', ok: false });
    else {
      setTyped([...typed, word]);
      setFeedback(null);
    }
    return true;
  }

  function done() {
    const result = scoreWords(list, typed);
    finishMemory({
      session: { t: Date.now(), kind, score: result.recalled.length, level: list.length },
      headline: String(result.recalled.length),
      unit: `dari ${list.length} kata teringat`,
      detail: { type: 'words', ...result },
    });
  }

  // Selesai butuh dua kali, supaya sesi tidak berakhir karena kepencet.
  function askFinish(again: string) {
    setConfirming(true);
    setFeedback({ text: again, ok: true });
  }

  useGameKeys((e) => {
    if (!isEnter(e) || save()) return;
    if (confirming) done();
    else askFinish('Tekan Enter sekali lagi untuk selesai');
  });

  function tapFinish() {
    if (confirming && !value.trim()) return done();
    save();
    askFinish('Ketuk Selesai sekali lagi');
  }

  return (
    <Frame
      kind={kind}
      status={`${typed.length} ditulis`}
      touch={touch}
      feedback={feedback}
      hint="Enter simpan kata. Enter pada kolom kosong untuk selesai, Esc untuk batal"
      below={
        touch && (
          <div className="touch-actions">
            <TouchButton action="word-add" primary onPress={save}>
              Simpan kata
            </TouchButton>
            <TouchButton action="word-done" onPress={tapFinish}>
              Selesai
            </TouchButton>
          </div>
        )
      }
    >
      <label htmlFor="answer" className="instruction">
        Tulis kata yang kamu ingat, urutan bebas
      </label>
      <input
        id="answer"
        className="memory-input"
        value={value}
        onChange={(e) => {
          setValue(e.target.value.slice(0, 24));
          if (confirming) {
            setConfirming(false);
            setFeedback(null);
          }
        }}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="enter"
        maxLength={24}
        autoFocus
      />
      <ul id="typed" className="chips">
        {typed.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </Frame>
  );
}

/* ---------- kenalan: wajah dan nama ---------- */

type NamesPhase =
  | { step: 'ready' }
  | { step: 'loading'; people: Person[] }
  | { step: 'failed' }
  | { step: 'study'; people: Person[] }
  | { step: 'distract'; people: Person[]; done: number }
  | { step: 'recall'; order: Person[] };

function NamesGame() {
  const touch = useTouch();
  const [{ count, seen }] = useState(() => ({ count: getData().memory.names, seen: getData().memory.seen }));
  const [phase, setPhase] = useState<NamesPhase>({ step: 'ready' });
  const step = { kind: 'names' as const, touch, status: `${count} orang` };

  switch (phase.step) {
    case 'ready':
      return (
        <Ready {...step} onStart={() => setPhase({ step: 'loading', people: makePeople(FACE_IDS, seen, count) })}>
          {count} orang akan berkenalan, {FACES.show / 1000} detik tiap orang. Sebut namanya dalam hati dan kaitkan
          dengan satu ciri. Setelah hitungan singkat, tebak namanya.
        </Ready>
      );
    case 'loading':
      return (
        <FacesLoading
          {...step}
          people={phase.people}
          count={count}
          onLoaded={() => setPhase({ step: 'study', people: phase.people })}
          onFailed={() => setPhase({ step: 'failed' })}
        />
      );
    case 'failed':
      return <Message {...step} status="" text="Gambar wajah gagal dimuat. Periksa folder src/assets/wajah." />;
    case 'study':
      return (
        <Study {...step} people={phase.people} onDone={() => setPhase({ step: 'distract', people: phase.people, done: 0 })} />
      );
    case 'distract':
      return (
        <Distract
          {...step}
          key={phase.done}
          status={`selingan ${phase.done + 1} / ${DISTRACTORS}`}
          onNext={() =>
            setPhase(
              phase.done + 1 < DISTRACTORS
                ? { ...phase, done: phase.done + 1 }
                : { step: 'recall', order: shuffled(phase.people) },
            )
          }
        />
      );
    case 'recall':
      return <Recall {...step} order={phase.order} />;
  }
}

function Message({ kind, status, touch, text }: StepProps & { text: string }) {
  useGameKeys(() => {});
  return (
    <Frame kind={kind} status={status} touch={touch} hint="Esc untuk kembali">
      <p className="instruction">{text}</p>
    </Frame>
  );
}

function FacesLoading({
  people,
  count,
  onLoaded,
  onFailed,
  ...step
}: StepProps & { people: Person[]; count: number; onLoaded: () => void; onFailed: () => void }) {
  const done = useRef({ onLoaded, onFailed });
  useLayoutEffect(() => {
    done.current = { onLoaded, onFailed };
  });
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (people.length < count) throw new Error('wajah kurang');
      await Promise.all(
        people.map((p) => {
          const image = new Image();
          image.src = faceUrl(p.face);
          return image.decode();
        }),
      );
    };
    load().then(
      () => !cancelled && done.current.onLoaded(),
      () => !cancelled && done.current.onFailed(),
    );
    return () => {
      cancelled = true;
    };
  }, [people, count]);
  return <Message {...step} text="Menyiapkan wajah" />;
}

function Study({ kind, status, touch, people, onDone }: StepProps & { people: Person[]; onDone: () => void }) {
  useGameKeys(() => {});
  useCancelOnHide();
  const { index, visible } = useSequence(people.length, FACES, onDone);
  const person = people[Math.max(0, index)];
  return (
    <Frame
      kind={kind}
      status={index < 0 ? status : `${index + 1} / ${people.length}`}
      touch={touch}
      hint="Ulangi namanya, kaitkan dengan satu ciri. Esc untuk batal"
    >
      <img className="face" id="face" src={faceUrl(person.face)} alt="" hidden={!visible} />
      <p className="name" id="stimulus">
        {visible ? person.name : ''}
      </p>
    </Frame>
  );
}

/** Hitungan selingan supaya nama tidak cuma bertahan di ingatan sesaat. Tidak dicatat. */
function Distract({ kind, status, touch, onNext }: StepProps & { onNext: () => void }) {
  const [question] = useState(() => generate(Math.random() < 0.5 ? 'add' : 'sub', 2));
  const [value, setValue] = useState('');
  const submit = () => {
    if (value) onNext();
  };
  useGameKeys((e) => {
    if (isEnter(e)) submit();
  });
  return (
    <Frame
      kind={kind}
      status={status}
      touch={touch}
      hint="Enter untuk jawab, Esc untuk batal"
      below={touch && <Keypad onKey={(key) => (key === 'ok' ? submit() : setValue((v) => applyKeypad(v, key, 6)))} />}
    >
      <label htmlFor="answer" className="stimulus small">
        {question.text}
      </label>
      <input
        id="answer"
        className="memory-input"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode={touch ? 'none' : 'numeric'}
        autoComplete="off"
        maxLength={6}
        autoFocus
      />
    </Frame>
  );
}

function Recall({ kind, touch, order }: StepProps & { order: Person[] }) {
  const [answers, setAnswers] = useState<string[]>([]);
  const [value, setValue] = useState('');
  const [answered, setAnswered] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const position = answered ? answers.length - 1 : answers.length;
  const person = order[position];
  const last = position === order.length - 1;
  const ok = answered && nameMatches(answers[position], person.name);

  function enter() {
    if (!answered) {
      setAnswers([...answers, value.trim()]);
      setAnswered(true);
      return;
    }
    if (!last) {
      setValue('');
      setAnswered(false);
      input.current?.focus();
      return;
    }
    finishMemory({
      session: {
        t: Date.now(),
        kind,
        score: order.filter((p, i) => nameMatches(answers[i], p.name)).length,
        level: order.length,
      },
      headline: String(order.filter((p, i) => nameMatches(answers[i], p.name)).length),
      unit: `dari ${order.length} nama teringat`,
      detail: { type: 'names', people: order.map((p, i) => ({ ...p, answer: answers[i] })) },
      faces: order.map((p) => p.face),
    });
  }

  useGameKeys((e) => {
    if (isEnter(e)) enter();
  });

  return (
    <Frame
      kind={kind}
      status={`${position + 1} / ${order.length}`}
      touch={touch}
      feedback={answered ? { ok, text: ok ? 'Benar' : `Namanya ${person.name}` } : null}
      hint={answered ? `Enter untuk ${last ? 'lihat hasil' : 'lanjut'}` : 'Enter untuk jawab (kosongkan kalau lupa), Esc untuk batal'}
      below={
        touch && (
          <TouchButton action="name-next" primary onPress={enter}>
            {!answered ? (value.trim() ? 'Jawab' : 'Lupa') : last ? 'Lihat hasil' : 'Lanjut'}
          </TouchButton>
        )
      }
    >
      <img className="face" src={faceUrl(person.face)} alt="Wajah yang tadi dikenalkan" />
      <label htmlFor="answer" className="instruction">
        Siapa namanya?
      </label>
      <input
        id="answer"
        ref={input}
        className="memory-input"
        value={value}
        onChange={(e) => setValue(e.target.value.slice(0, 20))}
        readOnly={answered}
        data-ok={answered ? String(ok) : undefined}
        autoComplete="off"
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint={answered ? 'next' : 'done'}
        maxLength={20}
        autoFocus
      />
    </Frame>
  );
}

/* ---------- pilih permainan ---------- */

export function MemoryGame({ kind }: { kind: MemoryKind }) {
  switch (kind) {
    case 'nback':
      return <NBackGame />;
    case 'words':
      return <WordsGame />;
    case 'names':
      return <NamesGame />;
    default:
      return <SpanGame kind={kind} />;
  }
}
