import { gzipSync } from "node:zlib";

import { describe, expect, it, vi } from "vitest";

import {
  fetchNflverseTextAsset,
  loadNflverseSeasonData,
  parseNflversePlayerMetadata,
  parseNflverseRedZoneUsage,
  parseNflverseSnapCounts,
  parseNflverseWeeklyStats,
} from "./nflverse-stats-source";

const weeklyCsv = `player_id,player_display_name,position,season,week,season_type,game_id,team,opponent_team,completions,attempts,passing_yards,passing_tds,carries,rushing_yards,rushing_tds,receptions,targets,receiving_yards,receiving_tds,fantasy_points_ppr\n00-1,Alpha Runner,RB,2025,1,REG,2025_01_A_B,A,B,0,0,0,0,10,55,1,3,4,25,0,17\n00-k,Kicker,K,2025,1,REG,2025_01_A_B,A,B,0,0,0,0,0,0,0,0,0,0,0,0\n00-2,Post Runner,RB,2025,19,POST,2025_19_A_B,A,B,0,0,0,0,2,4,0,0,0,0,0,0.4\n`;

describe("parseNflverseWeeklyStats", () => {
  it("keeps 2025 regular-season QB/RB/WR/TE rows and validates the source schema", () => {
    expect(parseNflverseWeeklyStats(weeklyCsv, 2025)).toEqual([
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
    ]);
  });

  it("fails closed when a required field disappears", () => {
    expect(() =>
      parseNflverseWeeklyStats("player_id,season\n00-1,2025\n", 2025),
    ).toThrow(/missing required columns/i);
  });
});

describe("snap, PBP, and player metadata adapters", () => {
  it("maps PFR snap IDs to GSIS and aggregates red-zone opportunities", () => {
    const players = parseNflversePlayerMetadata(
      "gsis_id,pfr_id,display_name,first_name,last_name,position,latest_team\n00-1,AlphRu00,Alpha Runner,Alpha,Runner,RB,A\n",
    );
    const snaps = parseNflverseSnapCounts(
      "game_id,season,game_type,week,player,pfr_player_id,position,team,opponent,offense_snaps,offense_pct\n2025_01_A_B,2025,REG,1,Alpha Runner,AlphRu00,RB,A,B,42,0.70\n2025_01_C_D,2025,REG,1,Beta Runner,Missing00,RB,C,D,30,0.50\n",
      2025,
      players,
      [
        {
          ...parseNflverseWeeklyStats(
            weeklyCsv.replaceAll("Alpha Runner", "Beta Runner").replaceAll("00-1", "00-9").replaceAll("2025_01_A_B", "2025_01_C_D").replaceAll(",A,B,", ",C,D,"),
            2025,
          )[0],
        },
      ],
    );
    const redZone = parseNflverseRedZoneUsage(
      "game_id,season_type,week,posteam,yardline_100,pass_attempt,rush_attempt,receiver_player_id,rusher_player_id,two_point_attempt,qb_kneel\n2025_01_A_B,REG,1,A,15,0,1,,00-1,0,0\n2025_01_A_B,REG,1,A,9,1,0,00-1,,0,0\n2025_01_A_B,REG,1,A,1,0,1,,00-1,1,0\n",
    );

    expect(snaps.get("00-1:2025_01_A_B")).toEqual({
      offenseSnaps: 42,
      offenseSnapPct: 0.7,
    });
    expect(snaps.get("00-9:2025_01_C_D")).toEqual({
      offenseSnaps: 30,
      offenseSnapPct: 0.5,
    });
    expect(redZone.get("00-1:2025_01_A_B")).toEqual({
      carries: 1,
      targets: 1,
    });
  });
});

describe("fetchNflverseTextAsset", () => {
  it("decompresses a GitHub release asset and rejects non-GitHub hosts", async () => {
    const fetchImpl = async () =>
      new Response(gzipSync("a,b\n1,2\n"), {
        status: 200,
        headers: { "content-type": "application/gzip" },
      });

    await expect(
      fetchNflverseTextAsset(
        "https://github.com/nflverse/nflverse-data/releases/download/test/file.csv.gz",
        fetchImpl as typeof fetch,
      ),
    ).resolves.toBe("a,b\n1,2\n");
    await expect(
      fetchNflverseTextAsset("https://example.com/file.csv.gz", fetchImpl as typeof fetch),
    ).rejects.toThrow(/not an allowed nflverse release URL/i);
  });

  it("loads the season-parameterized stats, snaps, PBP, players, and timestamp assets", async () => {
    const assets: Record<string, string> = {
      "stats_player_week_2025.csv.gz": weeklyCsv,
      "snap_counts_2025.csv.gz": "game_id,season,game_type,week,player,pfr_player_id,position,team,opponent,offense_snaps,offense_pct\n2025_01_A_B,2025,REG,1,Alpha Runner,AlphRu00,RB,A,B,42,0.70\n",
      "play_by_play_2025.csv.gz": "game_id,season_type,week,posteam,yardline_100,pass_attempt,rush_attempt,receiver_player_id,rusher_player_id,two_point_attempt,qb_kneel\n2025_01_A_B,REG,1,A,15,0,1,,00-1,0,0\n",
      "players.csv.gz": "gsis_id,pfr_id,display_name,first_name,last_name,position,latest_team\n00-1,AlphRu00,Alpha Runner,Alpha,Runner,RB,A\n",
    };
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("timestamp.json")) {
        return Response.json({ last_updated: "2026-07-10 03:04:41 EDT" });
      }
      const name = Object.keys(assets).find((candidate) => url.endsWith(candidate));
      return name
        ? new Response(gzipSync(assets[name]), { status: 200 })
        : new Response("missing", { status: 404 });
    });

    const result = await loadNflverseSeasonData(2025, fetchImpl as typeof fetch);

    expect(result.weekly).toHaveLength(1);
    expect(result.snapsByPlayerGame.get("00-1:2025_01_A_B")?.offenseSnaps).toBe(42);
    expect(result.redZoneByPlayerGame.get("00-1:2025_01_A_B")?.carries).toBe(1);
    expect(result.sourceUpdatedAt).toBe("2026-07-10T07:04:41.000Z");
    expect(fetchImpl).toHaveBeenCalledTimes(5);
  });
});
