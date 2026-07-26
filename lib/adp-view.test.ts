import { describe, expect, it } from "vitest";

import {
  getComparisonViews,
  isScoringFormatAvailable,
  resolveComparisonView,
  resolveConsensusViews,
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

  it("selects Underdog half-PPR and rejects an unavailable PPR combination", () => {
    expect(resolveAdpView("underdog", "ppr")).toEqual({
      provider: "underdog",
      providerLabel: "Underdog",
      scoringFormat: "half_ppr",
      sourceSlug: "underdog-half-ppr",
      label: "Half-PPR",
      attribution: "Underdog NFL Best Ball public rankings API",
    });
  });

  it("marks unsupported provider and scoring combinations unavailable", () => {
    expect(isScoringFormatAvailable("espn", "half_ppr")).toBe(false);
    expect(isScoringFormatAvailable("espn", "ppr")).toBe(true);
    expect(isScoringFormatAvailable("sleeper", "half_ppr")).toBe(true);
    expect(isScoringFormatAvailable("underdog", "half_ppr")).toBe(true);
    expect(isScoringFormatAvailable("underdog", "ppr")).toBe(false);
  });

  it("falls back to half-PPR for unsupported values", () => {
    expect(resolveAdpView("sleeper", "standard").scoringFormat).toBe(
      "half_ppr",
    );
  });
});

describe("consensus views", () => {
  it("resolves unique valid selected sources in the canonical display order", () => {
    expect(
      resolveConsensusViews([
        "underdog-half-ppr",
        "not-a-source",
        "sleeper-half-ppr",
        "underdog-half-ppr",
      ]).map((view) => view.sourceSlug),
    ).toEqual(["sleeper-half-ppr", "underdog-half-ppr"]);
  });

  it("accepts a single query value and no selection", () => {
    expect(resolveConsensusViews("espn-fsp").map((view) => view.sourceSlug)).toEqual([
      "espn-fsp",
    ]);
    expect(resolveConsensusViews(undefined)).toEqual([]);
  });
});

describe("comparison views", () => {
  it("resolves a comparison source while rejecting the base source", () => {
    const base = resolveAdpView("sleeper", "half_ppr");

    expect(resolveComparisonView("underdog-half-ppr", base)?.provider).toBe(
      "underdog",
    );
    expect(resolveComparisonView("sleeper-half-ppr", base)).toBeNull();
    expect(resolveComparisonView("not-a-source", base)).toBeNull();
  });

  it("offers every source except the selected base source", () => {
    expect(
      getComparisonViews(resolveAdpView("espn", "ppr")).map(
        (view) => view.sourceSlug,
      ),
    ).toEqual([
      "sleeper-half-ppr",
      "sleeper-ppr",
      "underdog-half-ppr",
    ]);
  });
});
