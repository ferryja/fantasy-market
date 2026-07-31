import { gunzipSync } from "node:zlib";

import { parse } from "csv-parse/sync";

import type { FantasyPosition } from "./player-stats";

const FANTASY_POSITIONS = new Set<FantasyPosition>(["QB", "RB", "WR", "TE"]);
const MAX_COMPRESSED_BYTES = 64 * 1024 * 1024;

export interface NflverseWeeklyStat {
  nflversePlayerId: string;
  fullName: string;
  position: FantasyPosition;
  season: number;
  week: number;
  gameId: string;
  team: string;
  opponent: string;
  completions: number;
  attempts: number;
  passingYards: number;
  passingTds: number;
  carries: number;
  rushingYards: number;
  rushingTds: number;
  receptions: number;
  targets: number;
  receivingYards: number;
  receivingTds: number;
  fantasyPointsPpr: number;
}

export interface NflversePlayerMetadata {
  nflversePlayerId: string;
  pfrPlayerId: string | null;
  fullName: string;
  firstName: string;
  lastName: string;
  position: string;
  latestTeam: string | null;
}

export interface NflversePlayerIndex {
  byGsisId: Map<string, NflversePlayerMetadata>;
  byPfrId: Map<string, NflversePlayerMetadata>;
}

type CsvRow = Record<string, string>;

function parseCsv(csv: string, requiredColumns: string[]): CsvRow[] {
  const records = parse(csv, {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as CsvRow[];
  const headers = csv
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/, 1)[0]
    .split(",")
    .map((header) => header.trim().replace(/^"|"$/g, ""));
  const missing = requiredColumns.filter((column) => !headers.includes(column));
  if (missing.length > 0) {
    throw new Error(`nflverse source is missing required columns: ${missing.join(", ")}`);
  }
  return records;
}

function numberValue(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseNflverseWeeklyStats(
  csv: string,
  season: number,
): NflverseWeeklyStat[] {
  const required = [
    "player_id",
    "player_display_name",
    "position",
    "season",
    "week",
    "season_type",
    "game_id",
    "team",
    "opponent_team",
    "completions",
    "attempts",
    "passing_yards",
    "passing_tds",
    "carries",
    "rushing_yards",
    "rushing_tds",
    "receptions",
    "targets",
    "receiving_yards",
    "receiving_tds",
    "fantasy_points_ppr",
  ];
  return parseCsv(csv, required)
    .filter(
      (row) =>
        numberValue(row.season) === season &&
        row.season_type === "REG" &&
        FANTASY_POSITIONS.has(row.position as FantasyPosition) &&
        row.player_id.length > 0 &&
        row.game_id.length > 0,
    )
    .map((row) => ({
      nflversePlayerId: row.player_id,
      fullName: row.player_display_name,
      position: row.position as FantasyPosition,
      season,
      week: numberValue(row.week),
      gameId: row.game_id,
      team: row.team,
      opponent: row.opponent_team,
      completions: numberValue(row.completions),
      attempts: numberValue(row.attempts),
      passingYards: numberValue(row.passing_yards),
      passingTds: numberValue(row.passing_tds),
      carries: numberValue(row.carries),
      rushingYards: numberValue(row.rushing_yards),
      rushingTds: numberValue(row.rushing_tds),
      receptions: numberValue(row.receptions),
      targets: numberValue(row.targets),
      receivingYards: numberValue(row.receiving_yards),
      receivingTds: numberValue(row.receiving_tds),
      fantasyPointsPpr: numberValue(row.fantasy_points_ppr),
    }));
}

export function parseNflversePlayerMetadata(
  csv: string,
): NflversePlayerIndex {
  const rows = parseCsv(csv, [
    "gsis_id",
    "pfr_id",
    "display_name",
    "first_name",
    "last_name",
    "position",
    "latest_team",
  ]);
  const byGsisId = new Map<string, NflversePlayerMetadata>();
  const byPfrId = new Map<string, NflversePlayerMetadata>();
  for (const row of rows) {
    if (!row.gsis_id) continue;
    const metadata = {
      nflversePlayerId: row.gsis_id,
      pfrPlayerId: row.pfr_id || null,
      fullName: row.display_name,
      firstName: row.first_name,
      lastName: row.last_name,
      position: row.position,
      latestTeam: row.latest_team || null,
    };
    byGsisId.set(metadata.nflversePlayerId, metadata);
    if (metadata.pfrPlayerId) byPfrId.set(metadata.pfrPlayerId, metadata);
  }
  return { byGsisId, byPfrId };
}

export function parseNflverseSnapCounts(
  csv: string,
  season: number,
  players: NflversePlayerIndex,
  weekly: NflverseWeeklyStat[] = [],
): Map<string, { offenseSnaps: number; offenseSnapPct: number }> {
  const rows = parseCsv(csv, [
    "game_id",
    "season",
    "game_type",
    "player",
    "pfr_player_id",
    "position",
    "team",
    "offense_snaps",
    "offense_pct",
  ]);
  const fallbackPlayers = new Map<string, string | null>();
  for (const row of weekly) {
    const key = `${row.fullName.toLowerCase().replace(/[^a-z0-9]/g, "")}:${row.position}:${row.team}:${row.gameId}`;
    fallbackPlayers.set(
      key,
      fallbackPlayers.has(key) ? null : row.nflversePlayerId,
    );
  }
  const snaps = new Map<
    string,
    { offenseSnaps: number; offenseSnapPct: number }
  >();
  for (const row of rows) {
    if (numberValue(row.season) !== season || row.game_type !== "REG") continue;
    const metadata = players.byPfrId.get(row.pfr_player_id);
    const fallbackKey = `${row.player.toLowerCase().replace(/[^a-z0-9]/g, "")}:${row.position}:${row.team}:${row.game_id}`;
    const nflversePlayerId =
      metadata?.nflversePlayerId ?? fallbackPlayers.get(fallbackKey);
    if (!nflversePlayerId) continue;
    snaps.set(`${nflversePlayerId}:${row.game_id}`, {
      offenseSnaps: numberValue(row.offense_snaps),
      offenseSnapPct: numberValue(row.offense_pct),
    });
  }
  return snaps;
}

export function parseNflverseRedZoneUsage(
  csv: string,
): Map<string, { carries: number; targets: number }> {
  const rows = parseCsv(csv, [
    "game_id",
    "season_type",
    "yardline_100",
    "pass_attempt",
    "rush_attempt",
    "receiver_player_id",
    "rusher_player_id",
    "two_point_attempt",
    "qb_kneel",
  ]);
  const usage = new Map<string, { carries: number; targets: number }>();
  const increment = (playerId: string, gameId: string, field: "carries" | "targets") => {
    if (!playerId) return;
    const key = `${playerId}:${gameId}`;
    const current = usage.get(key) ?? { carries: 0, targets: 0 };
    usage.set(key, { ...current, [field]: current[field] + 1 });
  };
  for (const row of rows) {
    if (
      row.season_type !== "REG" ||
      numberValue(row.yardline_100) > 20 ||
      numberValue(row.two_point_attempt) === 1
    ) {
      continue;
    }
    if (numberValue(row.pass_attempt) === 1) {
      increment(row.receiver_player_id, row.game_id, "targets");
    }
    if (
      numberValue(row.rush_attempt) === 1 &&
      numberValue(row.qb_kneel) !== 1
    ) {
      increment(row.rusher_player_id, row.game_id, "carries");
    }
  }
  return usage;
}

export async function fetchNflverseTextAsset(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const parsedUrl = new URL(url);
  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.hostname !== "github.com" ||
    !parsedUrl.pathname.startsWith("/nflverse/nflverse-data/releases/download/")
  ) {
    throw new Error(`Not an allowed nflverse release URL: ${url}`);
  }
  const response = await fetchImpl(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`nflverse request failed with ${response.status} ${response.statusText}`);
  }
  const compressed = Buffer.from(await response.arrayBuffer());
  if (compressed.length > MAX_COMPRESSED_BYTES) {
    throw new Error(`nflverse asset exceeds ${MAX_COMPRESSED_BYTES} compressed bytes`);
  }
  return gunzipSync(compressed).toString("utf8");
}

