import { useSyncExternalStore } from 'react';
import { OPS, type Op } from '../core/generator';
import { STORAGE_KEY, loadData, saveData, type AppData } from '../core/store';
import type { Screen, Section } from './screens';
import { battleConfigured } from '../sections/battle/transport';

/**
 * Satu sumber keadaan app. Sengaja di luar React: timer, permainan, dan penangan tombol
 * harus selalu membaca data terbaru tanpa bergantung pada render.
 */
interface State {
  data: AppData;
  storageError: string | null;
  screen: Screen;
  section: Section;
}

const loaded = loadData(window.localStorage);

/** Link undangan battle (#battle=1234) langsung membuka layar gabung dengan kodenya. */
function firstScreen(): Screen {
  const code = /^#battle=(\d{4})$/.exec(window.location.hash)?.[1];
  if (!code || !battleConfigured()) return { name: 'home' };
  history.replaceState(null, '', window.location.pathname + window.location.search);
  return { name: 'battle', id: 0, code };
}

let state: State = {
  data: loaded.data,
  storageError: loaded.error,
  screen: firstScreen(),
  section: 'math',
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getData = () => state.data;
export const getScreen = () => state.screen;

export function commit(data: AppData) {
  state = { ...state, data, storageError: saveData(window.localStorage, data) };
  emit();
}

export function show(screen: Screen) {
  state = { ...state, screen };
  emit();
}

export function setSection(section: Section) {
  state = { ...state, section, screen: { name: 'home' } };
  emit();
}

export const useAppState = () => useSyncExternalStore(subscribe, () => state);

export const levels = () =>
  Object.fromEntries(OPS.map((op) => [op, state.data.adapt[op].level])) as Record<Op, number>;

// Tab lain mengubah data: muat ulang supaya tidak saling menimpa.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  state = { ...state, data: loadData(window.localStorage).data };
  emit();
});
