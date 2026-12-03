import {
  LOGIC_NAME,
  PEOPLE,
  SESSION_LENGTH,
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
} from '../core/logic';

export interface LogicResult {
  kind: LogicKind;
  correct: number;
  attempts: LogicAttempt[];
}

export interface LogicGame {
  key(event: KeyboardEvent): void;
  stop(): void;
  presenting(): boolean;
}

export function startLogicGame(
  root: HTMLElement,
  kind: LogicKind,
  level: () => number,
  /** Disimpan per soal, jadi berhenti di tengah tidak menghapus yang sudah dijawab. */
  record: (attempt: LogicAttempt) => void,
  onDone: (result: LogicResult) => void,
  onExit: () => void,
): LogicGame {
  const done: LogicAttempt[] = [];
  let onKey: (event: KeyboardEvent) => void = () => {};
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const isEnter = (e: KeyboardEvent) => e.key === 'Enter' && !e.repeat;

  const feedback = (html: string, ok: boolean) => {
    $('#feedback').innerHTML = html;
    $('#feedback').dataset.ok = String(ok);
  };

  function frame(puzzleLevel: number, body: string, hint: string) {
    root.innerHTML = `
      <div class="hud">
        <span>${LOGIC_NAME[kind]}</span>
        <span>level ${puzzleLevel}</span>
        <span>${done.length + 1} / ${SESSION_LENGTH}</span>
      </div>
      <div class="puzzle">
        ${body}
        <div id="feedback" role="status" aria-live="polite"></div>
      </div>
      <p id="hint" class="muted">${hint}</p>`;
  }

  /** Catat jawaban, tampilkan koreksi, lalu tunggu Enter. */
  function settle(puzzleLevel: number, startedAt: number, ok: boolean, explanation: string) {
    const attempt = { t: Date.now(), kind, level: puzzleLevel, ms: performance.now() - startedAt, ok };
    record(attempt);
    done.push(attempt);
    feedback(ok ? 'Benar' : explanation, ok);
    const last = done.length >= SESSION_LENGTH;
    $('#hint').textContent = `Enter untuk ${last ? 'lihat hasil' : 'soal berikutnya'}, Esc untuk berhenti`;
    onKey = (e) => {
      if (!isEnter(e)) return;
      if (!last) return next();
      onDone({ kind, correct: done.filter((a) => a.ok).length, attempts: done });
    };
    $('#feedback').scrollIntoView({ block: 'nearest' });
  }

  function knights(puzzle: KnightsPuzzle) {
    const n = puzzle.statements.length;
    const guess: (boolean | null)[] = Array(n).fill(null);
    const rows = puzzle.statements
      .map(
        (s, i) => `<li>
          <button class="guess" data-guess="${i}"><kbd>${i + 1}</kbd> <span>?</span></button>
          <p><strong>${PEOPLE[i]}:</strong> "${statementText(s, i)}"</p>
        </li>`,
      )
      .join('');
    frame(
      puzzle.level,
      `<p class="muted">Ksatria selalu jujur, pembohong selalu bohong. Tentukan jenis tiap orang.</p>
       <ol class="people-list">${rows}</ol>`,
      `Tombol 1 sampai ${n} mengganti tebakan, Enter untuk jawab, Esc untuk berhenti`,
    );
    const startedAt = performance.now();
    let answered = false;

    const toggle = (i: number) => {
      if (answered) return;
      guess[i] = guess[i] !== true;
      const button = $(`[data-guess="${i}"]`);
      button.dataset.value = guess[i] ? 'knight' : 'knave';
      button.querySelector('span')!.textContent = guess[i] ? 'ksatria' : 'pembohong';
      feedback('', true);
    };
    root.querySelectorAll<HTMLButtonElement>('.guess').forEach((button) => {
      button.addEventListener('click', () => toggle(Number(button.dataset.guess)));
    });

    onKey = (e) => {
      const index = Number(e.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < n && !e.repeat) return toggle(index);
      if (!isEnter(e)) return;
      if (guess.includes(null)) return feedback('Tentukan jenis semua orang dulu', false);
      answered = true;
      const values = guess as boolean[];
      const wrong = contradictions(puzzle.statements, values);
      const reasons = wrong
        .map(
          (i) =>
            `<li>Kalau ${PEOPLE[i]} ${values[i] ? 'ksatria' : 'pembohong'}, ucapannya seharusnya ${values[i] ? 'benar' : 'salah'}, padahal pada tebakanmu ${values[i] ? 'salah' : 'benar'}.</li>`,
        )
        .join('');
      const key = puzzle.solution
        .map((k, i) => `${PEOPLE[i]} ${k ? 'ksatria' : 'pembohong'}`)
        .join(', ');
      settle(
        puzzle.level,
        startedAt,
        wrong.length === 0,
        `<p>Belum tepat.</p><ul>${reasons}</ul><p>Jawaban: ${key}.</p>`,
      );
    };
  }

  function order(puzzle: OrderPuzzle) {
    const names = PEOPLE.slice(0, puzzle.people);
    const initials = names.map((p) => p[0]).join('');
    frame(
      puzzle.level,
      `<p class="muted">${names.join(', ')} mengantre. Urutan pertama paling depan.</p>
       <ul class="clues">${puzzle.clues.map((c) => `<li>${clueText(c, puzzle.people)}</li>`).join('')}</ul>
       <label for="answer">Ketik inisial dari depan ke belakang (${initials.split('').join(' ')})</label>
       <input id="answer" class="memory-input" autocomplete="off" spellcheck="false" maxlength="${puzzle.people * 2}" />`,
      'Enter untuk jawab, Esc untuk berhenti',
    );
    const input = $<HTMLInputElement>('#answer');
    input.focus();
    const startedAt = performance.now();

    onKey = (e) => {
      if (!isEnter(e)) return;
      const typed = parseOrder(input.value, puzzle.people);
      if (!typed) return feedback(`Ketik ${puzzle.people} inisial, masing-masing sekali`, false);
      input.readOnly = true;
      const broken = puzzle.clues.filter((c) => !satisfies(c, typed));
      const key = puzzle.solution.map((i) => PEOPLE[i]).join(', ');
      settle(
        puzzle.level,
        startedAt,
        broken.length === 0,
        `<p>Belum tepat. Urutanmu melanggar:</p>
         <ul>${broken.map((c) => `<li>${clueText(c, puzzle.people)}</li>`).join('')}</ul>
         <p>Jawaban: ${key}.</p>`,
      );
    };
  }

  function next() {
    if (kind === 'knights') knights(knightsPuzzle(level()));
    else order(orderPuzzle(level()));
  }

  next();

  return {
    stop() {},
    presenting: () => false,
    key(event) {
      if (event.key === 'Escape') return onExit();
      // Enter pada tombol tebakan tidak boleh sekaligus mengekliknya.
      if (event.key === 'Enter') event.preventDefault();
      onKey(event);
    },
  };
}
