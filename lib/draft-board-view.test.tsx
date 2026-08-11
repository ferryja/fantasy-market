import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DraftBoardControls } from "../app/components/draft-board-controls";
import { DraftBoardGrid } from "../app/components/draft-board-grid";
import { buildDraftBoard } from "./draft-board";
import { resolveAdpView } from "./adp-view";

const players = [
  { adp: 1, fullName: "Amon-Ra St. Brown", playerId: "1", sleeperPlayerId: "7547", position: "WR", team: "DET" },
  { adp: 2, fullName: "Jahmyr Gibbs", playerId: "2", sleeperPlayerId: null, position: "RB", team: "DET" },
  { adp: 3, fullName: "Sam LaPorta", playerId: "3", position: "TE", team: "DET" },
  { adp: 4, fullName: "Jared Goff", playerId: "4", position: "QB", team: "DET" },
  { adp: 5, fullName: "Player Five", playerId: "5", position: "WR", team: null },
  { adp: 6, fullName: "Player Six", playerId: "6", position: "RB", team: "GB" },
  { adp: 7, fullName: "Player Seven", playerId: "7", position: "WR", team: "CHI" },
  { adp: 8, fullName: "Player Eight", playerId: "8", position: "TE", team: "MIN" },
  { adp: 9, fullName: "Player Nine", playerId: "9", position: "QB", team: "KC" },
];

describe("DraftBoardControls", () => {
  it("renders league-size, platform, and scoring selectors that preserve board state", () => {
    const markup = renderToStaticMarkup(
      <DraftBoardControls leagueSize={10} view={resolveAdpView("espn", "ppr")} />,
    );

    expect(markup).toContain('aria-label="League size"');
    expect(markup).toContain('aria-label="Draft board ADP provider"');
    expect(markup).toContain('aria-label="Draft board scoring format"');
    expect(markup).toContain('href="/draft-boards?provider=espn&amp;format=ppr&amp;teams=10"');
    expect(markup).toContain('href="/draft-boards?provider=espn&amp;format=ppr&amp;teams=14"');
    expect(markup).toContain('href="/draft-boards?provider=sleeper&amp;format=ppr&amp;teams=10"');
    expect(markup).toContain('aria-disabled="true"');
  });
});

describe("DraftBoardGrid", () => {
  it("fits all 12 draft slots to the desktop board width", () => {
    const twelveTeamMarkup = renderToStaticMarkup(
      <DraftBoardGrid leagueSize={12} rounds={buildDraftBoard(players, 12)} />,
    );
    const eightTeamMarkup = renderToStaticMarkup(
      <DraftBoardGrid leagueSize={8} rounds={buildDraftBoard(players, 8)} />,
    );

    expect(twelveTeamMarkup).toContain(
      'class="draft-board-table draft-board-table-fit"',
    );
    expect(eightTeamMarkup).toContain('class="draft-board-table"');
    expect(eightTeamMarkup).not.toContain("draft-board-table-fit");
  });

  it("renders draft-slot columns, direction arrows, pick labels, and position-coded player cards", () => {
    const markup = renderToStaticMarkup(
      <DraftBoardGrid leagueSize={8} rounds={buildDraftBoard(players, 8)} />,
    );

    expect(markup).toContain("<span>Draft Slot</span><strong>1</strong>");
    expect(markup).toContain("<span>Draft Slot</span><strong>8</strong>");
    expect(markup).toContain('aria-label="Round 1, left to right"');
    expect(markup).toContain('aria-label="Round 2, right to left"');
    expect(markup).toContain("1.1");
    expect(markup).toContain("1.8");
    expect(markup).toContain("2.1");
    expect(markup).toContain("Amon-Ra St. Brown");
    expect(markup).toContain('alt="Amon-Ra St. Brown headshot"');
    expect(markup).toContain('aria-label="Jahmyr Gibbs photo unavailable"');
    expect(markup).toContain('class="draft-card-direction">→</span>');
    expect(markup).toContain('class="draft-card-direction">←</span>');
    expect(markup).toContain("WR · DET");
    expect(markup).toContain("Team unavailable");
    expect(markup).toContain("draft-card-wr");
    expect(markup).toContain("draft-card-rb");
    expect(markup).toContain("draft-card-te");
    expect(markup).toContain("draft-card-qb");
  });
});
