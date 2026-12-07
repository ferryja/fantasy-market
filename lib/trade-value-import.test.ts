import { describe, expect, it, vi } from "vitest";

import {
  buildTradeValueSnapshots,
  importTradeValueSnapshot,
  type TradeValueSnapshotRepository,
} from "./trade-value-import";
import type { TradePlayerInput } from "./trade-value";

const players: TradePlayerInput[] = [
  {
    playerId: "sleeper-1",
    firstName: "Alpha",
    lastName: "Runner",
    fullName: "Alpha Runner",
    position: "RB",
    team: "AAA",
    projectedPoints: { standard: 100, half_ppr: 120, ppr: 140 },
    adp: { standard: 5, half_ppr: 5, ppr: 5 },
  },
  {
    playerId: "sleeper-2",
    firstName: "No",
    lastName: "Projection",
    fullName: "No Projection",
    position: "WR",
    team: null,
    projectedPoints: { standard: null, half_ppr: null, ppr: null },
    adp: { standard: null, half_ppr: null, ppr: null },
  },
];

describe("trade value snapshot builder", () => {
  it("creates every supported redraft setting while omitting unavailable values", () => {
    const rows = buildTradeValueSnapshots({
      players,
      canonicalIds: new Map([
        ["sleeper-1", "canonical-1"],
        ["sleeper-2", "canonical-2"],
      ]),
      modelId: 3,
      runId: 9,
      season: 2026,
      snapshotAt: "2026-12-06T12:00:00.000Z",
      sourceUpdatedAt: "2026-12-06T11:00:00.000Z",
    });

    expect(rows).toHaveLength(30);
    expect(new Set(rows.map((row) => row.scoringFormat))).toEqual(
      new Set(["standard", "half_ppr", "ppr"]),
    );
    expect(new Set(rows.map((row) => row.quarterbackFormat))).toEqual(
      new Set(["one_qb", "superflex"]),
    );
    expect(new Set(rows.map((row) => row.leagueSize))).toEqual(
      new Set([8, 10, 12, 14, 16]),
    );
    expect(rows.every((row) => row.playerId === "canonical-1")).toBe(true);
    expect(rows.every((row) => row.snapshotAt === "2026-12-06T12:00:00.000Z")).toBe(true);
  });
});

describe("trade value import lifecycle", () => {
  function repository(): TradeValueSnapshotRepository {
    return {
      syncPlayers: vi.fn(async () => new Map([["sleeper-1", "canonical-1"]])),
      getModelId: vi.fn(async () => 3),
      startImport: vi.fn(async () => 9),
      insertValues: vi.fn(async () => undefined),
      completeImport: vi.fn(async () => undefined),
      failImport: vi.fn(async () => undefined),
    };
  }

  it("marks the batch complete only after all values are inserted", async () => {
    const repo = repository();
    const result = await importTradeValueSnapshot({
      season: 2026,
      repository: repo,
      fetchData: async () => ({
        players,
        projectionBasis: "remaining_weeks",
        projectionWeeks: [13, 14, 15, 16, 17, 18],
        sourceUpdatedAt: "2026-12-06T11:00:00.000Z",
      }),
      now: () => new Date("2026-12-06T12:00:00.000Z"),
    });

    expect(repo.insertValues).toHaveBeenCalledOnce();
    expect(repo.completeImport).toHaveBeenCalledWith(9, 30);
    expect(repo.failImport).not.toHaveBeenCalled();
    expect(result).toEqual({ runId: 9, imported: 30, snapshotAt: "2026-12-06T12:00:00.000Z" });
  });

  it("marks a partial batch failed so readers keep the last completed dataset", async () => {
    const repo = repository();
    vi.mocked(repo.insertValues).mockRejectedValueOnce(new Error("database unavailable"));

    await expect(
      importTradeValueSnapshot({
        season: 2026,
        repository: repo,
        fetchData: async () => ({
          players,
          projectionBasis: "remaining_weeks",
          projectionWeeks: [13],
          sourceUpdatedAt: null,
        }),
        now: () => new Date("2026-12-06T12:00:00.000Z"),
      }),
    ).rejects.toThrow("database unavailable");
    expect(repo.completeImport).not.toHaveBeenCalled();
    expect(repo.failImport).toHaveBeenCalledWith(9, "database unavailable");
  });
});
