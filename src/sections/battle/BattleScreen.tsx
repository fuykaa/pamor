// Battle dua pemain lewat internet. HP pembuat ruang menjadi wasit: memegang jalannya pertandingan dan
// mengirim keadaan terbaru ke lawan. Lawan hanya mengirim nama dan jawabannya.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BATTLE_MODES,
  BATTLE_TARGET,
  COUNTDOWN_MS,
  FORFEIT_MS,
  GRACE_MS,
  WARN_MS,
  QUIET_MS,
  REVEAL_MS,
  addBattleRecord,
  battleQuestion,
  bothLocked,
  cleanName,
  firstQuestion,
  forfeitTo,
  isRoomCode,
  judge,
  newBattle,
  newSeed,
  nextQuestion,
  other,
  questionMs,
  recordAnswer,
  roomCode,
  startCountdown,
  type BattleSettings,
  type BattleState,
  type Claim,
  type Player,
} from '../../core/battle';
import { Kbd, goHome } from '../../app/common';
import { ignorable, useKeys } from '../../app/keys';
import { nextGameId } from '../../app/screens';
import { commit, getData, show, useAppState } from '../../app/state';
import { useTouch } from '../../app/touch';
import { CubeViews } from '../spatial/draw';
import { battleAvailable, connect, type ConnectStatus, type Message, type Transport } from './transport';

export const startBattle = (code?: string) => show({ name: 'battle', id: nextGameId(), code });

/** Tiga titik berdenyut: tanda app sedang menunggu, bukan macet. */
const Dots = () => (
  <span className="dots" aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);

/** Titik hijau "Tersambung" atau titik redup "Menyambung". */
const Link = ({ status }: { status: ConnectStatus }) => (
  <span className="link-status" data-status={status} id="battle-link-status">
    <span className="light" aria-hidden="true" />
    {status === 'ready' ? 'Tersambung' : status === 'error' ? 'Tidak tersambung' : 'Menyambung'}
  </span>
);

const shareLink = (code: string) => `${window.location.origin}${window.location.pathname}#battle=${code}`;

/* ---------- persiapan: nama, buat ruang, atau gabung ---------- */

export function BattleScreen({ code: linked }: { code?: string }) {
  const [room, setRoom] = useState<{ code: string; role: Player } | null>(null);
  if (!room) return <BattleSetup linked={linked} onRoom={setRoom} />;
  return <Room key={`${room.role}-${room.code}`} code={room.code} role={room.role} onLeave={() => setRoom(null)} />;
}

