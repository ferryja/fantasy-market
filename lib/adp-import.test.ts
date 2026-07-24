import { describe, expect, it, vi } from "vitest";

import {
  importSleeperAdpFormats,
  importSleeperAdpSnapshot,
} from "./adp-import";
import type { SleeperAdpEntry } from "./sleeper-adp";

const players: SleeperAdpEntry[] = [
  {
    sleeperPlayerId: "9509",
    firstName: "Bijan",
    lastName: "Robinson",
    fullName: "Bijan Robinson",
    position: "RB",
    team: "ATL",
    adp: 1.9,
    season: 2026,
    scoringFormat: "half_ppr",
    sourceUpdatedAt: null,
  },
  {
    sleeperPlayerId: "4984",
    firstName: "Josh",
    lastName: "Allen",
    fullName: "Josh Allen",
    position: "QB",
    team: "BUF",
    adp: 24.2,
    season: 2026,
    scoringFormat: "half_ppr",
    sourceUpdatedAt: "2026-07-23T12:00:00.000Z",
  },
];

describe("importSleeperAdpSnapshot", () => {
  it("upserts players and inserts one shared snapshot batch", async () => {
    const repository = {
      upsertPlayers: vi.fn().mockResolvedValue(
        new Map([
          ["9509", "player-uuid-1"],
          ["4984", "player-uuid-2"],
        ]),
      ),
      getSourceId: vi.fn().mockResolvedValue(3),
      insertSnapshots: vi.fn().mockResolvedValue(undefined),
    };
    const snapshotAt = new Date("2026-07-23T18:30:00.000Z");

    const result = await importSleeperAdpSnapshot(
      players,
      repository,
      snapshotAt,
    );

    expect(repository.upsertPlayers).toHaveBeenCalledWith("sleeper", [
      {
        externalId: "9509",
        firstName: "Bijan",
        lastName: "Robinson",
        fullName: "Bijan Robinson",
        position: "RB",
        team: "ATL",
      },
      {
        externalId: "4984",
        firstName: "Josh",
        lastName: "Allen",
        fullName: "Josh Allen",
        position: "QB",
        team: "BUF",
      },
    ]);
    expect(repository.getSourceId).toHaveBeenCalledWith("sleeper-half-ppr");
    expect(repository.insertSnapshots).toHaveBeenCalledWith([
      {
        playerId: "player-uuid-1",
        sourceId: 3,
        season: 2026,
        adp: 1.9,
        snapshotAt: snapshotAt.toISOString(),
        sourceUpdatedAt: null,
      },
      {
        playerId: "player-uuid-2",
        sourceId: 3,
        season: 2026,
        adp: 24.2,
        snapshotAt: snapshotAt.toISOString(),
        sourceUpdatedAt: "2026-07-23T12:00:00.000Z",
      },
    ]);
    expect(result).toEqual({ imported: 2, snapshotAt: snapshotAt.toISOString() });
  });

  it("selects the Sleeper PPR source for a PPR snapshot batch", async () => {
    const pprPlayers = players.map((player) => ({
      ...player,
      scoringFormat: "ppr" as const,
    }));
    const repository = {
      upsertPlayers: vi.fn().mockResolvedValue(
        new Map([
          ["9509", "player-uuid-1"],
          ["4984", "player-uuid-2"],
        ]),
      ),
      getSourceId: vi.fn().mockResolvedValue(4),
      insertSnapshots: vi.fn().mockResolvedValue(undefined),
    };

    await importSleeperAdpSnapshot(pprPlayers, repository);

    expect(repository.getSourceId).toHaveBeenCalledWith("sleeper-ppr");
    expect(repository.insertSnapshots).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ sourceId: 4 }),
      ]),
    );
  });

  it("fetches and stores half-PPR and PPR as separate source batches", async () => {
    const snapshotDate = new Date("2026-07-23T23:00:00.000Z");
    const fetchAdp = vi.fn(
      async ({ scoringFormat }: { season: number; scoringFormat: "half_ppr" | "ppr" }) => [
        {
          ...players[0],
          adp: scoringFormat === "ppr" ? 2.4 : 1.9,
          scoringFormat,
        },
      ],
    );
    const repository = {
      upsertPlayers: vi.fn().mockResolvedValue(new Map([["9509", "player-uuid-1"]])),
      getSourceId: vi.fn(async (slug: string) =>
        slug === "sleeper-ppr" ? 4 : 3,
      ),
      insertSnapshots: vi.fn().mockResolvedValue(undefined),
    };

    const result = await importSleeperAdpFormats({
      season: 2026,
      scoringFormats: ["half_ppr", "ppr"],
      repository,
      fetchAdp,
      snapshotDate,
    });

    expect(fetchAdp).toHaveBeenNthCalledWith(1, {
      season: 2026,
      scoringFormat: "half_ppr",
    });
    expect(fetchAdp).toHaveBeenNthCalledWith(2, {
      season: 2026,
      scoringFormat: "ppr",
    });
    expect(repository.getSourceId).toHaveBeenNthCalledWith(1, "sleeper-half-ppr");
    expect(repository.getSourceId).toHaveBeenNthCalledWith(2, "sleeper-ppr");
    expect(repository.insertSnapshots).toHaveBeenCalledTimes(2);
    expect(result).toEqual([
      {
        scoringFormat: "half_ppr",
        imported: 1,
        snapshotAt: snapshotDate.toISOString(),
      },
      {
        scoringFormat: "ppr",
        imported: 1,
        snapshotAt: snapshotDate.toISOString(),
      },
    ]);
  });

  it("fails before inserting when an upserted player id is missing", async () => {
    const repository = {
      upsertPlayers: vi.fn().mockResolvedValue(new Map([["9509", "player-uuid-1"]])),
      getSourceId: vi.fn().mockResolvedValue(3),
      insertSnapshots: vi.fn().mockResolvedValue(undefined),
    };

    await expect(
      importSleeperAdpSnapshot(players, repository),
    ).rejects.toThrow("Database did not return an id for Sleeper player 4984");
    expect(repository.insertSnapshots).not.toHaveBeenCalled();
  });
});
