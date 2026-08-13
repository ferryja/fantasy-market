import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("Stats product source", () => {
  it("is a top-level product with sortable season stats and required attribution", () => {
    const page = source("app/stats/page.tsx");

    expect(page).toContain('activeTab="stats"');
    expect(page).toContain("getPlayerSeasonStats");
    expect(page).toContain("getPlayerGameLog");
    expect(page).toContain("StatsTable");
    expect(page).toContain("Data via");
    expect(page).toContain("nflverse");
    expect(page).toContain("creativecommons.org/licenses/by/4.0");
  });

  it("places View Game Log beside the ADP trend action", () => {
    const page = source("app/page.tsx");
    const trendIndex = page.indexOf("View trend");
    const gameLogIndex = page.indexOf("View Game Log");

    expect(trendIndex).toBeGreaterThan(-1);
    expect(gameLogIndex).toBeGreaterThan(trendIndex);
    expect(gameLogIndex - trendIndex).toBeLessThan(1_500);
  });

  it("passes the selected game log into the season table for inline rendering", () => {
    const page = source("app/stats/page.tsx");

    expect(page).not.toContain('className="selected-game-log"');
    expect(page).toContain("selectedPlayerId={selectedPlayer?.playerId}");
    expect(page).toContain("selectedGameLog={gameLog}");
  });

  it("contains mobile containment for stats intro copy", () => {
    const css = source("app/globals.css");

    expect(css).toContain(".stats-page-intro > div:first-child { max-width: 100%; min-width: 0; width: calc(100vw - 30px); }");
    expect(css).toContain(".stats-page-intro p { max-width: 100%; overflow-wrap: anywhere; white-space: normal; }");
    expect(css).toContain(".stats-page-intro { display: block; max-width: 100vw; overflow-x: clip; width: 100%; }");
    expect(css).toContain("white-space: normal;");
  });
});
