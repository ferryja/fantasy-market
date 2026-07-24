import { describe, expect, it } from "vitest";

import { resolveAdpView } from "./adp-view";

describe("resolveAdpView", () => {
  it("defaults to the Sleeper half-PPR view", () => {
    expect(resolveAdpView(undefined)).toEqual({
      scoringFormat: "half_ppr",
      sourceSlug: "sleeper-half-ppr",
      label: "Half-PPR",
    });
  });

  it("selects the Sleeper PPR view", () => {
    expect(resolveAdpView("ppr")).toEqual({
      scoringFormat: "ppr",
      sourceSlug: "sleeper-ppr",
      label: "PPR",
    });
  });

  it("falls back to half-PPR for unsupported values", () => {
    expect(resolveAdpView("standard").scoringFormat).toBe("half_ppr");
  });
});
