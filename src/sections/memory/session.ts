import { addSession, type MemoryKind, type MemorySession } from '../../core/memory';
import { commit, getData, show } from '../../app/state';
import { nextGameId } from '../../app/screens';

/** Rincian hasil yang ditampilkan di layar hasil. */
export type MemoryDetail =
  | { type: 'none' }
  | { type: 'nback'; hits: number; misses: number; falseAlarms: number }
  | { type: 'words'; recalled: string[]; missed: string[]; extra: string[] }
  | { type: 'names'; people: { face: string; name: string; answer: string }[] };

export interface MemoryResult {
  session: MemorySession;
  headline: string;
  unit: string;
  detail: MemoryDetail;
  /** Berkas wajah yang dipakai sesi ini. */
  faces?: string[];
}

export function startMemory(kind: MemoryKind) {
  show({ name: 'memory', id: nextGameId(), kind });
}

/** Catat sesi yang selesai lalu tampilkan hasilnya. Sesi yang dibatalkan tidak pernah sampai ke sini. */
export function finishMemory(result: MemoryResult) {
  const data = getData();
  commit({ ...data, memory: addSession(data.memory, result.session, result.faces) });
  show({ name: 'memory-result', result, shownAt: performance.now() });
}
