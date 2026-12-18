import { describe, expect, it } from "vitest";
import { applyPatch, emptyState, isEmpty } from "../src/library/state.js";

const t0 = "2026-12-18T10:00:00.000Z";
const t1 = "2026-12-18T11:00:00.000Z";
const t2 = "2026-12-18T12:00:00.000Z";

describe("state machine", () => {
  it("none -> watchlist", () => {
    const s = applyPatch(emptyState(t0), { status: "watchlist" }, t1);
    expect(s).toMatchObject({ status: "watchlist", watched_at: null, status_changed_at: t1 });
  });

  it("none -> watched sets watched_at", () => {
    expect(applyPatch(emptyState(t0), { status: "watched" }, t1)).toMatchObject({ status: "watched", watched_at: t1 });
  });

  it("watchlist -> watched auto-moves and stamps watched_at", () => {
    const wl = applyPatch(emptyState(t0), { status: "watchlist" }, t1);
    expect(applyPatch(wl, { status: "watched" }, t2)).toMatchObject({ status: "watched", watched_at: t2 });
  });

  it("watched -> watchlist clears watched_at", () => {
    const w = applyPatch(emptyState(t0), { status: "watched" }, t1);
    expect(applyPatch(w, { status: "watchlist" }, t2)).toMatchObject({ status: "watchlist", watched_at: null });
  });

  it("watched -> none removes from list", () => {
    const w = applyPatch(emptyState(t0), { status: "watched" }, t1);
    expect(applyPatch(w, { status: "none" }, t2).status).toBe("none");
  });

  it("is idempotent: same status twice keeps timestamps", () => {
    const w = applyPatch(emptyState(t0), { status: "watched" }, t1);
    expect(applyPatch(w, { status: "watched" }, t2)).toEqual(w);
  });

  it("like is independent and does not move status_changed_at", () => {
    const wl = applyPatch(emptyState(t0), { status: "watchlist" }, t1);
    const liked = applyPatch(wl, { is_liked: true }, t2);
    expect(liked).toMatchObject({ status: "watchlist", is_liked: true, status_changed_at: t1 });
  });

  it("cleanup rule: none + not liked is empty", () => {
    expect(isEmpty(emptyState(t0))).toBe(true);
    expect(isEmpty(applyPatch(emptyState(t0), { is_liked: true }, t1))).toBe(false);
  });
});
