import { describe, expect, it } from "vitest";

import {
  DEFAULT_RANKING_TIERS,
  initializeRankingsFromProjections,
  moveRanking,
  recalculateRankingScores,
  rankingConsistencyWarnings,
  suggestedRankingScore,
  type EditableRanking,
} from "./rankings";

const editable: EditableRanking[] = [
  { playerId: "a", overallRank: 1, position: "WR", score: 99, manualScoreOverride: false, tierId: "elite", notes: "" },
  { playerId: "b", overallRank: 2, position: "RB", score: 94, manualScoreOverride: false, tierId: "superstar", notes: "" },
  { playerId: "c", overallRank: 3, position: "WR", score: 90, manualScoreOverride: false, tierId: "superstar", notes: "" },
];

describe("ranking editor domain", () => {
  it("moves a player and atomically renumbers every affected ranking", () => {
    const moved = moveRanking(editable, "c", 1);
    expect(moved.map(({ playerId, overallRank }) => ({ playerId, overallRank }))).toEqual([
      { playerId: "c", overallRank: 1 },
      { playerId: "a", overallRank: 2 },
      { playerId: "b", overallRank: 3 },
    ]);
    expect(new Set(moved.map((row) => row.overallRank)).size).toBe(3);
  });

  it("uses nonlinear tier-aware suggested scores", () => {
    const eliteOne = suggestedRankingScore(1, "elite", DEFAULT_RANKING_TIERS);
    const eliteFive = suggestedRankingScore(5, "elite", DEFAULT_RANKING_TIERS);
    const depth100 = suggestedRankingScore(100, "depth", DEFAULT_RANKING_TIERS);
    const depth104 = suggestedRankingScore(104, "depth", DEFAULT_RANKING_TIERS);

    expect(eliteOne - eliteFive).toBeGreaterThan(depth100 - depth104);
    expect(eliteOne).toBeLessThanOrEqual(100);
    expect(depth104).toBeGreaterThanOrEqual(0);
  });

  it("warns when a lower-ranked player has a higher manual score", () => {
    const warnings = rankingConsistencyWarnings([
      { ...editable[0], score: 80, manualScoreOverride: true },
      { ...editable[1], score: 95, manualScoreOverride: true },
    ]);
    expect(warnings).toEqual([
      expect.objectContaining({ playerId: "b", conflictsWithPlayerId: "a" }),
    ]);
  });

  it("initializes projection rankings without claiming they are personal edits", () => {
    const initialized = initializeRankingsFromProjections([
      { playerId: "a", position: "WR", projectedValueScore: 100 },
      { playerId: "b", position: "RB", projectedValueScore: 70 },
      { playerId: "c", position: "TE", projectedValueScore: null },
    ]);
    expect(initialized.ranked.map((row) => row.playerId)).toEqual(["a", "b"]);
    expect(initialized.ranked.every((row) => row.generatedFromProjection)).toBe(true);
    expect(initialized.unrankedPlayerIds).toEqual(["c"]);
  });

  it("keeps differences small inside tiers and preserves manual overrides", () => {
    const rescored = recalculateRankingScores([
      { ...editable[0], tierId: "superstar", manualScoreOverride: true, score: 91 },
      { ...editable[1], tierId: "superstar", score: 0 },
      { ...editable[2], tierId: "superstar", score: 0 },
    ], DEFAULT_RANKING_TIERS);
    expect(rescored[0].score).toBe(91);
    expect(rescored[1].score - rescored[2].score).toBeLessThan(10);
  });
});
