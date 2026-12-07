import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type {
  NflverseStatsRepository,
  StatsImportStart,
} from "./nflverse-stats-import";
import type {
  TradeValueSnapshotRepository,
  TradeValueSnapshotRow,
} from "./trade-value-import";
import type { TradePlayerInput } from "./trade-value";
import type {
  FantasyPosition,
  PlayerGameStat,
  PlayerSeasonStat,
} from "./player-stats";
import type {
  AdpSnapshotInsert,
  GoogleSheetsEspnAdpRepository,
  ProviderPlayer,
} from "./adp-import";

interface ServerEnvironment {
  [key: string]: string | undefined;
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
}

function requireEnvironmentValue(
  environment: ServerEnvironment,
  key: keyof ServerEnvironment,
): string {
  const value = environment[key]?.trim();
  if (!value) {
    throw new Error(`Missing required server environment variable: ${key}`);
  }
  return value;
}

export function createSupabaseServerClient(
  environment: ServerEnvironment = process.env,
): SupabaseClient {
  const url = requireEnvironmentValue(environment, "SUPABASE_URL");
  const secretKey = requireEnvironmentValue(environment, "SUPABASE_SECRET_KEY");

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

function throwDatabaseError(operation: string, error: { message: string } | null) {
  if (error) {
    throw new Error(`${operation}: ${error.message}`);
  }
}

export interface LatestAdpRow {
  playerId: string;
  sleeperPlayerId: string | null;
  fullName: string;
  position: string;
  team: string | null;
  adp: number;
  snapshotAt: string;
}

interface LatestAdpOptions {
  season: number;
  sourceSlug?: string;
}

interface JoinedSnapshotRow {
  adp: number | string;
  snapshot_at: string;
  players:
    | {
        id: string;
        full_name: string;
        position: string;
        team: string | null;
        player_external_ids:
          | { provider_key: string; external_id: string }
          | Array<{ provider_key: string; external_id: string }>
          | null;
      }
    | Array<{
        id: string;
        full_name: string;
        position: string;
        team: string | null;
        player_external_ids:
          | { provider_key: string; external_id: string }
          | Array<{ provider_key: string; external_id: string }>
          | null;
      }>;
}

export async function getLatestAdpSnapshot(
  client: SupabaseClient,
  { season, sourceSlug = "sleeper-half-ppr" }: LatestAdpOptions,
): Promise<LatestAdpRow[]> {
  const { data: source, error: sourceError } = await client
    .from("adp_sources")
    .select("id")
    .eq("slug", sourceSlug)
    .single();
  throwDatabaseError(`Failed to load ADP source ${sourceSlug}`, sourceError);
  if (!source) {
    throw new Error(`ADP source not found: ${sourceSlug}`);
  }

  const { data: latest, error: latestError } = await client
    .from("adp_snapshots")
    .select("snapshot_at")
    .eq("source_id", source.id)
    .eq("season", season)
    .order("snapshot_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  throwDatabaseError("Failed to load the latest ADP snapshot", latestError);
  if (!latest) {
    return [];
  }

  const { data, error } = await client
    .from("adp_snapshots")
    .select(
      "adp,snapshot_at,players!inner(id,full_name,position,team,player_external_ids(provider_key,external_id))",
    )
    .eq("source_id", source.id)
    .eq("season", season)
    .eq("snapshot_at", latest.snapshot_at)
    .order("adp", { ascending: true });
  throwDatabaseError("Failed to load ADP snapshot rows", error);

  return ((data ?? []) as unknown as JoinedSnapshotRow[]).map((row) => {
    const player = Array.isArray(row.players) ? row.players[0] : row.players;
    if (!player) {
      throw new Error("ADP snapshot row is missing joined player metadata");
    }
    const externalIds = Array.isArray(player.player_external_ids)
      ? player.player_external_ids
      : player.player_external_ids
        ? [player.player_external_ids]
        : [];
    const sleeperIdentity = externalIds.find(
      (identity) => identity.provider_key === "sleeper",
    );
    return {
      playerId: player.id,
      sleeperPlayerId: sleeperIdentity?.external_id ?? null,
      fullName: player.full_name,
      position: player.position,
      team: player.team,
      adp: Number(row.adp),
      snapshotAt: row.snapshot_at,
    };
  });
}

interface AdpSnapshotForWindowOptions extends LatestAdpOptions {
  latestSnapshotAt: string;
  windowMilliseconds: number;
}

export interface AdpWindowSnapshot {
  rows: LatestAdpRow[];
  baselineAt: string | null;
  requestedSince: string;
  isPartialWindow: boolean;
}

export async function getAdpSnapshotForWindow(
  client: SupabaseClient,
  {
    season,
    sourceSlug = "sleeper-half-ppr",
    latestSnapshotAt,
    windowMilliseconds,
  }: AdpSnapshotForWindowOptions,
): Promise<AdpWindowSnapshot> {
  const requestedSince = new Date(
    new Date(latestSnapshotAt).getTime() - windowMilliseconds,
  ).toISOString();
  const { data: source, error: sourceError } = await client
    .from("adp_sources")
    .select("id")
    .eq("slug", sourceSlug)
    .single();
  throwDatabaseError(`Failed to load ADP source ${sourceSlug}`, sourceError);
  if (!source) {
    throw new Error(`ADP source not found: ${sourceSlug}`);
  }

  const { data: fullWindowSnapshot, error: fullWindowError } = await client
    .from("adp_snapshots")
    .select("snapshot_at")
    .eq("source_id", source.id)
    .eq("season", season)
    .lte("snapshot_at", requestedSince)
    .order("snapshot_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  throwDatabaseError("Failed to find an ADP window snapshot", fullWindowError);

  let baseline = fullWindowSnapshot;
  if (!baseline) {
    const { data: oldestSnapshot, error: oldestError } = await client
      .from("adp_snapshots")
      .select("snapshot_at")
      .eq("source_id", source.id)
      .eq("season", season)
      .order("snapshot_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    throwDatabaseError("Failed to find the oldest ADP snapshot", oldestError);
    baseline = oldestSnapshot;
  }

  if (!baseline || baseline.snapshot_at === latestSnapshotAt) {
    return {
      rows: [],
      baselineAt: null,
      requestedSince,
      isPartialWindow: true,
    };
  }

  const { data, error } = await client
    .from("adp_snapshots")
    .select(
      "adp,snapshot_at,players!inner(id,full_name,position,team,player_external_ids(provider_key,external_id))",
    )
    .eq("source_id", source.id)
    .eq("season", season)
    .eq("snapshot_at", baseline.snapshot_at)
    .order("adp", { ascending: true });
  throwDatabaseError("Failed to load the ADP window snapshot rows", error);

  const rows = ((data ?? []) as unknown as JoinedSnapshotRow[]).map((row) => {
    const player = Array.isArray(row.players) ? row.players[0] : row.players;
    if (!player) {
      throw new Error("ADP snapshot row is missing joined player metadata");
    }
    const externalIds = Array.isArray(player.player_external_ids)
      ? player.player_external_ids
      : player.player_external_ids
        ? [player.player_external_ids]
        : [];
    const sleeperIdentity = externalIds.find(
      (identity) => identity.provider_key === "sleeper",
    );
    return {
      playerId: player.id,
      sleeperPlayerId: sleeperIdentity?.external_id ?? null,
      fullName: player.full_name,
      position: player.position,
      team: player.team,
      adp: Number(row.adp),
      snapshotAt: row.snapshot_at,
    };
  });

  return {
    rows,
    baselineAt: baseline.snapshot_at,
    requestedSince,
    isPartialWindow: !fullWindowSnapshot,
  };
}

export interface PlayerAdpHistoryPoint {
  adp: number;
  snapshotAt: string;
}

interface PlayerAdpHistoryOptions extends LatestAdpOptions {
  playerId: string;
}

export async function getPlayerAdpHistory(
  client: SupabaseClient,
  { playerId, season, sourceSlug = "sleeper-half-ppr" }: PlayerAdpHistoryOptions,
): Promise<PlayerAdpHistoryPoint[]> {
  const { data: source, error: sourceError } = await client
    .from("adp_sources")
    .select("id")
    .eq("slug", sourceSlug)
    .single();
  throwDatabaseError(`Failed to load ADP source ${sourceSlug}`, sourceError);
  if (!source) {
    throw new Error(`ADP source not found: ${sourceSlug}`);
  }

  const { data, error } = await client
    .from("adp_snapshots")
    .select("adp,snapshot_at")
    .eq("source_id", source.id)
    .eq("season", season)
    .eq("player_id", playerId)
    .order("snapshot_at", { ascending: true });
  throwDatabaseError("Failed to load player ADP history", error);

  return (data ?? []).map((row: { adp: number | string; snapshot_at: string }) => ({
    adp: Number(row.adp),
    snapshotAt: row.snapshot_at,
  }));
}

interface StatsQueryOptions {
  season: number;
}

interface PlayerGameLogOptions extends StatsQueryOptions {
  playerId: string;
}

interface TeamByeWeekOptions extends StatsQueryOptions {
  team: string;
}

type StatsDatabaseRow = Record<string, unknown> & {
  players: unknown;
};

function joinedStatsPlayer(value: unknown): Record<string, unknown> {
  const player = Array.isArray(value) ? value[0] : value;
  if (!player || typeof player !== "object") {
    throw new Error("Player stats row is missing joined player metadata");
  }
  return player as Record<string, unknown>;
}

function joinedExternalId(
  player: Record<string, unknown>,
  provider: string,
): string | null {
  const value = player.player_external_ids;
  const identities = Array.isArray(value) ? value : value ? [value] : [];
  const identity = identities.find(
    (candidate) =>
      typeof candidate === "object" &&
      candidate !== null &&
      (candidate as Record<string, unknown>).provider_key === provider,
  ) as Record<string, unknown> | undefined;
  return identity ? String(identity.external_id) : null;
}

function databaseNumber(value: unknown): number {
  return Number(value ?? 0);
}

function databaseNullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function mapSeasonStatsRow(row: StatsDatabaseRow): PlayerSeasonStat {
  const player = joinedStatsPlayer(row.players);
  return {
    playerId: String(row.player_id),
    sleeperPlayerId: joinedExternalId(player, "sleeper"),
    fullName: String(player.full_name),
    position: String(player.position) as FantasyPosition,
    season: databaseNumber(row.season),
    recentTeam: row.recent_team === null ? null : String(row.recent_team),
    games: databaseNumber(row.games),
    offenseSnaps: databaseNullableNumber(row.offense_snaps),
    offenseSnapPct: databaseNullableNumber(row.offense_snap_pct),
    carries: databaseNumber(row.carries),
    carryShare: databaseNullableNumber(row.carry_share),
    rushingYards: databaseNumber(row.rushing_yards),
    yardsPerCarry: databaseNullableNumber(row.yards_per_carry),
    rushingTds: databaseNumber(row.rushing_tds),
    receptions: databaseNumber(row.receptions),
    targets: databaseNumber(row.targets),
    receivingYards: databaseNumber(row.receiving_yards),
    receivingTds: databaseNumber(row.receiving_tds),
    redZoneCarries: databaseNumber(row.red_zone_carries),
    redZoneTargets: databaseNumber(row.red_zone_targets),
    completions: databaseNumber(row.completions),
    attempts: databaseNumber(row.attempts),
    passingYards: databaseNumber(row.passing_yards),
    passingTds: databaseNumber(row.passing_tds),
    totalTds: databaseNumber(row.total_tds),
    fantasyPointsPpr: databaseNumber(row.fantasy_points_ppr),
    fantasyPointsPprPerGame: databaseNumber(row.fantasy_points_ppr_per_game),
    positionSeasonRank: databaseNumber(row.position_season_rank),
    routesRun: null,
    yardsPerRouteRun: null,
  };
}

export async function getPlayerSeasonStats(
  client: SupabaseClient,
  { season }: StatsQueryOptions,
): Promise<PlayerSeasonStat[]> {
  const { data, error } = await client
    .from("player_season_stats")
    .select(
      "*,players!inner(id,full_name,position,player_external_ids(provider_key,external_id))",
    )
    .eq("season", season)
    .eq("season_type", "REG");
  throwDatabaseError("Failed to load player season stats", error);
  return ((data ?? []) as unknown as StatsDatabaseRow[]).map(mapSeasonStatsRow);
}

export async function getTeamByeWeek(
  client: SupabaseClient,
  { season, team }: TeamByeWeekOptions,
): Promise<number | null> {
  const { data, error } = await client
    .from("player_game_stats")
    .select("week")
    .eq("season", season)
    .eq("season_type", "REG")
    .eq("team", team);
  throwDatabaseError("Failed to load team schedule weeks", error);

  const playedWeeks = new Set(
    ((data ?? []) as Array<{ week: number | string }>).map((row) => Number(row.week)),
  );
  const missingWeeks = Array.from({ length: 18 }, (_, index) => index + 1).filter(
    (week) => !playedWeeks.has(week),
  );
  return missingWeeks.length === 1 ? missingWeeks[0] : null;
}

export async function getPlayerGameLog(
  client: SupabaseClient,
  { season, playerId }: PlayerGameLogOptions,
): Promise<PlayerGameStat[]> {
  const { data, error } = await client
    .from("player_game_stats")
    .select(
      "*,players!inner(id,full_name,position,player_external_ids(provider_key,external_id))",
    )
    .eq("season", season)
    .eq("season_type", "REG")
    .eq("player_id", playerId)
    .order("week", { ascending: true });
  throwDatabaseError("Failed to load player game log", error);
  return ((data ?? []) as unknown as StatsDatabaseRow[]).map((row) => {
    const player = joinedStatsPlayer(row.players);
    const externalIdsValue = player.player_external_ids;
    const externalIds = Array.isArray(externalIdsValue)
      ? externalIdsValue
      : externalIdsValue
        ? [externalIdsValue]
        : [];
    const nflverseIdentity = externalIds.find(
      (identity) =>
        typeof identity === "object" &&
        identity !== null &&
        (identity as Record<string, unknown>).provider_key === "nflverse-gsis",
    ) as Record<string, unknown> | undefined;
    return {
      playerId: String(row.player_id),
      nflversePlayerId: String(nflverseIdentity?.external_id ?? ""),
      fullName: String(player.full_name),
      position: String(player.position) as FantasyPosition,
      season: databaseNumber(row.season),
      week: databaseNumber(row.week),
      gameId: String(row.game_id),
      team: String(row.team),
      opponent: String(row.opponent),
      completions: databaseNumber(row.completions),
      attempts: databaseNumber(row.attempts),
      passingYards: databaseNumber(row.passing_yards),
      passingTds: databaseNumber(row.passing_tds),
      carries: databaseNumber(row.carries),
      rushingYards: databaseNumber(row.rushing_yards),
      rushingTds: databaseNumber(row.rushing_tds),
      receptions: databaseNumber(row.receptions),
      targets: databaseNumber(row.targets),
      receivingYards: databaseNumber(row.receiving_yards),
      receivingTds: databaseNumber(row.receiving_tds),
      fantasyPointsPpr: databaseNumber(row.fantasy_points_ppr),
      offenseSnaps: databaseNullableNumber(row.offense_snaps),
      offenseSnapPct: databaseNullableNumber(row.offense_snap_pct),
      teamCarries: databaseNullableNumber(row.team_carries),
      carryShare: databaseNullableNumber(row.carry_share),
      yardsPerCarry: databaseNullableNumber(row.yards_per_carry),
      redZoneCarries: databaseNumber(row.red_zone_carries),
      redZoneTargets: databaseNumber(row.red_zone_targets),
      positionWeekRank: databaseNumber(row.position_week_rank),
      routesRun: null,
      yardsPerRouteRun: null,
    };
  });
}

interface CanonicalPlayerRow {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  position: string;
  team: string | null;
  player_external_ids:
    | Array<{ provider_key: string; external_id: string }>
    | null;
}

const DATABASE_PLAYER_POSITIONS = new Set(["QB", "RB", "WR", "TE", "K", "DST"]);

function databasePlayerPosition(position: string): string | null {
  const normalized = position.trim().toUpperCase();
  const equivalent = normalized === "DEF" || normalized === "D/ST" ? "DST" : normalized;
  return DATABASE_PLAYER_POSITIONS.has(equivalent) ? equivalent : null;
}

export function createSupabaseAdpRepository(
  client: SupabaseClient,
): GoogleSheetsEspnAdpRepository {
  return {
    async getCanonicalPlayers() {
      const { data, error } = await client
        .from("players")
        .select(
          "id,first_name,last_name,full_name,position,team,player_external_ids(provider_key,external_id)",
        );
      throwDatabaseError("Failed to load canonical players", error);

      return ((data ?? []) as unknown as CanonicalPlayerRow[]).map((player) => ({
        id: player.id,
        firstName: player.first_name,
        lastName: player.last_name,
        fullName: player.full_name,
        position: player.position,
        team: player.team,
        externalIds: (player.player_external_ids ?? []).map((identity) => ({
          provider: identity.provider_key,
          externalId: identity.external_id,
        })),
      }));
    },

    async upsertPlayers(provider: string, players: ProviderPlayer[]) {
      const skippedPlayers: Array<{ externalId: string; fullName: string; position: string }> = [];
      const rows = players.flatMap((player) => {
        const position = databasePlayerPosition(player.position);
        if (!position) {
          skippedPlayers.push({
            externalId: player.externalId,
            fullName: player.fullName,
            position: player.position,
          });
          return [];
        }
        return [{
          external_id: player.externalId,
          canonical_player_id: player.canonicalPlayerId ?? null,
          first_name: player.firstName,
          last_name: player.lastName,
          full_name: player.fullName,
          position,
          team: player.team,
        }];
      });
      if (skippedPlayers.length) {
        console.warn(
          `Skipped ${skippedPlayers.length} player${skippedPlayers.length === 1 ? "" : "s"} with unsupported positions before upsert`,
          skippedPlayers,
        );
      }
      const playerIds = new Map<string, string>();
      const chunkSize = 500;
      for (let index = 0; index < rows.length; index += chunkSize) {
        const chunk = rows.slice(index, index + chunkSize);
        const { data, error } = await client.rpc("upsert_players_for_provider", {
          p_provider: provider,
          p_players: chunk,
        });
        throwDatabaseError("Failed to upsert players", error);
        for (const row of data ?? []) {
          playerIds.set(String(row.external_id), String(row.player_id));
        }
      }
      return playerIds;
    },

    async getSourceId(slug: string) {
      const { data, error } = await client
        .from("adp_sources")
        .select("id")
        .eq("slug", slug)
        .single();

      throwDatabaseError(`Failed to load ADP source ${slug}`, error);
      if (!data) {
        throw new Error(`ADP source not found: ${slug}`);
      }
      return Number(data.id);
    },

    async insertSnapshots(snapshots: AdpSnapshotInsert[]) {
      const rows = snapshots.map((snapshot) => ({
        player_id: snapshot.playerId,
        source_id: snapshot.sourceId,
        season: snapshot.season,
        adp: snapshot.adp,
        snapshot_at: snapshot.snapshotAt,
        source_updated_at: snapshot.sourceUpdatedAt,
      }));
      const { error } = await client.from("adp_snapshots").insert(rows);
      throwDatabaseError("Failed to insert ADP snapshots", error);
    },
  };
}

export function createSupabaseTradeValueRepository(
  client: SupabaseClient,
): TradeValueSnapshotRepository {
  const playerRepository = createSupabaseAdpRepository(client);
  return {
    async syncPlayers(players: TradePlayerInput[]) {
      const playerIds = await playerRepository.upsertPlayers(
        "sleeper",
        players.map((player) => ({
          externalId: player.playerId,
          firstName: player.firstName ?? player.fullName,
          lastName: player.lastName ?? "-",
          fullName: player.fullName,
          position: player.position,
          team: player.team,
        })),
      );
      const profiles = players.flatMap((player) => {
        const id = playerIds.get(player.playerId);
        return id
          ? [
              {
                id,
                team: player.team,
                age: player.age ?? null,
                injury_status: player.injuryStatus ?? null,
                headshot_url: player.headshotUrl ?? null,
                bye_week: player.byeWeek ?? null,
              },
            ]
          : [];
      });
      const chunkSize = 500;
      for (let index = 0; index < profiles.length; index += chunkSize) {
        const { error } = await client.rpc("update_trade_player_profiles", {
          p_players: profiles.slice(index, index + chunkSize),
        });
        throwDatabaseError("Failed to update trade player profiles", error);
      }
      return playerIds;
    },

    async getModelId(slug: string, version: string) {
      const { data, error } = await client
        .from("valuation_models")
        .select("id")
        .eq("slug", slug)
        .eq("version", version)
        .single();
      throwDatabaseError(`Failed to load valuation model ${slug}@${version}`, error);
      if (!data) throw new Error(`Valuation model not found: ${slug}@${version}`);
      return Number(data.id);
    },

    async startImport(input) {
      const { data, error } = await client
        .from("trade_value_import_runs")
        .insert({
          model_id: input.modelId,
          season: input.season,
          snapshot_at: input.snapshotAt,
          source_updated_at: input.sourceUpdatedAt,
          status: "running",
        })
        .select("id")
        .single();
      throwDatabaseError("Failed to start trade-value import", error);
      if (!data) throw new Error("Trade-value import did not return a run id");
      return Number(data.id);
    },

    async insertValues(rows: TradeValueSnapshotRow[]) {
      const databaseRows = rows.map((row) => ({
        run_id: row.runId,
        player_id: row.playerId,
        model_id: row.modelId,
        season: row.season,
        league_format: row.leagueFormat,
        scoring_format: row.scoringFormat,
        quarterback_format: row.quarterbackFormat,
        league_size: row.leagueSize,
        trade_value: row.tradeValue,
        projected_points: row.projectedPoints,
        overall_rank: row.overallRank,
        position_rank: row.positionRank,
        data_source: row.dataSource,
        snapshot_at: row.snapshotAt,
        source_updated_at: row.sourceUpdatedAt,
      }));
      const chunkSize = 1000;
      for (let index = 0; index < databaseRows.length; index += chunkSize) {
        const { error } = await client
          .from("player_trade_values")
          .insert(databaseRows.slice(index, index + chunkSize));
        throwDatabaseError("Failed to insert player trade values", error);
      }
    },

    async completeImport(runId: number, rowCount: number) {
      const { error } = await client
        .from("trade_value_import_runs")
        .update({
          status: "completed",
          row_count: rowCount,
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
      throwDatabaseError("Failed to complete trade-value import", error);
    },

    async failImport(runId: number, message: string) {
      const { error } = await client
        .from("trade_value_import_runs")
        .update({
          status: "failed",
          error_message: message.slice(0, 2000),
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
      throwDatabaseError("Failed to mark trade-value import failed", error);
    },
  };
}

function gameStatRow(row: PlayerGameStat, sourceUpdatedAt: string | null) {
  return {
    player_id: row.playerId,
    season: row.season,
    week: row.week,
    game_id: row.gameId,
    team: row.team,
    opponent: row.opponent,
    offense_snaps: row.offenseSnaps,
    offense_snap_pct: row.offenseSnapPct,
    team_carries: row.teamCarries,
    carry_share: row.carryShare,
    carries: row.carries,
    rushing_yards: row.rushingYards,
    yards_per_carry: row.yardsPerCarry,
    rushing_tds: row.rushingTds,
    receptions: row.receptions,
    targets: row.targets,
    receiving_yards: row.receivingYards,
    receiving_tds: row.receivingTds,
    red_zone_carries: row.redZoneCarries,
    red_zone_targets: row.redZoneTargets,
    completions: row.completions,
    attempts: row.attempts,
    passing_yards: row.passingYards,
    passing_tds: row.passingTds,
    fantasy_points_ppr: row.fantasyPointsPpr,
    position_week_rank: row.positionWeekRank,
    routes_run: row.routesRun,
    yards_per_route_run: row.yardsPerRouteRun,
    source_updated_at: sourceUpdatedAt,
  };
}

function seasonStatRow(row: PlayerSeasonStat, sourceUpdatedAt: string | null) {
  return {
    player_id: row.playerId,
    season: row.season,
    recent_team: row.recentTeam,
    games: row.games,
    offense_snaps: row.offenseSnaps,
    offense_snap_pct: row.offenseSnapPct,
    carries: row.carries,
    carry_share: row.carryShare,
    rushing_yards: row.rushingYards,
    yards_per_carry: row.yardsPerCarry,
    rushing_tds: row.rushingTds,
    receptions: row.receptions,
    targets: row.targets,
    receiving_yards: row.receivingYards,
    receiving_tds: row.receivingTds,
    red_zone_carries: row.redZoneCarries,
    red_zone_targets: row.redZoneTargets,
    completions: row.completions,
    attempts: row.attempts,
    passing_yards: row.passingYards,
    passing_tds: row.passingTds,
    total_tds: row.totalTds,
    fantasy_points_ppr: row.fantasyPointsPpr,
    fantasy_points_ppr_per_game: row.fantasyPointsPprPerGame,
    position_season_rank: row.positionSeasonRank,
    routes_run: row.routesRun,
    yards_per_route_run: row.yardsPerRouteRun,
    source_updated_at: sourceUpdatedAt,
  };
}

export function createSupabaseStatsRepository(
  client: SupabaseClient,
): NflverseStatsRepository {
  const players = createSupabaseAdpRepository(client);
  return {
    getCanonicalPlayers: players.getCanonicalPlayers,
    upsertPlayers: players.upsertPlayers,

    async startImport(input: StatsImportStart) {
      const { data, error } = await client
        .from("stats_import_runs")
        .insert({
          season: input.season,
          status: "running",
          source_updated_at: input.sourceUpdatedAt,
          source_urls: input.sourceUrls,
        })
        .select("id")
        .single();
      throwDatabaseError("Failed to start nflverse stats import", error);
      if (!data) throw new Error("Stats import did not return a run id");
      return Number(data.id);
    },

    async replaceSeasonStats(
      runId: number,
      gameRows: PlayerGameStat[],
      seasonRows: PlayerSeasonStat[],
      sourceUpdatedAt: string | null,
    ) {
      const { error } = await client.rpc("replace_nflverse_season_stats", {
        p_run_id: runId,
        p_game_stats: gameRows.map((row) => gameStatRow(row, sourceUpdatedAt)),
        p_season_stats: seasonRows.map((row) =>
          seasonStatRow(row, sourceUpdatedAt),
        ),
      });
      throwDatabaseError("Failed to replace nflverse season stats", error);
    },

    async markImportFailed(runId: number, message: string) {
      const { error } = await client
        .from("stats_import_runs")
        .update({
          status: "failed",
          error_message: message.slice(0, 2_000),
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
      throwDatabaseError("Failed to mark nflverse stats import as failed", error);
    },
  };
}
