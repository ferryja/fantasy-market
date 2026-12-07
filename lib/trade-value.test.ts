import { describe, expect, it } from "vitest";

import {
  DEFAULT_TRADE_SETTINGS,
  addPlayerToTrade,
  analyzeTrade,
  buildTradeRankings,
  type TradePlayerInput,
} from "./trade-value";

const players: TradePlayerInput[] = [
  {
    playerId: "wr-elite",
    fullName: "Elite Receiver",
    position: "WR",
    team: "AAA",
    projectedPoints: { standard: 150, half_ppr: 175, ppr: 200 },
    adp: { standard: 2, half_ppr: 2, ppr: 2 },
  },
  {
    playerId: "wr-mid",
    fullName: "Mid Receiver",
    position: "WR",
    team: "BBB",
    projectedPoints: { standard: 100, half_ppr: 120, ppr: 140 },
    adp: { standard: 30, half_ppr: 28, ppr: 25 },
  },
  {
    playerId: "wr-replacement",
    fullName: "Replacement Receiver",
    position: "WR",
    team: "CCC",
    projectedPoints: { standard: 60, half_ppr: 70, ppr: 80 },
    adp: { standard: 90, half_ppr: 85, ppr: 80 },
  },
  {
    playerId: "qb-elite",
    fullName: "Elite Quarterback",
    position: "QB",
    team: "DDD",
    projectedPoints: { standard: 250, half_ppr: 250, ppr: 250 },
    adp: { standard: 20, half_ppr: 20, ppr: 20 },
  },
  {
    playerId: "qb-mid",
    fullName: "Mid Quarterback",
    position: "QB",
    team: "EEE",
    projectedPoints: { standard: 190, half_ppr: 190, ppr: 190 },
    adp: { standard: 75, half_ppr: 75, ppr: 75 },
  },
  {
    playerId: "missing",
    fullName: "Unavailable Player",
    position: "RB",
    team: null,
    projectedPoints: { standard: null, half_ppr: null, ppr: null },
    adp: { standard: null, half_ppr: null, ppr: null },
  },
  {
    playerId: "k-elite",
    fullName: "Elite Kicker",
    position: "K",
    team: "FFF",
    projectedPoints: { standard: 130, half_ppr: 130, ppr: 130 },
    adp: { standard: null, half_ppr: null, ppr: null },
  },
  {
    playerId: "k-replacement",
    fullName: "Replacement Kicker",
    position: "K",
    team: "GGG",
    projectedPoints: { standard: 80, half_ppr: 80, ppr: 80 },
    adp: { standard: null, half_ppr: null, ppr: null },
  },
];

