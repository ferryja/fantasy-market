import Link from "next/link";
import { connection } from "next/server";
import { Fragment } from "react";

import { AdpConsensusControls } from "@/app/components/adp-consensus-controls";
import { AdpNavigation } from "@/app/components/adp-navigation";
import { AdpSortControls } from "@/app/components/adp-sort-controls";
import { AdpTrendChart } from "@/app/components/adp-trend-chart";
import { PlayerGameLog } from "@/app/components/player-game-log";
import { PlayerPhoto } from "@/app/components/player-photo";
import { SiteHeader } from "@/app/components/site-header";
import {
  buildAdpComparison,
  getGapColor,
  getGapMagnitude,
  resolveGapSort,
  sortAdpComparison,
} from "@/lib/adp-comparison";
import {
  buildConsensusAdp,
  resolveAverageSort,
  sortConsensusAdp,
} from "@/lib/adp-consensus";
import {
  resolveAdpView,
  resolveComparisonView,
  resolveConsensusViews,
} from "@/lib/adp-view";
import { getSeasonStatColor, getSeasonStatLabel } from "../lib/season-stat-color";
import { filterPlayersByName } from "@/lib/player-search";
import {
  createSupabaseServerClient,
  getLatestAdpSnapshot,
  getPlayerAdpHistory,
  getPlayerGameLog,
  getPlayerSeasonStats,
} from "@/lib/supabase";

const positionStyles: Record<string, string> = {
  QB: "position-badge position-qb",
  RB: "position-badge position-rb",
  WR: "position-badge position-wr",
  TE: "position-badge position-te",
};

function requireSeason() {
  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be configured as an integer");
  }
  return season;
}

interface HomeProps {
  searchParams: Promise<{
    provider?: string | string[];
    format?: string | string[];
    compare?: string | string[];
    player?: string | string[];
    gameLog?: string | string[];
    gapSort?: string | string[];
    average?: string | string[];
    averageSort?: string | string[];
    q?: string | string[];
  }>;
}

