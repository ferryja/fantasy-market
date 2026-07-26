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
    expect(page).toContain("resolveAdpView(params.provider, params.format)");
    expect(page).toContain("resolveComparisonView(params.compare, view)");
    expect(page).toContain("buildAdpComparison(baseRows, comparisonRows)");
    expect(page).toContain("resolveGapSort(params.gapSort)");
    expect(page).toContain("sortAdpComparison(comparison, gapSort)");
    expect(page).toContain("<AdpSortControls");
    expect(page).toContain(
      "<AdpNavigation comparisonSourceSlug={comparisonView?.sourceSlug} view={view} />",
    );
    expect(page).toContain("{view.providerLabel} {view.label} ADP");
    expect(page).toContain("B − A");
    expect(page).toContain("getGapColor(row.gap, maximumGap)");
    expect(page).toContain("getPlayerAdpHistory(client");
    expect(page).toContain("<AdpTrendChart");
    expect(page).toContain("View trend");
    expect(page).toContain("scroll={false}");
    expect(page).toContain("Lower ADP is better");
    expect(page).toContain("Source: {view.attribution}");
    expect(page).not.toContain("Source: Sleeper {view.label}");
  });
});
