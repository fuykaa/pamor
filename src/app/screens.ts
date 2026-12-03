import type { AppData } from '../core/store';
import type { Play } from '../sections/math/play';
import type { LogicResult } from '../ui/logic-game';
import type { MemoryKind } from '../core/memory';
import type { MemoryResult } from '../sections/memory/session';
import type { SpatialResult } from '../ui/spatial-game';

export type Section = 'math' | 'memory' | 'logic' | 'spatial';

/** Permainan lama yang menggambar sendiri ke dalam satu elemen. */
export interface Game {
  key(event: KeyboardEvent): void;
  stop(): void;
  /** Sedang menampilkan soal, jadi sesi dibatalkan kalau tab ditinggal. */
  presenting(): boolean;
}

export type Screen =
  | { name: 'home'; notice?: string }
  | { name: 'play'; play: Play }
  | { name: 'result'; play: Play; best: number; previousBest: number; shownAt: number }
  | { name: 'stats'; notice?: string; pending?: AppData }
  | { name: 'custom'; notice?: string }
  | { name: 'progress' }
  | { name: 'memory'; id: number; kind: MemoryKind }
  | { name: 'game'; id: number; game: 'logic' | 'spatial'; launch: (root: HTMLElement) => Game }
  | { name: 'memory-result'; result: MemoryResult; shownAt: number }
  | { name: 'logic-result'; result: LogicResult; shownAt: number }
  | { name: 'spatial-result'; result: SpatialResult; shownAt: number };

let games = 0;
export const nextGameId = () => ++games;
