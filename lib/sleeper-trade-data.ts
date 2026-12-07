import type {
  TradePlayerInput,
  TradePosition,
  TradeScoringFormat,
} from "./trade-value";

const PLAYER_URL = "https://api.sleeper.app/v1/players/nfl";
const STATE_URL = "https://api.sleeper.app/v1/state/nfl";
const PROJECTION_URL = "https://api.sleeper.com/projections/nfl";

const SCORING_FIELDS: Record<TradeScoringFormat, string> = {
  standard: "pts_std",
  half_ppr: "pts_half_ppr",
  ppr: "pts_ppr",
};
const ADP_FIELDS: Record<TradeScoringFormat, string> = {
  standard: "adp_std",
  half_ppr: "adp_half_ppr",
  ppr: "adp_ppr",
};
const VALID_POSITIONS = new Set(["QB", "RB", "WR", "TE", "K", "DEF"]);

export interface SleeperProjection {
  player_id?: unknown;
  stats?: unknown;
  updated_at?: unknown;
  last_modified?: unknown;
}

interface SleeperPlayer {
  player_id?: unknown;
  full_name?: unknown;
  first_name?: unknown;
  last_name?: unknown;
  position?: unknown;
  team?: unknown;
  active?: unknown;
  age?: unknown;
  injury_status?: unknown;
}

interface BuildTradePlayerPoolInput {
  players: Record<string, SleeperPlayer>;
  seasonProjections: SleeperProjection[];
  weeklyProjections: SleeperProjection[][];
}

