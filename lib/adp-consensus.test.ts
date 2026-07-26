import { describe, expect, it } from "vitest";

import { buildAdpComparison } from "./adp-comparison";
import {
  buildConsensusAdp,
  resolveAverageSort,
  sortConsensusAdp,
} from "./adp-consensus";
import type { LatestAdpRow } from "./supabase";

function row(playerId: string, adp: number): LatestAdpRow {
  return {
    playerId,
    sleeperPlayerId: null,
    fullName: playerId,
    position: "WR",
    team: null,
    adp,
    snapshotAt: "2026-07-24T00:00:00.000Z",
  };
}

describe("buildConsensusAdp", () => {
  it("averages only available selected sources and reports source coverage", () => {
    const baseRows = buildAdpComparison(
      [row("all-three", 10), row("two-of-three", 20)],
      [],
    );

    const result = buildConsensusAdp(baseRows, [
      [row("all-three", 10), row("two-of-three", 20)],
      [row("all-three", 30), row("selected-only", 40)],
      [
        row("all-three", 50),
        row("two-of-three", 40),
        row("selected-only", 60),
      ],
    ]);

    expect(
      result.map(
        ({ playerId, averageAdp, averageSourceCount, baseAdp }) => ({
          playerId,
          averageAdp,
          averageSourceCount,
          baseAdp,
        }),
      ),
    ).toEqual([
      {
        playerId: "all-three",
        averageAdp: 30,
        averageSourceCount: 3,
        baseAdp: 10,
      },
      {
        playerId: "two-of-three",
        averageAdp: 30,
        averageSourceCount: 2,
        baseAdp: 20,
      },
      {
        playerId: "selected-only",
        averageAdp: 50,
        averageSourceCount: 2,
        baseAdp: null,
      },
    ]);
  });

  it("uses null when a displayed player has no ADP in any selected source", () => {
    const baseRows = buildAdpComparison([row("missing", 10)], []);

    expect(buildConsensusAdp(baseRows, [[], []])[0]).toMatchObject({
      averageAdp: null,
      averageSourceCount: 0,
    });
  });
});

describe("sortConsensusAdp", () => {
  it("recognizes the average ADP sort query", () => {
    expect(resolveAverageSort("adp")).toBe(true);
    expect(resolveAverageSort(["other", "adp"])).toBe(false);
    expect(resolveAverageSort(undefined)).toBe(false);
  });

  it("sorts lower average ADP first without mutating rows and keeps missing averages last", () => {
    const rows = buildConsensusAdp(
      buildAdpComparison(
        [row("later", 30), row("missing", 40), row("earlier", 10)],
        [],
      ),
      [
        [row("later", 30), row("earlier", 10)],
        [row("later", 40), row("earlier", 20)],
      ],
    );

    expect(sortConsensusAdp(rows).map((item) => item.playerId)).toEqual([
      "earlier",
      "later",
      "missing",
    ]);
    expect(rows.map((item) => item.playerId)).toEqual([
      "later",
      "missing",
      "earlier",
    ]);
  });
});
