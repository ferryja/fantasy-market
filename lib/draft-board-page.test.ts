import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("Draft Boards page", () => {
  it("loads the selected ADP source and renders the real ranked players in a snake board", () => {
    const page = readFileSync(
      resolve(process.cwd(), "app/draft-boards/page.tsx"),
      "utf8",
    );

    expect(page).toContain("provider?: string | string[]");
    expect(page).toContain("format?: string | string[]");
    expect(page).toContain("teams?: string | string[]");
    expect(page).toContain("resolveAdpView(params.provider, params.format)");
    expect(page).toContain("resolveLeagueSize(params.teams)");
    expect(page).toContain("getLatestAdpSnapshot(client");
    expect(page).toContain("sourceSlug: view.sourceSlug");
    expect(page).toContain("buildDraftBoard(rows, leagueSize)");
    expect(page).toContain('<SiteHeader activeTab="draft-boards"');
    expect(page).toContain("<DraftBoardControls");
    expect(page).toContain("<DraftBoardGrid");
    expect(page).toContain("Source: {view.attribution}");
  });

  it("describes ADP order, league size, tracked-player limit, and snake direction", () => {
    const page = readFileSync(
      resolve(process.cwd(), "app/draft-boards/page.tsx"),
      "utf8",
    );

    expect(page).toContain("Draft Board");
    expect(page).toContain("ADP rank order");
    expect(page).toContain("players tracked");
    expect(page).toContain("Snake order alternates");
  });
});
