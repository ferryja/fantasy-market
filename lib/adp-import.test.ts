import { describe, expect, it, vi } from "vitest";

import {
  importGoogleSheetsEspnAdpSnapshot,
  importSleeperAdpFormats,
  importSleeperAdpSnapshot,
  importUnderdogAdpSnapshot,
  resolveGoogleSheetsEspnAdpEntries,
  resolveUnderdogAdpEntries,
} from "./adp-import";
import type { GoogleSheetsEspnAdpEntry } from "./google-sheets-espn-adp";
import type { SleeperAdpEntry } from "./sleeper-adp";
import type { UnderdogAdpEntry } from "./underdog-adp";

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

const csvEntries: GoogleSheetsEspnAdpEntry[] = [
  {
    fullName: "Mike Wilson",
    adp: 116.6,
    season: 2026,
    sourceUpdatedAt: null,
  },
  {
    fullName: "Josh Allen",
    adp: 25,
    season: 2026,
    sourceUpdatedAt: null,
  },
  {
    fullName: "Kyle Allen",
    adp: 150,
    season: 2026,
    sourceUpdatedAt: null,
  },
  {
    fullName: "J'Mari Taylor",
    adp: 170,
    season: 2026,
    sourceUpdatedAt: null,
  },
];

describe("resolveGoogleSheetsEspnAdpEntries", () => {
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
    {
      id: "player-jonathan-taylor",
      firstName: "Jonathan",
      lastName: "Taylor",
      fullName: "Jonathan Taylor",
      position: "RB",
      team: "IND",
      externalIds: [],
    },
  ];

  it("uses exact and reviewed alias matches while preserving canonical metadata", () => {
    expect(
      resolveGoogleSheetsEspnAdpEntries(csvEntries, canonicalPlayers),
    ).toEqual({
      resolved: [
        {
          entry: csvEntries[0],
          providerPlayer: {
            externalId: "wr:michaelwilson",
            canonicalPlayerId: "player-michael-wilson",
            firstName: "Michael",
            lastName: "Wilson",
            fullName: "Michael Wilson",
            position: "WR",
            team: "ARI",
          },
        },
        {
          entry: csvEntries[1],
          providerPlayer: {
            externalId: "qb:joshallen",
            canonicalPlayerId: "player-josh-allen",
            firstName: "Josh",
            lastName: "Allen",
            fullName: "Josh Allen",
            position: "QB",
            team: "BUF",
          },
        },
      ],
      unmatchedNames: ["Kyle Allen", "J'Mari Taylor"],
    });
  });

  it("contains only the eight aliases reviewed against the live sheet", () => {
    const reviewedAliases = [
      ["Mike Wilson", "Michael Wilson"],
      ["Matt Golden", "Matthew Golden"],
      ["Mike Pittman", "Michael Pittman"],
      ["Kenneth Gainwell", "Kenny Gainwell"],
      ["Matt Stafford", "Matthew Stafford"],
      ["Nick Singleton", "Nicholas Singleton"],
      ["Mike Penix", "Michael Penix"],
      ["Mike Trigg", "Michael Trigg"],
    ];

    for (const [sourceName, canonicalName] of reviewedAliases) {
      const sourceEntry = { ...csvEntries[0], fullName: sourceName };
      const nameParts = canonicalName.split(" ");
      const canonicalPlayer = {
        ...canonicalPlayers[0],
        id: `player-${canonicalName}`,
        firstName: nameParts[0],
        lastName: nameParts.slice(1).join(" "),
        fullName: canonicalName,
        externalIds: [],
      };
      expect(
        resolveGoogleSheetsEspnAdpEntries([sourceEntry], [canonicalPlayer])
          .resolved[0]?.providerPlayer.fullName,
      ).toBe(canonicalName);
    }
  });
});

