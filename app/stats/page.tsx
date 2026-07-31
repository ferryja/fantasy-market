import Link from "next/link";
import { connection } from "next/server";

import { PlayerGameLog } from "@/app/components/player-game-log";
import { SiteHeader } from "@/app/components/site-header";
import { StatsTable } from "@/app/components/stats-table";
import { filterPlayersByName } from "@/lib/player-search";
import {
  resolveSeasonStatSort,
  sortSeasonStats,
  type StatsSortDirection,
} from "@/lib/player-stats";
import {
  createSupabaseServerClient,
  getPlayerGameLog,
  getPlayerSeasonStats,
} from "@/lib/supabase";

const STATS_SEASON = 2025;

interface StatsPageProps {
  searchParams: Promise<{
    sort?: string | string[];
    dir?: string | string[];
    player?: string | string[];
    q?: string | string[];
  }>;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function StatsPage({ searchParams }: StatsPageProps) {
  await connection();
  const params = await searchParams;
  const sort = resolveSeasonStatSort(params.sort);
  const direction: StatsSortDirection = first(params.dir) === "asc" ? "asc" : "desc";
  const selectedPlayerId = first(params.player);
  const searchQuery = first(params.q) ?? "";
  const client = createSupabaseServerClient();
  const allSeasonRows = sortSeasonStats(
    await getPlayerSeasonStats(client, { season: STATS_SEASON }),
    sort,
    direction,
  );
  const seasonRows = filterPlayersByName(allSeasonRows, searchQuery);
  const selectedPlayer = allSeasonRows.find(
    (row) => row.playerId === selectedPlayerId,
  );
  const gameLog = selectedPlayer
    ? await getPlayerGameLog(client, {
        season: STATS_SEASON,
        playerId: selectedPlayer.playerId,
      })
    : [];

  return (
    <main className="app-shell stats-app-shell">
      <SiteHeader activeTab="stats" season={STATS_SEASON} />
      <div className="stats-page-content">
        <section className="page-intro stats-page-intro">
          <div>
            <div className="page-kicker">Historical Production / Regular Season</div>
            <h1>2025 Player Stats</h1>
            <p>
              Exact weekly production, usage, red-zone work, positional ranks,
              and reproducible season totals for every QB, RB, WR, and TE.
            </p>
          </div>
          <div className="stats-status-card">
            <span>Dataset</span>
            <strong>{seasonRows.length} players</strong>
            <small>YPRR unavailable — no exact route denominator</small>
          </div>
        </section>

        {selectedPlayer ? (
          <section aria-label={`${selectedPlayer.fullName} 2025 game log`} className="selected-game-log">
            <div className="game-log-close-row">
              <Link href={`/stats?sort=${sort}&dir=${direction}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""}`} scroll={false}>
                Close game log
              </Link>
            </div>
            <PlayerGameLog games={gameLog} playerName={selectedPlayer.fullName} />
          </section>
        ) : null}

        <section aria-labelledby="season-stats-heading" className="board-section stats-board-section">
          <div className="board-heading stats-board-heading">
            <div>
              <span className="page-kicker">Season intelligence board</span>
              <h2 id="season-stats-heading">2025 Regular Season</h2>
            </div>
            <div className="stats-board-tools">
              <form action="/stats" className="player-search" role="search">
                <input name="sort" type="hidden" value={sort} />
                <input name="dir" type="hidden" value={direction} />
                {selectedPlayerId ? <input name="player" type="hidden" value={selectedPlayerId} /> : null}
                <label className="sr-only" htmlFor="stats-player-search">Search player</label>
                <input
                  defaultValue={searchQuery}
                  id="stats-player-search"
                  name="q"
                  placeholder="Search player"
                  type="search"
                />
                <button type="submit">Search</button>
              </form>
              <span className="board-meta">Select any header to sort</span>
            </div>
          </div>
          {seasonRows.length === 0 ? (
            <div className="empty-state">
              No 2025 player statistics are available yet.
            </div>
          ) : (
            <StatsTable
              direction={direction}
              rows={seasonRows}
              searchQuery={searchQuery}
              sort={sort}
            />
          )}
        </section>

        <footer className="source-footer stats-source-footer">
          Data via{" "}
          <a href="https://github.com/nflverse/nflverse-data" rel="noreferrer" target="_blank">
            nflverse
          </a>{" "}
          under the{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            rel="noreferrer"
            target="_blank"
          >
            CC BY 4.0 license
          </a>
          . Red-zone opportunities are derived from play-by-play at or inside
          the opponent 20-yard line. Carry share is player carries divided by
          team carries in the applicable games. YPRR is intentionally shown as
          unavailable rather than estimated. Highlighted stat cells use a
          red → yellow → green gradient: the strongest grade is based on
          position-aware per-game usage (snap share, carry share, targets) and
          production (PPR points per game; YPC where applicable). Hover a cell
          for its grade.
        </footer>
      </div>
    </main>
  );
}
