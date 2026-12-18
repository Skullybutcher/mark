import type { WatchStatus } from "../types.js";

export interface EntryState {
  status: WatchStatus;
  is_liked: boolean;
  watched_at: string | null;
  status_changed_at: string;
}

export interface Patch {
  status?: WatchStatus;
  is_liked?: boolean;
}

/**
 * Pure state machine. The client sends the *desired* state (it resolves the
 * "tap active button again -> none" toggle), which makes PUT idempotent and
 * safe against retries and out-of-order optimistic mutations.
 *
 * - status and is_liked are independent.
 * - watched_at is set when entering "watched", cleared when leaving it.
 * - status_changed_at only moves when status actually changes (drives list order,
 *   so liking an item never reshuffles your Watchlist).
 */
export function applyPatch(cur: EntryState, patch: Patch, now: string): EntryState {
  const next = { ...cur };
  if (patch.status !== undefined && patch.status !== cur.status) {
    next.status = patch.status;
    next.status_changed_at = now;
    next.watched_at = patch.status === "watched" ? now : null;
  }
  if (patch.is_liked !== undefined) next.is_liked = patch.is_liked;
  return next;
}

export const emptyState = (now: string): EntryState => ({
  status: "none",
  is_liked: false,
  watched_at: null,
  status_changed_at: now,
});

/** Cleanup rule from the spec: nothing worth tracking -> drop the row. */
export const isEmpty = (s: EntryState) => s.status === "none" && !s.is_liked;
