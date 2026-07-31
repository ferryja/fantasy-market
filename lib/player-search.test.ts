import { describe, expect, it } from "vitest";

import { filterPlayersByName, normalizePlayerSearch } from "./player-search";

const players = [
  { fullName: "Christian McCaffrey" },
  { fullName: "Ja'Marr Chase" },
  { fullName: "Brock Purdy" },
];

describe("player search", () => {
  it("normalizes whitespace and filters names without changing the incoming order", () => {
    expect(normalizePlayerSearch("  mCcAffReY  ")).toBe("mccaffrey");
    expect(filterPlayersByName(players, "  mCcAffReY  ")).toEqual([
      { fullName: "Christian McCaffrey" },
    ]);
  });

  it("matches names with punctuation removed and leaves rows unchanged for an empty query", () => {
    expect(filterPlayersByName(players, "jamarr")).toEqual([
      { fullName: "Ja'Marr Chase" },
    ]);
    expect(filterPlayersByName(players, "  ")).toBe(players);
  });
});
