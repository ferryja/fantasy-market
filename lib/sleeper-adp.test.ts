import { describe, expect, it, vi } from "vitest";

import { fetchSleeperAdp } from "./sleeper-adp";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText: status === 200 ? "OK" : "Service Unavailable",
    headers: { "content-type": "application/json" },
  });
}

describe("fetchSleeperAdp", () => {
  it("normalizes, filters, and sorts half-PPR ADP", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse([
        {
          player_id: "4984",
          player: {
            first_name: "Josh",
            last_name: "Allen",
            position: "QB",
            team: "BUF",
          },
          stats: { adp_half_ppr: 24.2, adp_ppr: 28.2, adp_std: 30.6 },
          updated_at: 1_784_793_022_388,
        },
        {
          player_id: "9509",
          player: {
            first_name: "Bijan",
            last_name: "Robinson",
            position: "RB",
            team: "ATL",
          },
          stats: { adp_half_ppr: 1.9, adp_ppr: 2.2, adp_std: 1.7 },
          updated_at: null,
        },
        {
          player_id: "kicker",
          player: {
            first_name: "A",
            last_name: "Kicker",
            position: "K",
            team: "NYJ",
          },
          stats: { adp_half_ppr: 12 },
        },
        {
          player_id: "unranked",
          player: {
            first_name: "Unranked",
            last_name: "Player",
            position: "WR",
            team: null,
          },
          stats: { adp_half_ppr: 999 },
        },
        {
          player_id: "missing-name",
          player: { first_name: "", last_name: "Player", position: "TE" },
          stats: { adp_half_ppr: 10 },
        },
      ]),
    );

    const result = await fetchSleeperAdp({
      season: 2026,
      fetchImpl: fetchImpl as typeof fetch,
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.sleeper.com/projections/nfl/2026?season_type=regular&order_by=adp_half_ppr",
      { cache: "no-store" },
    );
    expect(result).toEqual([
      {
        sleeperPlayerId: "9509",
        firstName: "Bijan",
        lastName: "Robinson",
        fullName: "Bijan Robinson",
        position: "RB",
        team: "ATL",
        adp: 1.9,
        season: 2026,
        scoringFormat: "half_ppr",
        sourceUpdatedAt: null,
      },
      {
        sleeperPlayerId: "4984",
        firstName: "Josh",
        lastName: "Allen",
        fullName: "Josh Allen",
        position: "QB",
        team: "BUF",
        adp: 24.2,
        season: 2026,
        scoringFormat: "half_ppr",
        sourceUpdatedAt: new Date(1_784_793_022_388).toISOString(),
      },
    ]);
  });

  it("selects and orders by the requested scoring format", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse([
        {
          player_id: "9509",
          player: {
            first_name: "Bijan",
            last_name: "Robinson",
            position: "RB",
            team: "ATL",
          },
          stats: { adp_half_ppr: 1.9, adp_ppr: 3.4, adp_std: 1.7 },
        },
      ]),
    );

    const [player] = await fetchSleeperAdp({
      season: 2026,
      scoringFormat: "ppr",
      fetchImpl: fetchImpl as typeof fetch,
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.sleeper.com/projections/nfl/2026?season_type=regular&order_by=adp_ppr",
      { cache: "no-store" },
    );
    expect(player.adp).toBe(3.4);
    expect(player.scoringFormat).toBe("ppr");
  });

  it("throws a descriptive error for a failed Sleeper request", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, 503));

    await expect(
      fetchSleeperAdp({
        season: 2026,
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).rejects.toThrow("Sleeper ADP request failed with 503 Service Unavailable");
  });

  it("rejects a non-array Sleeper payload", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ data: [] }));

    await expect(
      fetchSleeperAdp({
        season: 2026,
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).rejects.toThrow("Sleeper ADP response must be an array");
  });

  it.runIf(process.env.LIVE_SLEEPER_TEST === "1")(
    "normalizes live Sleeper half-PPR and PPR projections",
    async () => {
      const season = Number(process.env.NFL_SEASON ?? "2026");

      for (const scoringFormat of ["half_ppr", "ppr"] as const) {
        const players = await fetchSleeperAdp({ season, scoringFormat });

        expect(players.length).toBeGreaterThan(100);
        expect(players[0].adp).toBeLessThanOrEqual(players.at(-1)!.adp);
        expect(players.every((player) => player.season === season)).toBe(true);
        expect(
          players.every((player) => player.scoringFormat === scoringFormat),
        ).toBe(true);
        expect(players.every((player) => player.adp > 0 && player.adp < 999)).toBe(
          true,
        );
      }
    },
    30_000,
  );
});
