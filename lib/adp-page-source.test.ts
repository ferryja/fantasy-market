import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("ADP page source selection", () => {
  it("wires provider, scoring, and comparison parameters into the rankings", () => {
    const page = readFileSync(resolve(process.cwd(), "app/page.tsx"), "utf8");

    expect(page).toContain("provider?: string | string[]");
    expect(page).toContain("compare?: string | string[]");
    expect(page).toContain("player?: string | string[]");
    expect(page).toContain("gapSort?: string | string[]");
    expect(page).toContain("average?: string | string[]");
    expect(page).toContain("averageSort?: string | string[]");
    expect(page).toContain("resolveAdpView(params.provider, params.format)");
    expect(page).toContain("resolveComparisonView(params.compare, view)");
    expect(page).toContain("buildAdpComparison(baseRows, comparisonRows)");
    expect(page).toContain("resolveGapSort(params.gapSort)");
    expect(page).toContain("sortAdpComparison(consensus, gapSort)");
    expect(page).toContain("resolveConsensusViews(params.average)");
    expect(page).toContain("buildConsensusAdp");
    expect(page).toContain("sortConsensusAdp");
    expect(page).toContain("<AdpConsensusControls");
    expect(page).toContain("<AdpSortControls");
    expect(page).toContain("<AdpNavigation");
    expect(page).toContain("selectedViews={selectedAverageViews}");
    expect(page).toContain("{view.providerLabel} {view.label} ADP");
    expect(page).toContain("B − A");
    expect(page).toContain("getGapColor(row.gap, maximumGap)");
    expect(page).toContain("Selected average ADP");
    expect(page).toContain("averageSourceCount");
    expect(page).toContain("getPlayerAdpHistory(client");
    expect(page).toContain("getPlayerSeasonStats(client, { season: 2025 })");
    expect(page).toContain("2025 PPG");
    expect(page).toContain("seasonStatsByPlayerId");
    expect(page).toContain("<AdpTrendChart");
    expect(page).toContain("View trend");
    expect(page).toContain("scroll={false}");
    expect(page).toContain("Lower ADP is better");
    expect(page).toContain("Source: {view.attribution}");
    expect(page).not.toContain("Source: Sleeper {view.label}");
  });

  it("wires platform-specific risers and fallers with explicit partial-history copy", () => {
    const page = readFileSync(resolve(process.cwd(), "app/page.tsx"), "utf8");

    expect(page).toContain("mode?: string | string[]");
    expect(page).toContain("window?: string | string[]");
    expect(page).toContain("resolveAdpMoverMode(params.mode)");
    expect(page).toContain("resolveAdpMoverWindow(params.window)");
    expect(page).toContain("getAdpSnapshotForWindow(client");
    expect(page).toContain("sourceSlug: view.sourceSlug");
    expect(page).toContain("buildAdpMovers(baseRows, windowSnapshot.rows, moverMode)");
    expect(page).toContain("<AdpMoverControls");
    expect(page).toContain("Limited history:");
    expect(page).toContain("Change since");
    expect(page).toContain("Previous ADP");
    expect(page).toContain("ADP Change");
  });
});
