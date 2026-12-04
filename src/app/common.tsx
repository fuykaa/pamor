import type { ReactNode } from 'react';
import { RESULT_GUARD_MS, ignorable, useKeys } from './keys';
import { setSection, show, useAppState } from './state';
import type { Section } from './screens';
import { battleConfigured } from '../sections/battle/transport';

export const Kbd = ({ children }: { children: ReactNode }) => <kbd>{children}</kbd>;

export const seconds = (ms: number) =>
  ms ? `${(ms / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} dtk` : '-';
export const percent = (x: number) => `${Math.round(x * 100)}%`;

export const goHome = () => show({ name: 'home' });

export function Notice({ text }: { text?: string }) {
  return text ? (
    <p className="notice" role="status">
      {text}
    </p>
  ) : null;
}

interface ModeProps {
  hotkey: string;
  title: string;
  about: ReactNode;
  action: string;
  kind?: string;
  primary?: boolean;
  /** Gambar kecil di sisi kanan kartu. */
  art?: ReactNode;
  /** Selebar satu baris penuh di kisi kartu. */
  wide?: boolean;
  onClick: () => void;
}

export function ModeButton({ hotkey, title, about, action, kind, primary, art, wide, onClick }: ModeProps) {
  const classes = ['mode', primary && 'primary', art && 'with-art', wide && 'span-row'].filter(Boolean).join(' ');
  return (
    <button className={classes} data-action={action} data-kind={kind} onClick={onClick}>
      <Kbd>{hotkey}</Kbd>
      <strong>{title}</strong>
      <span>{about}</span>
      {art}
    </button>
  );
}

const TABS: { id: Section; hotkey: string; label: string }[] = [
  { id: 'math', hotkey: 'M', label: 'Math' },
  { id: 'memory', hotkey: 'E', label: 'Memori' },
  { id: 'logic', hotkey: 'L', label: 'Logic' },
  { id: 'spatial', hotkey: 'A', label: 'Spasial' },
];

export const TAB_KEYS = Object.fromEntries(TABS.map((t) => [t.hotkey.toLowerCase(), t.id])) as Record<
  string,
  Section
>;

export function Tabs() {
  const { section } = useAppState();
  return (
    <header className="top">
      <div className="brand">
        <h1>Pamor</h1>
        <button className="about-link" data-action="about" title="Tentang (T)" onClick={() => show({ name: 'about' })}>
          ?<span className="visually-hidden"> Tentang app</span>
        </button>
        {battleConfigured() && (
          <button className="battle-link" data-action="battle" title="Battle dengan teman (B)" onClick={() => show({ name: 'battle', id: Date.now() })}>
            Battle
          </button>
        )}
      </div>
      <nav className="tabs" aria-label="Bagian">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            data-action="section"
            data-section={tab.id}
            aria-pressed={section === tab.id}
            onClick={() => setSection(tab.id)}
          >
            <Kbd>{tab.hotkey}</Kbd> {tab.label}
          </button>
        ))}
      </nav>
    </header>
  );
}

/** Menu Progress dan cadangan yang sama di bagian Memori, Logic, dan Spasial. */
export function SharedModes() {
  return (
    <>
      <ModeButton hotkey="P" title="Progress" about="Grafik dari hari ke hari" action="progress" onClick={() => show({ name: 'progress' })} />
      <ModeButton
        hotkey="S"
        title="Cadangan data"
        about="Ekspor dan impor, di halaman Statistik"
        action="stats"
        onClick={() => show({ name: 'stats' })}
      />
    </>
  );
}

interface ResultProps {
  title: string;
  score: ReactNode;
  unit: string;
  note: ReactNode;
  /** data-action tombol Main lagi; dipertahankan untuk uji browser. */
  againAction: string;
  shownAt: number;
  onAgain: () => void;
  children?: ReactNode;
}

/** Satu layar hasil untuk semua latihan. */
export function ResultLayout({ title, score, unit, note, againAction, shownAt, onAgain, children }: ResultProps) {
  useKeys((event) => {
    if (ignorable(event)) return;
    const pressed = event.key.toLowerCase();
    if (pressed === 'escape') goHome();
    else if (pressed === 'enter' && performance.now() - shownAt > RESULT_GUARD_MS) onAgain();
  });
  return (
    <>
      <header>
        <h1>{title}</h1>
        <p className="score">
          {score}
          <span className="muted"> {unit}</span>
        </p>
        <p className="muted">{note}</p>
      </header>
      {children}
      <div className="actions">
        <button className="primary" data-action={againAction} onClick={onAgain}>
          <Kbd>Enter</Kbd> Main lagi
        </button>
        <button data-action="home" onClick={goHome}>
          <Kbd>Esc</Kbd> Beranda
        </button>
      </div>
    </>
  );
}
