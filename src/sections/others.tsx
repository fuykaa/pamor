// Memori, Logic, dan Spasial. Permainannya masih modul lama yang menggambar sendiri
// (src/ui/*-game.ts); beranda dan layar hasilnya sudah komponen React.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { LOGIC_KINDS, LOGIC_LEVELS, LOGIC_NAME, SESSION_LENGTH, addLogicAttempt, levelSize, type LogicKind } from '../core/logic';
import { MEMORY_KINDS, MEMORY_NAME, addSession, type MemoryKind } from '../core/memory';
import { median } from '../core/progress';
import {
  SPATIAL_KINDS,
  SPATIAL_LEVELS,
  SPATIAL_NAME,
  SPATIAL_SESSION,
  addSpatialAttempt,
  nextSpatialLevel,
  type SpatialKind,
} from '../core/spatial';
import { ModeButton, ResultLayout, SharedModes, goHome, seconds } from '../app/common';
import { useKeys } from '../app/keys';
import { commit, getData, show, useAppState } from '../app/state';
import { nextGameId, type Game } from '../app/screens';
import { startLogicGame, type LogicResult } from '../ui/logic-game';
import { startMemoryGame, type MemoryResult } from '../ui/memory-game';
import { startSpatialGame, type SpatialResult } from '../ui/spatial-game';

/* ---------- memulai ---------- */

export function startMemory(kind: MemoryKind) {
  show({
    name: 'game',
    id: nextGameId(),
    game: 'memory',
    launch: (root) =>
      startMemoryGame(
        root,
        kind,
        getData().memory,
        (result) => {
          const data = getData();
          commit({ ...data, memory: addSession(data.memory, result.session, result.faces) });
          show({ name: 'memory-result', result, shownAt: performance.now() });
        },
        goHome,
      ),
  });
}

export function startLogic(kind: LogicKind) {
  show({
    name: 'game',
    id: nextGameId(),
    game: 'logic',
    launch: (root) =>
      startLogicGame(
        root,
        kind,
        () => getData().logic.levels[kind].level,
        (attempt) => commit({ ...getData(), logic: addLogicAttempt(getData().logic, attempt) }),
        (result) => show({ name: 'logic-result', result, shownAt: performance.now() }),
        goHome,
      ),
  });
}

export function startSpatial(kind: SpatialKind) {
  show({
    name: 'game',
    id: nextGameId(),
    game: 'spatial',
    launch: (root) =>
      startSpatialGame(
        root,
        kind,
        getData().spatial.levels[kind],
        (attempt) => commit({ ...getData(), spatial: addSpatialAttempt(getData().spatial, attempt) }),
        (result) => {
          // Level dinilai hanya untuk sesi yang selesai.
          const data = getData();
          const correct = result.attempts.filter((a) => a.ok).length;
          const levels = { ...data.spatial.levels, [kind]: nextSpatialLevel(result.level, correct) };
          commit({ ...data, spatial: { ...data.spatial, levels } });
          show({ name: 'spatial-result', result, shownAt: performance.now() });
        },
        goHome,
      ),
  });
}

/** Tombol angka di beranda bagian ini; true kalau dipakai. */
export function otherHomeKey(section: 'memory' | 'logic' | 'spatial', event: KeyboardEvent, pressed: string) {
  const kinds: readonly string[] =
    section === 'memory' ? MEMORY_KINDS : section === 'logic' ? LOGIC_KINDS : SPATIAL_KINDS;
  const index = kinds.findIndex((_, i) => String(i + 1) === pressed);
  if (index >= 0) {
    // Supaya angka pintasan tidak ikut terketik.
    event.preventDefault();
    if (section === 'memory') startMemory(MEMORY_KINDS[index]);
    else if (section === 'logic') startLogic(LOGIC_KINDS[index]);
    else startSpatial(SPATIAL_KINDS[index]);
  } else if (pressed === 'p') show({ name: 'progress' });
  else if (pressed === 's') show({ name: 'stats' });
  else return false;
  return true;
}

/* ---------- beranda ---------- */

export function MemoryHome() {
  const { data } = useAppState();
  const best = (kind: MemoryKind) =>
    data.memory.sessions
      .filter((s) => s.kind === kind)
      .reduce((top, s) => Math.max(top, kind === 'nback' ? s.level : s.score), 0);
  const about: Record<MemoryKind, string> = {
    'span-f': `Ingat deret angka${best('span-f') ? `. Terbaik: ${best('span-f')}` : ''}`,
    'span-b': `Ingat lalu balik urutannya${best('span-b') ? `. Terbaik: ${best('span-b')}` : ''}`,
    nback: `Berikutnya ${data.memory.nback}-back, sekitar 1 menit`,
    words: `Berikutnya ${data.memory.words} kata${best('words') ? `. Terbanyak teringat: ${best('words')}` : ''}`,
    names: `Hafalkan wajah dan nama. Berikutnya ${data.memory.names} orang`,
  };
  return (
    <nav className="modes" aria-label="Latihan memori">
      {MEMORY_KINDS.map((kind, i) => (
        <ModeButton
          key={kind}
          hotkey={String(i + 1)}
          title={MEMORY_NAME[kind]}
          about={about[kind]}
          action="memory-start"
          kind={kind}
          onClick={() => startMemory(kind)}
        />
      ))}
      <SharedModes />
    </nav>
  );
}

