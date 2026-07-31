import { describe, expect, it, vi } from "vitest";

import type { CanonicalPlayer } from "./adp-import";
import {
  importNflverseStatsFromData,
  type NflverseStatsRepository,
} from "./nflverse-stats-import";
import type {
  NflversePlayerIndex,
  NflverseWeeklyStat,
} from "./nflverse-stats-source";

const canonical: CanonicalPlayer = {
  id: "player-a",
  firstName: "Alpha",
  lastName: "Runner",
  fullName: "Alpha Runner",
  position: "RB",
  team: "A",
  externalIds: [{ provider: "sleeper", externalId: "100" }],
};

const weekly: NflverseWeeklyStat[] = [
  {
    nflversePlayerId: "00-1",
    fullName: "Alpha Runner",
    position: "RB",
    season: 2025,
    week: 1,
    gameId: "2025_01_A_B",
    team: "A",
    opponent: "B",
    completions: 0,
    attempts: 0,
    passingYards: 0,
    passingTds: 0,
    carries: 10,
    rushingYards: 55,
    rushingTds: 1,
    receptions: 3,
    targets: 4,
    receivingYards: 25,
    receivingTds: 0,
    fantasyPointsPpr: 17,
  },
];

const metadata = {
  nflversePlayerId: "00-1",
  pfrPlayerId: "AlphRu00",
  fullName: "Alpha Runner",
  firstName: "Alpha",
  lastName: "Runner",
  position: "RB",
  latestTeam: "A",
};

const players: NflversePlayerIndex = {
  byGsisId: new Map([["00-1", metadata]]),
  byPfrId: new Map([["AlphRu00", metadata]]),
};

function repository(): NflverseStatsRepository {
  return {
    getCanonicalPlayers: vi.fn().mockResolvedValue([canonical]),
    upsertPlayers: vi.fn().mockResolvedValue(new Map([["00-1", "player-a"]])),
    startImport: vi.fn().mockResolvedValue(7),
    replaceSeasonStats: vi.fn().mockResolvedValue(undefined),
    markImportFailed: vi.fn().mockResolvedValue(undefined),
  };
}

describe("importNflverseStatsFromData", () => {
  it("resolves canonical identities and atomically writes exact game and season metrics", async () => {
    const repo = repository();

    const result = await importNflverseStatsFromData(
      {
        season: 2025,
        weekly,
        players,
        snapsByPlayerGame: new Map([
          ["00-1:2025_01_A_B", { offenseSnaps: 42, offenseSnapPct: 0.7 }],
        ]),
        redZoneByPlayerGame: new Map([
          ["00-1:2025_01_A_B", { carries: 3, targets: 1 }],
        ]),
        sourceUpdatedAt: "2026-07-10T07:04:41.000Z",
        sourceUrls: { weeklyStats: "https://github.com/example" },
      },
      repo,
      { minimumWeeklyRows: 1, minimumPlayers: 1 },
    );

    expect(repo.upsertPlayers).toHaveBeenCalledWith("nflverse-gsis", [
      expect.objectContaining({
        externalId: "00-1",
        canonicalPlayerId: "player-a",
        fullName: "Alpha Runner",
      }),
    ]);
    expect(repo.startImport).toHaveBeenCalledWith(
      expect.objectContaining({ season: 2025, sourceUpdatedAt: "2026-07-10T07:04:41.000Z" }),
    );
    expect(repo.replaceSeasonStats).toHaveBeenCalledWith(
      7,
      [
        expect.objectContaining({
          playerId: "player-a",
          carryShare: 1,
          yardsPerCarry: 5.5,
          redZoneCarries: 3,
          redZoneTargets: 1,
          positionWeekRank: 1,
          yardsPerRouteRun: null,
        }),
      ],
      [
        expect.objectContaining({
          playerId: "player-a",
          fantasyPointsPpr: 17,
          positionSeasonRank: 1,
          yardsPerRouteRun: null,
        }),
      ],
      "2026-07-10T07:04:41.000Z",
    );
    expect(result).toEqual({ gameRows: 1, seasonRows: 1, importRunId: 7 });
  });

  it("fails before database writes when the source row count is suspicious", async () => {
    const repo = repository();

    await expect(
      importNflverseStatsFromData(
        {
          season: 2025,
          weekly: [],
          players,
          snapsByPlayerGame: new Map(),
          redZoneByPlayerGame: new Map(),
          sourceUpdatedAt: null,
          sourceUrls: {},
        },
        repo,
        { minimumWeeklyRows: 1, minimumPlayers: 1 },
      ),
    ).rejects.toThrow(/expected at least 1 weekly rows/i);
    expect(repo.upsertPlayers).not.toHaveBeenCalled();
    expect(repo.startImport).not.toHaveBeenCalled();
  });
});
