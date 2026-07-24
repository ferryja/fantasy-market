import { describe, expect, it, vi } from "vitest";

import {
  importFantasySixPackEspnAdpSnapshot,
  importSleeperAdpFormats,
  importSleeperAdpSnapshot,
  resolveFantasySixPackProviderPlayers,
} from "./adp-import";
import type { FantasySixPackEspnAdpEntry } from "./fantasy-six-pack-adp";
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

const fspEntries: FantasySixPackEspnAdpEntry[] = [
  {
    firstName: "Mike",
    lastName: "Wilson",
    fullName: "Mike Wilson",
    position: "WR",
    team: "ARI",
    adp: 116.6,
    season: 2026,
    sourceUpdatedAt: null,
  },
  {
    firstName: "Kyle",
    lastName: "Allen",
    fullName: "Kyle Allen",
    position: "QB",
    team: "BUF",
    adp: 150,
    season: 2026,
    sourceUpdatedAt: null,
  },
];

describe("resolveFantasySixPackProviderPlayers", () => {
  it("reuses conservative canonical matches and preserves canonical metadata", () => {
    const canonicalPlayers = [
      {
        id: "player-michael-wilson",
        firstName: "Michael",
        lastName: "Wilson",
        fullName: "Michael Wilson",
        position: "WR",
        team: "ARI",
        externalIds: [
          { provider: "espn-fsp", externalId: "wr:michaelwilson" },
        ],
      },
      {
        id: "player-josh-allen",
        firstName: "Josh",
        lastName: "Allen",
        fullName: "Josh Allen",
        position: "QB",
        team: "BUF",
        externalIds: [],
      },
    ];

    expect(
      resolveFantasySixPackProviderPlayers(fspEntries, canonicalPlayers),
    ).toEqual([
      {
        externalId: "wr:michaelwilson",
        canonicalPlayerId: "player-michael-wilson",
        firstName: "Michael",
        lastName: "Wilson",
        fullName: "Michael Wilson",
        position: "WR",
        team: "ARI",
      },
      {
        externalId: "qb:kyleallen",
        firstName: "Kyle",
        lastName: "Allen",
        fullName: "Kyle Allen",
        position: "QB",
        team: "BUF",
      },
    ]);
  });

  it("rejects two source rows resolving to the same canonical player", () => {
    const canonicalPlayers = [
      {
        id: "player-michael-wilson",
        firstName: "Michael",
        lastName: "Wilson",
        fullName: "Michael Wilson",
        position: "WR",
        team: "ARI",
        externalIds: [],
      },
    ];
    const duplicateIdentityEntries = [
      fspEntries[0],
      {
        ...fspEntries[0],
        firstName: "Michael",
        fullName: "Michael Wilson",
        adp: 117,
      },
    ];

    expect(() =>
      resolveFantasySixPackProviderPlayers(
        duplicateIdentityEntries,
        canonicalPlayers,
      ),
    ).toThrow(
      "Fantasy Six Pack rows Mike Wilson and Michael Wilson resolve to the same canonical player",
    );
  });

  it("rejects duplicate synthetic espn-fsp identities", () => {
    const suffixCollisionEntries = [
      {
        ...fspEntries[0],
        firstName: "Marvin",
        lastName: "Harrison",
        fullName: "Marvin Harrison",
      },
      {
        ...fspEntries[0],
        firstName: "Marvin",
        lastName: "Harrison Jr.",
        fullName: "Marvin Harrison Jr.",
      },
    ];

    expect(() =>
      resolveFantasySixPackProviderPlayers(suffixCollisionEntries, []),
    ).toThrow(
      "Fantasy Six Pack rows Marvin Harrison and Marvin Harrison Jr. share espn-fsp identity wr:marvinharrison",
    );
  });
});

describe("importFantasySixPackEspnAdpSnapshot", () => {
  it("resolves espn-fsp identities and inserts one shared snapshot batch", async () => {
    const canonicalPlayers = [
      {
        id: "player-michael-wilson",
        firstName: "Michael",
        lastName: "Wilson",
        fullName: "Michael Wilson",
        position: "WR",
        team: "ARI",
        externalIds: [
          { provider: "espn-fsp", externalId: "wr:michaelwilson" },
        ],
      },
    ];
    const repository = {
      getCanonicalPlayers: vi.fn().mockResolvedValue(canonicalPlayers),
      upsertPlayers: vi.fn().mockResolvedValue(
        new Map([
          ["wr:michaelwilson", "player-michael-wilson"],
          ["qb:kyleallen", "player-kyle-allen"],
        ]),
      ),
      getSourceId: vi.fn().mockResolvedValue(9),
      insertSnapshots: vi.fn().mockResolvedValue(undefined),
    };
    const snapshotDate = new Date("2026-07-24T05:00:00.000Z");

    const result = await importFantasySixPackEspnAdpSnapshot(
      fspEntries,
      repository,
      snapshotDate,
    );

    expect(repository.getCanonicalPlayers).toHaveBeenCalledOnce();
    expect(repository.upsertPlayers).toHaveBeenCalledWith("espn-fsp", [
      {
        externalId: "wr:michaelwilson",
        canonicalPlayerId: "player-michael-wilson",
        firstName: "Michael",
        lastName: "Wilson",
        fullName: "Michael Wilson",
        position: "WR",
        team: "ARI",
      },
      {
        externalId: "qb:kyleallen",
        firstName: "Kyle",
        lastName: "Allen",
        fullName: "Kyle Allen",
        position: "QB",
        team: "BUF",
      },
    ]);
    expect(repository.getSourceId).toHaveBeenCalledWith("espn-fsp");
    expect(repository.insertSnapshots).toHaveBeenCalledWith([
      {
        playerId: "player-michael-wilson",
        sourceId: 9,
        season: 2026,
        adp: 116.6,
        snapshotAt: snapshotDate.toISOString(),
        sourceUpdatedAt: null,
      },
      {
        playerId: "player-kyle-allen",
        sourceId: 9,
        season: 2026,
        adp: 150,
        snapshotAt: snapshotDate.toISOString(),
        sourceUpdatedAt: null,
      },
    ]);
    expect(result).toEqual({
      imported: 2,
      snapshotAt: snapshotDate.toISOString(),
    });
  });
});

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
