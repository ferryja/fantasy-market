import { describe, expect, it, vi } from "vitest";

import {
  buildTradePlayerPool,
  fetchSleeperTradeData,
  type SleeperProjection,
} from "./sleeper-trade-data";

const playerPayload = {
  "1": {
    player_id: "1",
    full_name: "Active Runner",
    first_name: "Active",
    last_name: "Runner",
    position: "RB",
    team: "AAA",
    active: true,
    age: 25,
    injury_status: "Questionable",
  },
  "2": {
    player_id: "2",
    full_name: "Team Defense",
    first_name: "Team",
    last_name: "Defense",
    position: "DEF",
    team: "BBB",
    active: true,
  },
  "3": {
    player_id: "3",
    full_name: "Retired Player",
    first_name: "Retired",
    last_name: "Player",
    position: "WR",
    team: null,
    active: false,
  },
  "4": {
    player_id: "4",
    full_name: "Free Agent Kicker",
    first_name: "Free Agent",
    last_name: "Kicker",
    position: "K",
    team: null,
    active: true,
    age: 27,
  },
  "5": {
    player_id: "5",
    full_name: "Inactive Market Receiver",
    first_name: "Inactive Market",
    last_name: "Receiver",
    position: "WR",
    team: null,
    active: true,
    injury_status: "NA",
  },
};
function projection(
  playerId: string,
  stats: Record<string, number>,
  updatedAt = "2026-12-06T12:00:00Z",
): SleeperProjection {
  return {
    player_id: playerId,
    stats,
    updated_at: updatedAt,
  };
}

describe("Sleeper trade data normalization", () => {
  it("includes active skill players, kickers, defenses, injuries, and free agents", () => {
    const players = buildTradePlayerPool({
      players: playerPayload,
      seasonProjections: [
        projection("1", { adp_std: 12, adp_half_ppr: 10, adp_ppr: 8 }),
        projection("2", { adp_std: 180, adp_half_ppr: 180, adp_ppr: 180 }),
        projection("4", { adp_std: 200, adp_half_ppr: 200, adp_ppr: 200 }),
        projection("5", { adp_std: 999, adp_half_ppr: 999, adp_ppr: 999 }),
      ],
      weeklyProjections: [
        [
          projection("1", { pts_std: 10, pts_half_ppr: 12, pts_ppr: 14 }),
          projection("2", { pts_std: 7, pts_half_ppr: 7, pts_ppr: 7 }),
        ],
        [projection("1", { pts_std: 11, pts_half_ppr: 13, pts_ppr: 15 })],
      ],
    });

    expect(players.map((player) => player.playerId)).toEqual(["1", "2", "4"]);
    expect(players[0]).toMatchObject({
      firstName: "Active",
      lastName: "Runner",
      position: "RB",
      age: 25,
      injuryStatus: "Questionable",
      projectedPoints: { standard: 21, half_ppr: 25, ppr: 29 },
      adp: { standard: 12, half_ppr: 10, ppr: 8 },
    });
    expect(players[1].position).toBe("DST");
    expect(players[2].team).toBeNull();
  });

  it("uses null rather than zero when no projection exists", () => {
    const [player] = buildTradePlayerPool({
      players: { "1": playerPayload["1"] },
      seasonProjections: [],
      weeklyProjections: [[]],
    });

    expect(player.projectedPoints).toEqual({
      standard: null,
      half_ppr: null,
      ppr: null,
    });
    expect(player.adp).toEqual({ standard: null, half_ppr: null, ppr: null });
  });
});

describe("Sleeper trade data fetching", () => {
  it("loads player metadata once and aggregates the remaining regular-season weeks", async () => {
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/state/nfl")) {
        return new Response(JSON.stringify({ season: "2026", season_type: "regular", week: 17 }));
      }
      if (url.endsWith("/players/nfl")) {
        return new Response(JSON.stringify({ "1": playerPayload["1"] }));
      }
      if (url.includes("/projections/nfl/2026/17?")) {
        return new Response(JSON.stringify([projection("1", { pts_ppr: 10 })]));
      }
      if (url.includes("/projections/nfl/2026/18?")) {
        return new Response(JSON.stringify([projection("1", { pts_ppr: 12 })]));
      }
      if (url.includes("/projections/nfl/2026?")) {
        return new Response(JSON.stringify([projection("1", { adp_ppr: 8 })]));
      }
      return new Response("not found", { status: 404 });
    });

    const result = await fetchSleeperTradeData({ season: 2026, fetchImpl });

    expect(result.projectionBasis).toBe("remaining_weeks");
    expect(result.projectionWeeks).toEqual([17, 18]);
    expect(result.players[0].projectedPoints.ppr).toBe(22);
    expect(fetchImpl).toHaveBeenCalledTimes(5);
  });

  it("surfaces an upstream failure instead of returning fabricated players", async () => {
    const fetchImpl = vi.fn(async () => new Response("nope", { status: 503 }));

    await expect(fetchSleeperTradeData({ season: 2026, fetchImpl })).rejects.toThrow(
      "Sleeper NFL state request failed with 503",
    );
  });
});
