import { describe, expect, it, vi } from "vitest";

import { importSleeperAdpSnapshot } from "./adp-import";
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

    expect(repository.upsertPlayers).toHaveBeenCalledWith(players);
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