describe("importGoogleSheetsEspnAdpSnapshot", () => {
  it("upserts only canonical matches and inserts one shared snapshot batch", async () => {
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
    const repository = {
      getCanonicalPlayers: vi.fn().mockResolvedValue(canonicalPlayers),
      upsertPlayers: vi.fn().mockResolvedValue(
        new Map([
          ["wr:michaelwilson", "player-michael-wilson"],
          ["qb:joshallen", "player-josh-allen"],
        ]),
      ),
      getSourceId: vi.fn().mockResolvedValue(9),
      insertSnapshots: vi.fn().mockResolvedValue(undefined),
    };
    const snapshotDate = new Date("2026-07-24T05:00:00.000Z");

    const result = await importGoogleSheetsEspnAdpSnapshot(
      csvEntries,
      repository,
      snapshotDate,
      { minimumResolvedEntries: 2 },
    );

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
        externalId: "qb:joshallen",
        canonicalPlayerId: "player-josh-allen",
        firstName: "Josh",
        lastName: "Allen",
        fullName: "Josh Allen",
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
        playerId: "player-josh-allen",
        sourceId: 9,
        season: 2026,
        adp: 25,
        snapshotAt: snapshotDate.toISOString(),
        sourceUpdatedAt: null,
      },
    ]);
    expect(result).toEqual({
      imported: 2,
      skipped: 2,
      snapshotAt: snapshotDate.toISOString(),
    });
  });

  it("fails before database writes when too few CSV rows resolve", async () => {
    const repository = {
      getCanonicalPlayers: vi.fn().mockResolvedValue([]),
      upsertPlayers: vi.fn(),
      getSourceId: vi.fn(),
      insertSnapshots: vi.fn(),
    };

    await expect(
      importGoogleSheetsEspnAdpSnapshot(csvEntries, repository, new Date(), {
        minimumResolvedEntries: 1,
      }),
    ).rejects.toThrow(
      "Published ESPN CSV resolved 0 canonical players; expected at least 1",
    );
    expect(repository.upsertPlayers).not.toHaveBeenCalled();
    expect(repository.insertSnapshots).not.toHaveBeenCalled();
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

const underdogPlayers: UnderdogAdpEntry[] = [
  {
    underdogPlayerId: "ud-bijan",
    firstName: "Bijan",
    lastName: "Robinson",
    fullName: "Bijan Robinson",
    position: "RB",
    team: "ATL",
    adp: 1.1,
    season: 2026,
    scoringFormat: "half_ppr",
    sourceUpdatedAt: null,
  },
  {
    underdogPlayerId: "ud-rookie",
    firstName: "Future",
    lastName: "Rookie",
    fullName: "Future Rookie",
    position: "WR",
    team: null,
    adp: 30.2,
    season: 2026,
    scoringFormat: "half_ppr",
    sourceUpdatedAt: null,
  },
];

describe("resolveUnderdogAdpEntries", () => {
  it("prefers existing provider ids, then unique normalized name and position", () => {
    const canonicalPlayers = [
      {
        id: "player-bijan",
        firstName: "Bijan",
        lastName: "Robinson",
        fullName: "Bijan Robinson",
        position: "RB",
        team: "ATL",
        externalIds: [{ provider: "underdog", externalId: "ud-bijan" }],
      },
      {
        id: "player-rookie",
        firstName: "Future",
        lastName: "Rookie Jr.",
        fullName: "Future Rookie Jr.",
        position: "WR",
        team: null,
        externalIds: [],
      },
    ];

    expect(resolveUnderdogAdpEntries(underdogPlayers, canonicalPlayers)).toEqual([
      {
        entry: underdogPlayers[0],
        providerPlayer: {
          externalId: "ud-bijan",
          canonicalPlayerId: "player-bijan",
          firstName: "Bijan",
          lastName: "Robinson",
          fullName: "Bijan Robinson",
          position: "RB",
          team: "ATL",
        },
      },
      {
        entry: underdogPlayers[1],
        providerPlayer: {
          externalId: "ud-rookie",
          canonicalPlayerId: "player-rookie",
          firstName: "Future",
          lastName: "Rookie Jr.",
          fullName: "Future Rookie Jr.",
          position: "WR",
          team: null,
        },
      },
    ]);
  });

  it("prefers the nflverse-backed canonical player when duplicate provider records exist", () => {
    const duplicateCanonicalPlayers = [
      {
        id: "canonical-nflverse",
        firstName: "Xavier",
        lastName: "Hutchinson",
        fullName: "Xavier Hutchinson",
        position: "WR",
        team: "HOU",
        externalIds: [
          { provider: "nflverse-gsis", externalId: "00-0038618" },
        ],
      },
      {
        id: "canonical-sleeper",
        firstName: "Xavier",
        lastName: "Hutchinson",
        fullName: "Xavier Hutchinson",
        position: "WR",
        team: "HOU",
        externalIds: [{ provider: "sleeper", externalId: "10218" }],
      },
    ];
    const entry: UnderdogAdpEntry = {
      underdogPlayerId: "underdog-xavier",
      firstName: "Xavier",
      lastName: "Hutchinson",
      fullName: "Xavier Hutchinson",
      position: "WR",
      team: "HOU",
      adp: 214.2,
      season: 2026,
      scoringFormat: "half_ppr",
      sourceUpdatedAt: null,
    };

    expect(
      resolveUnderdogAdpEntries([entry], duplicateCanonicalPlayers)[0]
        .providerPlayer.canonicalPlayerId,
    ).toBe("canonical-nflverse");
  });

  it("rejects ambiguous name and position matches", () => {
    const duplicate = {
      id: "player-1",
      firstName: "Future",
      lastName: "Rookie",
      fullName: "Future Rookie",
      position: "WR",
      team: null,
      externalIds: [],
    };

    expect(() =>
      resolveUnderdogAdpEntries([underdogPlayers[1]], [
        duplicate,
        { ...duplicate, id: "player-2" },
      ]),
    ).toThrow("Underdog player Future Rookie has multiple canonical matches at WR");
  });
});

describe("importUnderdogAdpSnapshot", () => {
  it("upserts canonical identities and inserts one append-only snapshot batch", async () => {
    const repository = {
      getCanonicalPlayers: vi.fn().mockResolvedValue([
        {
          id: "player-bijan",
          firstName: "Bijan",
          lastName: "Robinson",
          fullName: "Bijan Robinson",
          position: "RB",
          team: "ATL",
          externalIds: [],
        },
      ]),
      upsertPlayers: vi.fn().mockResolvedValue(
        new Map([
          ["ud-bijan", "player-bijan"],
          ["ud-rookie", "player-rookie"],
        ]),
      ),
      getSourceId: vi.fn().mockResolvedValue(10),
      insertSnapshots: vi.fn().mockResolvedValue(undefined),
    };
    const snapshotDate = new Date("2026-07-24T12:00:00.000Z");

    const result = await importUnderdogAdpSnapshot(
      underdogPlayers,
      repository,
      snapshotDate,
      { minimumEntries: 2 },
    );

    expect(repository.upsertPlayers).toHaveBeenCalledWith("underdog", [
      expect.objectContaining({
        externalId: "ud-bijan",
        canonicalPlayerId: "player-bijan",
      }),
      expect.objectContaining({
        externalId: "ud-rookie",
        canonicalPlayerId: undefined,
      }),
    ]);
    expect(repository.getSourceId).toHaveBeenCalledWith("underdog-half-ppr");
    expect(repository.insertSnapshots).toHaveBeenCalledWith([
      {
        playerId: "player-bijan",
        sourceId: 10,
        season: 2026,
        adp: 1.1,
        snapshotAt: snapshotDate.toISOString(),
        sourceUpdatedAt: null,
      },
      {
        playerId: "player-rookie",
        sourceId: 10,
        season: 2026,
        adp: 30.2,
        snapshotAt: snapshotDate.toISOString(),
        sourceUpdatedAt: null,
      },
    ]);
    expect(result).toEqual({ imported: 2, snapshotAt: snapshotDate.toISOString() });
  });

  it("fails before database writes when the normalized feed is too small", async () => {
    const repository = {
      getCanonicalPlayers: vi.fn(),
      upsertPlayers: vi.fn(),
      getSourceId: vi.fn(),
      insertSnapshots: vi.fn(),
    };

    await expect(
      importUnderdogAdpSnapshot(underdogPlayers.slice(0, 1), repository, new Date(), {
        minimumEntries: 2,
      }),
    ).rejects.toThrow("Underdog ADP returned 1 players; expected at least 2");
    expect(repository.getCanonicalPlayers).not.toHaveBeenCalled();
    expect(repository.upsertPlayers).not.toHaveBeenCalled();
  });
});
