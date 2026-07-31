import { describe, expect, it } from "vitest";

import { getSeasonStatColor, getSeasonStatLabel } from "./season-stat-color";
import type { PlayerSeasonStat } from "./player-stats";

const row = (overrides: Partial<PlayerSeasonStat>): PlayerSeasonStat => ({
  playerId: "p1", fullName: "Example Player", position: "RB", season: 2025,
  recentTeam: "A", games: 10, offenseSnaps: 500, offenseSnapPct: 0.3,
  carries: 100, carryShare: 0.2, rushingYards: 450, yardsPerCarry: 4.5,
  rushingTds: 3, receptions: 20, targets: 30, receivingYards: 180,
  receivingTds: 1, redZoneCarries: 8, redZoneTargets: 3, completions: 0,
  attempts: 0, passingYards: 0, passingTds: 0, totalTds: 4,
  fantasyPointsPpr: 120, fantasyPointsPprPerGame: 12, positionSeasonRank: 10,
  routesRun: null, yardsPerRouteRun: null, ...overrides,
});

describe("season stat color grades", () => {
  it("uses position-aware snap thresholds for RB usage", () => {
    expect(getSeasonStatLabel(row({ position: "RB", offenseSnapPct: 0.2 }), "offenseSnapPct")).toBe("low usage");
    expect(getSeasonStatLabel(row({ position: "RB", offenseSnapPct: 0.7 }), "offenseSnapPct")).toBe("strong usage");
  });

  it("treats equivalent target volume differently for RBs and wide receivers", () => {
    expect(getSeasonStatLabel(row({ position: "RB", targets: 45, games: 10 }), "targets")).toBe("strong usage");
    expect(getSeasonStatLabel(row({ position: "WR", targets: 45, games: 10 }), "targets")).toBe("average usage");
  });

  it("returns a red-to-green style with a neutral fallback for unavailable metrics", () => {
    expect(getSeasonStatColor(row({ fantasyPointsPprPerGame: 6 }), "fantasyPointsPpr").backgroundColor).toContain("255");
    expect(getSeasonStatColor(row({ fantasyPointsPprPerGame: 20 }), "fantasyPointsPpr").backgroundColor).toContain("49");
    expect(getSeasonStatLabel(row(), "yardsPerRouteRun")).toBe("not graded");
  });
});
