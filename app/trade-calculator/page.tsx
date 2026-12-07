import { unstable_cache } from "next/cache";
import { connection } from "next/server";

import { SiteHeader } from "@/app/components/site-header";
import { TradeCalculator } from "@/app/components/trade-calculator";
import { attachSavedRankings, getSavedRankings } from "@/lib/rankings-repository";
import { fetchSleeperTradeData } from "@/lib/sleeper-trade-data";
import { createSupabaseServerClient } from "@/lib/supabase";

function requireSeason(): number {
  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be configured as an integer");
  }
  return season;
}

export default async function TradeCalculatorPage() {
  await connection();
  const season = requireSeason();
  const getTradeData = unstable_cache(
    () => fetchSleeperTradeData({ season }),
    ["sleeper-trade-data", String(season)],
    { revalidate: 60 * 60 },
  );
  let data;
  try {
    data = await getTradeData();
  } catch (error) {
    console.error(
      "Trade Calculator data load failed:",
      error instanceof Error ? error.message : "Unknown data error",
    );
    return (
      <main className="app-shell trade-calculator-shell">
        <SiteHeader activeTab="trade-calculator" season={season} />
        <section className="page-intro">
          <div className="page-kicker">Trade Market / {season}</div>
          <h1>Fantasy Football Trade Calculator</h1>
          <p className="page-deck">
            Compare transparent, projection-based redraft values without a paid AI call.
          </p>
        </section>
        <section className="trade-data-error" role="alert">
          <span>Data source error</span>
          <h2>Trade data is temporarily unavailable</h2>
          <p>
            The calculator will not substitute mock players or fabricated values. The last
            successful stored dataset remains untouched; try again after Sleeper recovers.
          </p>
        </section>
      </main>
    );
  }

  let players = data.players;
  try {
    players = attachSavedRankings(
      players,
      await getSavedRankings(createSupabaseServerClient()),
    );
  } catch {
    // Custom rankings are optional until the MVP migration is applied.
  }

  return (
    <main className="app-shell trade-calculator-shell">
      <SiteHeader activeTab="trade-calculator" season={season} />
      <section className="page-intro">
        <div className="page-kicker">Trade Market / {season}</div>
        <div className="title-row">
          <div>
            <h1>Fantasy Football Trade Calculator</h1>
            <p className="page-deck">
              Build multi-player redraft trades, adjust league context, and inspect every
              underlying value. Values are estimates—not guarantees or scientifically
              validated prices.
            </p>
          </div>
          <div className="snapshot">
            <div><span>Players loaded</span><strong>{players.length}</strong></div>
            <div><span>Source</span><strong>Sleeper</strong></div>
          </div>
        </div>
      </section>
      {players.length === 0 ? (
        <section className="trade-data-error" role="status">
          <span>Empty dataset</span>
          <h2>No supported players are currently available</h2>
          <p>No mock data was substituted. Run the refresh again when the source has data.</p>
        </section>
      ) : (
        <TradeCalculator
          players={players}
          projectionBasis={data.projectionBasis}
          projectionWeeks={data.projectionWeeks}
          sourceUpdatedAt={data.sourceUpdatedAt}
        />
      )}
    </main>
  );
}