export interface SleeperTradeData {
  players: TradePlayerInput[];
  projectionBasis: "remaining_weeks" | "full_season";
  projectionWeeks: number[];
  sourceUpdatedAt: string | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizeInjuryStatus(value: unknown): string | null {
  const status = text(value);
  return status && !["na", "n/a", "none", "healthy"].includes(status.toLowerCase())
    ? status
    : null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function adpNumber(value: unknown): number | null {
  const adp = finiteNumber(value);
  return adp !== null && adp > 0 && adp < 999 ? adp : null;
}

function normalizePosition(value: unknown): TradePosition | null {
  const position = text(value);
  if (!position || !VALID_POSITIONS.has(position)) return null;
  return position === "DEF" ? "DST" : (position as TradePosition);
}

function projectionMap(rows: SleeperProjection[]): Map<string, SleeperProjection> {
  const result = new Map<string, SleeperProjection>();
  for (const row of rows) {
    const playerId = text(row.player_id);
    if (playerId) result.set(playerId, row);
  }
  return result;
}

function summedProjection(
  playerId: string,
  weeklyMaps: Map<string, SleeperProjection>[],
  scoringFormat: TradeScoringFormat,
): number | null {
  let total = 0;
  let observations = 0;
  for (const week of weeklyMaps) {
    const stats = record(week.get(playerId)?.stats);
    const points = finiteNumber(stats?.[SCORING_FIELDS[scoringFormat]]);
    if (points !== null) {
      total += points;
      observations += 1;
    }
  }
  return observations > 0 ? Math.round(total * 100) / 100 : null;
}

export function buildTradePlayerPool({
  players,
  seasonProjections,
  weeklyProjections,
}: BuildTradePlayerPoolInput): TradePlayerInput[] {
  const seasonByPlayer = projectionMap(seasonProjections);
  const weeksByPlayer = weeklyProjections.map(projectionMap);
  const result: TradePlayerInput[] = [];

  for (const [payloadId, player] of Object.entries(players)) {
    if (player.active === false) continue;
    const playerId = text(player.player_id) ?? payloadId;
    const fullName =
      text(player.full_name) ??
      [text(player.first_name), text(player.last_name)].filter(Boolean).join(" ");
    const position = normalizePosition(player.position);
    if (!playerId || !fullName || !position) continue;
    const seasonStats = record(seasonByPlayer.get(playerId)?.stats);
    const projectedPoints = Object.fromEntries(
      (Object.keys(SCORING_FIELDS) as TradeScoringFormat[]).map((format) => [
        format,
        summedProjection(playerId, weeksByPlayer, format),
      ]),
    ) as Record<TradeScoringFormat, number | null>;
    const adp = Object.fromEntries(
      (Object.keys(ADP_FIELDS) as TradeScoringFormat[]).map((format) => [
        format,
        adpNumber(seasonStats?.[ADP_FIELDS[format]]),
      ]),
    ) as Record<TradeScoringFormat, number | null>;

    const injuryStatus = normalizeInjuryStatus(player.injury_status);
    const team = text(player.team);
    const hasMarketData =
      Object.values(projectedPoints).some((value) => value !== null) ||
      Object.values(adp).some((value) => value !== null && value <= 300);
    if (!team && !injuryStatus && !hasMarketData) continue;

    result.push({
      playerId,
      firstName: text(player.first_name) ?? fullName,
      lastName: text(player.last_name) ?? "-",
      fullName,
      position,
      team,
      age: finiteNumber(player.age),
      injuryStatus,
      headshotUrl: `https://sleepercdn.com/content/nfl/players/${encodeURIComponent(playerId)}.jpg`,
      projectedPoints,
      adp,
    });
  }

  return result.sort(
    (left, right) =>
      (left.adp.ppr ?? Number.POSITIVE_INFINITY) -
        (right.adp.ppr ?? Number.POSITIVE_INFINITY) ||
      left.fullName.localeCompare(right.fullName),
  );
}

async function fetchJson(
  url: string,
  label: string,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  const response = await fetchImpl(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`${label} request failed with ${response.status} ${response.statusText}`.trim());
  }
  return response.json();
}

function sourceUpdatedAt(rows: SleeperProjection[][]): string | null {
  const timestamps = rows
    .flat()
    .flatMap((row) => [row.updated_at, row.last_modified])
    .map((value) => (typeof value === "string" || typeof value === "number" ? new Date(value) : null))
    .filter((value): value is Date => value !== null && !Number.isNaN(value.getTime()))
    .sort((left, right) => right.getTime() - left.getTime());
  return timestamps[0]?.toISOString() ?? null;
}

export async function fetchSleeperTradeData({
  season,
  fetchImpl = fetch,
}: {
  season: number;
  fetchImpl?: typeof fetch;
}): Promise<SleeperTradeData> {
  if (!Number.isInteger(season) || season < 2000 || season > 2100) {
    throw new Error(`Invalid NFL season: ${season}`);
  }
  const statePayload = await fetchJson(
    STATE_URL,
    "Sleeper NFL state",
    fetchImpl,
  );
  const state = record(statePayload);
  if (!state) throw new Error("Sleeper NFL state response must be an object");
  const currentWeek = finiteNumber(state.week);
  const isCurrentRegularSeason =
    String(state.season) === String(season) &&
    state.season_type === "regular" &&
    currentWeek !== null &&
    currentWeek >= 1 &&
    currentWeek <= 18;
  const projectionWeeks = isCurrentRegularSeason
    ? Array.from({ length: 19 - currentWeek }, (_, index) => currentWeek + index)
    : [];

  const seasonUrl = `${PROJECTION_URL}/${season}?season_type=regular&order_by=pts_ppr`;
  const [playersPayload, seasonPayload, ...weekPayloads] = await Promise.all([
    fetchJson(PLAYER_URL, "Sleeper players", fetchImpl),
    fetchJson(seasonUrl, "Sleeper season projections", fetchImpl),
    ...projectionWeeks.map((week) =>
      fetchJson(
        `${PROJECTION_URL}/${season}/${week}?season_type=regular&order_by=pts_ppr`,
        `Sleeper week ${week} projections`,
        fetchImpl,
      ),
    ),
  ]);
  const players = record(playersPayload);
  if (!players) throw new Error("Sleeper players response must be an object");
  if (!Array.isArray(seasonPayload)) {
    throw new Error("Sleeper season projections response must be an array");
  }
  if (weekPayloads.some((payload) => !Array.isArray(payload))) {
    throw new Error("Sleeper weekly projections response must be an array");
  }
  const seasonProjections = seasonPayload as SleeperProjection[];
  const weeklyProjections = (isCurrentRegularSeason
    ? weekPayloads
    : [seasonPayload]) as SleeperProjection[][];

  return {
    players: buildTradePlayerPool({
      players: players as Record<string, SleeperPlayer>,
      seasonProjections,
      weeklyProjections,
    }),
    projectionBasis: isCurrentRegularSeason ? "remaining_weeks" : "full_season",
    projectionWeeks,
    sourceUpdatedAt: sourceUpdatedAt([seasonProjections, ...weeklyProjections]),
  };
}
