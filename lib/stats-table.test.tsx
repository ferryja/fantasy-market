import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PlayerGameLog } from "../app/components/player-game-log";
import { StatsTable } from "../app/components/stats-table";
import type { PlayerGameStat, PlayerSeasonStat } from "./player-stats";

const seasonRow: PlayerSeasonStat = {
  playerId: "player-a",
  sleeperPlayerId: "sleeper-a",
  fullName: "Alpha Runner",
  position: "RB",
  season: 2025,
  recentTeam: "A",
  games: 1,
  offenseSnaps: 42,
  offenseSnapPct: 0.7,
  carries: 10,
  carryShare: 0.4,
  rushingYards: 55,
  yardsPerCarry: 5.5,
  rushingTds: 1,
  receptions: 3,
  targets: 4,
  receivingYards: 25,
  receivingTds: 0,
  redZoneCarries: 3,
  redZoneTargets: 1,
  completions: 0,
  attempts: 0,
  passingYards: 0,
  passingTds: 0,
  totalTds: 1,
  fantasyPointsPpr: 17,
  fantasyPointsPprPerGame: 17,
  positionSeasonRank: 2,
  routesRun: null,
  yardsPerRouteRun: null,
};

const gameRow: PlayerGameStat = {
  ...seasonRow,
  nflversePlayerId: "00-1",
  week: 1,
  gameId: "2025_01_A_B",
  team: "A",
  opponent: "B",
  teamCarries: 25,
  positionWeekRank: 2,
};

describe("StatsTable", () => {
  it("renders the selected player's game log directly after their season row", () => {
    const nextPlayer = {
      ...seasonRow,
      playerId: "player-b",
      fullName: "Beta Receiver",
      position: "WR",
    };
    const markup = renderToStaticMarkup(
      <StatsTable
        rows={[seasonRow, nextPlayer]}
        sort="fantasyPointsPpr"
        direction="desc"
        selectedPlayerId="player-a"
        selectedGameLog={[gameRow]}
        selectedByeWeek={2}
      />,
    );

    const playerIndex = markup.indexOf("Alpha Runner");
    const chartIndex = markup.indexOf("weekly-production-chart");
    const gameLogIndex = markup.indexOf("inline-game-log-row");
    const detailsIndex = markup.indexOf("Alpha Runner · 2025 Game Log");
    const nextPlayerIndex = markup.indexOf("Beta Receiver");

    expect(playerIndex).toBeGreaterThan(-1);
    expect(chartIndex).toBeGreaterThan(playerIndex);
    expect(gameLogIndex).toBeGreaterThan(playerIndex);
    expect(detailsIndex).toBeGreaterThan(chartIndex);
    expect(nextPlayerIndex).toBeGreaterThan(gameLogIndex);
    expect(markup).toContain("weekly-production-player-panel");
    expect(markup).toContain("weekly-production-chart-content");
    expect(markup).toContain(
      'src="https://sleepercdn.com/content/nfl/players/sleeper-a.jpg"',
    );
    expect(markup).toContain("Week-by-Week PPR Production");
    expect(markup).toContain("Season average");
    expect(markup).toContain("Best week");
    expect(markup).toContain("20+ point weeks");
    expect(markup).toContain('aria-label="Week 2: bye week"');
    expect(markup).toContain(">BYE</span>");
    expect(markup).toContain('aria-label="Week 18: no recorded game"');
    expect(markup).toContain("Alpha Runner · 2025 Game Log");
    expect(markup).toContain("Close game log");
    expect(markup).toContain('colSpan="21"');
  });

  it("renders exact season metrics, sortable links, a game-log action, and unavailable YPRR", () => {
    const markup = renderToStaticMarkup(
      <StatsTable
        rows={[seasonRow]}
        sort="fantasyPointsPpr"
        direction="desc"
        searchQuery="alpha"
      />,
    );

    expect(markup).toContain("Alpha Runner");
    expect(markup).toContain("RB2");
    expect(markup).toContain("40.0%");
    expect(markup).toContain("5.5");
    expect(markup).toContain("17.0");
    expect(markup).toContain("PPR/G");
    expect(markup).toContain("stat-grade");
    expect(markup.indexOf("PPR/G")).toBeLessThan(markup.indexOf(">G<"));
    expect(markup).toContain("—");
    expect(markup).toContain("View Game Log");
    expect(markup).toContain("sort=carryShare");
    expect(markup).toContain("q=alpha");
    expect(markup).toContain("stat-grade");
    expect(markup).toContain("strong usage");
    expect(markup).toContain("player=player-a");
  });
});

describe("PlayerGameLog", () => {
  it("renders a weekly position rank and every researched game metric", () => {
    const markup = renderToStaticMarkup(
      <PlayerGameLog playerName="Alpha Runner" games={[gameRow]} />,
    );

    expect(markup).toContain("2025 Game Log");
    expect(markup).toContain("Week 1");
    expect(markup).toContain("RB2");
    expect(markup).toContain("Snap %");
    expect(markup).toContain("Carry share");
    expect(markup).toContain("RZ car");
    expect(markup).toContain("RZ tgt");
    expect(markup).toContain("Pass yds");
    expect(markup).toContain("YPRR");
    expect(markup).toContain("stat-grade");
    expect(markup).toContain("strong usage");
    expect(markup).toContain("—");
  });
});
