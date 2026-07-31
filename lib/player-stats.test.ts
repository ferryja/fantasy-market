import { describe, expect, it } from "vitest";

import {
  aggregateSeasonStats,
  enrichWeeklyPlayerStats,
  sortSeasonStats,
  type WeeklyPlayerStat,
} from "./player-stats";

const weekly: WeeklyPlayerStat[] = [
  {
    nflversePlayerId: "00-rb-a",
    playerId: "player-a",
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
  {
    nflversePlayerId: "00-rb-b",
    playerId: "player-b",
    fullName: "Beta Runner",
    position: "RB",
    season: 2025,
    week: 1,
    gameId: "2025_01_C_D",
    team: "C",
    opponent: "D",
    completions: 0,
    attempts: 0,
    passingYards: 0,
    passingTds: 0,
    carries: 0,
    rushingYards: 0,
    rushingTds: 0,
    receptions: 5,
    targets: 7,
    receivingYards: 70,
    receivingTds: 1,
    fantasyPointsPpr: 18,
  },
];

describe("enrichWeeklyPlayerStats", () => {
  it("derives exact usage metrics, weekly position rank, and unavailable YPRR", () => {
    const rows = enrichWeeklyPlayerStats(weekly, {
      snapsByPlayerGame: new Map([
        ["00-rb-a:2025_01_A_B", { offenseSnaps: 42, offenseSnapPct: 0.7 }],
      ]),
      redZoneByPlayerGame: new Map([
        ["00-rb-a:2025_01_A_B", { carries: 3, targets: 1 }],
      ]),
      teamCarriesByGame: new Map([
        ["A:2025_01_A_B", 25],
        ["C:2025_01_C_D", 20],
      ]),
    });

    expect(rows[0]).toMatchObject({
      yardsPerCarry: 5.5,
      carryShare: 0.4,
      offenseSnaps: 42,
      offenseSnapPct: 0.7,
      redZoneCarries: 3,
      redZoneTargets: 1,
      positionWeekRank: 2,
      yardsPerRouteRun: null,
      routesRun: null,
    });
    expect(rows[1]).toMatchObject({
      yardsPerCarry: null,
      carryShare: 0,
      redZoneCarries: 0,
      redZoneTargets: 0,
      positionWeekRank: 1,
      yardsPerRouteRun: null,
      routesRun: null,
    });
  });
});

describe("aggregateSeasonStats", () => {
  it("stores season totals and ranks players by total PPR within position", () => {
    const games = enrichWeeklyPlayerStats(weekly, {
      snapsByPlayerGame: new Map(),
      redZoneByPlayerGame: new Map(),
      teamCarriesByGame: new Map([
        ["A:2025_01_A_B", 25],
        ["C:2025_01_C_D", 20],
      ]),
    });

    const totals = aggregateSeasonStats(games);

    expect(totals.find((row) => row.playerId === "player-a")).toMatchObject({
      games: 1,
      carries: 10,
      rushingYards: 55,
      receivingYards: 25,
      totalTds: 1,
      fantasyPointsPpr: 17,
      fantasyPointsPprPerGame: 17,
      positionSeasonRank: 2,
      yardsPerCarry: 5.5,
      yardsPerRouteRun: null,
    });
    expect(totals.find((row) => row.playerId === "player-b")?.positionSeasonRank).toBe(1);
  });
});

describe("sortSeasonStats", () => {
  it("sorts descending metrics with unavailable values last without mutating input", () => {
    const rows = aggregateSeasonStats(
      enrichWeeklyPlayerStats(weekly, {
        snapsByPlayerGame: new Map(),
        redZoneByPlayerGame: new Map(),
        teamCarriesByGame: new Map(),
      }),
    );
    const original = [...rows];

    const sorted = sortSeasonStats(rows, "receivingYards");

    expect(sorted.map((row) => row.playerId)).toEqual(["player-b", "player-a"]);
    expect(rows).toEqual(original);
  });
});
