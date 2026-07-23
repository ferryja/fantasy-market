export type SleeperScoringFormat = "half_ppr" | "ppr" | "standard";
export type FantasyPosition = "QB" | "RB" | "WR" | "TE";

export interface SleeperAdpEntry {
  sleeperPlayerId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  position: FantasyPosition;
  team: string | null;
  adp: number;
  season: number;
  scoringFormat: SleeperScoringFormat;
  sourceUpdatedAt: string | null;
}

export interface FetchSleeperAdpOptions {
  season: number;
  scoringFormat?: SleeperScoringFormat;
  fetchImpl?: typeof fetch;
}

const SLEEPER_PROJECTIONS_URL = "https://api.sleeper.com/projections/nfl";
const VALID_POSITIONS = new Set<FantasyPosition>(["QB", "RB", "WR", "TE"]);
const ADP_FIELDS: Record<SleeperScoringFormat, string> = {
  half_ppr: "adp_half_ppr",
  ppr: "adp_ppr",
  standard: "adp_std",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asSourceTimestamp(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const date = new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeProjection(
  value: unknown,
  season: number,
  scoringFormat: SleeperScoringFormat,
): SleeperAdpEntry | null {
  if (!isRecord(value) || !isRecord(value.player) || !isRecord(value.stats)) {
    return null;
  }

  const sleeperPlayerId = asNonEmptyString(value.player_id);
  const firstName = asNonEmptyString(value.player.first_name);
  const lastName = asNonEmptyString(value.player.last_name);
  const positionValue = asNonEmptyString(value.player.position);
  const adp = value.stats[ADP_FIELDS[scoringFormat]];

  if (
    !sleeperPlayerId ||
    !firstName ||
    !lastName ||
    !positionValue ||
    !VALID_POSITIONS.has(positionValue as FantasyPosition) ||
    typeof adp !== "number" ||
    !Number.isFinite(adp) ||
    adp <= 0 ||
    adp >= 999
  ) {
    return null;
  }

  return {
    sleeperPlayerId,
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    position: positionValue as FantasyPosition,
    team: asNonEmptyString(value.player.team),
    adp,
    season,
    scoringFormat,
    sourceUpdatedAt: asSourceTimestamp(value.updated_at ?? value.last_modified),
  };
}

export async function fetchSleeperAdp({
  season,
  scoringFormat = "half_ppr",
  fetchImpl = fetch,
}: FetchSleeperAdpOptions): Promise<SleeperAdpEntry[]> {
  if (!Number.isInteger(season) || season < 2000 || season > 2100) {
    throw new Error(`Invalid NFL season: ${season}`);
  }

  const adpField = ADP_FIELDS[scoringFormat];
  const url = `${SLEEPER_PROJECTIONS_URL}/${season}?season_type=regular&order_by=${adpField}`;
  const response = await fetchImpl(url, { cache: "no-store" });

  if (!response.ok) {
    throw new Error(
      `Sleeper ADP request failed with ${response.status} ${response.statusText}`,
    );
  }

  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) {
    throw new Error("Sleeper ADP response must be an array");
  }

  return payload
    .map((projection) => normalizeProjection(projection, season, scoringFormat))
    .filter((entry): entry is SleeperAdpEntry => entry !== null)
    .sort((left, right) => left.adp - right.adp);
}
