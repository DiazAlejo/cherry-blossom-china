// The HTTP side of a player, shared by the simulated players and the end-to-end test.
export interface Player { token: string; playerId: string; name: string; kind: string; features: string[] }

export async function call<T>(base: string, method: string, path: string, body?: unknown, token?: string, headers?: Record<string, string>): Promise<{ status: number; data: T }> {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: (await response.json()) as T };
}

async function expect<T>(promise: Promise<{ status: number; data: T }>): Promise<T> {
  const { status, data } = await promise;
  if (status !== 200) throw new Error(`server answered ${status}: ${JSON.stringify(data)}`);
  return data;
}

export const signIn = (base: string, name: string, key: string, headers?: Record<string, string>) =>
  expect(call<Player>(base, 'POST', '/api/dev/sign-in', { name, key }, undefined, headers));

export const joinHub = (base: string, player: Player) =>
  expect(call<{ room: string; ticket: string }>(base, 'POST', '/api/hub/join', {}, player.token));

export interface Matched { status: 'matched'; room: string; team: number; map: string; ticket: string }

/** Asks until the match is formed, which is also what keeps a place in the queue. */
export async function joinMatch(base: string, player: Player): Promise<Matched> {
  for (;;) {
    const answer = await expect(call<Matched | { status: 'queued' }>(base, 'POST', '/api/queue', {}, player.token));
    if (answer.status === 'matched') return answer;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

export const socketUrl = (base: string, ticket: string) => `${base.replace(/^http/, 'ws')}/ws?ticket=${encodeURIComponent(ticket)}`;
