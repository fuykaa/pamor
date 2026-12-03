// Kerangka bersama untuk soal Logic dan Spasial: HUD, soal, koreksi, dan petunjuk bawah.
import { useEffect, useRef, type ReactNode } from 'react';
import { goHome } from '../app/common';
import { useKeys } from '../app/keys';
import { PlayHint } from '../app/touch';

/** Esc berhenti. Enter dan panah tidak menjalankan aksi bawaan browser (misalnya mengklik tombol terfokus). */
export function usePuzzleKeys(handler: (event: KeyboardEvent) => void) {
  useKeys((event) => {
    if (event.key === 'Escape') return goHome();
    if (event.key === 'Enter' || event.key.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    handler(event);
  });
}

interface FrameProps {
  name: string;
  level: number;
  number: number;
  total: number;
  touch: boolean;
  hint: string;
  feedback?: ReactNode;
  ok?: boolean;
  /** Sudah dijawab: koreksi dan tombol lanjut digulir ke layar. */
  settled: boolean;
  /** Tombol sentuh di bawah koreksi. */
  below?: ReactNode;
  children: ReactNode;
}

export function PuzzleFrame({ name, level, number, total, touch, hint, feedback, ok, settled, below, children }: FrameProps) {
  const verdict = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Tombol sentuh (kalau ada) tepat setelah koreksi; kalau tidak, koreksinya sendiri.
    const el = verdict.current;
    if (settled && el) (el.nextElementSibling ?? el).scrollIntoView({ block: 'nearest' });
  }, [settled]);
  return (
    <>
      <div className="hud">
        <span>{name}</span>
        <span>level {level}</span>
        <span>
          {number} / {total}
        </span>
      </div>
      <div className="puzzle">
        {children}
        <div ref={verdict} id="feedback" role="status" aria-live="polite" data-ok={ok === undefined ? undefined : String(ok)}>
          {feedback}
        </div>
        {below}
      </div>
      <PlayHint touch={touch} text={hint} />
    </>
  );
}
