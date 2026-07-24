import { describe, expect, it } from "vitest";

import {
  isScoringFormatAvailable,
  resolveAdpView,
} from "./adp-view";

describe("resolveAdpView", () => {
  it("defaults to the Sleeper half-PPR view", () => {
    expect(resolveAdpView(undefined, undefined)).toEqual({
      provider: "sleeper",
      providerLabel: "Sleeper",
      scoringFormat: "half_ppr",
      sourceSlug: "sleeper-half-ppr",
      label: "Half-PPR",
      attribution: "Sleeper Half-PPR projections API",
    });
  });

  it("selects the Sleeper PPR view", () => {
    expect(resolveAdpView("sleeper", "ppr")).toEqual({
      provider: "sleeper",
      providerLabel: "Sleeper",
      scoringFormat: "ppr",
      sourceSlug: "sleeper-ppr",
      label: "PPR",
      attribution: "Sleeper PPR projections API",
    });
  });

  it("selects ESPN PPR and rejects an unavailable half-PPR combination", () => {
    expect(resolveAdpView("espn", "half_ppr")).toEqual({
      provider: "espn",
      providerLabel: "ESPN",
      scoringFormat: "ppr",
      sourceSlug: "espn-fsp",
      label: "PPR",
      attribution: "ESPN ADP via Fantasy Six Pack and Google Sheets",
    });
  });

  it("marks half-PPR unavailable for ESPN", () => {
    expect(isScoringFormatAvailable("espn", "half_ppr")).toBe(false);
    expect(isScoringFormatAvailable("espn", "ppr")).toBe(true);
    expect(isScoringFormatAvailable("sleeper", "half_ppr")).toBe(true);
  });

  it("falls back to half-PPR for unsupported values", () => {
    expect(resolveAdpView("sleeper", "standard").scoringFormat).toBe(
      "half_ppr",
    );
  });
});
