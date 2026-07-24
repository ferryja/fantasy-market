import Link from "next/link";
import { connection } from "next/server";

import { PlayerPhoto } from "@/app/components/player-photo";
import { resolveAdpView } from "@/lib/adp-view";
import {
  createSupabaseServerClient,
  getLatestAdpSnapshot,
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
    format?: string | string[];
  }>;
}

export default async function Home({ searchParams }: HomeProps) {
  await connection();

  const season = requireSeason();
  const view = resolveAdpView((await searchParams).format);
  const rows = await getLatestAdpSnapshot(createSupabaseServerClient(), {
    season,
    sourceSlug: view.sourceSlug,
  });
  const updatedAt = rows[0]?.snapshotAt
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(new Date(rows[0].snapshotAt))
    : null;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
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
                Sleeper {view.label} rankings, ordered by average draft position.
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

        <nav
          aria-label="Scoring format"
          className="mb-6 inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm"
        >
          {([
            { scoringFormat: "half_ppr", label: "Half-PPR" },
            { scoringFormat: "ppr", label: "PPR" },
          ] as const).map((option) => {
            const isSelected = view.scoringFormat === option.scoringFormat;
            return (
              <Link
                aria-current={isSelected ? "page" : undefined}
                className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors ${
                  isSelected
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                }`}
                href={`/?format=${option.scoringFormat}`}
                key={option.scoringFormat}
              >
                {option.label}
              </Link>
            );
          })}
        </nav>

        {rows.length === 0 ? (
          <section className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <h2 className="text-lg font-semibold">No ADP snapshot imported yet</h2>
            <p className="mt-2 text-sm text-slate-600">
              Run <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run import:sleeper</code>{" "}
              to load the latest Sleeper data.
            </p>
          </section>
        ) : (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">
                  {season} Sleeper {view.label} average draft position rankings
                </caption>
                <thead className="bg-slate-100 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 text-right" scope="col">Rank</th>
                    <th className="px-4 py-3" scope="col">Player</th>
                    <th className="px-4 py-3" scope="col">Pos</th>
                    <th className="px-4 py-3" scope="col">Team</th>
                    <th className="px-4 py-3 text-right" scope="col">ADP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row, index) => (
                    <tr className="transition-colors hover:bg-slate-50" key={row.sleeperPlayerId}>
                      <td className="px-4 py-3 text-right text-sm tabular-nums text-slate-500">
                        {index + 1}
                      </td>
                      <th className="whitespace-nowrap px-4 py-3 font-semibold" scope="row">
                        <div className="flex items-center gap-3">
                          <PlayerPhoto
                            playerId={row.sleeperPlayerId}
                            playerName={row.fullName}
                          />
                          <span>{row.fullName}</span>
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
                        {row.adp.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <footer className="mt-5 text-xs text-slate-500">
          Source: Sleeper {view.label} projections API · Snapshot data is stored in
          Supabase.
        </footer>
      </div>
    </main>
  );
}
