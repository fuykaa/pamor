import { useLayoutEffect, useRef } from 'react';

type Handler = (event: KeyboardEvent) => void;

/** Hanya satu layar yang tampil, jadi hanya satu penangan tombol yang aktif. */
let active: { current: Handler } | null = null;

export function useKeys(handler: Handler) {
  const ref = useRef(handler);
  useLayoutEffect(() => {
    ref.current = handler;
  });
  useLayoutEffect(() => {
    active = ref;
    return () => {
      if (active === ref) active = null;
    };
  }, []);
}

window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  active?.current(event);
});

/** Tombol ditahan, atau Enter/spasi pada tombol terfokus yang sudah diklik oleh browser. */
export const ignorable = (event: KeyboardEvent) =>
  event.repeat ||
  (event.target instanceof HTMLButtonElement && (event.key === 'Enter' || event.key === ' '));

/** Jeda sebelum Enter di layar hasil diterima, supaya sisa ketikan tidak langsung mengulang. */
export const RESULT_GUARD_MS = 800;
