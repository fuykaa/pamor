import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  SPATIAL_NAME,
  SPATIAL_SESSION,
  addSpatialAttempt,
  countPuzzle,
  cubeCount,
  foldPuzzle,
  heightCells,
  nextSpatialLevel,
  rotation2d,
  rotation3d,
  type SpatialAttempt,
  type SpatialKind,
} from '../../core/spatial';
import { Kbd } from '../../app/common';
import { nextGameId } from '../../app/screens';
import { commit, getData, show } from '../../app/state';
import { TouchButton, useTouch } from '../../app/touch';
import { PuzzleFrame, usePuzzleKeys } from '../puzzle';
import { CubeShape, CubeViews, FlatShape, FoldSteps, Unfolded } from './draw';

/** Jawaban benar langsung lanjut; yang salah menunggu Enter supaya sempat dipelajari. */
const ADVANCE_MS = 700;

export interface SpatialResult {
  kind: SpatialKind;
  level: number;
  attempts: SpatialAttempt[];
}

export function startSpatial(kind: SpatialKind) {
  show({ name: 'spatial', id: nextGameId(), kind });
}

export function SpatialGame({ kind }: { kind: SpatialKind }) {
  const touch = useTouch();
  // Level tetap sepanjang sesi; dinilai hanya untuk sesi yang selesai.
  const [level] = useState(() => getData().spatial.levels[kind]);
  const [number, setNumber] = useState(1);
  const done = useRef<SpatialAttempt[]>([]);

  function onAnswer(ok: boolean, ms: number) {
    const attempt = { t: Date.now(), kind, level, ms, ok };
    done.current.push(attempt);
    commit({ ...getData(), spatial: addSpatialAttempt(getData().spatial, attempt) });
  }

  function onNext() {
    const attempts = done.current;
    if (attempts.length < SPATIAL_SESSION) return setNumber(attempts.length + 1);
    const data = getData();
    const correct = attempts.filter((a) => a.ok).length;
    const levels = { ...data.spatial.levels, [kind]: nextSpatialLevel(level, correct) };
    commit({ ...data, spatial: { ...data.spatial, levels } });
    show({ name: 'spatial-result', result: { kind, level, attempts }, shownAt: performance.now() });
  }

  return (
    <SpatialRound
      key={number}
      kind={kind}
      level={level}
      number={number}
      touch={touch}
      onAnswer={onAnswer}
      onNext={onNext}
    />
  );
}

interface Puzzle {
  question: ReactNode;
  pictures: ReactNode;
  /** Isi tiap tombol pilihan. */
  choices: ReactNode[];
  /** Tombol keyboard untuk tiap pilihan. */
  keys: string[][];
  answer: number;
  explanation: string;
  hint: string;
  /** pair: dua gambar lalu dua tombol. fold dan count: gambar di atas pertanyaan, empat pilihan. */
  layout: 'pair' | 'fold' | 'count';
  /** Ditampilkan di samping gambar setelah jawaban salah, untuk dipelajari. */
  reveal?: ReactNode;
}

