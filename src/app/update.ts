// Versi baru app: service worker baru sudah terunduh dan menunggu. Beranda menawarkan memuat ulang;
// tanpa itu, versi baru baru dipakai setelah semua tab app ditutup.
import { useSyncExternalStore } from 'react';

let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();

function setWaiting(worker: ServiceWorker | null) {
  waiting = worker;
  listeners.forEach((listener) => listener());
}

export function watchForUpdates(registration: ServiceWorkerRegistration) {
  // Kunjungan pertama belum punya versi lama, jadi tidak ada yang perlu ditawarkan.
  const hasOld = () => !!navigator.serviceWorker.controller;
  if (registration.waiting && hasOld()) setWaiting(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && hasOld()) setWaiting(worker);
    });
  });
  // App di ponsel jarang dimuat ulang penuh: periksa versi baru setiap kali dibuka lagi.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => {});
  });
}

/** Pasang versi baru lalu muat ulang begitu service worker baru mengambil alih. */
export function applyUpdate() {
  if (!waiting) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
  waiting.postMessage('pasang-versi-baru');
}

export const useUpdateReady = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting !== null,
  );
