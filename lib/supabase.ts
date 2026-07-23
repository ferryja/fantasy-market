import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type {
  AdpSnapshotInsert,
  AdpSnapshotRepository,
} from "./adp-import";
import type { SleeperAdpEntry } from "./sleeper-adp";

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

export function createSupabaseAdpRepository(
  client: SupabaseClient,
): AdpSnapshotRepository {
  return {
    async upsertPlayers(players: SleeperAdpEntry[]) {
      const rows = players.map((player) => ({
        sleeper_id: player.sleeperPlayerId,
        first_name: player.firstName,
        last_name: player.lastName,
        full_name: player.fullName,
        position: player.position,
        team: player.team,
      }));
      const { data, error } = await client
        .from("players")
        .upsert(rows, { onConflict: "sleeper_id" })
        .select("id,sleeper_id");

      throwDatabaseError("Failed to upsert players", error);
      return new Map(
        (data ?? []).map((row) => [String(row.sleeper_id), String(row.id)]),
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
