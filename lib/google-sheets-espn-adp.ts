import { parse } from "csv-parse/sync";

const GOOGLE_SHEETS_ESPN_CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQbyjWK-xsGGklVfew5zSPJfed2u7-I3-u1H8RoJhmrAGZMFvvhUpFVggWfbgzRV5pO53GzOFiUCR8F/pub?gid=0&single=true&output=csv";
const FANTASY_MARKET_USER_AGENT =
  "FantasyMarketADPBot/1.0 (+https://github.com/ferryja/fantasy-market; daily ADP import)";

export interface GoogleSheetsEspnAdpEntry {
  fullName: string;
  adp: number;
  season: number;
  sourceUpdatedAt: null;
}

interface ParseGoogleSheetsEspnAdpOptions {
  season: number;
  minimumEntries?: number;
}

function normalizePlayerName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function parseGoogleSheetsEspnAdpCsv(
  csv: string,
  { season, minimumEntries = 200 }: ParseGoogleSheetsEspnAdpOptions,
): GoogleSheetsEspnAdpEntry[] {
  const rows = parse(csv, {
    bom: true,
    relax_column_count: false,
    skip_empty_lines: true,
    trim: true,
  }) as string[][];
  const headers = rows[0] ?? [];
  const playerColumn = headers.indexOf("Player");
  const espnColumn = headers.indexOf("ESPN");
  if (playerColumn < 0 || espnColumn < 0) {
    throw new Error("Published ESPN CSV must contain Player and ESPN columns");
  }

  const seenPlayers = new Set<string>();
  const entries: GoogleSheetsEspnAdpEntry[] = [];
  for (const row of rows.slice(1)) {
    const fullName = row[playerColumn]?.trim();
    const adp = Number(row[espnColumn]);
    if (!fullName || !Number.isFinite(adp) || adp <= 0 || adp >= 999) {
      continue;
    }

    const playerKey = normalizePlayerName(fullName);
    if (seenPlayers.has(playerKey)) {
      throw new Error(`Published ESPN CSV contains duplicate player ${fullName}`);
    }
    seenPlayers.add(playerKey);
    entries.push({
      fullName,
      adp,
      season,
      sourceUpdatedAt: null,
    });
  }

  entries.sort((left, right) => left.adp - right.adp);
  if (entries.length < minimumEntries) {
    throw new Error(
      `Published ESPN CSV returned ${entries.length} rows; expected at least ${minimumEntries}`,
    );
  }
  return entries;
}

interface FetchGoogleSheetsEspnAdpOptions extends ParseGoogleSheetsEspnAdpOptions {
  fetchImpl?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<void>;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function fetchGoogleSheetsEspnAdp({
  season,
  minimumEntries,
  fetchImpl = fetch,
  sleep = delay,
}: FetchGoogleSheetsEspnAdpOptions): Promise<GoogleSheetsEspnAdpEntry[]> {
  await sleep(1_000);
  const response = await fetchImpl(GOOGLE_SHEETS_ESPN_CSV_URL, {
    cache: "no-store",
    headers: {
      Accept: "text/csv",
      "User-Agent": FANTASY_MARKET_USER_AGENT,
    },
  });
  if (!response.ok) {
    throw new Error(
      `Published ESPN CSV request failed with ${response.status} ${response.statusText}`,
    );
  }

  return parseGoogleSheetsEspnAdpCsv(await response.text(), {
    season,
    minimumEntries,
  });
}
