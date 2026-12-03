import {
  SPATIAL_NAME,
  SPATIAL_SESSION,
  foldPuzzle,
  rotation2d,
  rotation3d,
  type SpatialAttempt,
  type SpatialKind,
} from '../core/spatial';
import { cubeSvg, flatSvg, foldSteps, unfolded } from './spatial-draw';

/** Jawaban benar langsung lanjut; yang salah menunggu Enter supaya sempat dipelajari. */
const ADVANCE_MS = 700;

export interface SpatialResult {
  kind: SpatialKind;
  level: number;
  attempts: SpatialAttempt[];
}

export function startSpatialGame(
  root: HTMLElement,
  kind: SpatialKind,
  level: number,
  record: (attempt: SpatialAttempt) => void,
  onDone: (result: SpatialResult) => void,
  onExit: () => void,
) {
  const done: SpatialAttempt[] = [];
  let timer: number | undefined;
  let onKey: (event: KeyboardEvent) => void = () => {};
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

  function advance() {
    window.clearTimeout(timer);
    if (done.length >= SPATIAL_SESSION) onDone({ kind, level, attempts: done });
    else next();
  }

  function settle(startedAt: number, ok: boolean, explanation: string) {
    const attempt = { t: Date.now(), kind, level, ms: performance.now() - startedAt, ok };
    record(attempt);
    done.push(attempt);
    root.querySelectorAll<HTMLButtonElement>('.choice').forEach((b) => (b.disabled = true));
    $('#feedback').textContent = ok ? 'Benar' : explanation;
    $('#feedback').dataset.ok = String(ok);
    if (ok) {
      onKey = () => {};
      timer = window.setTimeout(advance, ADVANCE_MS);
      return;
    }
    $('#hint').textContent = 'Enter untuk lanjut, Esc untuk berhenti';
    onKey = (e) => {
      if (e.key === 'Enter' && !e.repeat) advance();
    };
  }

  function frame(body: string, hint: string) {
    root.innerHTML = `
      <div class="hud">
        <span>${SPATIAL_NAME[kind]}</span>
        <span>level ${level}</span>
        <span>${done.length + 1} / ${SPATIAL_SESSION}</span>
      </div>
      <div class="puzzle">${body}<p id="feedback" role="status" aria-live="polite"></p></div>
      <p id="hint" class="muted">${hint}</p>`;
  }

  /** Pasang pilihan jawaban untuk klik dan tombol keyboard. */
  function choices(keys: string[][], choose: (index: number) => void) {
    let answered = false;
    const pickOnce = (index: number) => {
      if (answered) return;
      answered = true;
      $(`[data-choice="${index}"]`).classList.add('chosen');
      choose(index);
    };
    root.querySelectorAll<HTMLButtonElement>('.choice').forEach((button) => {
      button.addEventListener('click', () => pickOnce(Number(button.dataset.choice)));
    });
    onKey = (e) => {
      const index = keys.findIndex((group) => group.includes(e.key));
      if (index >= 0 && !e.repeat) pickOnce(index);
    };
  }

  function rotation() {
    let pictures: string;
    let mirrored: boolean;
    let explanation: string;
    if (kind === 'rotate2d') {
      const p = rotation2d(level);
      mirrored = p.mirrored;
      pictures = flatSvg(p.cells, false, 0, 'Bentuk acuan') + flatSvg(p.cells, p.mirrored, p.angle, 'Bentuk pembanding');
      explanation = p.mirrored
        ? 'Belum tepat. Yang kanan bayangan cermin, diputar apa pun tidak akan sama.'
        : `Belum tepat. Yang kanan bentuk yang sama, diputar ${p.angle} derajat searah jarum jam.`;
    } else {
      const p = rotation3d(level);
      mirrored = p.mirrored;
      pictures = cubeSvg(p.left, 'Susunan acuan') + cubeSvg(p.right, 'Susunan pembanding');
      explanation = p.mirrored
        ? 'Belum tepat. Yang kanan bayangan cermin. Telusuri belokan lengannya dari satu ujung.'
        : 'Belum tepat. Yang kanan susunan yang sama, hanya diputar.';
    }
    frame(
      `<p class="muted">Apakah yang kanan bentuk yang sama (cuma diputar), atau bayangan cerminnya?</p>
       <div class="pair">${pictures}</div>
       <div class="actions center">
         <button class="choice" data-choice="0"><kbd>←</kbd> Sama, diputar</button>
         <button class="choice" data-choice="1">Cermin <kbd>→</kbd></button>
       </div>`,
      'Panah kiri atau 1: sama. Panah kanan atau 2: cermin. Esc untuk berhenti',
    );
    const startedAt = performance.now();
    choices(
      [
        ['ArrowLeft', '1'],
        ['ArrowRight', '2'],
      ],
      (index) => settle(startedAt, (index === 1) === mirrored, explanation),
    );
  }

  function folding() {
    const p = foldPuzzle(level);
    const options = p.options
      .map(
        (holes, i) => `<button class="choice sheet-choice" data-choice="${i}">
          <kbd>${i + 1}</kbd>${unfolded(p.grid, holes, `Pilihan ${i + 1}`)}</button>`,
      )
      .join('');
    frame(
      `<div class="steps">${foldSteps(p.grid, p.folds, p.punched)}</div>
       <p class="muted">Setelah dibuka lagi, kertasnya jadi yang mana?</p>
       <div class="options">${options}</div>`,
      'Tombol 1 sampai 4 untuk memilih, Esc untuk berhenti',
    );
    const startedAt = performance.now();
    choices([['1'], ['2'], ['3'], ['4']], (index) => {
      $(`[data-choice="${p.answer}"]`).classList.add('right');
      settle(
        startedAt,
        index === p.answer,
        `Belum tepat. Jawabannya ${p.answer + 1}: buka dari lipatan terakhir, lubang tercermin pada garis lipat.`,
      );
    });
  }

  function next() {
    if (kind === 'fold') folding();
    else rotation();
  }

  next();

  return {
    stop: () => window.clearTimeout(timer),
    presenting: () => false,
    key(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        window.clearTimeout(timer);
        return onExit();
      }
      if (event.key === 'Enter' || event.key.startsWith('Arrow')) event.preventDefault();
      onKey(event);
    },
  };
}

export type SpatialGame = ReturnType<typeof startSpatialGame>;
