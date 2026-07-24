import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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
      const rows = players.map((player) => ({
        external_id: player.externalId,
        canonical_player_id: player.canonicalPlayerId ?? null,
        first_name: player.firstName,
        last_name: player.lastName,
        full_name: player.fullName,
        position: player.position,
        team: player.team,
      }));
      const { data, error } = await client.rpc("upsert_players_for_provider", {
        p_provider: provider,
        p_players: rows,
      });

      throwDatabaseError("Failed to upsert players", error);
      return new Map(
        (data ?? []).map((row: { external_id: unknown; player_id: unknown }) => [
          String(row.external_id),
          String(row.player_id),
        ]),
      );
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
