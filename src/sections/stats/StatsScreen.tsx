import { useRef } from 'react';
import { LEVEL_INFO, MAX_LEVEL, OPS, OP_NAME, OP_SYMBOL, skillLabel } from '../../core/generator';
import { findWeaknesses, summarize } from '../../core/progress';
import { parseData } from '../../core/store';
import { Kbd, Notice, goHome, percent, seconds } from '../../app/common';
import { ignorable, useKeys } from '../../app/keys';
import { commit, getData, levels, show, useAppState } from '../../app/state';
import type { AppData } from '../../core/store';

function exportData() {
  const blob = new Blob([JSON.stringify(getData())], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `latihan-otak-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  show({ name: 'stats', notice: `Cadangan diunduh: ${link.download}` });
}

async function readImport(file: File) {
  try {
    show({ name: 'stats', pending: parseData(await file.text()) });
  } catch {
    show({ name: 'stats', notice: 'Berkas itu bukan cadangan Latihan Otak yang utuh. Data sekarang tidak diubah.' });
  }
}

const when = (t: number) => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

export function StatsScreen({ notice, pending }: { notice?: string; pending?: AppData }) {
  const { data } = useAppState();
  const file = useRef<HTMLInputElement>(null);
  const weak = findWeaknesses(data.attempts, levels()).slice(0, 8);
  const rushes = data.rushes.slice(-8).reverse();
  const cancel = () => show({ name: 'stats' });

  useKeys((event) => {
    if (ignorable(event)) return;
    const pressed = event.key.toLowerCase();
    if (pressed === 'escape') (pending ? cancel : goHome)();
    else if (pressed === 'e') exportData();
    else if (pressed === 'i') file.current?.click();
  });

  return (
    <>
      <header>
        <h1>Statistik</h1>
      </header>
      <section>
        <h2>Per operasi (100 jawaban terakhir)</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">Operasi</th>
              <th scope="col">Level</th>
              <th scope="col">Jawaban</th>
              <th scope="col">Akurasi</th>
              <th scope="col">Waktu tengah</th>
            </tr>
          </thead>
          <tbody>
            {OPS.map((op) => {
              const sum = summarize(data.attempts, op);
              return (
                <tr key={op}>
                  <th scope="row">{OP_NAME[op]}</th>
                  <td>{data.adapt[op].level}</td>
                  <td>{sum.count}</td>
                  <td>{sum.count ? percent(sum.accuracy) : '-'}</td>
                  <td>{seconds(sum.medianMs)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section>
        <h2>Paling lemah</h2>
        {weak.length ? (
          <table>
            <thead>
              <tr>
                <th scope="col">Jenis soal</th>
                <th scope="col">Salah</th>
                <th scope="col">Waktu tengah</th>
              </tr>
            </thead>
            <tbody>
              {weak.map((w) => (
                <tr key={w.skill}>
                  <th scope="row">{skillLabel(w.skill)}</th>
                  <td>
                    {w.errors} / {w.count}
                  </td>
                  <td>{seconds(w.medianMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">Belum ada. Main Rush untuk mengumpulkan data.</p>
        )}
      </section>
      <section>
        <h2>Arti level</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">Level</th>
              {OPS.map((op) => (
                <th scope="col" key={op}>
                  {OP_NAME[op]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: MAX_LEVEL }, (_, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                {OPS.map((op) => {
                  const info = LEVEL_INFO[op][i];
                  const current = data.adapt[op].level === i + 1;
                  return (
                    <td key={op} className={current ? 'current' : undefined}>
                      {info.example}
                      <span className="about">
                        {info.about}
                        {current ? ' (kamu di sini)' : ''}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h2>Rush terakhir</h2>
        {rushes.length ? (
          <table>
            <thead>
              <tr>
                <th scope="col">Waktu</th>
                <th scope="col">Operasi</th>
                <th scope="col">Benar</th>
                <th scope="col">Salah</th>
              </tr>
            </thead>
            <tbody>
              {rushes.map((r) => (
                <tr key={r.t}>
                  <th scope="row">{when(r.t)}</th>
                  <td>{r.ops.map((op) => OP_SYMBOL[op]).join(' ')}</td>
                  <td>{r.correct}</td>
                  <td>{r.wrong}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">Belum ada Rush yang selesai.</p>
        )}
      </section>
      <Notice text={notice} />
      {pending && (
        <div className="notice" role="alertdialog" aria-label="Konfirmasi impor">
          <p>
            Impor akan menimpa data tersimpan ({data.attempts.length} jawaban math, {data.memory.sessions.length} sesi
            memori, {data.logic.attempts.length} soal logic, {data.spatial.attempts.length} soal spasial) dengan isi
            berkas ({pending.attempts.length}, {pending.memory.sessions.length}, {pending.logic.attempts.length},{' '}
            {pending.spatial.attempts.length}).
          </p>
          <div className="actions">
            <button
              className="primary"
              data-action="confirm-import"
              onClick={() => {
                commit(pending);
                show({ name: 'stats', notice: 'Data diimpor.' });
              }}
            >
              Timpa data
            </button>
            <button data-action="cancel-import" onClick={cancel}>
              Batal
            </button>
          </div>
        </div>
      )}
      <div className="actions">
        <button data-action="export" onClick={exportData}>
          <Kbd>E</Kbd> Ekspor cadangan
        </button>
        <button data-action="import" onClick={() => file.current?.click()}>
          <Kbd>I</Kbd> Impor cadangan
        </button>
        <button data-action="home" onClick={goHome}>
          <Kbd>Esc</Kbd> Beranda
        </button>
      </div>
      <input
        type="file"
        id="file"
        ref={file}
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = '';
          if (chosen) void readImport(chosen);
        }}
      />
    </>
  );
}
