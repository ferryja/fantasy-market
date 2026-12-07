import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase";

const VALID_SCORING_FORMATS = new Set(["standard", "half_ppr", "ppr"]);
const VALID_QUARTERBACK_FORMATS = new Set(["one_qb", "superflex"]);
const VALID_LEAGUE_SIZES = new Set([8, 10, 12, 14, 16]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const scoringFormat = url.searchParams.get("scoringFormat") ?? "ppr";
  const quarterbackFormat = url.searchParams.get("quarterbackFormat") ?? "one_qb";
  const leagueSize = Number(url.searchParams.get("leagueSize") ?? 12);
  const season = Number(process.env.NFL_SEASON);

  if (
    !Number.isInteger(season) ||
    !VALID_SCORING_FORMATS.has(scoringFormat) ||
    !VALID_QUARTERBACK_FORMATS.has(quarterbackFormat) ||
    !VALID_LEAGUE_SIZES.has(leagueSize)
  ) {
    return NextResponse.json({ changes: {}, error: "Unsupported league settings" }, { status: 400 });
  }

  try {
    const client = createSupabaseServerClient();
    const { data, error } = await client.rpc("get_trade_value_changes", {
      p_season: season,
      p_scoring_format: scoringFormat,
      p_quarterback_format: quarterbackFormat,
      p_league_size: leagueSize,
    });
    if (error) throw new Error(error.message);

    const changes = Object.fromEntries(
      ((data ?? []) as Array<Record<string, unknown>>).map((row) => [
        String(row.sleeper_player_id),
        {
          change7d: row.change_7d === null ? null : Number(row.change_7d),
          change30d: row.change_30d === null ? null : Number(row.change_30d),
        },
      ]),
    );
    return NextResponse.json(
      { changes },
      { headers: { "Cache-Control": "private, max-age=300" } },
    );
  } catch (error) {
    console.error(
      "Trade value history unavailable:",
      error instanceof Error ? error.message : "Unknown database error",
    );
    return NextResponse.json(
      { changes: {}, error: "Trade value history is not available" },
      { status: 503 },
    );
  }
}
