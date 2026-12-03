import { MEMORY_NAME } from '../../core/memory';
import { nameMatches } from '../../core/names';
import { ResultLayout } from '../../app/common';
import { useAppState } from '../../app/state';
import { faceUrl } from '../../ui/faces';
import { startMemory, type MemoryDetail, type MemoryResult } from './session';

function Chips({ title, words }: { title: string; words: string[] }) {
  if (!words.length) return null;
  return (
    <>
      <h2>{title}</h2>
      <ul className="chips">
        {words.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </>
  );
}

function Detail({ detail }: { detail: MemoryDetail }) {
  switch (detail.type) {
    case 'none':
      return null;
    case 'nback':
      return (
        <p className="muted">
          Tepat {detail.hits}, terlewat {detail.misses}, salah pencet {detail.falseAlarms}.
        </p>
      );
    case 'words':
      return (
        <>
          <Chips title="Teringat" words={detail.recalled} />
          <Chips title="Terlewat" words={detail.missed} />
          <Chips title="Tidak ada di daftar" words={detail.extra} />
        </>
      );
    case 'names':
      return (
        <ul className="people">
          {detail.people.map((p) => {
            const ok = nameMatches(p.answer, p.name);
            return (
              <li key={p.face}>
                <img src={faceUrl(p.face)} alt="" />
                <strong>{p.name}</strong>
                <span data-ok={String(ok)}>{ok ? 'Benar' : p.answer ? `Kamu jawab ${p.answer}` : 'Lupa'}</span>
              </li>
            );
          })}
        </ul>
      );
  }
}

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
      <section>
        <Detail detail={result.detail} />
      </section>
    </ResultLayout>
  );
}
