import { unstable_cache } from "next/cache";
import { headers } from "next/headers";

import { MyRankings } from "@/app/components/my-rankings";
import { SiteHeader } from "@/app/components/site-header";
import { isLocalRankingEditingRequest } from "@/lib/local-ranking-access";
import { DEFAULT_RANKING_TIERS, type EditableRanking } from "@/lib/rankings";
import {
  getSavedRankings,
  getSavedRankingTiers,
} from "@/lib/rankings-repository";
import { fetchSleeperTradeData } from "@/lib/sleeper-trade-data";
import { createSupabaseServerClient } from "@/lib/supabase";

function requireSeason() {
  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) throw new Error("NFL_SEASON must be configured as an integer");
  return season;
}

export default async function RankingsPage() {
  const season = requireSeason();
  const getSource = unstable_cache(
    () => fetchSleeperTradeData({ season }),
    ["sleeper-ranking-editor-data", String(season)],
    { revalidate: 60 * 60 },
  );
  const source = await getSource();
  let saved = [] as Awaited<ReturnType<typeof getSavedRankings>>;
  let tiers = DEFAULT_RANKING_TIERS;
  let setupMessage: string | null = null;
  try {
    const client = createSupabaseServerClient();
    [saved, tiers] = await Promise.all([
      getSavedRankings(client),
      getSavedRankingTiers(client).then((rows) => (rows.length ? rows : DEFAULT_RANKING_TIERS)),
    ]);
  } catch {
    setupMessage = "Custom rankings are not configured yet. Apply the custom-rankings migration before saving.";
  }

  const playerById = new Map(source.players.map((player) => [player.playerId, player]));
  const initialRankings: EditableRanking[] = saved.flatMap((row) => {
    const player = playerById.get(row.sleeperPlayerId);
    return player
      ? [{
          playerId: row.sleeperPlayerId,
          overallRank: row.overallRank,
          position: player.position,
          score: row.customRankingScore,
          manualScoreOverride: row.manualScoreOverride,
          tierId: row.tierKey,
          notes: "",
          generatedFromProjection: row.generatedFromProjection,
        }]
      : [];
  });

  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost";
  const editingEnabled = isLocalRankingEditingRequest(
    new Request(`http://${host}/rankings`, { headers: requestHeaders }),
    process.env.NODE_ENV !== "production" && process.env.RANKINGS_LOCAL_EDITING === "true",
  );

  return (
    <main>
      <SiteHeader activeTab="rankings" season={season} />
      <section className="trade-page-hero">
        <span className="section-eyebrow">Editorial control</span>
        <h1>My Rankings</h1>
        <p>Manage the custom 60% component of the Trade Calculator. Projection value supplies the remaining 40%.</p>
      </section>
      <MyRankings
        editingEnabled={editingEnabled}
        initialRankings={initialRankings}
        initialTiers={tiers}
        players={source.players}
        setupMessage={setupMessage}
      />
    </main>
  );
}
