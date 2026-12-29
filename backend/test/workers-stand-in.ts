// Stands in for the Workers runtime so a room's own code can run in Node against a lobby that fails on demand,
// which the local runtime offers no way to cause.
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (specifier, context, next) => specifier === 'cloudflare:workers'
    ? { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', shortCircuit: true }
    : next(specifier, context),
});

export function roomContext() {
  const stored = new Map<string, unknown>();
  let alarm: number | null = null;
  const pending: Promise<unknown>[] = [];
  const storage = {
    get: async (key: string) => structuredClone(stored.get(key)),
    put: async (key: string, value: unknown) => void stored.set(key, structuredClone(value)),
    getAlarm: async () => alarm,
    setAlarm: async (at: number) => void (alarm = at),
    deleteAlarm: async () => void (alarm = null),
  };
  return {
    ctx: {
      storage: { ...storage, transaction: <T>(action: (tx: typeof storage) => Promise<T>) => action(storage) },
      waitUntil: (promise: Promise<unknown>) => void pending.push(promise),
    },
    alarm: () => alarm,
    // As in the runtime, an alarm is no longer set once it has fired.
    fire: async (room: { alarm(): Promise<void> }) => { alarm = null; await room.alarm(); },
    settled: async () => void (await Promise.all(pending.splice(0))),
  };
}

/** Records each call by name; calls named in `failing` throw once. */
export function lobbyNamespace(failing: string[]) {
  const calls: string[] = [];
  let stubs = 0;
  const call = (name: string) => async (...args: unknown[]) => {
    calls.push([name, ...args.filter((a) => typeof a === 'string')].join(' '));
    const at = failing.indexOf(name);
    if (at !== -1) { failing.splice(at, 1); throw new Error('lobby unreachable'); }
  };
  return {
    calls,
    stubs: () => stubs,
    namespace: {
      idFromName: (name: string) => name,
      get: () => { stubs++; return { matchClosed: call('matchClosed'), release: call('release'), hubMembers: call('hubMembers') }; },
    },
  };
}
