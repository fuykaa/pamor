// Beranda Memori, Logic, dan Spasial, serta layar hasil Logic dan Spasial.
import { LOGIC_KINDS, LOGIC_LEVELS, LOGIC_NAME, SESSION_LENGTH, levelSize } from '../core/logic';
import { MEMORY_KINDS, MEMORY_NAME, type MemoryKind } from '../core/memory';
import { median } from '../core/progress';
import { SPATIAL_KINDS, SPATIAL_LEVELS, SPATIAL_NAME, SPATIAL_SESSION } from '../core/spatial';
import { ModeButton, ResultLayout, SharedModes, seconds } from '../app/common';
import { show, useAppState } from '../app/state';
import { startLogic, type LogicResult } from './logic/LogicGame';
import { startMemory } from './memory/session';
import { logicArt, memoryArt, spatialArt } from './mode-art';
import { startSpatial, type SpatialResult } from './spatial/SpatialGame';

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
          art={memoryArt(kind)}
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
            art={logicArt(kind)}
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
          art={spatialArt(kind)}
          action="spatial-start"
          kind={kind}
          onClick={() => startSpatial(kind)}
        />
      ))}
      <SharedModes />
    </nav>
  );
}

/* ---------- hasil ---------- */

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
