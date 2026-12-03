// Bagian layar yang hanya tampil di layar sentuh: ponsel tidak punya Enter dan Esc yang mudah dijangkau.
import { useMemo, type ReactNode } from 'react';
import { goHome } from './common';

/** Dibaca sekali per layar; tidak berubah selama layar itu tampil. */
export const useTouch = () => useMemo(() => window.matchMedia('(pointer: coarse)').matches, []);

export const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'hapus', '0', 'ok'] as const;
export type KeypadKey = (typeof KEYPAD)[number];

/** Keypad angka pengganti keyboard ponsel, selalu dengan tombol OK. */
export function Keypad({ okLabel = 'OK', onKey }: { okLabel?: string; onKey: (key: KeypadKey) => void }) {
  return (
    <div className="keypad">
      {KEYPAD.map((key) => (
        <button
          key={key}
          className={key === 'ok' ? 'primary' : undefined}
          // Fokus tetap di kolom jawaban.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => onKey(key)}
        >
          {key === 'hapus' ? 'Hapus' : key === 'ok' ? okLabel : key}
        </button>
      ))}
    </div>
  );
}

/** Ubah isi kolom angka sesuai tombol keypad. */
export const applyKeypad = (value: string, key: KeypadKey, max: number) =>
  key === 'hapus' ? value.slice(0, -1) : key === 'ok' ? value : (value + key).slice(0, max);

/** Baris petunjuk bawah: teks tombol di laptop, tombol Berhenti di layar sentuh. */
export function PlayHint({ touch, text }: { touch: boolean; text: ReactNode }) {
  return touch ? (
    <p id="hint">
      <button data-action="home" onClick={goHome}>
        Berhenti
      </button>
    </p>
  ) : (
    <p id="hint" className="muted">
      {text}
    </p>
  );
}

/** Tombol aksi di layar sentuh yang tidak mencuri fokus dari kolom ketik. */
export function TouchButton({
  action,
  primary,
  onPress,
  children,
}: {
  action: string;
  primary?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      className={primary ? 'primary' : undefined}
      data-action={action}
      onPointerDown={(e) => e.preventDefault()}
      onClick={onPress}
    >
      {children}
    </button>
  );
}