export default async function Home({ searchParams }: HomeProps) {
  await connection();

  const season = requireSeason();
  const params = await searchParams;
  const view = resolveAdpView(params.provider, params.format);
  const comparisonView = resolveComparisonView(params.compare, view);
  const importCommand =
    view.provider === "espn"
      ? "npm run import:espn-fsp"
      : view.provider === "underdog"
        ? "npm run import:underdog"
        : "npm run import:sleeper";
  const selectedAverageViews = resolveConsensusViews(params.average);
  const averageViews =
    selectedAverageViews.length >= 2 ? selectedAverageViews : [];
  const sourceSlugs = [
    ...new Set([
      view.sourceSlug,
      ...(comparisonView ? [comparisonView.sourceSlug] : []),
      ...averageViews.map((item) => item.sourceSlug),
    ]),
  ];
  const client = createSupabaseServerClient();
  const [snapshots, seasonStats] = await Promise.all([
    Promise.all(
      sourceSlugs.map((sourceSlug) =>
        getLatestAdpSnapshot(client, { season, sourceSlug }),
      ),
    ),
    getPlayerSeasonStats(client, { season: 2025 }),
  ]);
  const seasonStatsByPlayerId = new Map(
    seasonStats.map((row) => [row.playerId, row]),
  );
  const rowsBySource = new Map(
    sourceSlugs.map((sourceSlug, index) => [sourceSlug, snapshots[index]]),
  );
  const baseRows = rowsBySource.get(view.sourceSlug) ?? [];
  const comparisonRows = comparisonView
    ? (rowsBySource.get(comparisonView.sourceSlug) ?? [])
    : [];
  const comparison = buildAdpComparison(baseRows, comparisonRows);
  const consensus = buildConsensusAdp(
    comparison,
    averageViews.map((item) => rowsBySource.get(item.sourceSlug) ?? []),
  );
  const maximumGap = getGapMagnitude(comparison);
  const averageSort =
    averageViews.length >= 2 && resolveAverageSort(params.averageSort);
  const gapSort = averageSort ? null : resolveGapSort(params.gapSort);
  const searchQuery = Array.isArray(params.q) ? params.q[0] ?? "" : params.q ?? "";
  const rankedRows = averageSort
    ? sortConsensusAdp(consensus)
    : sortAdpComparison(consensus, gapSort);
  const rows = filterPlayersByName(rankedRows, searchQuery);
  const requestedPlayerId = Array.isArray(params.player)
    ? params.player[0]
    : params.player;
  const selectedPlayer = baseRows.find(
    (row) => row.playerId === requestedPlayerId,
  );
  const trendPoints = selectedPlayer
    ? await getPlayerAdpHistory(client, {
        playerId: selectedPlayer.playerId,
        season,
        sourceSlug: view.sourceSlug,
      })
    : [];
  const requestedGameLogPlayerId = Array.isArray(params.gameLog)
    ? params.gameLog[0]
    : params.gameLog;
  const selectedGameLogPlayer = baseRows.find(
    (row) => row.playerId === requestedGameLogPlayerId,
  );
  const gameLog = selectedGameLogPlayer
    ? await getPlayerGameLog(client, {
        playerId: selectedGameLogPlayer.playerId,
        season: 2025,
      })
    : [];
  const comparisonQuery = comparisonView
    ? `&compare=${comparisonView.sourceSlug}`
    : "";
  const averageQuery = selectedAverageViews
    .map((item) => `&average=${item.sourceSlug}`)
    .join("");
  const sortQuery = averageSort
    ? "&averageSort=adp"
    : gapSort
      ? `&gapSort=${gapSort}`
      : "";
  const searchQuerySuffix = searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : "";
  const basePageHref = `/?provider=${view.provider}&format=${view.scoringFormat}${comparisonQuery}${averageQuery}${sortQuery}${searchQuerySuffix}`;
  const updatedAt = baseRows[0]?.snapshotAt
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(new Date(baseRows[0].snapshotAt))
    : null;

  return (
    <main className="app-shell">
      <SiteHeader season={season} />

      <section className="page-intro" id="adp-board">
        <div className="page-kicker">ADP Market / {season} Draft Market</div>
        <div className="title-row">
          <div>
            <h1>ADP Intelligence Board</h1>
            <p className="page-deck">
              Platform A is {view.providerLabel} {view.label}
              {comparisonView ? (
                <>
                  ; comparing against Platform B, {comparisonView.providerLabel}{" "}
                  {comparisonView.label}. Positive gaps are values available later on B.
                </>
              ) : (
                ". Pick a comparison market to reveal values and fades."
              )}
            </p>
          </div>
          <div className="snapshot" aria-label="Current market snapshot">
            <div>
              <span>Players tracked</span>
              <strong>{rows.length}</strong>
            </div>
            <div>
              <span>Updated UTC</span>
              <strong>{updatedAt ?? "No snapshot"}</strong>
            </div>
          </div>
        </div>
      </section>

      <div className="market-layout">
        <aside aria-label="Market controls" className="market-sidebar">
          <AdpNavigation
            averageSort={averageSort}
            comparisonSourceSlug={comparisonView?.sourceSlug}
            gapSort={gapSort}
            selectedViews={selectedAverageViews}
            view={view}
          />
          <AdpConsensusControls
            averageSort={averageSort}
            comparisonView={comparisonView}
            gapSort={gapSort}
            selectedViews={selectedAverageViews}
            view={view}
          />
        </aside>

        <section className="data-stage">

        {baseRows.length === 0 ? (
          <section className="empty-state">
            <h2>No ADP snapshot imported yet</h2>
            <p>
              Run <code>{importCommand}</code>{" "}
              to load the latest {view.providerLabel} data.
            </p>
          </section>
        ) : (
          <section className="intelligence-board">
            <header className="board-head">
              <div>
                <h2>
                  {comparisonView
                    ? `${view.providerLabel} vs. ${comparisonView.providerLabel}`
                    : `${view.providerLabel} ${view.label}`}
                </h2>
                <div className="board-notes">
                  {comparisonView ? (
                    <p>
                      <strong>Gap = B − A.</strong> Positive is value; negative is fade.
                      Color intensity scales to the largest absolute gap.
                    </p>
                  ) : (
                    <p>Choose a comparison market from the scouting rail to reveal gaps.</p>
                  )}
                  {averageViews.length >= 2 ? (
                    <p>
                      <strong>Selected-source average.</strong> Missing ADPs are skipped;
                      coverage shows contributing feeds.
                    </p>
                  ) : selectedAverageViews.length === 1 ? (
                    <p className="board-warning">
                      Select at least one more source to calculate an average.
                    </p>
                  ) : null}
                </div>
              </div>
              <form action="/" className="player-search" role="search">
                <input name="provider" type="hidden" value={view.provider} />
                <input name="format" type="hidden" value={view.scoringFormat} />
                {comparisonView ? <input name="compare" type="hidden" value={comparisonView.sourceSlug} /> : null}
                {selectedAverageViews.map((item) => <input key={item.sourceSlug} name="average" type="hidden" value={item.sourceSlug} />)}
                {gapSort ? <input name="gapSort" type="hidden" value={gapSort} /> : null}
                {averageSort ? <input name="averageSort" type="hidden" value="adp" /> : null}
                {requestedPlayerId ? <input name="player" type="hidden" value={requestedPlayerId} /> : null}
                {requestedGameLogPlayerId ? <input name="gameLog" type="hidden" value={requestedGameLogPlayerId} /> : null}
                <label className="sr-only" htmlFor="adp-player-search">Search player</label>
                <input defaultValue={searchQuery} id="adp-player-search" name="q" placeholder="Search player" type="search" />
                <button type="submit">Search</button>
              </form>
              {comparisonView || averageViews.length >= 2 ? (
                <AdpSortControls
                  averageSort={averageSort}
                  comparisonView={comparisonView}
                  gapSort={gapSort}
                  searchQuery={searchQuery}
                  selectedViews={selectedAverageViews}
                  view={view}
                />
              ) : null}
            </header>
            <div className="table-shell">
              <table className="market-table">
                <caption className="sr-only">
                  {season} {view.providerLabel} {view.label} average draft position rankings
                </caption>
                <thead>
                  <tr>
                    <th className="numeric" scope="col">Rank</th>
                    <th scope="col">Player</th>
                    <th scope="col">Pos</th>
                    <th scope="col">Team</th>
                    <th className="numeric" scope="col">2025 PPG</th>
                    <th className="numeric" scope="col">
                      {view.providerLabel} {view.label} ADP
                    </th>
                    {comparisonView ? (
                      <>
                        <th className="numeric" scope="col">
                          {comparisonView.providerLabel} {comparisonView.label} ADP
                        </th>
                        <th className="numeric" scope="col">Value / Fade (B − A)</th>
                      </>
                    ) : null}
                    {averageViews.length >= 2 ? (
                      <th className="numeric" scope="col">
                        Selected average ADP
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => {
                    const isSelected = selectedPlayer?.playerId === row.playerId;
                    const seasonStat = seasonStatsByPlayerId.get(row.playerId);
                    const ppgLabel = seasonStat
                      ? getSeasonStatLabel(seasonStat, "fantasyPointsPprPerGame")
                      : "not graded";
                    const isGameLogSelected =
                      selectedGameLogPlayer?.playerId === row.playerId;
                    const selectedGameLogQuery = selectedGameLogPlayer
                      ? `&gameLog=${encodeURIComponent(selectedGameLogPlayer.playerId)}`
                      : "";
                    const selectedTrendQuery = selectedPlayer
                      ? `&player=${encodeURIComponent(selectedPlayer.playerId)}`
                      : "";
                    const playerHref = isSelected
                      ? `${basePageHref}${selectedGameLogQuery}`
                      : `${basePageHref}${selectedGameLogQuery}&player=${encodeURIComponent(row.playerId)}`;
                    const gameLogHref = isGameLogSelected
                      ? `${basePageHref}${selectedTrendQuery}`
                      : `${basePageHref}${selectedTrendQuery}&gameLog=${encodeURIComponent(row.playerId)}`;
                    return (
                      <Fragment key={row.playerId}>
                        <tr className="player-row">
                          <td className="rank-cell numeric">
                            {row.baseAdp === null ? "—" : index + 1}
                          </td>
                          <th className="player-column" scope="row">
                            <div className="player-cell">
                              <PlayerPhoto
                                playerId={row.sleeperPlayerId}
                                playerName={row.fullName}
                              />
                              <div className="player-actions">
                                {row.baseAdp === null ? (
                                  <span className="player-name">{row.fullName}</span>
                                ) : (
                                  <Link
                                    aria-expanded={isSelected}
                                    className="player-link"
                                    href={playerHref}
                                    scroll={false}
                                    title="Lower ADP is better; open this player's trend"
                                  >
                                    <span className="player-name">{row.fullName}</span>
                                    <span className="trend-link">
                                      {isSelected ? "Hide trend" : "View trend"}
                                    </span>
                                  </Link>
                                )}
                                <Link
                                  aria-expanded={isGameLogSelected}
                                  className="trend-link game-log-link"
                                  href={gameLogHref}
                                  scroll={false}
                                  title="Open this player's 2025 production game log"
                                >
                                  {isGameLogSelected ? "Hide Game Log" : "View Game Log"}
                                </Link>
                              </div>
                            </div>
                          </th>
                          <td>
                            <span
                              className={positionStyles[row.position] ?? "position-badge"}
                            >
                              {row.position}
                            </span>
                          </td>
                          <td className="team-cell">{row.team ?? "FA"}</td>
                          <td className="numeric">
                            <span
                              className={ppgLabel === "not graded" ? "stat-value" : "stat-grade"}
                              style={seasonStat ? getSeasonStatColor(seasonStat, "fantasyPointsPprPerGame") : undefined}
                              title={ppgLabel === "not graded" ? "2025 PPR points per game unavailable" : `${ppgLabel}; position-aware 2025 PPR points per game`}
                            >
                              {seasonStat?.fantasyPointsPprPerGame.toFixed(1) ?? "—"}
                            </span>
                          </td>
                          <td className="metric-cell numeric">
                            {row.baseAdp?.toFixed(1) ?? "—"}
                          </td>
                          {comparisonView ? (
                            <>
                              <td className="metric-cell numeric">
                                {row.comparisonAdp?.toFixed(1) ?? "—"}
                              </td>
                              <td className="numeric">
                                {row.gap === null ? (
                                  <span className="unavailable">—</span>
                                ) : (
                                  <span
                                    className="gap-badge"
                                    style={getGapColor(row.gap, maximumGap)}
                                    title={`${row.gap > 0 ? "Value" : row.gap < 0 ? "Fade" : "Neutral"}: Platform B minus Platform A`}
                                  >
                                    {row.gap > 0 ? "+" : ""}{row.gap.toFixed(1)}
                                  </span>
                                )}
                              </td>
                            </>
                          ) : null}
                          {averageViews.length >= 2 ? (
                            <td
                              className="average-cell numeric"
                              title={`${row.averageSourceCount} of ${averageViews.length} selected sources have an ADP`}
                            >
                              <span className="metric-value">
                                {row.averageAdp?.toFixed(1) ?? "—"}
                              </span>
                              <span className="coverage">
                                {row.averageSourceCount}/{averageViews.length} sources
                              </span>
                            </td>
                          ) : null}
                        </tr>
                        {isSelected ? (
                          <tr className="trend-row">
                            <td
                              className="trend-cell"
                              colSpan={
                                6 +
                                (comparisonView ? 2 : 0) +
                                (averageViews.length >= 2 ? 1 : 0)
                              }
                            >
                              <AdpTrendChart
                                platformLabel={`${view.providerLabel} ${view.label}`}
                                playerName={row.fullName}
                                points={trendPoints}
                              />
                            </td>
                          </tr>
                        ) : null}
                        {isGameLogSelected ? (
                          <tr className="trend-row game-log-row">
                            <td
                              className="trend-cell"
                              colSpan={
                                6 +
                                (comparisonView ? 2 : 0) +
                                (averageViews.length >= 2 ? 1 : 0)
                              }
                            >
                              <PlayerGameLog
                                games={gameLog}
                                playerName={row.fullName}
                              />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <footer className="source-footer">
          Source: {view.attribution}
          {comparisonView ? ` · Compared with ${comparisonView.attribution}` : ""} · Snapshot
          data is stored in Supabase.
        </footer>
        </section>
      </div>
    </main>
  );
}
