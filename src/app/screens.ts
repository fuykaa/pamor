import type { AppData } from '../core/store';
import type { Play } from '../sections/math/play';
import type { LogicKind } from '../core/logic';
import type { SpatialKind } from '../core/spatial';
import type { KraepelinSession } from '../core/kraepelin';
import type { LogicResult } from '../sections/logic/LogicGame';
import type { MemoryKind } from '../core/memory';
import type { MemoryResult } from '../sections/memory/session';
import type { SpatialResult } from '../sections/spatial/SpatialGame';

export type Section = 'math' | 'memory' | 'logic' | 'spatial';

export type Screen =
  | { name: 'home'; notice?: string }
  | { name: 'play'; play: Play }
  | { name: 'result'; play: Play; best: number; previousBest: number; shownAt: number }
  | { name: 'stats'; notice?: string; pending?: AppData }
  | { name: 'custom'; notice?: string }
  | { name: 'progress' }
  | { name: 'about' }
  | { name: 'memory'; id: number; kind: MemoryKind }
  | { name: 'logic'; id: number; kind: LogicKind }
  | { name: 'spatial'; id: number; kind: SpatialKind }
  | { name: 'memory-result'; result: MemoryResult; shownAt: number }
  | { name: 'logic-result'; result: LogicResult; shownAt: number }
  | { name: 'spatial-result'; result: SpatialResult; shownAt: number }
  | { name: 'kraepelin'; id: number }
  | { name: 'kraepelin-result'; session: KraepelinSession; shownAt: number }
  | { name: 'battle'; id: number; code?: string };

let games = 0;
export const nextGameId = () => ++games;
