import { describe, expect, it } from "vitest";

import {
  DEFAULT_DIVISION_PREDICTIONS,
  NFL_DIVISIONS,
  buildPredictionShareUrl,
  decodePredictions,
  encodePredictions,
  formatPredictionTimestamp,
  moveTeam,
} from "./standings-predictions";

describe("NFL division prediction model", () => {
  it("contains all 32 NFL teams exactly once across eight four-team divisions", () => {
    const teamIds = NFL_DIVISIONS.flatMap((division) =>
      division.teams.map((team) => team.id),
    );

    expect(NFL_DIVISIONS).toHaveLength(8);
    expect(NFL_DIVISIONS.every((division) => division.teams.length === 4)).toBe(true);
    expect(new Set(teamIds).size).toBe(32);
    expect(teamIds).toHaveLength(32);
  });

  it("moves a team only within its real NFL division", () => {
    const moved = moveTeam(DEFAULT_DIVISION_PREDICTIONS, "afc-east", "BUF", 1);

    expect(moved["afc-east"]).toEqual(["MIA", "BUF", "NE", "NYJ"]);
    expect(moved["afc-north"]).toEqual(
      DEFAULT_DIVISION_PREDICTIONS["afc-north"],
    );
  });

  it("round-trips a complete prediction through compact share state", () => {
    const encoded = encodePredictions(DEFAULT_DIVISION_PREDICTIONS);

    expect(decodePredictions(encoded)).toEqual(DEFAULT_DIVISION_PREDICTIONS);
  });

  it("rejects tampered share state that moves a team into the wrong division", () => {
    const encoded = encodePredictions(DEFAULT_DIVISION_PREDICTIONS).replace(
      "BUF",
      "BAL",
    );

    expect(decodePredictions(encoded)).toBeNull();
  });

  it("builds a share URL containing the complete board and share timestamp", () => {
    const sharedAt = "2026-08-20T13:38:00.000Z";
    const url = new URL(
      buildPredictionShareUrl(
        "https://fantasyiq.example/predictions?old=value",
        DEFAULT_DIVISION_PREDICTIONS,
        sharedAt,
      ),
    );

    expect(decodePredictions(url.searchParams.get("p"))).toEqual(
      DEFAULT_DIVISION_PREDICTIONS,
    );
    expect(url.searchParams.get("sharedAt")).toBe(sharedAt);
    expect(url.searchParams.has("old")).toBe(false);
  });

  it("formats a saved or shared timestamp with an explicit timezone", () => {
    const formatted = formatPredictionTimestamp(
      "2026-08-20T13:38:00.000Z",
      "UTC",
    );

    expect(formatted).toContain("Aug 20, 2026");
    expect(formatted).toContain("1:38 PM");
    expect(formatted).toContain("UTC");
  });
});