function BattleSetup({ linked, onRoom }: { linked?: string; onRoom: (room: { code: string; role: Player }) => void }) {
  const { data } = useAppState();
  const [name, setName] = useState(data.battle.name);
  const [code, setCode] = useState(linked ?? '');
  const [error, setError] = useState('');
  const online = battleAvailable();
  const records = data.battle.records;
  const wins = records.filter((r) => r.won).length;

  function saveName(): string | null {
    const clean = cleanName(name);
    if (!clean) {
      setError('Isi nama panggilan dulu, supaya lawan tahu siapa kamu.');
      return null;
    }
    const current = getData();
    if (current.battle.name !== clean) commit({ ...current, battle: { ...current.battle, name: clean } });
    return clean;
  }

  function create() {
    if (saveName()) onRoom({ code: roomCode(), role: 'host' });
  }

  function join() {
    if (!saveName()) return;
    if (!isRoomCode(code)) return setError('Kode ruang terdiri dari 4 angka.');
    onRoom({ code, role: 'guest' });
  }

  useKeys((event) => {
    if (event.key === 'Escape') goHome();
  });

  return (
    <>
      <header>
        <h1>Battle</h1>
        <p className="muted">
          Dua pemain, soal yang sama, rebutan jawaban benar. Yang pertama mencapai {BATTLE_TARGET} poin menang.
        </p>
      </header>
      {!online ? (
        <p className="notice error" role="alert">
          Battle butuh internet. Latihan lain tetap bisa dipakai tanpa internet.
        </p>
      ) : (
        <form
          className="battle-setup"
          onSubmit={(e) => {
            e.preventDefault();
            if (code) join();
            else create();
          }}
        >
          <label>
            Nama panggilan
            <input
              id="battle-name"
              value={name}
              maxLength={16}
              autoComplete="nickname"
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
            />
          </label>
          <button type="button" className="primary" data-action="battle-create" onClick={create}>
            Buat ruang
          </button>
          <p className="muted">atau gabung ke ruang temanmu</p>
          <div className="battle-join">
            <label>
              <span className="visually-hidden">Kode ruang</span>
              <input
                id="battle-code"
                value={code}
                inputMode="numeric"
                placeholder="Kode ruang"
                maxLength={4}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ''));
                  setError('');
                }}
              />
            </label>
            <button type="button" data-action="battle-join" onClick={join}>
              Gabung
            </button>
          </div>
          <p className="notice-text error" role="alert">
            {error}
          </p>
        </form>
      )}
      {records.length > 0 && (
        <p className="muted" id="battle-record">
          Rekor di perangkat ini: {wins} menang, {records.length - wins} kalah.
        </p>
      )}
      <p className="muted small">
        Battle memakai internet lewat Supabase. Hanya nama panggilan dan jawaban yang dikirim ke lawan, dan tidak ada
        yang disimpan di server.
      </p>
      <div className="actions">
        <button data-action="home" onClick={goHome}>
          <Kbd>Esc</Kbd> Beranda
        </button>
      </div>
    </>
  );
}

/* ---------- ruang ---------- */

type Problem = 'full' | 'notfound' | 'gone' | null;

