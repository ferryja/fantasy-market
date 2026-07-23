import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { getLatestAdpSnapshot } from "./supabase";

function queryResult(data: unknown, error: { message: string } | null = null) {
  const result = { data, error };
  const query: Record<string, unknown> = {};
  for (const method of [
    "select",
    "eq",
    "order",
    "limit",
    "single",
    "maybeSingle",
  ]) {
    query[method] = vi.fn(() => query);
  }
  query.then = (
    resolve: (value: typeof result) => unknown,
    reject?: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(resolve, reject);
  return query;
}

describe("getLatestAdpSnapshot", () => {
  it("returns the complete latest batch sorted by ADP", async () => {
    const sourceQuery = queryResult({ id: 3 });
    const latestQuery = queryResult({ snapshot_at: "2026-07-23T22:33:05.768Z" });
    const rowsQuery = queryResult([
      {
        adp: 1.9,
        snapshot_at: "2026-07-23T22:33:05.768Z",
        players: {
          sleeper_id: "9509",
          full_name: "Bijan Robinson",
          position: "RB",
          team: "ATL",
        },
      },
      {
        adp: 24.2,
        snapshot_at: "2026-07-23T22:33:05.768Z",
        players: {
          sleeper_id: "4984",
          full_name: "Josh Allen",
          position: "QB",
          team: "BUF",
        },
      },
    ]);
    const client = {
      from: vi
        .fn()
        .mockReturnValueOnce(sourceQuery)
        .mockReturnValueOnce(latestQuery)
        .mockReturnValueOnce(rowsQuery),
    } as unknown as SupabaseClient;

    const result = await getLatestAdpSnapshot(client, { season: 2026 });

    expect(result).toEqual([
      {
        sleeperPlayerId: "9509",
        fullName: "Bijan Robinson",
        position: "RB",
        team: "ATL",
        adp: 1.9,
        snapshotAt: "2026-07-23T22:33:05.768Z",
      },
      {
        sleeperPlayerId: "4984",
        fullName: "Josh Allen",
        position: "QB",
        team: "BUF",
        adp: 24.2,
        snapshotAt: "2026-07-23T22:33:05.768Z",
      },
    ]);
    expect(client.from).toHaveBeenNthCalledWith(1, "adp_sources");
    expect(client.from).toHaveBeenNthCalledWith(2, "adp_snapshots");
    expect(client.from).toHaveBeenNthCalledWith(3, "adp_snapshots");
  });

  it("returns an empty list when no snapshot has been imported", async () => {
    const client = {
      from: vi
        .fn()
        .mockReturnValueOnce(queryResult({ id: 3 }))
        .mockReturnValueOnce(queryResult(null)),
    } as unknown as SupabaseClient;

    await expect(
      getLatestAdpSnapshot(client, { season: 2026 }),
    ).resolves.toEqual([]);
  });
});
