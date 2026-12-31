/** What the local status route reports about one room. */
export interface RoomStatus {
  running: boolean;
  tick: number;
  sampledAt: number;
  /** Cumulative milliseconds discarded by the catch-up cap. */
  droppedMs: number;
  phase: number;
  players: { slot: number; team: number; x: number; z: number }[];
}
