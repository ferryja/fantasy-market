import { describe, expect, it } from "vitest";

import {
  buildAdpMovers,
  resolveAdpMoverMode,
  resolveAdpMoverWindow,
} from "./adp-movers";
import type { LatestAdpRow } from "./supabase";

function row(playerId: string, adp: number, snapshotAt: string): LatestAdpRow {
  return {
    playerId,
    sleeperPlayerId: playerId,
    fullName: `Player ${playerId}`,
    position: "WR",
    team: "SEA",
    adp,
    snapshotAt,
  };
}

describe("ADP mover query controls", () => {
  it("allowlists riser/faller modes and supported time windows", () => {
    expect(resolveAdpMoverMode("risers")).toBe("risers");
    expect(resolveAdpMoverMode("fallers")).toBe("fallers");
    expect(resolveAdpMoverMode("normal")).toBe("normal");
    expect(resolveAdpMoverMode("unknown")).toBe("normal");
    expect(resolveAdpMoverMode(["risers", "fallers"])).toBe("risers");

    expect(resolveAdpMoverWindow("24h")).toBe("24h");
    expect(resolveAdpMoverWindow("3d")).toBe("3d");
    expect(resolveAdpMoverWindow("7d")).toBe("7d");
    expect(resolveAdpMoverWindow("1m")).toBe("1m");
    expect(resolveAdpMoverWindow("unknown")).toBe("24h");
  });
});

describe("buildAdpMovers", () => {
  it("treats an ADP move earlier as a positive rise and sorts the biggest riser first", () => {
    const latestAt = "2026-08-04T12:00:00.000Z";
    const baselineAt = "2026-08-03T12:00:00.000Z";
    const latest = [
      row("a", 20, latestAt),
      row("b", 31, latestAt),
      row("c", 50, latestAt),
    ];
    const baseline = [
      row("a", 29, baselineAt),
      row("b", 35, baselineAt),
      row("c", 50, baselineAt),
    ];

    expect(buildAdpMovers(latest, baseline, "risers")).toMatchObject([
      { playerId: "a", currentAdp: 20, previousAdp: 29, adpChange: 9 },
      { playerId: "b", currentAdp: 31, previousAdp: 35, adpChange: 4 },
    ]);
  });

  it("sorts fallers by the largest negative change and excludes unmatched players", () => {
    const latestAt = "2026-08-04T12:00:00.000Z";
    const baselineAt = "2026-08-03T12:00:00.000Z";
    const latest = [
      row("a", 42, latestAt),
      row("b", 35, latestAt),
      row("latest-only", 70, latestAt),
    ];
    const baseline = [
      row("a", 30, baselineAt),
      row("b", 31, baselineAt),
      row("baseline-only", 10, baselineAt),
    ];

    expect(buildAdpMovers(latest, baseline, "fallers")).toMatchObject([
      { playerId: "a", adpChange: -12 },
      { playerId: "b", adpChange: -4 },
    ]);
  });
});
