import { describe, expect, it } from "vitest";

import type { LatestAdpRow } from "./supabase";
import { buildAdpComparison, getGapColor } from "./adp-comparison";

function row(playerId: string, adp: number): LatestAdpRow {
  return {
    playerId,
    sleeperPlayerId: null,
    fullName: playerId,
    position: "WR",
    team: null,
    adp,
    snapshotAt: "2026-07-24T00:00:00.000Z",
  };
}

describe("buildAdpComparison", () => {
  it("calculates platform B minus platform A so positive gaps are values", () => {
    expect(
      buildAdpComparison(
        [row("value", 20), row("fade", 40), row("missing", 60)],
        [row("value", 32), row("fade", 35)],
      ).map(({ playerId, comparisonAdp, gap }) => ({
        playerId,
        comparisonAdp,
        gap,
      })),
    ).toEqual([
      { playerId: "value", comparisonAdp: 32, gap: 12 },
      { playerId: "fade", comparisonAdp: 35, gap: -5 },
      { playerId: "missing", comparisonAdp: null, gap: null },
    ]);
  });

  it("includes players found only on platform B after the base rankings", () => {
    const result = buildAdpComparison(
      [row("base", 10)],
      [row("base", 12), row("comparison-only", 20)],
    );

    expect(result.map(({ playerId, baseAdp, comparisonAdp }) => ({
      playerId,
      baseAdp,
      comparisonAdp,
    }))).toEqual([
      { playerId: "base", baseAdp: 10, comparisonAdp: 12 },
      { playerId: "comparison-only", baseAdp: null, comparisonAdp: 20 },
    ]);
  });
});

describe("getGapColor", () => {
  it("uses a smooth neutral-to-green/red gradient based on relative magnitude", () => {
    expect(getGapColor(0, 20)).toEqual({
      backgroundColor: "hsl(215 16% 94%)",
      color: "hsl(215 20% 35%)",
    });
    expect(getGapColor(5, 20)).not.toEqual(getGapColor(15, 20));
    expect(getGapColor(5, 20).backgroundColor).toContain("145");
    expect(getGapColor(-5, 20).backgroundColor).toContain("0");
    expect(getGapColor(20, 20).backgroundColor).toBe("hsl(145 82% 38%)");
    expect(getGapColor(-20, 20).backgroundColor).toBe("hsl(0 82% 46%)");
  });
});
