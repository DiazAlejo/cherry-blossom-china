/** What the netcode needs from a connection, so WebSockets can later be swapped for another channel. */
export interface Transport {
  send(bytes: Uint8Array): void;
  close(): void;
  onMessage: (bytes: Uint8Array) => void;
  onClose: (code: number) => void;
}

/** Resolves once open; rejects when the server refuses the upgrade. */
export function connectWebSocket(url: string): Promise<Transport> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.binaryType = 'arraybuffer';
    const transport: Transport = {
      send: (bytes) => { if (socket.readyState === 1 /* open */) socket.send(bytes as Uint8Array<ArrayBuffer>); },
      close: () => socket.close(1000),
      onMessage: () => {},
      onClose: () => {},
    };
    let opened = false;
    socket.addEventListener('open', () => { opened = true; resolve(transport); });
    socket.addEventListener('message', (event) => transport.onMessage(new Uint8Array(event.data as ArrayBuffer)));
    socket.addEventListener('close', (event) => { if (opened) transport.onClose(event.code); else reject(new Error('connection refused')); });
    socket.addEventListener('error', () => { if (!opened) reject(new Error('connection refused')); });
  });
}