function makePuzzle(kind: SpatialKind, level: number): Puzzle {
  const question = 'Apakah yang kanan bentuk yang sama (cuma diputar), atau bayangan cerminnya?';
  const rotationChoices = [
    <>
      <Kbd>←</Kbd> Sama, diputar
    </>,
    <>
      Cermin <Kbd>→</Kbd>
    </>,
  ];
  const rotationKeys = [
    ['ArrowLeft', '1'],
    ['ArrowRight', '2'],
  ];
  const rotationHint = 'Panah kiri atau 1: sama. Panah kanan atau 2: cermin. Esc untuk berhenti';
  if (kind === 'rotate2d') {
    const p = rotation2d(level);
    return {
      question,
      pictures: (
        <div className="pair">
          <FlatShape cells={p.cells} mirrored={false} angle={0} label="Bentuk acuan" />
          <FlatShape cells={p.cells} mirrored={p.mirrored} angle={p.angle} label="Bentuk pembanding" />
        </div>
      ),
      choices: rotationChoices,
      keys: rotationKeys,
      answer: p.mirrored ? 1 : 0,
      explanation: p.mirrored
        ? 'Belum tepat. Yang kanan bayangan cermin, diputar apa pun tidak akan sama.'
        : `Belum tepat. Yang kanan bentuk yang sama, diputar ${p.angle} derajat searah jarum jam.`,
      hint: rotationHint,
      layout: 'pair',
    };
  }
  if (kind === 'rotate3d') {
    const p = rotation3d(level);
    return {
      question,
      pictures: (
        <div className="pair">
          <CubeShape cells={p.left} label="Susunan acuan" />
          <CubeShape cells={p.right} label="Susunan pembanding" />
        </div>
      ),
      choices: rotationChoices,
      keys: rotationKeys,
      answer: p.mirrored ? 1 : 0,
      explanation: p.mirrored
        ? 'Belum tepat. Yang kanan bayangan cermin. Telusuri belokan lengannya dari satu ujung.'
        : 'Belum tepat. Yang kanan susunan yang sama, hanya diputar.',
      hint: rotationHint,
      layout: 'pair',
    };
  }
  if (kind === 'count') {
    const p = countPuzzle(level);
    return {
      question: 'Berapa jumlah kubusnya? Kubus selalu ditumpuk dari lantai. Garis tebal menandai sisi depan.',
      pictures: <CubeViews heights={p.heights} maxHeight={p.maxHeight} />,
      choices: p.options.map((n, i) => (
        <>
          <Kbd>{i + 1}</Kbd> {n}
        </>
      )),
      keys: [['1'], ['2'], ['3'], ['4']],
      answer: p.answer,
      explanation: `Belum tepat. Jawabannya ${cubeCount(p.heights)} kubus. Di tiap petak tampak atas, tinggi tumpukannya adalah yang lebih rendah dari tampak depan dan kanan.`,
      hint: 'Tombol 1 sampai 4 untuk memilih, Esc untuk berhenti',
      layout: 'count',
      reveal: (
        <figure className="reveal">
          <CubeShape cells={heightCells(p.heights)} label="Susunan kubus sebenarnya" fit />
          <figcaption>Susunan aslinya</figcaption>
        </figure>
      ),
    };
  }
  const p = foldPuzzle(level);
  return {
    question: 'Setelah dibuka lagi, kertasnya jadi yang mana?',
    pictures: (
      <div className="steps">
        <FoldSteps grid={p.grid} folds={p.folds} punched={p.punched} />
      </div>
    ),
    choices: p.options.map((holes, i) => (
      <>
        <Kbd>{i + 1}</Kbd>
        <Unfolded grid={p.grid} holes={holes} label={`Pilihan ${i + 1}`} />
      </>
    )),
    keys: [['1'], ['2'], ['3'], ['4']],
    answer: p.answer,
    explanation: `Belum tepat. Jawabannya ${p.answer + 1}: buka dari lipatan terakhir, lubang tercermin pada garis lipat.`,
    hint: 'Tombol 1 sampai 4 untuk memilih, Esc untuk berhenti',
    layout: 'fold',
  };
}

interface RoundProps {
  kind: SpatialKind;
  level: number;
  number: number;
  touch: boolean;
  onAnswer: (ok: boolean, ms: number) => void;
  onNext: () => void;
}

function SpatialRound({ kind, level, number, touch, onAnswer, onNext }: RoundProps) {
  const [puzzle] = useState(() => makePuzzle(kind, level));
  const [startedAt] = useState(() => performance.now());
  const [chosen, setChosen] = useState<number | null>(null);
  const ok = chosen === puzzle.answer;
  const next = useRef(onNext);
  useEffect(() => {
    next.current = onNext;
  });

  useEffect(() => {
    if (!ok) return;
    const timer = window.setTimeout(() => next.current(), ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [ok]);

  function choose(index: number) {
    if (chosen !== null) return;
    setChosen(index);
    onAnswer(index === puzzle.answer, performance.now() - startedAt);
  }

  usePuzzleKeys((e) => {
    if (chosen === null) {
      const index = puzzle.keys.findIndex((group) => group.includes(e.key));
      if (index >= 0) choose(index);
    } else if (!ok && e.key === 'Enter') onNext();
  });

  const wrong = chosen !== null && !ok;
  return (
    <PuzzleFrame
      name={SPATIAL_NAME[kind]}
      level={level}
      number={number}
      total={SPATIAL_SESSION}
      touch={touch}
      settled={wrong}
      feedback={chosen === null ? '' : ok ? 'Benar' : puzzle.explanation}
      ok={chosen === null ? undefined : ok}
      hint={wrong ? 'Enter untuk lanjut, Esc untuk berhenti' : puzzle.hint}
      below={
        touch &&
        wrong && (
          <TouchButton action="puzzle-next" primary onPress={onNext}>
            {number >= SPATIAL_SESSION ? 'Lihat hasil' : 'Lanjut'}
          </TouchButton>
        )
      }
    >
      {puzzle.layout === 'fold' && puzzle.pictures}
      {puzzle.layout === 'count' && (
        <div className="views">
          {puzzle.pictures}
          {wrong && puzzle.reveal}
        </div>
      )}
      <p className="muted">{puzzle.question}</p>
      {puzzle.layout === 'pair' && puzzle.pictures}
      <div className={puzzle.layout === 'pair' ? 'actions center' : 'options'}>
        {puzzle.choices.map((content, i) => (
          <button
            key={i}
            className={[
              'choice',
              puzzle.layout === 'fold' && 'sheet-choice',
              chosen === i && 'chosen',
              chosen !== null && i === puzzle.answer && puzzle.layout !== 'pair' && 'right',
            ]
              .filter(Boolean)
              .join(' ')}
            data-choice={i}
            disabled={chosen !== null}
            onClick={() => choose(i)}
          >
            {content}
          </button>
        ))}
      </div>
    </PuzzleFrame>
  );
}