export function LogicHome() {
  const { data } = useAppState();
  return (
    <nav className="modes" aria-label="Latihan logic">
      {LOGIC_KINDS.map((kind, i) => {
        const { level } = data.logic.levels[kind];
        return (
          <ModeButton
            key={kind}
            hotkey={String(i + 1)}
            title={LOGIC_NAME[kind]}
            about={`Level ${level} dari ${LOGIC_LEVELS}, ${levelSize(kind, level)} orang, ${SESSION_LENGTH} soal`}
            action="logic-start"
            kind={kind}
            onClick={() => startLogic(kind)}
          />
        );
      })}
      <SharedModes />
    </nav>
  );
}

export function SpatialHome() {
  const { data } = useAppState();
  return (
    <nav className="modes" aria-label="Latihan spasial">
      {SPATIAL_KINDS.map((kind, i) => (
        <ModeButton
          key={kind}
          hotkey={String(i + 1)}
          title={SPATIAL_NAME[kind]}
          about={`Level ${data.spatial.levels[kind]} dari ${SPATIAL_LEVELS}, ${SPATIAL_SESSION} soal`}
          action="spatial-start"
          kind={kind}
          onClick={() => startSpatial(kind)}
        />
      ))}
      <SharedModes />
    </nav>
  );
}

/* ---------- permainan lama di dalam React ---------- */

export function GameHost({ launch }: { launch: (root: HTMLElement) => Game }) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);

  useLayoutEffect(() => {
    const running = launch(host.current!);
    game.current = running;
    return () => running.stop();
  }, [launch]);

  // Timer diperlambat di tab tersembunyi, jadi sesi yang sedang menampilkan soal dibatalkan.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && game.current?.presenting()) {
        show({ name: 'home', notice: 'Sesi memori dibatalkan karena tab ditinggal saat soal tampil.' });
      }
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  useKeys((event) => game.current?.key(event));
  // display: contents, supaya isi permainan tetap anak langsung dari tata letak <main>.
  return <div ref={host} className="host" />;
}

/* ---------- hasil ---------- */

export function MemoryResultScreen({ result, shownAt }: { result: MemoryResult; shownAt: number }) {
  const { data } = useAppState();
  const { kind } = result.session;
  const next =
    kind === 'nback'
      ? `Sesi berikutnya ${data.memory.nback}-back.`
      : kind === 'words'
        ? `Sesi berikutnya ${data.memory.words} kata.`
        : kind === 'names'
          ? `Sesi berikutnya ${data.memory.names} orang.`
          : '';
  return (
    <ResultLayout
      title={`${MEMORY_NAME[kind]} selesai`}
      score={result.headline}
      unit={result.unit}
      note={next}
      againAction="memory-again"
      shownAt={shownAt}
      onAgain={() => startMemory(kind)}
    >
      {/* Detail dibuat oleh memory-game.ts; teks ketikan pengguna sudah di-escape di sana. */}
      <section dangerouslySetInnerHTML={{ __html: result.detail }} />
    </ResultLayout>
  );
}

export function LogicResultScreen({ result, shownAt }: { result: LogicResult; shownAt: number }) {
  const { data } = useAppState();
  const { kind, correct, attempts } = result;
  const total = attempts.reduce((sum, a) => sum + a.ms, 0);
  return (
    <ResultLayout
      title={`${LOGIC_NAME[kind]} selesai`}
      score={correct}
      unit={`benar dari ${attempts.length}`}
      note={`Waktu total ${seconds(total)}. Level sekarang ${data.logic.levels[kind].level}.`}
      againAction="logic-again"
      shownAt={shownAt}
      onAgain={() => startLogic(kind)}
    />
  );
}

export function SpatialResultScreen({ result, shownAt }: { result: SpatialResult; shownAt: number }) {
  const { data } = useAppState();
  const { kind, level, attempts } = result;
  const correct = attempts.filter((a) => a.ok);
  const typical = correct.length ? seconds(median(correct.map((a) => a.ms))) : '-';
  const now = data.spatial.levels[kind];
  const change =
    now > level ? `Naik ke level ${now}.` : now < level ? `Turun ke level ${now}.` : `Tetap di level ${now}.`;
  return (
    <ResultLayout
      title={`${SPATIAL_NAME[kind]} selesai`}
      score={correct.length}
      unit={`benar dari ${attempts.length}`}
      note={`Waktu tengah jawaban benar ${typical}. ${change}`}
      againAction="spatial-again"
      shownAt={shownAt}
      onAgain={() => startSpatial(kind)}
    />
  );
}
