// Pengirim pesan antarpemain dalam satu ruang. Supabase Realtime (Broadcast) hanya meneruskan pesan:
// tidak ada yang disimpan di server. Jalur lokal (BroadcastChannel antar-tab) dipakai uji browser.
import type { BattleState } from '../../core/battle';

export type Message =
  | { type: 'join'; from: string; name: string }
  | { type: 'state'; from: string; state: BattleState; guestId: string | null }
  | { type: 'answer'; from: string; index: number; choice: number; reactionMs: number; text?: string }
  | { type: 'ping'; from: string }
  | { type: 'bye'; from: string };

export interface Transport {
  send: (message: Message) => void;
  close: () => void;
}

export type ConnectStatus = 'connecting' | 'ready' | 'error';

interface Handlers {
  onMessage: (message: Message) => void;
  onStatus: (status: ConnectStatus) => void;
}

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

/** Uji browser memaksa jalur lokal lewat localStorage, supaya tidak butuh internet. */
const useLocal = () => localStorage.getItem('pamor-battle-jalur') === 'lokal';

/** Tanpa kunci Supabase, battle disembunyikan: jalur lokal hanya menyambungkan tab di browser yang sama. */
export const battleConfigured = () => (!!URL && !!KEY) || useLocal();

export const battleAvailable = () => useLocal() || navigator.onLine;

const topic = (code: string) => `pamor-battle-${code}`;

function localTransport(code: string, { onMessage, onStatus }: Handlers): Transport {
  const channel = new BroadcastChannel(topic(code));
  channel.onmessage = (event) => onMessage(event.data as Message);
  queueMicrotask(() => onStatus('ready'));
  return {
    send: (message) => channel.postMessage(message),
    close: () => channel.close(),
  };
}

async function supabaseTransport(code: string, { onMessage, onStatus }: Handlers): Promise<Transport> {
  // Dimuat hanya saat battle dibuka, supaya latihan biasa tidak ikut mengunduhnya.
  const { RealtimeClient } = await import('@supabase/realtime-js');
  const client = new RealtimeClient(`${URL!.replace(/^http/, 'ws')}/realtime/v1`, { params: { apikey: KEY! } });
  const channel = client.channel(topic(code), { config: { broadcast: { self: false } } });
  channel.on('broadcast', { event: 'pesan' }, ({ payload }) => onMessage(payload as Message));
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') onStatus('ready');
    else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onStatus('error');
  });
  return {
    send: (message) => void channel.send({ type: 'broadcast', event: 'pesan', payload: message }),
    close: () => {
      void client.removeChannel(channel);
      client.disconnect();
    },
  };
}

/** Sambungkan ke ruang; status 'ready' menandai pesan sudah bisa dikirim. */
export function connect(code: string, handlers: Handlers): Promise<Transport> {
  handlers.onStatus('connecting');
  if (useLocal()) return Promise.resolve(localTransport(code, handlers));
  return supabaseTransport(code, handlers).catch((error) => {
    console.warn('Battle tidak tersambung:', error);
    handlers.onStatus('error');
    return { send: () => {}, close: () => {} };
  });
}
