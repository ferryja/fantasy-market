import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import type { ProviderPlayer } from "./adp-import";
import {
  createSupabaseAdpRepository,
  createSupabaseTradeValueRepository,
  getAdpSnapshotForWindow,
  getLatestAdpSnapshot,
  getPlayerAdpHistory,
} from "./supabase";

function queryResult(data: unknown, error: { message: string } | null = null) {
  const result = { data, error };
  const query: Record<string, unknown> = {};
  for (const method of [
    "select",
    "eq",
    "lte",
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
          id: "player-uuid-1",
          full_name: "Bijan Robinson",
          position: "RB",
          team: "ATL",
          player_external_ids: [
            { provider_key: "sleeper", external_id: "9509" },
          ],
        },
      },
      {
        adp: 24.2,
        snapshot_at: "2026-07-23T22:33:05.768Z",
        players: {
          id: "player-uuid-2",
          full_name: "Josh Allen",
          position: "QB",
          team: "BUF",
          player_external_ids: [
            { provider_key: "sleeper", external_id: "4984" },
          ],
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
        playerId: "player-uuid-1",
        sleeperPlayerId: "9509",
        fullName: "Bijan Robinson",
        position: "RB",
        team: "ATL",
        adp: 1.9,
        snapshotAt: "2026-07-23T22:33:05.768Z",
      },
      {
        playerId: "player-uuid-2",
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

  it("returns a null photo id when a canonical player has no Sleeper mapping", async () => {
    const client = {
      from: vi
        .fn()
        .mockReturnValueOnce(queryResult({ id: 8 }))
        .mockReturnValueOnce(
          queryResult({ snapshot_at: "2026-07-23T22:33:05.768Z" }),
        )
        .mockReturnValueOnce(
          queryResult([
            {
              adp: 3.2,
              snapshot_at: "2026-07-23T22:33:05.768Z",
              players: {
                id: "player-uuid-3",
                full_name: "Future Rookie",
                position: "WR",
                team: null,
                player_external_ids: [
                  { provider_key: "espn", external_id: "espn-123" },
                ],
              },
            },
          ]),
        ),
    } as unknown as SupabaseClient;

    const result = await getLatestAdpSnapshot(client, {
      season: 2026,
      sourceSlug: "espn-ppr",
    });

    expect(result[0].sleeperPlayerId).toBeNull();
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

describe("getAdpSnapshotForWindow", () => {
  it("falls back to the oldest available batch and marks a short history explicitly", async () => {
    const sourceQuery = queryResult({ id: 3 });
    const noFullWindowQuery = queryResult(null);
    const oldestQuery = queryResult({ snapshot_at: "2026-08-02T12:00:00.000Z" });
    const rowsQuery = queryResult([
      {
        adp: "29.40",
        snapshot_at: "2026-08-02T12:00:00.000Z",
        players: {
          id: "player-uuid-1",
          full_name: "Bijan Robinson",
          position: "RB",
          team: "ATL",
          player_external_ids: [
            { provider_key: "sleeper", external_id: "9509" },
          ],
        },
      },
    ]);
    const client = {
      from: vi
        .fn()
        .mockReturnValueOnce(sourceQuery)
        .mockReturnValueOnce(noFullWindowQuery)
        .mockReturnValueOnce(oldestQuery)
        .mockReturnValueOnce(rowsQuery),
    } as unknown as SupabaseClient;

    const result = await getAdpSnapshotForWindow(client, {
      season: 2026,
      sourceSlug: "sleeper-half-ppr",
      latestSnapshotAt: "2026-08-04T12:00:00.000Z",
      windowMilliseconds: 7 * 24 * 60 * 60 * 1_000,
    });

    expect(result).toEqual({
      rows: [
        {
          playerId: "player-uuid-1",
          sleeperPlayerId: "9509",
          fullName: "Bijan Robinson",
          position: "RB",
          team: "ATL",
          adp: 29.4,
          snapshotAt: "2026-08-02T12:00:00.000Z",
        },
      ],
      baselineAt: "2026-08-02T12:00:00.000Z",
      requestedSince: "2026-07-28T12:00:00.000Z",
      isPartialWindow: true,
    });
    expect(noFullWindowQuery.lte).toHaveBeenCalledWith(
      "snapshot_at",
      "2026-07-28T12:00:00.000Z",
    );
    expect(oldestQuery.order).toHaveBeenCalledWith("snapshot_at", {
      ascending: true,
    });
  });

  it("reports insufficient data instead of comparing the latest batch with itself", async () => {
    const latestAt = "2026-08-04T12:00:00.000Z";
    const client = {
      from: vi
        .fn()
        .mockReturnValueOnce(queryResult({ id: 3 }))
        .mockReturnValueOnce(queryResult(null))
        .mockReturnValueOnce(queryResult({ snapshot_at: latestAt })),
    } as unknown as SupabaseClient;

    await expect(
      getAdpSnapshotForWindow(client, {
        season: 2026,
        sourceSlug: "sleeper-half-ppr",
        latestSnapshotAt: latestAt,
        windowMilliseconds: 24 * 60 * 60 * 1_000,
      }),
    ).resolves.toEqual({
      rows: [],
      baselineAt: null,
      requestedSince: "2026-08-03T12:00:00.000Z",
      isPartialWindow: true,
    });
    expect(client.from).toHaveBeenCalledTimes(3);
  });
});

describe("getPlayerAdpHistory", () => {
  it("returns every player snapshot in chronological order for the selected source", async () => {
    const sourceQuery = queryResult({ id: 3 });
    const historyQuery = queryResult([
      { adp: "28.40", snapshot_at: "2026-07-29T10:00:00.000Z" },
      { adp: 24.1, snapshot_at: "2026-08-02T10:00:00.000Z" },
    ]);
    const client = {
      from: vi
        .fn()
        .mockReturnValueOnce(sourceQuery)
        .mockReturnValueOnce(historyQuery),
    } as unknown as SupabaseClient;

    await expect(
      getPlayerAdpHistory(client, {
        playerId: "player-uuid-1",
        season: 2026,
        sourceSlug: "sleeper-half-ppr",
      }),
    ).resolves.toEqual([
      { adp: 28.4, snapshotAt: "2026-07-29T10:00:00.000Z" },
      { adp: 24.1, snapshotAt: "2026-08-02T10:00:00.000Z" },
    ]);
    expect(historyQuery.eq).toHaveBeenCalledWith("player_id", "player-uuid-1");
    expect(historyQuery.order).toHaveBeenCalledWith("snapshot_at", {
      ascending: true,
    });
  });
});

describe("createSupabaseAdpRepository", () => {
  it("loads canonical players with provider identities for reconciliation", async () => {
    const playersQuery = queryResult([
      {
        id: "player-uuid-1",
        first_name: "Michael",
        last_name: "Wilson",
        full_name: "Michael Wilson",
        position: "WR",
        team: "ARI",
        player_external_ids: [
          { provider_key: "sleeper", external_id: "9221" },
          { provider_key: "espn-fsp", external_id: "wr:michaelwilson" },
        ],
      },
    ]);
    const client = {
      from: vi.fn().mockReturnValue(playersQuery),
    } as unknown as SupabaseClient;
    const repository = createSupabaseAdpRepository(client);

    await expect(repository.getCanonicalPlayers()).resolves.toEqual([
      {
        id: "player-uuid-1",
        firstName: "Michael",
        lastName: "Wilson",
        fullName: "Michael Wilson",
        position: "WR",
        team: "ARI",
        externalIds: [
          { provider: "sleeper", externalId: "9221" },
          { provider: "espn-fsp", externalId: "wr:michaelwilson" },
        ],
      },
    ]);
    expect(client.from).toHaveBeenCalledWith("players");
  });

  it("chunks provider upserts so Supabase returns every player id", async () => {
    const rpc = vi.fn().mockImplementation(
      async (_name: string, args: { p_players: Array<{ external_id: string }> }) => ({
        data: args.p_players.map((player) => ({
          external_id: player.external_id,
          player_id: `canonical-${player.external_id}`,
        })),
        error: null,
      }),
    );
    const client = { rpc } as unknown as SupabaseClient;
    const repository = createSupabaseAdpRepository(client);
    const players: ProviderPlayer[] = Array.from({ length: 1001 }, (_, index) => ({
      externalId: String(index),
      firstName: "Player",
      lastName: String(index),
      fullName: `Player ${index}`,
      position: "WR",
      team: null,
    }));

    const result = await repository.upsertPlayers("sleeper", players);

    expect(rpc).toHaveBeenCalledTimes(3);
    expect(
      rpc.mock.calls.map(([, args]) => args.p_players.length),
    ).toEqual([500, 500, 1]);
    expect(result.size).toBe(1001);
    expect(result.get("1000")).toBe("canonical-1000");
  });

  it("resolves provider identities through the canonical player RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ external_id: "9509", player_id: "player-uuid-1" }],
      error: null,
    });
    const client = { rpc } as unknown as SupabaseClient;
    const repository = createSupabaseAdpRepository(client);
    const players: ProviderPlayer[] = [
      {
        externalId: "9509",
        canonicalPlayerId: "player-uuid-1",
        firstName: "Bijan",
        lastName: "Robinson",
        fullName: "Bijan Robinson",
        position: "RB",
        team: "ATL",
      },
    ];

    const result = await repository.upsertPlayers("sleeper", players);

    expect(rpc).toHaveBeenCalledWith("upsert_players_for_provider", {
      p_provider: "sleeper",
      p_players: [
        {
          external_id: "9509",
          canonical_player_id: "player-uuid-1",
          first_name: "Bijan",
          last_name: "Robinson",
          full_name: "Bijan Robinson",
          position: "RB",
          team: "ATL",
        },
      ],
    });
    expect(result).toEqual(new Map([["9509", "player-uuid-1"]]));
  });

  it("normalizes defenses and skips unsupported positions before player upsert", async () => {
    const acceptedPositions = new Set(["QB", "RB", "WR", "TE", "K", "DST"]);
    const rpc = vi.fn().mockImplementation(
      async (_name: string, args: { p_players: Array<{ external_id: string; position: string }> }) => {
        const invalid = args.p_players.find((player) => !acceptedPositions.has(player.position));
        if (invalid) {
          return {
            data: null,
            error: { message: 'new row for relation "players" violates check constraint "players_position_check"' },
          };
        }
        return {
          data: args.p_players.map((player) => ({
            external_id: player.external_id,
            player_id: `canonical-${player.external_id}`,
          })),
          error: null,
        };
      },
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const repository = createSupabaseAdpRepository({ rpc } as unknown as SupabaseClient);
    const providerPlayers: ProviderPlayer[] = [
      { externalId: "1", firstName: "Runner", lastName: "One", fullName: "Runner One", position: "RB", team: "AAA" },
      { externalId: "DEF-1", firstName: "Team", lastName: "Defense", fullName: "Team Defense", position: "DEF", team: "BBB" },
      { externalId: "FB-1", firstName: "Fullback", lastName: "One", fullName: "Fullback One", position: "FB", team: "CCC" },
    ];

    const result = await repository.upsertPlayers("sleeper", providerPlayers);

    expect(result).toEqual(new Map([
      ["1", "canonical-1"],
      ["DEF-1", "canonical-DEF-1"],
    ]));
    expect(rpc).toHaveBeenCalledWith("upsert_players_for_provider", {
      p_provider: "sleeper",
      p_players: expect.arrayContaining([
        expect.objectContaining({ external_id: "1", position: "RB" }),
        expect.objectContaining({ external_id: "DEF-1", position: "DST" }),
      ]),
    });
    expect(rpc.mock.calls[0][1].p_players).toHaveLength(2);
    expect(warn).toHaveBeenCalledWith(
      "Skipped 1 player with unsupported positions before upsert",
      [{ externalId: "FB-1", fullName: "Fullback One", position: "FB" }],
    );
    warn.mockRestore();
  });
});

describe("createSupabaseTradeValueRepository", () => {
  it("syncs Sleeper identities and their profile metadata in bounded RPC calls", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ external_id: "9509", player_id: "player-uuid-1" }],
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: null });
    const client = { rpc } as unknown as SupabaseClient;
    const repository = createSupabaseTradeValueRepository(client);

    const result = await repository.syncPlayers([
      {
        playerId: "9509",
        firstName: "Bijan",
        lastName: "Robinson",
        fullName: "Bijan Robinson",
        position: "RB",
        team: "ATL",
        age: 24,
        injuryStatus: "Questionable",
        byeWeek: 5,
        headshotUrl: "https://example.com/9509.jpg",
        projectedPoints: { standard: 1, half_ppr: 2, ppr: 3 },
        adp: { standard: 2, half_ppr: 2, ppr: 2 },
      },
    ]);

    expect(result).toEqual(new Map([["9509", "player-uuid-1"]]));
    expect(rpc).toHaveBeenNthCalledWith(2, "update_trade_player_profiles", {
      p_players: [
        {
          id: "player-uuid-1",
          team: "ATL",
          age: 24,
          injury_status: "Questionable",
          headshot_url: "https://example.com/9509.jpg",
          bye_week: 5,
        },
      ],
    });
  });
});