describe("trade value model", () => {
  it("defaults to a 12-team full-PPR 1-QB redraft league", () => {
    expect(DEFAULT_TRADE_SETTINGS).toEqual({
      leagueFormat: "redraft",
      scoringFormat: "ppr",
      quarterbackFormat: "one_qb",
      leagueSize: 12,
    });
  });

  it("ranks projected production above replacement without inventing missing values", () => {
    const rankings = buildTradeRankings(players, DEFAULT_TRADE_SETTINGS);
    const elite = rankings.find((player) => player.playerId === "wr-elite");
    const mid = rankings.find((player) => player.playerId === "wr-mid");
    const unavailable = rankings.find((player) => player.playerId === "missing");

    expect(elite?.tradeValue).toBe(100);
    expect(mid?.tradeValue).not.toBeNull();
    expect(mid!.tradeValue!).toBeGreaterThan(0);
    expect(mid!.tradeValue!).toBeLessThan(elite!.tradeValue!);
    expect(unavailable?.tradeValue).toBeNull();
    expect(unavailable?.overallRank).toBeNull();
  });

  it("increases quarterback scarcity in superflex leagues", () => {
    const oneQb = buildTradeRankings(players, DEFAULT_TRADE_SETTINGS);
    const superflex = buildTradeRankings(players, {
      ...DEFAULT_TRADE_SETTINGS,
      quarterbackFormat: "superflex",
    });
    const oneQbValue = oneQb.find((player) => player.playerId === "qb-mid")!.tradeValue!;
    const superflexValue = superflex.find(
      (player) => player.playerId === "qb-mid",
    )!.tradeValue!;

    expect(superflexValue).toBeGreaterThan(oneQbValue);
  });

  it("keeps deterministic rank and positional rank ordering", () => {
    const rankings = buildTradeRankings(players, DEFAULT_TRADE_SETTINGS);
    const available = rankings.filter((player) => player.tradeValue !== null);

    expect(available.map((player) => player.overallRank)).toEqual(
      available.map((_, index) => index + 1),
    );
    expect(
      rankings.find((player) => player.playerId === "wr-elite")?.positionRank,
    ).toBe(1);
  });

  it("does not value the top kicker like an elite every-week skill player", () => {
    const rankings = buildTradeRankings(players, DEFAULT_TRADE_SETTINGS);
    const kicker = rankings.find((player) => player.playerId === "k-elite");

    expect(kicker?.tradeValue).not.toBeNull();
    expect(kicker!.tradeValue!).toBeLessThan(20);
  });

  it("blends compatible custom ranking and projection scores at 60/40 without ADP", () => {
    const rankedInput = players.map((player) => ({
      ...player,
      customRanking:
        player.playerId === "wr-mid"
          ? {
              overallRank: 10,
              positionalRank: 4,
              score: 90,
              tierName: "Superstar",
              movement: 2,
              profile: DEFAULT_TRADE_SETTINGS,
            }
          : undefined,
    }));
    const first = buildTradeRankings(rankedInput, DEFAULT_TRADE_SETTINGS).find(
      (player) => player.playerId === "wr-mid",
    )!;
    const changedAdp = buildTradeRankings(
      rankedInput.map((player) => ({
        ...player,
        adp: { standard: 999, half_ppr: 999, ppr: 999 },
      })),
      DEFAULT_TRADE_SETTINGS,
    ).find((player) => player.playerId === "wr-mid")!;

    expect(first.customRankingScore).toBe(90);
    expect(first.customRankingContribution).toBe(54);
    expect(first.projectionContribution).toBe(
      Math.round((first.projectedValueScore! * 0.4) * 10) / 10,
    );
    expect(first.tradeValue).toBe(
      Math.round((54 + first.projectionContribution!) * 10) / 10,
    );
    expect(changedAdp.tradeValue).toBe(first.tradeValue);
    expect(first.valueSource).toBe("blended");
  });

  it("uses explicit projection-only and custom-only fallbacks without fabricating scores", () => {
    const ranked = buildTradeRankings(
      players.map((player) => ({
        ...player,
        customRanking:
          player.playerId === "missing"
            ? {
                overallRank: 50,
                positionalRank: 20,
                score: 35,
                tierName: "Bench/depth player",
                movement: null,
                profile: DEFAULT_TRADE_SETTINGS,
              }
            : undefined,
      })),
      DEFAULT_TRADE_SETTINGS,
    );

    expect(ranked.find((player) => player.playerId === "wr-elite")).toMatchObject({
      customRankingScore: null,
      valueSource: "projection_only",
    });
    expect(ranked.find((player) => player.playerId === "missing")).toMatchObject({
      projectedValueScore: null,
      tradeValue: 35,
      valueSource: "custom_only",
    });
  });

  it("does not silently apply a default ranking profile to incompatible league settings", () => {
    const ranked = buildTradeRankings(
      players.map((player) => ({
        ...player,
        customRanking: {
          overallRank: 1,
          positionalRank: 1,
          score: 100,
          tierName: "Elite",
          movement: null,
          profile: DEFAULT_TRADE_SETTINGS,
        },
      })),
      { ...DEFAULT_TRADE_SETTINGS, quarterbackFormat: "superflex" },
    );

    expect(ranked.find((player) => player.playerId === "wr-elite")).toMatchObject({
      customRankingScore: null,
      rankingProfileFallback: true,
      valueSource: "projection_only",
    });
  });
});

describe("trade analysis", () => {
  const ranked = buildTradeRankings(players, DEFAULT_TRADE_SETTINGS);

  it("reports empty sides as incomplete", () => {
    expect(analyzeTrade([], [], ranked)).toMatchObject({
      status: "incomplete",
      fairness: "Add players to both sides",
    });
  });

  it("applies a documented consolidation premium to the side receiving fewer players", () => {
    const result = analyzeTrade(["wr-elite"], ["wr-mid", "qb-mid"], ranked);

    expect(result.status).toBe("complete");
    expect(result.teamA.consolidationAdjustment).toBeGreaterThan(0);
    expect(result.teamB.consolidationAdjustment).toBe(0);
    expect(result.explanation).toContain("highest-valued individual player");
  });

  it("does not coerce unavailable player values to zero", () => {
    const result = analyzeTrade(["missing"], ["wr-mid"], ranked);

    expect(result.status).toBe("unavailable");
    expect(result.explanation).toContain("unavailable valuation");
  });
});

describe("trade selection", () => {
  it("prevents duplicate players on either side", () => {
    expect(addPlayerToTrade(["wr-elite"], ["qb-mid"], "wr-elite", "team_b")).toEqual({
      teamA: ["wr-elite"],
      teamB: ["qb-mid"],
    });
    expect(addPlayerToTrade(["wr-elite"], ["qb-mid"], "qb-mid", "team_b")).toEqual({
      teamA: ["wr-elite"],
      teamB: ["qb-mid"],
    });
  });

  it("adds a new player only to the requested side", () => {
    expect(addPlayerToTrade([], [], "wr-mid", "team_a")).toEqual({
      teamA: ["wr-mid"],
      teamB: [],
    });
  });
});
