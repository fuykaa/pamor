import { Kbd, Notice, TAB_KEYS, Tabs, goHome } from './common';
import { ignorable, useKeys } from './keys';
import { setSection, useAppState } from './state';
import type { Screen } from './screens';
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
import {
  logicProgressBody,
  memoryProgressBody,
  progressBody,
  spatialProgressBody,
} from '../ui/progress-view';

function Home({ notice }: { notice?: string }) {
  const { section } = useAppState();
  useKeys((event) => {
    if (ignorable(event)) return;
    const pressed = event.key.toLowerCase();
    if (TAB_KEYS[pressed]) setSection(TAB_KEYS[pressed]);
    else if (section === 'math') mathHomeKey(event, pressed);
    else otherHomeKey(section, event, pressed);
  });
  return (
    <>
      <Tabs />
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

const PROGRESS_TITLE = { math: 'math', memory: 'memori', logic: 'logic', spatial: 'spasial' };

function ProgressScreen() {
  const { data, section } = useAppState();
  useKeys((event) => {
    if (!ignorable(event) && event.key === 'Escape') goHome();
  });
  // Grafiknya masih dibuat sebagai teks SVG; akan jadi komponen di tahap berikutnya.
  const body =
    section === 'spatial'
      ? spatialProgressBody(data.spatial.attempts)
      : section === 'memory'
        ? memoryProgressBody(data.memory.sessions)
        : section === 'logic'
          ? logicProgressBody(data.logic.attempts)
          : progressBody(data.attempts, data.dailies);
  return (
    <>
      <header>
        <h1>Progress {PROGRESS_TITLE[section]}</h1>
      </header>
      <div className="host" dangerouslySetInnerHTML={{ __html: body }} />
      <div className="actions">
        <button data-action="home" onClick={goHome}>
          <Kbd>Esc</Kbd> Beranda
        </button>
      </div>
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
  }
}

export function App() {
  const { screen, storageError } = useAppState();
  const game = ['memory', 'logic', 'spatial'].includes(screen.name) ? screen.name : undefined;
  return (
    <main id="app" data-screen={game ? 'play' : screen.name} data-game={game}>
      <p id="storage-error" className="notice error" role="alert" hidden={!storageError}>
        {storageError}
      </p>
      <Current screen={screen} />
    </main>
  );
}
