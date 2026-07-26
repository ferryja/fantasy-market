import Link from "next/link";
import { connection } from "next/server";
import { Fragment } from "react";

import { AdpConsensusControls } from "@/app/components/adp-consensus-controls";
import { AdpNavigation } from "@/app/components/adp-navigation";
import { AdpSortControls } from "@/app/components/adp-sort-controls";
import { AdpTrendChart } from "@/app/components/adp-trend-chart";
import { PlayerPhoto } from "@/app/components/player-photo";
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
import {
  createSupabaseServerClient,
  getLatestAdpSnapshot,
  getPlayerAdpHistory,
} from "@/lib/supabase";

const positionStyles: Record<string, string> = {
  QB: "bg-rose-50 text-rose-700 ring-rose-600/20",
  RB: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  WR: "bg-sky-50 text-sky-700 ring-sky-600/20",
  TE: "bg-amber-50 text-amber-700 ring-amber-600/20",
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
    gapSort?: string | string[];
    average?: string | string[];
    averageSort?: string | string[];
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
  const snapshots = await Promise.all(
    sourceSlugs.map((sourceSlug) =>
      getLatestAdpSnapshot(client, { season, sourceSlug }),
    ),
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
  const rows = averageSort
    ? sortConsensusAdp(consensus)
    : sortAdpComparison(consensus, gapSort);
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
  const basePageHref = `/?provider=${view.provider}&format=${view.scoringFormat}${comparisonQuery}${averageQuery}${sortQuery}`;
  const updatedAt = baseRows[0]?.snapshotAt
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(new Date(baseRows[0].snapshotAt))
    : null;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-8 border-b border-slate-200 pb-7">
          <p className="mb-2 text-sm font-semibold tracking-widest text-indigo-600 uppercase">
            Fantasy Market
          </p>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {season} Fantasy Football ADP
              </h1>
              <p className="mt-2 text-slate-600">
                Platform A is {view.providerLabel} {view.label}
                {comparisonView ? (
                  <>
                    ; comparing against Platform B, {comparisonView.providerLabel}{" "}
                    {comparisonView.label}. Positive gaps are values available later on B.
                  </>
                ) : (
                  ". Pick a comparison platform to reveal values and fades."
                )}
              </p>
            </div>
            <div className="flex gap-3 text-sm">
              <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 shadow-sm">
                <span className="block text-xs text-slate-500 uppercase">Players</span>
                <strong className="text-lg tabular-nums">{rows.length}</strong>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 shadow-sm">
                <span className="block text-xs text-slate-500 uppercase">Updated UTC</span>
                <strong className="text-sm">{updatedAt ?? "No snapshot"}</strong>
              </div>
            </div>
          </div>
        </header>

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

        {baseRows.length === 0 ? (
          <section className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <h2 className="text-lg font-semibold">No ADP snapshot imported yet</h2>
            <p className="mt-2 text-sm text-slate-600">
              Run <code className="rounded bg-slate-100 px-1.5 py-0.5">{importCommand}</code>{" "}
              to load the latest {view.providerLabel} data.
            </p>
          </section>
        ) : (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {comparisonView || selectedAverageViews.length > 0 ? (
              <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  {comparisonView ? (
                    <p>
                      <strong className="text-slate-900">Gap = B − A.</strong> Positive is
                      value (green); negative is fade (red). Color intensity scales smoothly
                      to the largest absolute gap in this comparison.
                    </p>
                  ) : null}
                  {averageViews.length >= 2 ? (
                    <p>
                      <strong className="text-slate-900">Selected-source average.</strong>{" "}
                      Missing source ADPs are skipped so players stay visible; coverage shows
                      how many selected sources contributed.
                    </p>
                  ) : selectedAverageViews.length === 1 ? (
                    <p className="font-medium text-amber-700">
                      Select at least one more source to calculate an average.
                    </p>
                  ) : null}
                </div>
                {comparisonView || averageViews.length >= 2 ? (
                  <AdpSortControls
                    averageSort={averageSort}
                    comparisonView={comparisonView}
                    gapSort={gapSort}
                    selectedViews={selectedAverageViews}
                    view={view}
                  />
                ) : null}
              </div>
            ) : null}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">
                  {season} {view.providerLabel} {view.label} average draft position rankings
                </caption>
                <thead className="bg-slate-100 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 text-right" scope="col">Rank</th>
                    <th className="px-4 py-3" scope="col">Player</th>
                    <th className="px-4 py-3" scope="col">Pos</th>
                    <th className="px-4 py-3" scope="col">Team</th>
                    <th className="px-4 py-3 text-right" scope="col">
                      {view.providerLabel} {view.label} ADP
                    </th>
                    {comparisonView ? (
                      <>
                        <th className="px-4 py-3 text-right" scope="col">
                          {comparisonView.providerLabel} {comparisonView.label} ADP
                        </th>
                        <th className="px-4 py-3 text-right" scope="col">Value / Fade (B − A)</th>
                      </>
                    ) : null}
                    {averageViews.length >= 2 ? (
                      <th className="px-4 py-3 text-right" scope="col">
                        Selected average ADP
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row, index) => {
                    const isSelected = selectedPlayer?.playerId === row.playerId;
                    const playerHref = isSelected
                      ? basePageHref
                      : `${basePageHref}&player=${encodeURIComponent(row.playerId)}`;
                    return (
                      <Fragment key={row.playerId}>
                        <tr className="transition-colors hover:bg-slate-50">
                          <td className="px-4 py-3 text-right text-sm tabular-nums text-slate-500">
                            {row.baseAdp === null ? "—" : index + 1}
                          </td>
                          <th className="whitespace-nowrap px-4 py-3 font-semibold" scope="row">
                            <div className="flex items-center gap-3">
                              <PlayerPhoto
                                playerId={row.sleeperPlayerId}
                                playerName={row.fullName}
                              />
                              {row.baseAdp === null ? (
                                <span>{row.fullName}</span>
                              ) : (
                                <Link
                                  aria-expanded={isSelected}
                                  className="group inline-flex items-center gap-2 hover:text-indigo-700"
                                  href={playerHref}
                                  scroll={false}
                                  title="Lower ADP is better; open this player's trend"
                                >
                                  <span className="group-hover:underline">{row.fullName}</span>
                                  <span className="rounded bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-700 uppercase">
                                    {isSelected ? "Hide trend" : "View trend"}
                                  </span>
                                </Link>
                              )}
                            </div>
                          </th>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ring-1 ring-inset ${positionStyles[row.position] ?? "bg-slate-50 text-slate-700 ring-slate-600/20"}`}
                            >
                              {row.position}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-600">{row.team ?? "FA"}</td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {row.baseAdp?.toFixed(1) ?? "—"}
                          </td>
                          {comparisonView ? (
                            <>
                              <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                                {row.comparisonAdp?.toFixed(1) ?? "—"}
                              </td>
                              <td className="px-4 py-3 text-right">
                                {row.gap === null ? (
                                  <span className="text-slate-400">—</span>
                                ) : (
                                  <span
                                    className="inline-flex min-w-20 justify-center rounded-md px-2.5 py-1 font-mono text-sm font-bold tabular-nums"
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
                              className="px-4 py-3 text-right"
                              title={`${row.averageSourceCount} of ${averageViews.length} selected sources have an ADP`}
                            >
                              <span className="block font-mono font-semibold tabular-nums">
                                {row.averageAdp?.toFixed(1) ?? "—"}
                              </span>
                              <span className="text-xs text-slate-500">
                                {row.averageSourceCount}/{averageViews.length} sources
                              </span>
                            </td>
                          ) : null}
                        </tr>
                        {isSelected ? (
                          <tr className="bg-indigo-50/50">
                            <td
                              className="p-4"
                              colSpan={
                                5 +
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
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <footer className="mt-5 text-xs text-slate-500">
          Source: {view.attribution}
          {comparisonView ? ` · Compared with ${comparisonView.attribution}` : ""} · Snapshot
          data is stored in Supabase.
        </footer>
      </div>
    </main>
  );
}
