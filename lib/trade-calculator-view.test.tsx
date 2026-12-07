import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TradeCalculator } from "../app/components/trade-calculator";
import type { TradePlayerInput } from "./trade-value";

const players: TradePlayerInput[] = [
  {
    playerId: "1",
    fullName: "Alpha Receiver",
    position: "WR",
    team: "AAA",
    projectedPoints: { standard: 100, half_ppr: 120, ppr: 140 },
    adp: { standard: 20, half_ppr: 18, ppr: 15 },
    age: 25,
    injuryStatus: null,
    headshotUrl: "https://sleepercdn.com/content/nfl/players/1.jpg",
  },
  {
    playerId: "2",
    fullName: "Beta Runner",
    position: "RB",
    team: null,
    projectedPoints: { standard: null, half_ppr: null, ppr: null },
    adp: { standard: null, half_ppr: null, ppr: null },
  },
];

describe("TradeCalculator", () => {
  it("renders default settings, both trade sides, controls, and the rankings table", () => {
    const markup = renderToStaticMarkup(
      <TradeCalculator
        players={players}
        projectionBasis="remaining_weeks"
        projectionWeeks={[13, 14, 15, 16, 17, 18]}
        sourceUpdatedAt="2026-12-06T12:00:00.000Z"
      />,
    );

    expect(markup).toContain("Team A — You Receive");
    expect(markup).toContain("Team B — You Give");
    expect(markup).toContain("Clear Trade");
    expect(markup).toContain("Swap Sides");
    expect(markup).toContain("12 teams");
    expect(markup).toContain("Full PPR");
    expect(markup).toContain("1 QB");
    expect(markup).toContain("Dynasty — unsupported");
    expect(markup).toContain("Trade Value Rankings");
    expect(markup).toContain("7-day change");
    expect(markup).toContain("30-day change");
    expect(markup).toContain("ADP");
    expect(markup).toContain("Alpha Receiver");
    expect(markup).toContain("Unavailable");
  });

  it("explains the model inputs, update time, and unavailable history", () => {
    const markup = renderToStaticMarkup(
      <TradeCalculator
        players={players}
        projectionBasis="remaining_weeks"
        projectionWeeks={[17, 18]}
        sourceUpdatedAt="2026-12-06T12:00:00.000Z"
      />,
    );

    expect(markup).toContain("Weeks 17–18");
    expect(markup).toContain("Last successful source update");
    expect(markup).toContain("Historical changes appear only after actual 7-day and 30-day snapshots exist");
    expect(markup).toContain("60% custom ranking score");
    expect(markup).toContain("40% projection-over-replacement");
    expect(markup).toContain("ADP remains informational only");
    expect(markup).toContain("Projection-only");
  });
});
