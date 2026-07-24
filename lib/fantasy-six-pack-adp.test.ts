import { describe, expect, it } from "vitest";

import {
  fetchFantasySixPackEspnAdp,
  parseFantasySixPackEspnAdp,
} from "./fantasy-six-pack-adp";

const LIVE_STRUCTURE_FIXTURE = `
  <table id="table_1" class="wpDataTable wpDataTableID-827">
    <thead><tr><th>Updated</th><th>Date</th></tr></thead>
    <tbody><tr><td>Updated</td><td>7/23 3:00AM</td></tr></tbody>
  </table>
  <table id="table_2" class="wpDataTable wpDataTableID-910">
    <thead>
      <tr>
        <th>Player</th><th>Position</th><th>Team</th><th>Sleeper</th>
        <th>ESPN</th><th>Yahoo!</th><th>Consensus</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>Bijan Robinson</td><td>RB</td><td>ATL</td><td>1.4</td><td>2.4</td><td>1.5</td><td>1.8</td></tr>
      <tr><td>Jahmyr Gibbs</td><td>RB</td><td>DET</td><td>2.9</td><td>1.8</td><td>2.1</td><td>1.7</td></tr>
      <tr><td>Denver Broncos</td><td>DST</td><td>DEN</td><td>120</td><td>110</td><td>115</td><td>114</td></tr>
      <tr><td>Unranked Player</td><td>WR</td><td>FA</td><td>999</td><td>999</td><td>999</td><td>999</td></tr>
    </tbody>
  </table>
`;

describe("parseFantasySixPackEspnAdp", () => {
  it("extracts eligible ESPN rows from the verified live table structure", () => {
    const result = parseFantasySixPackEspnAdp(LIVE_STRUCTURE_FIXTURE, {
      season: 2026,
      minimumEntries: 2,
    });

    expect(result).toEqual({
      sourceUpdatedLabel: "7/23 3:00AM",
      entries: [
        {
          firstName: "Jahmyr",
          lastName: "Gibbs",
          fullName: "Jahmyr Gibbs",
          position: "RB",
          team: "DET",
          adp: 1.8,
          season: 2026,
          sourceUpdatedAt: null,
        },
        {
          firstName: "Bijan",
          lastName: "Robinson",
          fullName: "Bijan Robinson",
          position: "RB",
          team: "ATL",
          adp: 2.4,
          season: 2026,
          sourceUpdatedAt: null,
        },
      ],
    });
  });

  it("rejects an implausibly small parsed snapshot", () => {
    expect(() =>
      parseFantasySixPackEspnAdp(LIVE_STRUCTURE_FIXTURE, {
        season: 2026,
        minimumEntries: 3,
      }),
    ).toThrow("Fantasy Six Pack ESPN ADP returned 2 rows; expected at least 3");
  });

  it("rejects duplicate players in the ESPN column", () => {
    const duplicatedFixture = LIVE_STRUCTURE_FIXTURE.replace(
      "<tr><td>Unranked Player</td>",
      "<tr><td>Jahmyr Gibbs</td><td>RB</td><td>DET</td><td>3.0</td><td>2.0</td><td>2.2</td><td>1.8</td></tr><tr><td>Unranked Player</td>",
    );

    expect(() =>
      parseFantasySixPackEspnAdp(duplicatedFixture, {
        season: 2026,
        minimumEntries: 2,
      }),
    ).toThrow("Fantasy Six Pack ESPN ADP contains duplicate player Jahmyr Gibbs (RB)");
  });

  it("waits before making one identifiable page request", async () => {
    const events: string[] = [];
    const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      events.push(`fetch:${String(input)}:${headers.get("user-agent")}`);
      return new Response(LIVE_STRUCTURE_FIXTURE, { status: 200 });
    };
    const sleep = async (milliseconds: number) => {
      events.push(`sleep:${milliseconds}`);
    };

    const result = await fetchFantasySixPackEspnAdp({
      season: 2026,
      minimumEntries: 2,
      fetchImpl: fetchImpl as typeof fetch,
      sleep,
    });

    expect(events).toEqual([
      "sleep:1000",
      "fetch:https://fantasysixpack.net/fantasy-football-adp/:FantasyMarketADPBot/1.0 (+https://github.com/ferryja/fantasy-market; daily ADP import)",
    ]);
    expect(result.entries).toHaveLength(2);
  });

  it("rejects a failed page response before parsing", async () => {
    const fetchImpl = async () =>
      new Response("blocked", { status: 403, statusText: "Forbidden" });

    await expect(
      fetchFantasySixPackEspnAdp({
        season: 2026,
        fetchImpl: fetchImpl as typeof fetch,
        sleep: async () => undefined,
      }),
    ).rejects.toThrow("Fantasy Six Pack ADP request failed with 403 Forbidden");
  });
});
