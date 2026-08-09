import { connection } from "next/server";

import { DraftBoardControls } from "@/app/components/draft-board-controls";
import { DraftBoardGrid } from "@/app/components/draft-board-grid";
import { SiteHeader } from "@/app/components/site-header";
import { buildDraftBoard, resolveLeagueSize } from "@/lib/draft-board";
import { resolveAdpView } from "@/lib/adp-view";
import { createSupabaseServerClient, getLatestAdpSnapshot } from "@/lib/supabase";

interface DraftBoardsPageProps {
  searchParams: Promise<{
    provider?: string | string[];
    format?: string | string[];
    teams?: string | string[];
  }>;
}

function requireSeason() {
  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be configured as an integer");
  }
  return season;
}

export default async function DraftBoardsPage({ searchParams }: DraftBoardsPageProps) {
  await connection();
  const season = requireSeason();
  const params = await searchParams;
  const view = resolveAdpView(params.provider, params.format);
  const leagueSize = resolveLeagueSize(params.teams);
  const client = createSupabaseServerClient();
  const rows = await getLatestAdpSnapshot(client, {
    season,
    sourceSlug: view.sourceSlug,
  });
  const board = buildDraftBoard(rows, leagueSize);
  const updatedAt = rows[0]?.snapshotAt
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(new Date(rows[0].snapshotAt))
    : null;

  return (
    <main className="app-shell draft-board-app-shell">
      <SiteHeader activeTab="draft-boards" season={season} />

      <section className="page-intro">
        <div className="page-kicker">Draft Room / {season} ADP Blueprint</div>
        <div className="title-row">
          <div>
            <h1>Draft Board</h1>
            <p className="page-deck">
              Visualize {view.providerLabel} {view.label} in ADP rank order for a {leagueSize}-team league.
              Snake order alternates left-to-right and right-to-left every round.
            </p>
          </div>
          <div aria-label="Draft board snapshot" className="snapshot">
            <div>
              <span>Players tracked</span>
              <strong>{rows.length}</strong>
            </div>
            <div>
              <span>Board rounds</span>
              <strong>{board.length}</strong>
            </div>
            <div>
              <span>Updated UTC</span>
              <strong>{updatedAt ?? "No snapshot"}</strong>
            </div>
          </div>
        </div>
      </section>

      <div className="market-layout draft-board-layout">
        <aside aria-label="Draft board controls" className="market-sidebar">
          <DraftBoardControls leagueSize={leagueSize} view={view} />
          <section className="draft-board-key" aria-label="Position color key">
            <span className="control-label">Position key</span>
            <div>
              <span className="draft-key-rb">RB</span>
              <span className="draft-key-wr">WR</span>
              <span className="draft-key-te">TE</span>
              <span className="draft-key-qb">QB</span>
            </div>
          </section>
        </aside>

        <section className="data-stage draft-board-stage">
          {rows.length === 0 ? (
            <section className="empty-state">
              <h2>No ADP snapshot imported yet</h2>
              <p>The board appears as soon as this platform has imported rankings.</p>
            </section>
          ) : (
            <section aria-labelledby="draft-board-heading" className="draft-board-panel">
              <header className="board-head draft-board-head">
                <div>
                  <span className="page-kicker">{leagueSize}-Team Snake</span>
                  <h2 id="draft-board-heading">{view.providerLabel} {view.label} Board</h2>
                  <div className="board-notes">
                    <p>
                      Player 1 starts at 1.1. Each next player follows ADP rank order through the snake.
                    </p>
                    <p>
                      Only the {rows.length} players tracked in this source are shown; empty tail slots are left blank.
                    </p>
                  </div>
                </div>
                <div className="draft-direction-legend" aria-label="Snake direction legend">
                  <span><b>Odd</b> →</span>
                  <span>← <b>Even</b></span>
                </div>
              </header>
              <DraftBoardGrid leagueSize={leagueSize} rounds={board} />
            </section>
          )}
          <footer className="source-footer draft-board-source">
            Source: {view.attribution}. Players are ordered by the latest available ADP value; lower ADP drafts earlier.
          </footer>
        </section>
      </div>
    </main>
  );
}
