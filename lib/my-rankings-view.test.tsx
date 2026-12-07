import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CsvImportPreview, MyRankings } from "../app/components/my-rankings";
import { DEFAULT_RANKING_TIERS } from "./rankings";
import type { TradePlayerInput } from "./trade-value";

const players: TradePlayerInput[] = [{
  playerId: "1",
  fullName: "Alpha Receiver",
  position: "WR",
  team: "AAA",
  projectedPoints: { standard: 100, half_ppr: 120, ppr: 140 },
  adp: { standard: null, half_ppr: null, ppr: null },
}];

describe("MyRankings", () => {
  it("shows skipped-player warnings without disabling confirmation", () => {
    const markup = renderToStaticMarkup(
      <CsvImportPreview
        onCancel={() => undefined}
        onConfirm={() => undefined}
        preview={{
          matchedCount: 2,
          skippedPlayers: [{ playerId: "9999", name: "Missing Player" }],
          rankings: [],
          tiers: DEFAULT_RANKING_TIERS.slice(0, 2),
          errors: [],
        }}
      />,
    );

    expect(markup).toContain("Matched: 2 · Skipped: 1");
    expect(markup).toContain("Missing Player (9999)");
    expect(markup).toContain("Confirm import");
    expect(markup).not.toContain("disabled");
  });

  it("renders local editing controls and tier-aware ranking fields", () => {
    const markup = renderToStaticMarkup(
      <MyRankings
        editingEnabled
        initialRankings={[{
          playerId: "1", overallRank: 1, position: "WR", score: 100,
          manualScoreOverride: false, tierId: "elite", notes: "",
        }]}
        initialTiers={DEFAULT_RANKING_TIERS}
        players={players}
        setupMessage={null}
      />,
    );
    expect(markup).toContain("Initialize from projections");
    expect(markup).toContain("Save rankings");
    expect(markup).toContain("Import CSV");
    expect(markup).toContain('accept=".csv,text/csv"');
    expect(markup).toContain("Add tier");
    expect(markup).toContain("Alpha Receiver rank");
    expect(markup).toContain("Alpha Receiver tier");
    expect(markup).toContain("Custom score");
  });

  it("removes all write controls when local editing is disabled", () => {
    const markup = renderToStaticMarkup(
      <MyRankings
        editingEnabled={false}
        initialRankings={[]}
        initialTiers={DEFAULT_RANKING_TIERS}
        players={players}
        setupMessage="Migration required"
      />,
    );
    expect(markup).toContain("Editing is disabled here");
    expect(markup).toContain("Migration required");
    expect(markup).not.toContain("Save rankings");
    expect(markup).not.toContain("Import CSV");
  });
});