function Room({ code, role, onLeave }: { code: string; role: Player; onLeave: () => void }) {
  const touch = useTouch();
  const [me] = useState(() => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
  const [status, setStatus] = useState<ConnectStatus>('connecting');
  const [state, setState] = useState<BattleState | null>(() =>
    role === 'host' ? newBattle(getData().battle.name, { mode: 'math', level: 2 }) : null,
  );
  const [problem, setProblem] = useState<Problem>(null);
  const [guestHere, setGuestHere] = useState(false);
  const chooseRef = useRef<((choice: number) => void) | null>(null);
  const [quiet, setQuiet] = useState(false);
  const [copied, setCopied] = useState(false);
  const stateRef = useRef(state);
  const transport = useRef<Transport | null>(null);
  const peer = useRef<{ id: string | null; heard: number }>({ id: null, heard: performance.now() });
  const claims = useRef<Claim[]>([]);
  const grace = useRef<number | undefined>(undefined);
  const recorded = useRef<number | null>(null);

  /** Wasit: simpan keadaan baru dan kirim ke lawan. */
  function publish(next: BattleState) {
    stateRef.current = next;
    setState(next);
    transport.current?.send({ type: 'state', from: me, state: next, guestId: peer.current.id });
  }

  function decide() {
    const s = stateRef.current;
    if (!s || s.phase !== 'question') return;
    window.clearTimeout(grace.current);
    grace.current = undefined;
    const q = battleQuestion(s.seed, s.index, s.settings);
    publish(judge(s, claims.current, q.answer));
    claims.current = [];
  }

  function hostAnswer(player: Player, index: number, choice: number, reactionMs: number) {
    const s = stateRef.current;
    if (!s || s.phase !== 'question' || index !== s.index) return;
    const correct = choice === battleQuestion(s.seed, s.index, s.settings).answer;
    const next = recordAnswer(s, player, correct);
    if (next === s) return;
    if (correct) {
      claims.current.push({ player, reactionMs: Math.max(0, reactionMs) });
      if (grace.current === undefined) grace.current = window.setTimeout(decide, GRACE_MS);
    }
    publish(next);
    if (bothLocked(next)) decide();
  }

  function onMessage(m: Message) {
    if (m.from === me) return;
    const now = performance.now();
    if (role === 'host') {
      const s = stateRef.current!;
      const fromPeer = m.from === peer.current.id;
      if (m.type === 'join') {
        // Ruang hanya untuk dua orang: pendatang lain dibiarkan melihat bahwa ruang sudah penuh.
        if (peer.current.id && !fromPeer) return transport.current?.send({ type: 'state', from: me, state: s, guestId: peer.current.id });
        peer.current = { id: m.from, heard: now };
        setGuestHere(true);
        const name = cleanName(m.name) || 'Lawan';
        publish(s.names.guest === name ? s : { ...s, names: { ...s.names, guest: name } });
      } else if (fromPeer) {
        peer.current.heard = now;
        if (m.type === 'answer') hostAnswer(other(role), m.index, m.choice, m.reactionMs);
        else if (m.type === 'bye') lose();
      }
    } else if (m.type === 'state') {
      if (peer.current.id && m.from !== peer.current.id) return;
      peer.current = { id: m.from, heard: now };
      if (m.guestId && m.guestId !== me) return setProblem((p) => p ?? 'full');
      stateRef.current = m.state;
      setState(m.state);
    } else if (m.from === peer.current.id) {
      peer.current.heard = now;
      if (m.type === 'bye') setProblem('gone');
    }
  }

  /** Lawan pergi: di ruang tunggu tinggal dikosongkan, di tengah pertandingan menang WO. */
  function lose() {
    const s = stateRef.current!;
    peer.current = { id: null, heard: performance.now() };
    setGuestHere(false);
    setQuiet(false);
    if (s.phase === 'lobby' || s.phase === 'over') publish({ ...s, names: { ...s.names, guest: null } });
    else publish(forfeitTo(s, role));
  }

  // Sambungan, salam, dan detak.
  useEffect(() => {
    let closed = false;
    const handlers = { onMessage: (m: Message) => onMessageRef.current(m), onStatus: setStatus };
    connect(code, handlers).then((t) => {
      if (closed) return t.close();
      transport.current = t;
    });
    const name = getData().battle.name;
    const started = performance.now();
    const beat = window.setInterval(() => {
      const t = transport.current;
      if (!t) return;
      const now = performance.now();
      if (role === 'guest' && !stateRef.current) {
        // Ulangi salam sampai wasit menjawab; pesan pertama bisa terkirim sebelum wasit siap.
        t.send({ type: 'join', from: me, name });
        if (now - started > 10_000) setProblem((p) => p ?? 'notfound');
        return;
      }
      t.send({ type: 'ping', from: me });
      if (!peer.current.id) return;
      const silent = now - peer.current.heard;
      const phase = stateRef.current?.phase;
      const live = phase !== 'lobby' && phase !== 'over';
      setQuiet(live && silent > QUIET_MS);
      if (silent > (live ? FORFEIT_MS : QUIET_MS * 2)) {
        if (role === 'host') lose();
        else setProblem((p) => p ?? 'gone');
      }
    }, 1000);
    return () => {
      closed = true;
      window.clearInterval(beat);
      window.clearTimeout(grace.current);
      transport.current?.send({ type: 'bye', from: me });
      transport.current?.close();
      transport.current = null;
    };
  }, [code, me, role]);

  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  // Jam wasit: hitung mundur, batas waktu soal, jeda setelah poin.
  const phase = state?.phase;
  const index = state?.index;
  useEffect(() => {
    if (role !== 'host' || !stateRef.current) return;
    let timer: number | undefined;
    if (phase === 'countdown') timer = window.setTimeout(() => publish(firstQuestion(stateRef.current!)), COUNTDOWN_MS);
    if (phase === 'question') {
      claims.current = [];
      timer = window.setTimeout(decide, questionMs(stateRef.current.settings));
    }
    if (phase === 'reveal') timer = window.setTimeout(() => publish(nextQuestion(stateRef.current!)), REVEAL_MS);
    return () => window.clearTimeout(timer);
    // publish dan decide hanya membaca ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, index, role]);

  // Getar singkat saat lawan masuk ruang tunggu.
  const guestName = state?.names.guest;
  useEffect(() => {
    if (role === 'host' && guestName) navigator.vibrate?.(60);
  }, [guestName, role]);

  // Riwayat di perangkat ini, sekali per pertandingan.
  useEffect(() => {
    if (!state || state.phase !== 'over' || !state.winner || recorded.current === state.seed) return;
    recorded.current = state.seed;
    const data = getData();
    const record = {
      t: Date.now(),
      mode: state.settings.mode,
      opponent: (role === 'host' ? state.names.guest : state.names.host) ?? 'Lawan',
      me: state.scores[role],
      them: state.scores[other(role)],
      won: state.winner === role,
    };
    commit({ ...data, battle: addBattleRecord(data.battle, record) });
  }, [state, role]);

  function leave() {
    onLeave();
  }

  function start() {
    const s = stateRef.current;
    if (role !== 'host' || !s || !s.names.guest || !peer.current.id || (s.phase !== 'lobby' && s.phase !== 'over')) return;
    publish(startCountdown(s, newSeed()));
  }

  function setSettings(settings: BattleSettings) {
    const s = stateRef.current;
    if (role === 'host' && s && (s.phase === 'lobby' || s.phase === 'over')) publish({ ...s, settings });
  }

  async function share() {
    const url = shareLink(code);
    try {
      if (navigator.share) await navigator.share({ title: 'Battle Pamor', text: `Battle Pamor! Kode ruang ${code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Dibatalkan pengguna.
    }
  }

  // Satu penangan tombol untuk seluruh ruang: app hanya mengaktifkan penangan layar yang terakhir tampil.
  useKeys((event) => {
    if (event.key === 'Escape') return leave();
    if (ignorable(event) || event.target instanceof HTMLInputElement) return;
    if (event.key === 'Enter' && role === 'host') start();
    const i = ['1', '2', '3', '4'].indexOf(event.key);
    if (i >= 0) chooseRef.current?.(i);
  });

  /* ---------- tampilan ---------- */

  const frame = (body: ReactNode, status?: ReactNode) => (
    <>
      <div className="hud">
        <span>Battle · ruang {code}</span>
        <span id="status">{status}</span>
      </div>
      <div className="stage battle-stage">{body}</div>
      <p id="hint">
        <button data-action="battle-leave" onClick={leave}>
          {touch ? 'Keluar' : <><Kbd>Esc</Kbd> Keluar</>}
        </button>
      </p>
    </>
  );

  if (problem) {
    const host = state?.names.host ?? 'Pembuat ruang';
    const text = {
      full: `Ruang ${code} sudah penuh.`,
      notfound: `Ruang ${code} tidak ditemukan. Cek kodenya, atau minta temanmu membuat ruang dulu.`,
      gone: `${role === 'guest' ? host : 'Lawan'} keluar dari ruang.`,
    }[problem];
    return frame(<p className="instruction" id="battle-problem">{text}</p>, 'selesai');
  }
  if (status === 'error') {
    return frame(<p className="instruction">Tidak bisa tersambung ke server battle. Periksa internet, lalu coba lagi.</p>);
  }
  if (!state) {
    return frame(
      <p className="instruction">
        Mencari ruang {code}
        <Dots />
      </p>,
      <Link status={status} />,
    );
  }

  const opponent = role === 'host' ? state.names.guest : state.names.host;

  if (state.phase === 'lobby') {
    const mode = BATTLE_MODES.find((m) => m.id === state.settings.mode)!;
    return frame(
      <>
        {role === 'host' ? (
          <>
            <p className="room-code" aria-label={`Kode ruang ${code}`}>
              {code}
            </p>
            <button data-action="battle-share" onClick={share}>
              {copied ? 'Link disalin' : 'Bagikan link ruang'}
            </button>
          </>
        ) : null}
        <div className="battle-settings" role="group" aria-label="Pengaturan">
          <div className="segmented">
            {BATTLE_MODES.map((m) => (
              <button
                key={m.id}
                data-mode={m.id}
                aria-pressed={state.settings.mode === m.id}
                disabled={role !== 'host'}
                onClick={() => setSettings({ mode: m.id, level: Math.min(m.levels.length, state.settings.level) })}
              >
                {m.name}
              </button>
            ))}
          </div>
          <div className="segmented">
            {mode.levels.map((label, i) => (
              <button
                key={label}
                data-level={i + 1}
                aria-pressed={state.settings.level === i + 1}
                disabled={role !== 'host'}
                onClick={() => setSettings({ ...state.settings, level: i + 1 })}
              >
                {mode.id === 'count' ? `Level ${label}` : label}
              </button>
            ))}
          </div>
        </div>
        {role === 'host' && opponent ? (
          // key: animasi masuk diputar lagi setiap ada lawan baru.
          <p className="instruction joined" id="battle-lobby" key={opponent}>
            <strong>{opponent}</strong> sudah masuk.
          </p>
        ) : (
          <p className="instruction" id="battle-lobby">
            {role === 'host' ? 'Menunggu lawan masuk' : `Menunggu ${state.names.host} memulai`}
            <Dots />
            {role === 'host' && <span className="muted block">Kirim kode atau link ruang ke temanmu.</span>}
          </p>
        )}
        {role === 'host' && (
          <button className="primary" data-action="battle-start" disabled={!opponent} onClick={start}>
            {!touch && <Kbd>Enter</Kbd>} Mulai
          </button>
        )}
      </>,
      <Link status={status} />,
    );
  }

  return frame(
    <Match
      state={state}
      role={role}
      touch={touch}
      quiet={quiet}
      canAgain={role === 'host' && guestHere}
      chooseRef={chooseRef}
      onAnswer={(index, choice, reactionMs) => {
        if (role === 'host') hostAnswer('host', index, choice, reactionMs);
        else transport.current?.send({ type: 'answer', from: me, index, choice, reactionMs });
      }}
      onAgain={start}
    />,
    state.phase === 'over' ? 'selesai' : state.phase === 'countdown' ? 'siap' : `soal ${state.index + 1}`,
  );
}

/* ---------- pertandingan ---------- */

interface MatchProps {
  state: BattleState;
  role: Player;
  touch: boolean;
  quiet: boolean;
  canAgain: boolean;
  chooseRef: { current: ((choice: number) => void) | null };
  onAnswer: (index: number, choice: number, reactionMs: number) => void;
  onAgain: () => void;
}

function Match({ state, role, touch, quiet, canAgain, chooseRef, onAnswer, onAgain }: MatchProps) {
  const them = other(role);
  const [chosen, setChosen] = useState<{ index: number; choice: number } | null>(null);
  const shownAt = useRef(performance.now());
  const [count, setCount] = useState(3);

  // Waktu reaksi dihitung dari soal tampil di HP ini.
  useEffect(() => {
    shownAt.current = performance.now();
  }, [state.index, state.phase === 'question']);

  useEffect(() => {
    if (state.phase !== 'countdown') return;
    const begin = performance.now();
    setCount(3);
    const timer = window.setInterval(() => {
      setCount(Math.max(1, 3 - Math.floor((performance.now() - begin) / 1000)));
    }, 100);
    return () => window.clearInterval(timer);
  }, [state.phase, state.seed]);

  const q = state.phase === 'countdown' || state.phase === 'over' ? null : battleQuestion(state.seed, state.index, state.settings);
  const mine = chosen?.index === state.index ? chosen.choice : null;
  const locked = state.locked.includes(role) || (mine !== null && q !== null && mine !== q.answer);

  function choose(choice: number) {
    if (state.phase !== 'question' || mine !== null || state.answered.includes(role)) return;
    setChosen({ index: state.index, choice });
    onAnswer(state.index, choice, performance.now() - shownAt.current);
  }

  chooseRef.current = choose;

  const board = (
    <div className="scoreboard" aria-label="Skor">
      <span className="me">
        {state.names[role]} <strong id="score-me">{state.scores[role]}</strong>
      </span>
      <span className="muted">pertama ke {BATTLE_TARGET}</span>
      <span className="them">
        <strong id="score-them">{state.scores[them]}</strong> {state.names[them]}
      </span>
    </div>
  );

  if (state.phase === 'countdown') {
    return (
      <>
        {board}
        <p className="countdown" aria-live="polite">
          {count}
        </p>
      </>
    );
  }

  if (state.phase === 'over') {
    const won = state.winner === role;
    return (
      <>
        {board}
        <p className="battle-result" id="battle-result" data-won={won}>
          {won ? 'Kamu menang!' : `${state.names[them]} menang.`}
        </p>
        <p className="muted">
          {state.forfeit ? `${won ? state.names[them] : 'Kamu'} keluar sebelum selesai. ` : ''}
          Skor akhir {state.scores[role]}–{state.scores[them]}.
        </p>
        {role === 'host' ? (
          canAgain ? (
            <button className="primary" data-action="battle-again" onClick={onAgain}>
              {!touch && <Kbd>Enter</Kbd>} Main lagi
            </button>
          ) : (
            <p className="muted">Lawan sudah keluar.</p>
          )
        ) : (
          <p className="muted">Menunggu {state.names.host} memulai lagi.</p>
        )}
      </>
    );
  }

  const verdict = state.verdict;
  let message = '';
  if (verdict) {
    message =
      verdict.scorer === null
        ? 'Tidak ada yang benar.'
        : verdict.scorer === role
          ? 'Poin untukmu!'
          : `Poin untuk ${state.names[them]}.`;
  } else if (locked) message = 'Salah, kamu terkunci di soal ini.';
  else if (state.answered.includes(them)) message = `${state.names[them]} sudah menjawab…`;
  if (quiet) message = `Menunggu ${state.names[them]}… sinyalnya hilang.`;

  return (
    <>
      {board}
      {state.phase === 'question' && (
        <div
          key={state.index}
          className="battle-timer"
          style={{
            animationDuration: `${questionMs(state.settings)}ms, 300ms`,
            animationDelay: `0ms, ${questionMs(state.settings) - WARN_MS}ms`,
          }}
        />
      )}
      {q?.mode === 'math' ? (
        <p id="battle-question" className="battle-math">
          {q.text}
        </p>
      ) : q ? (
        <div className="views" id="battle-question">
          <CubeViews heights={q.heights} maxHeight={q.maxHeight} />
        </div>
      ) : null}
      {/* Tombol dibuat baru tiap soal, supaya warna jawaban soal sebelumnya tidak ikut memudar. */}
      <div key={state.index} className="options battle-options">
        {q?.options.map((label, i) => (
          <button
            key={i}
            className={[
              'choice',
              mine === i && 'chosen',
              verdict && i === verdict.answer && 'right',
              mine === i && q && i !== q.answer && 'wrong',
            ]
              .filter(Boolean)
              .join(' ')}
            data-choice={i}
            disabled={state.phase !== 'question' || mine !== null || locked}
            onClick={() => choose(i)}
          >
            {!touch && <Kbd>{i + 1}</Kbd>} {label}
          </button>
        ))}
      </div>
      <p id="feedback" role="status" aria-live="polite" data-ok={verdict ? String(verdict.scorer === role) : undefined}>
        {message}
      </p>
    </>
  );
}
