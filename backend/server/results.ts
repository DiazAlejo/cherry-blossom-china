import { REGION } from '../shared/config.ts';

export interface MatchResult {
  room: string;
  mode?: 'standard' | 'private';
  field: string;
  score: [number, number];
  startedAt: number;
  finishedAt: number;
  courtSlots?: number[];
  players: { id: string; team: number; tags: number; bells: number; finished: boolean }[];
}

/** A batch either commits the entire result and its players or none of it. An alarm can safely repeat it. */
export async function saveResult(db: D1Database, result: MatchResult): Promise<void> {
  const { room, mode = 'standard', field, score, startedAt, finishedAt, players } = result;
  await db.batch([
    db.prepare(`INSERT INTO matches (id, region, mode, created_at, field, score_foxes, score_herons, finished_at, end_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'score') ON CONFLICT (id) DO UPDATE SET field = excluded.field,
      score_foxes = excluded.score_foxes, score_herons = excluded.score_herons, finished_at = excluded.finished_at,
      end_reason = excluded.end_reason WHERE matches.finished_at IS NULL`).bind(room, REGION, mode, startedAt, field, ...score, finishedAt),
    ...players.map(({ id, team, tags, bells, finished }) => db.prepare(`INSERT INTO match_players (match_id, player_id, team, tags, bells, finished)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (match_id, player_id) DO UPDATE SET tags = excluded.tags,
      bells = excluded.bells, finished = excluded.finished`).bind(room, id, team, tags, bells, Number(finished))),
  ]);
}