export function nflverseAssetUrls(season: number) {
  const release = "https://github.com/nflverse/nflverse-data/releases/download";
  return {
    weeklyStats: `${release}/stats_player/stats_player_week_${season}.csv.gz`,
    snapCounts: `${release}/snap_counts/snap_counts_${season}.csv.gz`,
    playByPlay: `${release}/pbp/play_by_play_${season}.csv.gz`,
    players: `${release}/players_components/players.csv.gz`,
    timestamp: `${release}/stats_player/timestamp.json`,
  };
}

function parseNflverseTimestamp(value: string): string {
  const normalized = value
    .replace(/ EDT$/, " -04:00")
    .replace(/ EST$/, " -05:00");
  const timestamp = new Date(normalized);
  if (Number.isNaN(timestamp.getTime())) {
    throw new Error(`Invalid nflverse source timestamp: ${value}`);
  }
  return timestamp.toISOString();
}

export async function loadNflverseSeasonData(
  season: number,
  fetchImpl: typeof fetch = fetch,
) {
  const urls = nflverseAssetUrls(season);
  const [weeklyCsv, snapCsv, pbpCsv, playersCsv, timestampResponse] =
    await Promise.all([
      fetchNflverseTextAsset(urls.weeklyStats, fetchImpl),
      fetchNflverseTextAsset(urls.snapCounts, fetchImpl),
      fetchNflverseTextAsset(urls.playByPlay, fetchImpl),
      fetchNflverseTextAsset(urls.players, fetchImpl),
      fetchImpl(urls.timestamp, { cache: "no-store" }),
    ]);
  if (!timestampResponse.ok) {
    throw new Error(
      `nflverse timestamp request failed with ${timestampResponse.status}`,
    );
  }
  const timestampPayload = (await timestampResponse.json()) as {
    last_updated?: unknown;
  };
  if (typeof timestampPayload.last_updated !== "string") {
    throw new Error("nflverse timestamp payload is missing last_updated");
  }
  const weekly = parseNflverseWeeklyStats(weeklyCsv, season);
  const players = parseNflversePlayerMetadata(playersCsv);
  return {
    season,
    weekly,
    players,
    snapsByPlayerGame: parseNflverseSnapCounts(
      snapCsv,
      season,
      players,
      weekly,
    ),
    redZoneByPlayerGame: parseNflverseRedZoneUsage(pbpCsv),
    sourceUpdatedAt: parseNflverseTimestamp(timestampPayload.last_updated),
    sourceUrls: urls,
  };
}
