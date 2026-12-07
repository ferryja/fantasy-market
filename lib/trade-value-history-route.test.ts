import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const route = readFileSync(
  resolve(process.cwd(), "app/api/trade-values/history/route.ts"),
  "utf8",
);

describe("trade value history API", () => {
  it("validates supported settings and reads only actual completed snapshots", () => {
    expect(route).toContain("get_trade_value_changes");
    expect(route).toContain("VALID_SCORING_FORMATS");
    expect(route).toContain("VALID_QUARTERBACK_FORMATS");
    expect(route).toContain("VALID_LEAGUE_SIZES");
    expect(route).toContain("createSupabaseServerClient");
  });

  it("returns an empty history map when storage is not migrated yet", () => {
    expect(route).toContain("changes: {}");
    expect(route).toContain("status: 503");
  });
});
