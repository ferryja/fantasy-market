import { describe, expect, it, vi } from "vitest";

import { fetchUnderdogAdp } from "./underdog-adp";

const STATS_BASE_URL = "https://stats.underdogfantasy.com/v1";
const SLATE_ID = "2026-season";
const CONTEST_STYLE_ID = "nfl-best-ball";
const SCORING_TYPE_ID = "nfl-half-ppr";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText: status === 200 ? "OK" : "Service Unavailable",
    headers: { "content-type": "application/json" },
  });
}

function createFetchMock() {
  const responses = new Map<string, unknown>([
    [
      `${STATS_BASE_URL}/sports/nfl/slates`,
      {
        slates: [
          {
            id: "2026-ppr-season",
            best_ball: true,
            contest_style_ids: ["nfl-ppr"],
            sport_id: "NFL",
            title: "2026 PPR Season",
          },
          {
            id: SLATE_ID,
            best_ball: true,
            contest_style_ids: [CONTEST_STYLE_ID],
            sport_id: "NFL",
            title: "2026 Season",
          },
        ],
      },
    ],
    [
      `${STATS_BASE_URL}/contest_styles`,
      {
        contest_styles: [
          {
            id: CONTEST_STYLE_ID,
            best_ball: true,
            name: "NFL Best Ball",
            rounds: 18,
            scoring_type_id: SCORING_TYPE_ID,
            sport_id: "NFL",
            status: "active",
          },
        ],
      },
    ],
    [
      `${STATS_BASE_URL}/scoring_types`,
      {
        scoring_types: [
          {
            id: SCORING_TYPE_ID,
            display_stats: [
              {
                display_group: null,
                stats: [{ name: "Reception", value: "0.5" }],
              },
            ],
            sport_id: "NFL",
            title: "NFL Scoring",
          },
        ],
      },
    ],
    [
      `${STATS_BASE_URL}/teams`,
      {
        teams: [
          { id: "atl", abbr: "ATL", name: "Atlanta Falcons", sport_id: "NFL" },
          { id: "buf", abbr: "BUF", name: "Buffalo Bills", sport_id: "NFL" },
        ],
      },
    ],
    [
      `${STATS_BASE_URL}/slates/${SLATE_ID}/players`,
      {
        players: [
          {
            id: "bijan",
            first_name: "Bijan",
            last_name: "Robinson",
            position_name: "RB",
            sport_id: "NFL",
            team_id: "atl",
          },
          {
            id: "allen",
            first_name: "Josh",
            last_name: "Allen",
            position_name: "QB",
            sport_id: "NFL",
            team_id: "buf",
          },
          {
            id: "unranked",
            first_name: "Unranked",
            last_name: "Player",
            position_name: "WR",
            sport_id: "NFL",
            team_id: null,
          },
          {
            id: "sentinel",
            first_name: "Sentinel",
            last_name: "Player",
            position_name: "TE",
            sport_id: "NFL",
            team_id: null,
          },
        ],
      },
    ],
    [
      `${STATS_BASE_URL}/slates/${SLATE_ID}/scoring_types/${SCORING_TYPE_ID}/appearances`,
      {
        appearances: [
          { id: "a1", player_id: "bijan", projection: { adp: "1.1" } },
          { id: "a2", player_id: "allen", projection: { adp: "25.2" } },
          { id: "a3", player_id: "unranked", projection: { adp: "-" } },
          { id: "a4", player_id: "sentinel", projection: { adp: "216.0" } },
        ],
      },
    ],
  ]);

  return vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    const body = responses.get(url);
    return body === undefined ? jsonResponse({}, 404) : jsonResponse(body);
  });
}

describe("fetchUnderdogAdp", () => {
  it("discovers the standard season slate and normalizes meaningful half-PPR ADP", async () => {
    const fetchImpl = createFetchMock();

    const result = await fetchUnderdogAdp({
      season: 2026,
      fetchImpl: fetchImpl as typeof fetch,
    });

    expect(result).toEqual([
      {
        underdogPlayerId: "bijan",
        firstName: "Bijan",
        lastName: "Robinson",
        fullName: "Bijan Robinson",
        position: "RB",
        team: "ATL",
        adp: 1.1,
        season: 2026,
        scoringFormat: "half_ppr",
        sourceUpdatedAt: null,
      },
      {
        underdogPlayerId: "allen",
        firstName: "Josh",
        lastName: "Allen",
        fullName: "Josh Allen",
        position: "QB",
        team: "BUF",
        adp: 25.2,
        season: 2026,
        scoringFormat: "half_ppr",
        sourceUpdatedAt: null,
      },
    ]);
    expect(fetchImpl).toHaveBeenCalledWith(
      `${STATS_BASE_URL}/sports/nfl/slates`,
      { cache: "no-store" },
    );
    expect(fetchImpl).toHaveBeenCalledWith(
      `${STATS_BASE_URL}/slates/${SLATE_ID}/scoring_types/${SCORING_TYPE_ID}/appearances`,
      { cache: "no-store" },
    );
  });

  it("fails descriptively when a public stats request fails", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, 503));

    await expect(
      fetchUnderdogAdp({ season: 2026, fetchImpl: fetchImpl as typeof fetch }),
    ).rejects.toThrow(
      "Underdog stats request failed for /sports/nfl/slates with 503 Service Unavailable",
    );
  });

  it("rejects a missing standard season slate", async () => {
    const fetchImpl = createFetchMock();
    fetchImpl.mockImplementationOnce(async () => jsonResponse({ slates: [] }));

    await expect(
      fetchUnderdogAdp({ season: 2026, fetchImpl: fetchImpl as typeof fetch }),
    ).rejects.toThrow('Underdog slate not found: "2026 Season"');
  });

  it("rejects scoring contract drift away from half-PPR", async () => {
    const fetchImpl = createFetchMock();
    fetchImpl.mockImplementation(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === `${STATS_BASE_URL}/scoring_types`) {
        return jsonResponse({
          scoring_types: [
            {
              id: SCORING_TYPE_ID,
              display_stats: [
                { display_group: null, stats: [{ name: "Reception", value: "1.0" }] },
              ],
              sport_id: "NFL",
              title: "Changed Scoring",
            },
          ],
        });
      }
      return createFetchMock()(input);
    });

    await expect(
      fetchUnderdogAdp({ season: 2026, fetchImpl: fetchImpl as typeof fetch }),
    ).rejects.toThrow("Underdog NFL Best Ball scoring must award 0.5 points per reception");
  });

  it.runIf(process.env.LIVE_UNDERDOG_TEST === "1")(
    "normalizes the live standard Underdog NFL best-ball slate",
    async () => {
      const season = Number(process.env.NFL_SEASON ?? "2026");
      const players = await fetchUnderdogAdp({ season });

      expect(players.length).toBeGreaterThan(200);
      expect(players[0].adp).toBeLessThanOrEqual(players.at(-1)!.adp);
      expect(players.every((player) => player.season === season)).toBe(true);
      expect(players.every((player) => player.scoringFormat === "half_ppr")).toBe(true);
      expect(players.every((player) => player.adp > 0 && player.adp < 216)).toBe(true);
    },
    30_000,
  );
});
