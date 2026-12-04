import { describe, expect, it } from 'vitest';
import {
  BATTLE_TARGET,
  addBattleRecord,
  battleQuestion,
  bothLocked,
  emptyBattle,
  firstQuestion,
  forfeitTo,
  judge,
  mathOptions,
  newBattle,
  nextQuestion,
  recordAnswer,
  roomCode,
  isRoomCode,
  startCountdown,
  MAX_BATTLES,
  cleanName,
  questionMs,
  type BattleSettings,
} from '../src/core/battle';
import { cubeCount } from '../src/core/spatial';
import { seededRng } from '../src/core/rng';
import { emptyData, parseData } from '../src/core/store';

const math: BattleSettings = { mode: 'math', level: 2 };
const playing = () => firstQuestion(startCountdown({ ...newBattle('Andi', math), names: { host: 'Andi', guest: 'Budi' } }, 42));

describe('soal battle', () => {
  it('benih dan nomor sama menghasilkan soal yang sama di kedua HP', () => {
    for (const settings of [math, { mode: 'count', level: 3 } as BattleSettings]) {
      for (let i = 0; i < 20; i++) expect(battleQuestion(7, i, settings)).toEqual(battleQuestion(7, i, settings));
    }
    expect(battleQuestion(7, 0, math)).not.toEqual(battleQuestion(7, 1, math));
  });

  it('math: empat pilihan berbeda, tepat satu benar, tidak negatif', () => {
    for (let level = 1; level <= 3; level++) {
      for (let i = 0; i < 200; i++) {
        const q = battleQuestion(i * 13 + level, i, { mode: 'math', level });
        if (q.mode !== 'math') throw new Error('mode');
        expect(new Set(q.options).size).toBe(4);
        const [a, op, b] = q.text.split(' ');
        const x = Number(a.replaceAll('.', ''));
        const y = Number(b.replaceAll('.', ''));
        const truth = { '+': x + y, '−': x - y, '×': x * y, '÷': x / y }[op]!;
        expect(q.options[q.answer].replaceAll('.', '')).toBe(String(truth));
        expect(q.options.every((o) => !o.startsWith('-'))).toBe(true);
      }
    }
  });

  it('pengecoh perkalian bisa salah satu faktor', () => {
    const options = mathOptions(42, 6, 7, true, seededRng(1));
    expect(options).toContain(42);
    expect(options).toHaveLength(4);
  });

  it('hitung kubus: jawaban sesuai jumlah kubus', () => {
    for (let i = 0; i < 30; i++) {
      const q = battleQuestion(i, i, { mode: 'count', level: 4 });
      if (q.mode !== 'count') throw new Error('mode');
      expect(Number(q.options[q.answer])).toBe(cubeCount(q.heights));
    }
  });

  it('batas waktu: makin sulit makin lama', () => {
    expect([1, 2, 3].map((level) => questionMs({ mode: 'math', level }))).toEqual([15_000, 25_000, 45_000]);
    expect([1, 2, 3, 4, 5].map((level) => questionMs({ mode: 'count', level }))).toEqual([20_000, 20_000, 30_000, 45_000, 45_000]);
  });

  it('kode ruang 4 angka', () => {
    const rng = seededRng(3);
    for (let i = 0; i < 100; i++) expect(isRoomCode(roomCode(rng))).toBe(true);
    expect(roomCode(() => 0)).toBe('0000');
    expect([isRoomCode('12a4'), isRoomCode('123'), isRoomCode('12345')]).toEqual([false, false, false]);
  });
});

describe('wasit', () => {
  it('jawaban benar tercepat menurut waktu reaksi dapat poin, bukan yang tiba duluan', () => {
    let s = playing();
    s = recordAnswer(s, 'host', true);
    s = recordAnswer(s, 'guest', true);
    s = judge(s, [{ player: 'host', reactionMs: 900 }, { player: 'guest', reactionMs: 750 }], 2);
    expect(s.verdict).toEqual({ scorer: 'guest', answer: 2 });
    expect(s.scores).toEqual({ host: 0, guest: 1 });
    expect(s.phase).toBe('reveal');
  });

  it('salah dikunci: jawaban kedua diabaikan, klaimnya tidak dihitung', () => {
    let s = playing();
    s = recordAnswer(s, 'host', false);
    s = recordAnswer(s, 'host', true);
    expect(s.locked).toEqual(['host']);
    expect(s.answered).toEqual(['host']);
    s = judge(s, [{ player: 'host', reactionMs: 100 }], 0);
    expect(s.verdict?.scorer).toBeNull();
  });

  it('keduanya salah: tidak ada poin', () => {
    let s = recordAnswer(recordAnswer(playing(), 'host', false), 'guest', false);
    expect(bothLocked(s)).toBe(true);
    s = judge(s, [], 1);
    expect(s.scores).toEqual({ host: 0, guest: 0 });
  });

  it(`pertama ke ${BATTLE_TARGET} menang, lalu selesai`, () => {
    let s = playing();
    for (let i = 0; i < BATTLE_TARGET; i++) {
      expect(s.winner).toBeNull();
      s = judge(recordAnswer(s, 'host', true), [{ player: 'host', reactionMs: 500 }], 0);
      s = nextQuestion(s);
    }
    expect(s.winner).toBe('host');
    expect(s.phase).toBe('over');
    expect(s.index).toBe(BATTLE_TARGET - 1);
  });

  it('soal berikutnya mengosongkan jawaban dan kunci', () => {
    const s = nextQuestion(judge(recordAnswer(playing(), 'guest', false), [], 3));
    expect([s.phase, s.index, s.answered, s.locked, s.verdict]).toEqual(['question', 1, [], [], null]);
  });

  it('jawaban di luar fase soal diabaikan', () => {
    const s = startCountdown(newBattle('Andi', math), 1);
    expect(recordAnswer(s, 'host', true)).toBe(s);
  });

  it('main lagi mengosongkan skor tapi nama tetap', () => {
    const done = forfeitTo(playing(), 'guest');
    expect([done.phase, done.winner, done.forfeit]).toEqual(['over', 'guest', true]);
    const again = startCountdown(done, 9);
    expect([again.phase, again.scores, again.names.guest, again.winner, again.forfeit]).toEqual([
      'countdown',
      { host: 0, guest: 0 },
      'Budi',
      null,
      false,
    ]);
  });
});

describe('riwayat battle', () => {
  it('dibatasi dan tersimpan di data', () => {
    let b = emptyBattle();
    for (let i = 0; i < MAX_BATTLES + 3; i++) b = addBattleRecord(b, { t: i, mode: 'math', opponent: 'Budi', me: 7, them: 3, won: true });
    expect(b.records).toHaveLength(MAX_BATTLES);
    const data = { ...emptyData(), battle: { ...b, name: 'Andi' } };
    expect(parseData(JSON.stringify(data)).battle.name).toBe('Andi');
  });

  it('data lama tanpa battle tetap terbaca; data aneh ditolak', () => {
    const old = { ...emptyData() } as Record<string, unknown>;
    delete old.battle;
    expect(parseData(JSON.stringify(old)).battle).toEqual(emptyBattle());
    expect(() => parseData(JSON.stringify({ ...emptyData(), battle: { name: 'x'.repeat(40), records: [] } }))).toThrow();
  });

  it('nama dirapikan dan dibatasi', () => {
    expect(cleanName('  Andi   Saputra  ')).toBe('Andi Saputra');
    expect(cleanName('x'.repeat(30))).toHaveLength(16);
  });
});
