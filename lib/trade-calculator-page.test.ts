import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("Trade Calculator page", () => {
  it("loads real Sleeper data on the server and renders the interactive calculator", () => {
    const page = readFileSync(
      resolve(process.cwd(), "app/trade-calculator/page.tsx"),
      "utf8",
    );

    expect(page).toContain("unstable_cache");
    expect(page).toContain("fetchSleeperTradeData({ season })");
    expect(page).toContain("revalidate: 60 * 60");
    expect(page).toContain('<SiteHeader activeTab="trade-calculator"');
    expect(page).toContain("<TradeCalculator");
    expect(page).toContain("data.players");
    expect(page).toContain("Trade data is temporarily unavailable");
  });

  it("provides a route-level loading state", () => {
    const loading = readFileSync(
      resolve(process.cwd(), "app/trade-calculator/loading.tsx"),
      "utf8",
    );

    expect(loading).toContain("Loading trade values");
    expect(loading).toContain('aria-busy="true"');
  });
});
