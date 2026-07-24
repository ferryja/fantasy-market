import { describe, expect, it } from "vitest";

import {
  fetchGoogleSheetsEspnAdp,
  parseGoogleSheetsEspnAdpCsv,
} from "./google-sheets-espn-adp";

const CSV_FIXTURE = `Player,ESPN\r\nBijan Robinson,2.4\r\nJahmyr Gibbs,1.8\r\nUnranked Player,999\r\n`;

describe("parseGoogleSheetsEspnAdpCsv", () => {
  it("parses and sorts the published Player and ESPN columns", () => {
    expect(
      parseGoogleSheetsEspnAdpCsv(CSV_FIXTURE, {
        season: 2026,
        minimumEntries: 2,
      }),
    ).toEqual([
      {
        fullName: "Jahmyr Gibbs",
        adp: 1.8,
        season: 2026,
        sourceUpdatedAt: null,
      },
      {
        fullName: "Bijan Robinson",
        adp: 2.4,
        season: 2026,
        sourceUpdatedAt: null,
      },
    ]);
  });

  it("rejects an implausibly small CSV snapshot", () => {
    expect(() =>
      parseGoogleSheetsEspnAdpCsv(CSV_FIXTURE, {
        season: 2026,
        minimumEntries: 3,
      }),
    ).toThrow("Published ESPN CSV returned 2 rows; expected at least 3");
  });

  it("rejects duplicate player rows", () => {
    const duplicateCsv = `${CSV_FIXTURE}Jahmyr Gibbs,2.0\r\n`;

    expect(() =>
      parseGoogleSheetsEspnAdpCsv(duplicateCsv, {
        season: 2026,
        minimumEntries: 2,
      }),
    ).toThrow("Published ESPN CSV contains duplicate player Jahmyr Gibbs");
  });
});

describe("fetchGoogleSheetsEspnAdp", () => {
  it("waits before making one identifiable CSV request", async () => {
    const events: string[] = [];
    const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      events.push(`fetch:${String(input)}:${headers.get("user-agent")}`);
      return new Response(CSV_FIXTURE, { status: 200 });
    };
    const sleep = async (milliseconds: number) => {
      events.push(`sleep:${milliseconds}`);
    };

    const entries = await fetchGoogleSheetsEspnAdp({
      season: 2026,
      minimumEntries: 2,
      fetchImpl: fetchImpl as typeof fetch,
      sleep,
    });

    expect(events).toEqual([
      "sleep:1000",
      "fetch:https://docs.google.com/spreadsheets/d/e/2PACX-1vQbyjWK-xsGGklVfew5zSPJfed2u7-I3-u1H8RoJhmrAGZMFvvhUpFVggWfbgzRV5pO53GzOFiUCR8F/pub?gid=0&single=true&output=csv:FantasyMarketADPBot/1.0 (+https://github.com/ferryja/fantasy-market; daily ADP import)",
    ]);
    expect(entries).toHaveLength(2);
  });

  it("rejects a failed CSV response before parsing", async () => {
    const fetchImpl = async () =>
      new Response("blocked", { status: 403, statusText: "Forbidden" });

    await expect(
      fetchGoogleSheetsEspnAdp({
        season: 2026,
        fetchImpl: fetchImpl as typeof fetch,
        sleep: async () => undefined,
      }),
    ).rejects.toThrow("Published ESPN CSV request failed with 403 Forbidden");
  });
});
