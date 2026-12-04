import type { Daily } from './daily';
import {
  LOGIC_KINDS,
  LOGIC_LEVELS,
  emptyLogic,
  type LogicData,
  type LogicKind,
} from './logic';
import {
  SPATIAL_KINDS,
  SPATIAL_LEVELS,
  emptySpatial,
  type SpatialData,
  type SpatialKind,
} from './spatial';
import { MEMORY_KINDS, emptyMemory, type MemoryData, type MemoryKind } from './memory';
import { KRAEPELIN_PRESETS, emptyKraepelin, type KraepelinData } from './kraepelin';
import { BATTLE_MODES, NAME_MAX, emptyBattle, type BattleData } from './battle';
import { MAX_LEVEL, OPS, isSkill, type Op, type Question } from './generator';
import { MODES, adapt, targetMs, type Adapt, type Attempt, type Mode } from './progress';

export const STORAGE_KEY = 'latihan-otak:v1';
export const BROKEN_KEY = 'latihan-otak:rusak';
export const MAX_ATTEMPTS = 10_000;
export const MAX_ANSWER_MS = 60_000;

export interface Rush {
  t: number;
  ops: Op[];
  correct: number;
  wrong: number;
}

export const FORMATS = ['60s', '120s', 'q10', 'q20', 'q50'] as const;
export type Format = (typeof FORMATS)[number];

export interface CustomSettings {
  ops: Op[];
  levels: Record<Op, number>;
  format: Format;
}

export interface AppData {
  version: 1;
  ops: Op[];
  adapt: Record<Op, Adapt>;
  attempts: Attempt[];
  rushes: Rush[];
  dailies: Daily[];
  /** null sampai layar Custom pertama kali diubah. */
  custom: CustomSettings | null;
  memory: MemoryData;
  logic: LogicData;
  spatial: SpatialData;
  kraepelin: KraepelinData;
  battle: BattleData;
}

export function emptyData(): AppData {
  const fresh = (): Adapt => ({ level: 1, window: [] });
  return {
    version: 1,
    ops: [...OPS],
    adapt: { add: fresh(), sub: fresh(), mul: fresh(), div: fresh() },
    attempts: [],
    rushes: [],
    dailies: [],
    custom: null,
    memory: emptyMemory(),
    logic: emptyLogic(),
    spatial: emptySpatial(),
    kraepelin: emptyKraepelin(),
    battle: emptyBattle(),
  };
}

export function recordAttempt(
  data: AppData,
  question: Question,
  ok: boolean,
  elapsedMs: number,
  mode: Mode,
  now = Date.now(),
): AppData {
  const { op, level, skill } = question;
  // Waktu dibatasi supaya ditinggal minum tidak merusak statistik.
  const ms = Math.min(MAX_ANSWER_MS, Math.max(0, Math.round(elapsedMs)));
  const state = data.adapt[op];
  // Custom memakai level pilihan sendiri, jadi tidak ikut menilai level.
  const counts = mode !== 'custom' && level === state.level;
  const nextState = counts ? adapt(state, ok, ms, targetMs(op, level, data.attempts)) : state;
  const attempts = [...data.attempts, { t: now, op, level, skill, ms, ok, mode }];
  return {
    ...data,
    adapt: { ...data.adapt, [op]: nextState },
    attempts: attempts.slice(-MAX_ATTEMPTS),
  };
}

/** "Jadikan level saya": pindahkan level, hitungan 10 jawaban dimulai ulang. */
export function setLevels(data: AppData, ops: Op[], levels: Record<Op, number>): AppData {
  const next = { ...data.adapt };
  for (const op of ops) {
    if (next[op].level !== levels[op]) next[op] = { level: levels[op], window: [] };
  }
  return { ...data, adapt: next };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isOp = (v: unknown): v is Op => OPS.includes(v as Op);
const isLevel = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_LEVEL;

function isAttempt(v: unknown): v is Attempt {
  return (
    isObject(v) &&
    isCount(v.t) &&
    isOp(v.op) &&
    isLevel(v.level) &&
    typeof v.skill === 'string' &&
    isSkill(v.skill) &&
    v.skill.startsWith(`${v.op}:`) &&
    isCount(v.ms) &&
    typeof v.ok === 'boolean' &&
    MODES.includes(v.mode as Mode)
  );
}

const isRush = (v: unknown): v is Rush =>
  isObject(v) &&
  isCount(v.t) &&
  Array.isArray(v.ops) &&
  v.ops.every(isOp) &&
  isCount(v.correct) &&
  isCount(v.wrong);

const isAdapt = (v: unknown): v is Adapt =>
  isObject(v) &&
  isLevel(v.level) &&
  Array.isArray(v.window) &&
  v.window.every((w) => isObject(w) && typeof w.ok === 'boolean' && isCount(w.ms));

const isOpRecord = (v: unknown, check: (x: unknown) => boolean) =>
  isObject(v) && OPS.every((op) => check(v[op]));

const isDaily = (v: unknown): v is Daily =>
  isObject(v) &&
  typeof v.date === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v.date) &&
  isCount(v.total) &&
  isCount(v.correct) &&
  isCount(v.ms) &&
  isOpRecord(v.mixed, isCount);

const isCustom = (v: unknown): v is CustomSettings =>
  isObject(v) &&
  Array.isArray(v.ops) &&
  v.ops.every(isOp) &&
  isOpRecord(v.levels, isLevel) &&
  FORMATS.includes(v.format as Format);

