import { load, type CheerioAPI } from "cheerio";

import type { FantasyPosition } from "./sleeper-adp";

const VALID_POSITIONS = new Set<FantasyPosition>(["QB", "RB", "WR", "TE"]);
const FANTASY_SIX_PACK_ADP_URL =
  "https://fantasysixpack.net/fantasy-football-adp/";
const FANTASY_MARKET_USER_AGENT =
  "FantasyMarketADPBot/1.0 (+https://github.com/ferryja/fantasy-market; daily ADP import)";

export interface FantasySixPackEspnAdpEntry {
  firstName: string;
  lastName: string;
  fullName: string;
  position: FantasyPosition;
  team: string | null;
  adp: number;
  season: number;
  sourceUpdatedAt: null;
}

export interface FantasySixPackEspnAdpResult {
  sourceUpdatedLabel: string | null;
  entries: FantasySixPackEspnAdpEntry[];
}

function tableHeaders($: CheerioAPI, table: Parameters<CheerioAPI>[0]) {
  return $(table)
    .find("thead th")
    .map((_, cell) => $(cell).text().trim())
    .get();
}

export function parseFantasySixPackEspnAdp(
  html: string,
  {
    season,
    minimumEntries = 100,
  }: { season: number; minimumEntries?: number },
): FantasySixPackEspnAdpResult {
  const $ = load(html);
  const tables = $("table").toArray();
  const adpTable = tables.find((table) => {
    const headers = tableHeaders($, table);
    return ["Player", "Position", "Team", "ESPN"].every((header) =>
      headers.includes(header),
    );
  });

  if (!adpTable) {
    throw new Error("Fantasy Six Pack ESPN ADP table was not found");
  }

  const headers = tableHeaders($, adpTable);
  const column = Object.fromEntries(headers.map((header, index) => [header, index]));
  const entries: FantasySixPackEspnAdpEntry[] = [];
  const seenPlayers = new Set<string>();

  $(adpTable)
    .find("tbody tr")
    .each((_, row) => {
      const cells = $(row)
        .find("td")
        .map((__, cell) => $(cell).text().trim())
        .get();
      const fullName = cells[column.Player];
      const position = cells[column.Position] as FantasyPosition;
      const adp = Number(cells[column.ESPN]);
      const [firstName, ...lastNameParts] = fullName?.split(/\s+/) ?? [];

      if (
        !firstName ||
        lastNameParts.length === 0 ||
        !VALID_POSITIONS.has(position) ||
        !Number.isFinite(adp) ||
        adp <= 0 ||
        adp >= 999
      ) {
        return;
      }

      const rawTeam = cells[column.Team]?.trim();
      const playerKey = `${position}:${fullName
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")}`;
      if (seenPlayers.has(playerKey)) {
        throw new Error(
          `Fantasy Six Pack ESPN ADP contains duplicate player ${fullName} (${position})`,
        );
      }
      seenPlayers.add(playerKey);

      entries.push({
        firstName,
        lastName: lastNameParts.join(" "),
        fullName,
        position,
        team: rawTeam && rawTeam !== "FA" ? rawTeam : null,
        adp,
        season,
        sourceUpdatedAt: null,
      });
    });

  const updatedTable = tables.find((table) =>
    tableHeaders($, table).includes("Updated"),
  );
  const sourceUpdatedLabel = updatedTable
    ? $(updatedTable).find("tbody tr td").last().text().trim() || null
    : null;

  entries.sort((left, right) => left.adp - right.adp);
  if (entries.length < minimumEntries) {
    throw new Error(
      `Fantasy Six Pack ESPN ADP returned ${entries.length} rows; expected at least ${minimumEntries}`,
    );
  }

  return { sourceUpdatedLabel, entries };
}

interface FetchFantasySixPackEspnAdpOptions {
  season: number;
  minimumEntries?: number;
  fetchImpl?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<void>;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function fetchFantasySixPackEspnAdp({
  season,
  minimumEntries,
  fetchImpl = fetch,
  sleep = delay,
}: FetchFantasySixPackEspnAdpOptions): Promise<FantasySixPackEspnAdpResult> {
  await sleep(1_000);
  const response = await fetchImpl(FANTASY_SIX_PACK_ADP_URL, {
    cache: "no-store",
    headers: {
      Accept: "text/html",
      "User-Agent": FANTASY_MARKET_USER_AGENT,
    },
  });

  if (!response.ok) {
    throw new Error(
      `Fantasy Six Pack ADP request failed with ${response.status} ${response.statusText}`,
    );
  }

  return parseFantasySixPackEspnAdp(await response.text(), {
    season,
    minimumEntries,
  });
}
