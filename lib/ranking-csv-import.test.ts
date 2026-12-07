import { describe, expect, it } from "vitest";

import { parseRankingCsvImport } from "./rankings";
import type { TradePlayerInput } from "./trade-value";

const players: TradePlayerInput[] = [
  {
    playerId: "9221",
    fullName: "Jahmyr Gibbs",
    position: "RB",
    team: "DET",
    projectedPoints: { standard: 200, halfPpr: 240, ppr: 280 },
    adp: { standard: 2, halfPpr: 2, ppr: 2 },
  },
  {
    playerId: "9488",
    fullName: "Jaxon Smith-Njigba",
    position: "WR",
    team: "SEA",
    projectedPoints: { standard: 190, halfPpr: 230, ppr: 270 },
    adp: { standard: 3, halfPpr: 3, ppr: 3 },
  },
  {
    playerId: "7564",
    fullName: "Ja'Marr Chase",
    position: "WR",
    team: "CIN",
    projectedPoints: { standard: 180, halfPpr: 220, ppr: 260 },
    adp: { standard: 4, halfPpr: 4, ppr: 4 },
  },
];

const csv = `player_id,Rank,Name,Team,Position,Tier,Expert Rank
9488,2,Jaxon Smith-Njigba,SEA,WR,S,99.00
9221,1,Jahmyr Gibbs,DET,RB,S,50.00
7564,3,Ja'Marr Chase,CIN,WR,A,1.00`;

describe("ranking CSV import", () => {
  it("matches canonical player IDs and uses Rank and first-ranked tier order", () => {
    const preview = parseRankingCsvImport(csv, players);

    expect(preview.errors).toEqual([]);
    expect(preview.matchedCount).toBe(3);
    expect(preview.rankings.map(({ playerId, overallRank, tierId }) => ({ playerId, overallRank, tierId }))).toEqual([
      { playerId: "9221", overallRank: 1, tierId: "csv-s" },
      { playerId: "9488", overallRank: 2, tierId: "csv-s" },
      { playerId: "7564", overallRank: 3, tierId: "csv-a" },
    ]);
    expect(preview.tiers.map(({ name, sortOrder }) => ({ name, sortOrder }))).toEqual([
      { name: "S", sortOrder: 1 },
      { name: "A", sortOrder: 2 },
    ]);
    expect(preview.rankings[0].score).toBeGreaterThanOrEqual(preview.rankings[1].score);
    expect(preview.rankings[1].score).toBeGreaterThan(preview.rankings[2].score);
  });

  it("skips unmatched players as warnings and closes ranking gaps", () => {
    const csvWithMissingPlayer = `player_id,Rank,Name,Team,Position,Tier,Expert Rank
9221,1,Jahmyr Gibbs,DET,RB,S,1
9999,2,Missing Player,FA,WR,S,2
7564,4,Ja'Marr Chase,CIN,WR,A,4`;

    const preview = parseRankingCsvImport(csvWithMissingPlayer, players);

    expect(preview.errors).toEqual([]);
    expect(preview.matchedCount).toBe(2);
    expect(preview.skippedPlayers).toEqual([
      { playerId: "9999", name: "Missing Player" },
    ]);
    expect(preview.rankings.map(({ playerId, overallRank, tierId }) => ({ playerId, overallRank, tierId }))).toEqual([
      { playerId: "9221", overallRank: 1, tierId: "csv-s" },
      { playerId: "7564", overallRank: 2, tierId: "csv-a" },
    ]);
  });

  it("keeps duplicate IDs, duplicate ranks, and invalid rows as blocking errors", () => {
    const invalidCsv = `player_id,Rank,Name,Team,Position,Tier,Expert Rank
9221,1,Jahmyr Gibbs,DET,RB,S,1
9221,2,Jahmyr Gibbs,DET,RB,S,2
9488,1,Jaxon Smith-Njigba,SEA,WR,S,1
9999,3,Unknown Player,FA,RB,A,3
,0,Missing Player,FA,RB,,4`;

    const preview = parseRankingCsvImport(invalidCsv, players);

    expect(preview.matchedCount).toBe(1);
    expect(preview.errors).toEqual(expect.arrayContaining([
      expect.stringContaining("duplicate player_id 9221"),
      expect.stringContaining("duplicate Rank 1"),
      expect.stringContaining("invalid player_id"),
      expect.stringContaining("Rank must be a positive integer"),
      expect.stringContaining("Tier is required"),
    ]));
    expect(preview.skippedPlayers).toEqual([{ playerId: "9999", name: "Unknown Player" }]);
  });

  it("returns a preview error instead of throwing for missing columns or malformed CSV", () => {
    expect(parseRankingCsvImport("player_id,Rank\n9221,1", players).errors).toContain(
      "Missing required CSV columns: Tier",
    );
    expect(parseRankingCsvImport('player_id,Rank,Tier\n"9221,1,S', players).errors[0]).toMatch(
      /Could not parse CSV/,
    );
  });
});