const isMemory = (v: unknown): v is MemoryData =>
  isObject(v) &&
  isCount(v.nback) &&
  isCount(v.words) &&
  isCount(v.names) &&
  Array.isArray(v.seen) &&
  v.seen.every((x) => typeof x === 'string') &&
  Array.isArray(v.sessions) &&
  v.sessions.every(
    (x) =>
      isObject(x) &&
      isCount(x.t) &&
      MEMORY_KINDS.includes(x.kind as MemoryKind) &&
      isCount(x.score) &&
      isCount(x.level) &&
      (x.errors === undefined || isCount(x.errors)),
  );

const isLogic = (v: unknown): v is LogicData => {
  const isStep = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= LOGIC_LEVELS;
  return (
    isObject(v) &&
    isObject(v.levels) &&
    LOGIC_KINDS.every((kind) => {
      const state = (v.levels as Record<string, unknown>)[kind];
      return isObject(state) && isStep(state.level) && isCount(state.right) && isCount(state.wrong);
    }) &&
    Array.isArray(v.attempts) &&
    v.attempts.every(
      (a) =>
        isObject(a) &&
        isCount(a.t) &&
        LOGIC_KINDS.includes(a.kind as LogicKind) &&
        isStep(a.level) &&
        isCount(a.ms) &&
        typeof a.ok === 'boolean',
    )
  );
};

const isSpatial = (v: unknown): v is SpatialData => {
  const isStep = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= SPATIAL_LEVELS;
  return (
    isObject(v) &&
    isObject(v.levels) &&
    SPATIAL_KINDS.every((kind) => isStep((v.levels as Record<string, unknown>)[kind])) &&
    Array.isArray(v.attempts) &&
    v.attempts.every(
      (a) =>
        isObject(a) &&
        isCount(a.t) &&
        SPATIAL_KINDS.includes(a.kind as SpatialKind) &&
        isStep(a.level) &&
        isCount(a.ms) &&
        typeof a.ok === 'boolean',
    )
  );
};

const isPreset = (v: unknown) => KRAEPELIN_PRESETS.some((p) => p.id === v);
const isCounts = (v: unknown) => Array.isArray(v) && v.every(isCount);

const isKraepelin = (v: unknown): v is KraepelinData =>
  isObject(v) &&
  isPreset(v.preset) &&
  typeof v.sound === 'boolean' &&
  Array.isArray(v.sessions) &&
  v.sessions.every(
    (s) =>
      isObject(s) &&
      isCount(s.t) &&
      isPreset(s.preset) &&
      isCounts(s.counts) &&
      isCounts(s.errors) &&
      (s.counts as number[]).length === (s.errors as number[]).length,
  );

const isBattle = (v: unknown): v is BattleData =>
  isObject(v) &&
  typeof v.name === 'string' &&
  v.name.length <= NAME_MAX &&
  Array.isArray(v.records) &&
  v.records.every(
    (r) =>
      isObject(r) &&
      isCount(r.t) &&
      BATTLE_MODES.some((m) => m.id === r.mode) &&
      typeof r.opponent === 'string' &&
      isCount(r.me) &&
      isCount(r.them) &&
      typeof r.won === 'boolean',
  );

/** Baca dan periksa data. Melempar Error kalau bentuknya tidak dikenali. */
export function parseData(json: string): AppData {
  const v: unknown = JSON.parse(json);
  // Data dari versi lama belum punya isian yang ditambahkan belakangan.
  if (isObject(v)) {
    v.dailies ??= [];
    v.custom ??= null;
    v.logic ??= emptyLogic();
    v.spatial ??= emptySpatial();
    if (isObject(v.spatial) && isObject(v.spatial.levels)) v.spatial.levels.count ??= 1;
    v.memory ??= emptyMemory();
    v.kraepelin ??= emptyKraepelin();
    v.battle ??= emptyBattle();
    if (isObject(v.memory)) {
      v.memory.names ??= emptyMemory().names;
      v.memory.seen ??= [];
    }
  }
  if (
    !isObject(v) ||
    v.version !== 1 ||
    !Array.isArray(v.ops) ||
    v.ops.length === 0 ||
    !v.ops.every(isOp) ||
    !isObject(v.adapt) ||
    !OPS.every((op) => isAdapt((v.adapt as Record<string, unknown>)[op])) ||
    !Array.isArray(v.attempts) ||
    !v.attempts.every(isAttempt) ||
    !Array.isArray(v.rushes) ||
    !v.rushes.every(isRush) ||
    !Array.isArray(v.dailies) ||
    !v.dailies.every(isDaily) ||
    !(v.custom === null || isCustom(v.custom)) ||
    !isMemory(v.memory) ||
    !isLogic(v.logic) ||
    !isSpatial(v.spatial) ||
    !isKraepelin(v.kraepelin) ||
    !isBattle(v.battle)
  ) {
    throw new Error('Bentuk data tidak dikenali');
  }
  return v as unknown as AppData;
}

type KeyValue = Pick<Storage, 'getItem' | 'setItem'>;

export function loadData(storage: KeyValue): { data: AppData; error: string | null } {
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
    return { data: raw === null ? emptyData() : parseData(raw), error: null };
  } catch {
    // Simpan salinan mentah dulu supaya tidak tertimpa data kosong.
    try {
      if (raw !== null) storage.setItem(BROKEN_KEY, raw);
    } catch {
      /* penyimpanan memang tidak bisa dipakai */
    }
    return {
      data: emptyData(),
      error: `Data lama tidak bisa dibaca. Salinannya disimpan di localStorage dengan kunci "${BROKEN_KEY}". Impor cadangan lewat Statistik kalau ada.`,
    };
  }
}

export function saveData(storage: KeyValue, data: AppData): string | null {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return null;
  } catch {
    return 'Progres gagal disimpan. Buka Statistik lalu ekspor cadangan sebelum menutup tab.';
  }
}
