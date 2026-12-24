/** What the netcode needs from a connection, so WebSockets can later be swapped for another channel. */
export interface Transport {
  send(bytes: Uint8Array): void;
  close(): void;
  onMessage: (bytes: Uint8Array) => void;
  onClose: (code: number) => void;
}

/** Usable at once: what is sent before it opens is dropped, and `onClose` follows even a refused connection. */
export function webSocketTransport(url: string, onOpen: () => void = () => {}): Transport {
  const socket = new WebSocket(url);
  socket.binaryType = 'arraybuffer';
  const transport: Transport = {
    send: (bytes) => { if (socket.readyState === 1 /* open */) socket.send(bytes as Uint8Array<ArrayBuffer>); },
    close: () => socket.close(1000),
    onMessage: () => {},
    onClose: () => {},
  };
  socket.addEventListener('open', onOpen);
  // A text message has no bytes, so whoever reads this refuses it as too short.
  socket.addEventListener('message', (event) => transport.onMessage(typeof event.data === 'string' ? new Uint8Array() : new Uint8Array(event.data as ArrayBuffer)));
  socket.addEventListener('close', (event) => transport.onClose(event.code));
  return transport;
}

/** Resolves once open; rejects when the server refuses the upgrade. */
export function connectWebSocket(url: string): Promise<Transport> {
  return new Promise((resolve, reject) => {
    let opened = false;
    const transport: Transport = webSocketTransport(url, () => { opened = true; resolve(transport); });
    transport.onClose = () => { if (!opened) reject(new Error('connection refused')); };
  });
}

export interface LineFaults {
  /** Added to the round trip, half each way. */
  lagMs?: number;
  /** Each message is late by up to this much more, each way. */
  jitterMs?: number;
  /** How long both directions stop once in every `holdEveryMs`, then deliver what waited together. */
  holdMs?: number;
  holdEveryMs?: number;
}

/**
 * A worse connection than the real one, for trying the game out. Order is kept, as a WebSocket keeps it: a late
 * message holds back every one behind it.
 */
export function faultyTransport(inner: Transport, { lagMs = 0, jitterMs = 0, holdMs = 0, holdEveryMs = 5000 }: LineFaults): Transport {
  const started = performance.now();
  let closed = false;
  function line() {
    const queue: (() => void)[] = [];
    let last = 0;
    return (deliver: () => void) => {
      const now = performance.now();
      let at = Math.max(last, now + lagMs / 2 + Math.random() * jitterMs);
      const into = (at - started) % holdEveryMs;
      // No hold in the first period, so the connection can be set up.
      if (at - started >= holdEveryMs && into < holdMs) at += holdMs - into;
      last = at;
      queue.push(deliver);
      // Whichever timer fires delivers the oldest, so uneven timers cannot reorder messages.
      setTimeout(() => { const next = queue.shift()!; if (!closed) next(); }, at - now);
    };
  }
  const up = line(), down = line();
  const transport: Transport = {
    send: (bytes) => up(() => inner.send(bytes)),
    close: () => { closed = true; inner.close(); },
    onMessage: () => {},
    onClose: () => {},
  };
  inner.onMessage = (bytes) => down(() => transport.onMessage(bytes));
  inner.onClose = (code) => { closed = true; transport.onClose(code); };
  return transport;
}
