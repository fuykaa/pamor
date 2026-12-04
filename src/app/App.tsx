import { Notice, TAB_KEYS, Tabs } from './common';
import { ignorable, useKeys } from './keys';
import { setSection, show, useAppState } from './state';
import type { Screen } from './screens';
import { applyUpdate, useUpdateReady } from './update';
import { CustomScreen, MathHome, MathResult, PlayScreen, mathHomeKey } from '../sections/math/MathScreens';
import { LogicGame } from '../sections/logic/LogicGame';
import { SpatialGame } from '../sections/spatial/SpatialGame';
import {
  LogicHome,
  LogicResultScreen,
  MemoryHome,
  SpatialHome,
  SpatialResultScreen,
  otherHomeKey,
} from '../sections/others';
import { MemoryGame } from '../sections/memory/MemoryGame';
import { MemoryResultScreen } from '../sections/memory/MemoryResult';
import { StatsScreen } from '../sections/stats/StatsScreen';
import { ProgressScreen } from '../sections/progress/ProgressScreen';
import { AboutScreen } from '../sections/AboutScreen';
import { KraepelinGame, KraepelinResult } from '../sections/kraepelin/KraepelinScreens';
import { BattleScreen, startBattle } from '../sections/battle/BattleScreen';
import { battleConfigured } from '../sections/battle/transport';

/** Hanya di beranda, jadi tidak pernah mengganggu sesi latihan. */
function UpdateNotice() {
  const ready = useUpdateReady();
  if (!ready) return null;
  return (
    <p className="notice update" role="status">
      Versi baru Pamor tersedia.
      <button className="primary" data-action="update" onClick={applyUpdate}>
        Muat ulang
      </button>
    </p>
  );
}

function Home({ notice }: { notice?: string }) {
  const { section } = useAppState();
  useKeys((event) => {
    if (ignorable(event)) return;
    const pressed = event.key.toLowerCase();
    if (TAB_KEYS[pressed]) setSection(TAB_KEYS[pressed]);
    else if (pressed === 't') show({ name: 'about' });
    else if (pressed === 'b' && battleConfigured()) startBattle();
    else if (section === 'math') mathHomeKey(event, pressed);
    else otherHomeKey(section, event, pressed);
  });
  return (
    <>
      <Tabs />
      <UpdateNotice />
      {section === 'math' ? (
        <MathHome />
      ) : section === 'memory' ? (
        <MemoryHome />
      ) : section === 'logic' ? (
        <LogicHome />
      ) : (
        <SpatialHome />
      )}
      <Notice text={notice} />
    </>
  );
}

function Current({ screen }: { screen: Screen }) {
  switch (screen.name) {
    case 'home':
      return <Home notice={screen.notice} />;
    case 'play':
      return <PlayScreen key={screen.play.id} play={screen.play} />;
    case 'result':
      return <MathResult {...screen} />;
    case 'custom':
      return <CustomScreen notice={screen.notice} />;
    case 'stats':
      return <StatsScreen notice={screen.notice} pending={screen.pending} />;
    case 'progress':
      return <ProgressScreen />;
    case 'about':
      return <AboutScreen />;
    case 'memory':
      return <MemoryGame key={screen.id} kind={screen.kind} />;
    case 'logic':
      return <LogicGame key={screen.id} kind={screen.kind} />;
    case 'spatial':
      return <SpatialGame key={screen.id} kind={screen.kind} />;
    case 'memory-result':
      return <MemoryResultScreen result={screen.result} shownAt={screen.shownAt} />;
    case 'logic-result':
      return <LogicResultScreen result={screen.result} shownAt={screen.shownAt} />;
    case 'spatial-result':
      return <SpatialResultScreen result={screen.result} shownAt={screen.shownAt} />;
    case 'kraepelin':
      return <KraepelinGame key={screen.id} />;
    case 'kraepelin-result':
      return <KraepelinResult session={screen.session} shownAt={screen.shownAt} />;
    case 'battle':
      return <BattleScreen key={screen.id} code={screen.code} />;
  }
}

export function App() {
  const { screen, storageError } = useAppState();
  const game = ['memory', 'logic', 'spatial', 'kraepelin'].includes(screen.name) ? screen.name : undefined;
  return (
    <main id="app" data-screen={game ? 'play' : screen.name} data-game={game}>
      <p id="storage-error" className="notice error" role="alert" hidden={!storageError}>
        {storageError}
      </p>
      <Current screen={screen} />
    </main>
  );
}
