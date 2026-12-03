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
  type MemoryData,
  type MemoryKind,
  type MemorySession,
} from '../core/memory';

const DIGIT_MS = 800;
const GAP_MS = 200;
const NBACK_SHOW_MS = 500;
const NBACK_TRIAL_MS = 2500;
const WORD_MS = 2000;

export interface MemoryResult {
  session: MemorySession;
  headline: string;
  unit: string;
  detail: string;
}

export interface MemoryGame {
  kind: MemoryKind;
  key(event: KeyboardEvent): void;
  stop(): void;
  /** Sedang menampilkan stimulus, jadi sesi batal kalau tab ditinggal. */
  presenting(): boolean;
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function startMemoryGame(
  root: HTMLElement,
  kind: MemoryKind,
  memory: MemoryData,
  onDone: (result: MemoryResult) => void,
  onExit: () => void,
): MemoryGame {
  let timers: number[] = [];
  let showing = false;
  let onKey: (event: KeyboardEvent) => void = () => {};

  const later = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
  const stop = () => {
    timers.forEach(window.clearTimeout);
    timers = [];
    showing = false;
  };
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const text = (sel: string, value: string) => {
    $(sel).textContent = value;
  };
  const feedback = (message: string, ok: boolean) => {
    text('#feedback', message);
    $('#feedback').dataset.ok = String(ok);
  };
  const isEnter = (e: KeyboardEvent) => e.key === 'Enter' && !e.repeat;

  function frame(status: string, body: string, hint: string) {
    root.innerHTML = `
      <div class="hud"><span>${MEMORY_NAME[kind]}</span><span id="status">${status}</span></div>
      <div class="stage">
        ${body}
        <p id="feedback" role="status" aria-live="polite"></p>
      </div>
      <p id="hint" class="muted">${hint}</p>`;
  }

  function ready(instruction: string, status: string, begin: () => void) {
    frame(status, `<p class="instruction">${instruction}</p>`, 'Enter untuk mulai, Esc untuk batal');
    onKey = (e) => {
      if (isEnter(e)) begin();
    };
  }

  /** Tampilkan item satu per satu, lalu panggil `after`. */
  function present(items: string[], showMs: number, after: () => void) {
    showing = true;
    onKey = () => {};
    items.forEach((item, i) => {
      later(500 + i * (showMs + GAP_MS), () => text('#stimulus', item));
      later(500 + i * (showMs + GAP_MS) + showMs, () => text('#stimulus', ''));
    });
    later(500 + items.length * (showMs + GAP_MS), () => {
      showing = false;
      after();
    });
  }

  /* ---------- digit span ---------- */

  function span() {
    const backward = kind === 'span-b';
    let state = startSpan();
    const status = () => `${state.length} angka`;

    function round() {
      const digits = digitSequence(state.length);
      frame(status(), '<p class="stimulus" id="stimulus"></p>', 'Perhatikan angkanya. Esc untuk batal');
      present(digits.map(String), DIGIT_MS, () => ask(digits));
    }

    function ask(digits: number[]) {
      frame(
        status(),
        `<label for="answer" class="instruction">Ketik ${backward ? 'dari belakang' : 'sesuai urutan'}</label>
         <input id="answer" class="memory-input" inputmode="numeric" autocomplete="off" maxlength="24" />`,
        'Enter untuk jawab, Esc untuk batal',
      );
      const input = $<HTMLInputElement>('#answer');
      input.focus();
      onKey = (e) => {
        if (!isEnter(e)) return;
        const typed = input.value.replace(/\D/g, '');
        if (!typed) return;
        const expected = spanAnswer(digits, backward);
        const ok = typed === expected;
        state = nextSpan(state, ok);
        input.readOnly = true;
        const left = SPAN_TRIES - state.fails;
        feedback(
          ok
            ? 'Benar'
            : `Salah. Seharusnya ${expected.split('').join(' ')}${state.done ? '' : `. Sisa kesempatan: ${left}`}`,
          ok,
        );
        text('#hint', `Enter untuk ${state.done ? 'lihat hasil' : 'lanjut'}`);
        onKey = (again) => {
          if (!isEnter(again)) return;
          if (!state.done) return round();
          onDone({
            session: { t: Date.now(), kind, score: state.best, level: state.best },
            headline: String(state.best),
            unit: 'angka terpanjang',
            detail: '',
          });
        };
      };
    }

    ready(
      `Angka muncul satu per satu. Setelah itu ketik ${backward ? '<strong>dari belakang ke depan</strong>' : 'sesuai urutan'}.`,
      status(),
      round,
    );
  }

  /* ---------- N-back ---------- */

  function nback() {
    const n = memory.nback;

    function run() {
      const round = nbackRound(n);
      const pressed = round.letters.map(() => false);
      let current = -1;
      frame(
        `${n}-back`,
        '<p class="stimulus" id="stimulus"></p>',
        `Spasi kalau sama dengan ${n} huruf sebelumnya. Esc untuk batal`,
      );
      showing = true;
      round.letters.forEach((letter, i) => {
        later(500 + i * NBACK_TRIAL_MS, () => {
          current = i;
          text('#stimulus', letter);
          feedback('', true);
        });
        later(500 + i * NBACK_TRIAL_MS + NBACK_SHOW_MS, () => text('#stimulus', ''));
      });
      later(500 + round.letters.length * NBACK_TRIAL_MS, () => {
        showing = false;
        const result = scoreNBack(round, pressed);
        onDone({
          session: { t: Date.now(), kind, score: result.accuracy, level: n },
          headline: `${Math.round(result.accuracy * 100)}%`,
          unit: `akurasi ${n}-back`,
          detail: `<p class="muted">Tepat ${result.hits}, terlewat ${result.misses}, salah pencet ${result.falseAlarms}.</p>`,
        });
      });
      onKey = (e) => {
        if (e.key !== ' ' || e.repeat || current < 0 || pressed[current]) return;
        pressed[current] = true;
        const ok = round.targets[current];
        feedback(ok ? 'Tepat' : 'Bukan', ok);
      };
    }

    ready(
      `<strong>${n}-back.</strong> Huruf muncul bergantian. Tekan spasi kalau huruf sekarang sama dengan huruf ${n} langkah sebelumnya.`,
      `${n}-back`,
      run,
    );
  }

  /* ---------- recall kata ---------- */

  function words() {
    const count = memory.words;

    function run() {
      const list = wordList(count);
      frame(`${count} kata`, '<p class="stimulus word" id="stimulus"></p>', 'Ingat sebanyak mungkin. Esc untuk batal');
      present(list, WORD_MS, () => recall(list));
    }

    function recall(list: string[]) {
      const typed: string[] = [];
      let confirming = false;
      frame(
        '0 ditulis',
        `<label for="answer" class="instruction">Tulis kata yang kamu ingat, urutan bebas</label>
         <input id="answer" class="memory-input" autocomplete="off" spellcheck="false" maxlength="24" />
         <ul id="typed" class="chips"></ul>`,
        'Enter simpan kata. Enter pada kolom kosong untuk selesai, Esc untuk batal',
      );
      const input = $<HTMLInputElement>('#answer');
      input.focus();
      onKey = (e) => {
        if (!isEnter(e)) {
          if (confirming && e.key.length === 1) {
            confirming = false;
            feedback('', true);
          }
          return;
        }
        const word = normalizeWord(input.value);
        if (word) {
          confirming = false;
          input.value = '';
          if (typed.includes(word)) return feedback('Sudah ditulis', false);
          typed.push(word);
          feedback('', true);
          $('#typed').insertAdjacentHTML('beforeend', `<li>${esc(word)}</li>`);
          text('#status', `${typed.length} ditulis`);
          return;
        }
        // Dua kali Enter supaya sesi tidak selesai karena kepencet.
        if (!confirming) {
          confirming = true;
          return feedback('Tekan Enter sekali lagi untuk selesai', true);
        }
        const result = scoreWords(list, typed);
        const items = (title: string, values: string[]) =>
          values.length
            ? `<h2>${title}</h2><ul class="chips">${values.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`
            : '';
        onDone({
          session: { t: Date.now(), kind, score: result.recalled.length, level: list.length },
          headline: String(result.recalled.length),
          unit: `dari ${list.length} kata teringat`,
          detail:
            items('Teringat', result.recalled) +
            items('Terlewat', result.missed) +
            items('Tidak ada di daftar', result.extra),
        });
      };
    }

    ready(
      `${count} kata muncul satu per satu, ${WORD_MS / 1000} detik tiap kata. Setelah itu tulis yang kamu ingat.`,
      `${count} kata`,
      run,
    );
  }

  if (kind === 'nback') nback();
  else if (kind === 'words') words();
  else span();

  return {
    kind,
    stop,
    presenting: () => showing,
    key(event) {
      if (event.key === 'Escape') {
        stop();
        onExit();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        // Spasi di kolom ketik tetap spasi biasa.
        if (!(event.key === ' ' && event.target instanceof HTMLInputElement)) event.preventDefault();
      }
      onKey(event);
    },
  };
}
