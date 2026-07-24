const UNDERDOG_STATS_BASE_URL = "https://stats.underdogfantasy.com/v1";
const NFL_POSITIONS = new Set(["QB", "RB", "WR", "TE"]);
const STANDARD_DRAFT_TEAM_COUNT = 12;

export interface UnderdogAdpEntry {
  underdogPlayerId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  position: string;
  team: string | null;
  adp: number;
  season: number;
  scoringFormat: "half_ppr";
  sourceUpdatedAt: null;
}

interface FetchUnderdogAdpOptions {
  season: number;
  fetchImpl?: typeof fetch;
}

interface UnderdogSlate {
  id: string;
  best_ball: boolean;
  contest_style_ids: string[];
  sport_id: string;
  title: string;
}

interface UnderdogContestStyle {
  id: string;
  best_ball: boolean;
  name: string;
  rounds: number;
  scoring_type_id: string;
  sport_id: string;
  status: string;
}

interface UnderdogScoringType {
  id: string;
  display_stats: Array<{
    stats: Array<{ name: string; value: string }>;
  }>;
  sport_id: string;
}

interface UnderdogTeam {
  id: string;
  abbr: string;
  sport_id: string;
}

interface UnderdogPlayer {
  id: string;
  first_name: string;
  last_name: string;
  position_name: string;
  sport_id: string;
  team_id: string | null;
}

interface UnderdogAppearance {
  player_id: string;
  projection: { adp?: string | number | null } | null;
}

async function fetchStatsJson(
  path: string,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  const response = await fetchImpl(`${UNDERDOG_STATS_BASE_URL}${path}`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      `Underdog stats request failed for ${path} with ${response.status} ${response.statusText}`,
    );
  }
  return response.json();
}

function requireArrayProperty<T>(
  payload: unknown,
  property: string,
  path: string,
): T[] {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !Array.isArray((payload as Record<string, unknown>)[property])
  ) {
    throw new Error(`Underdog stats response for ${path} must contain ${property}[]`);
  }
  return (payload as Record<string, T[]>)[property];
}

function receptionPoints(scoringType: UnderdogScoringType): number | null {
  for (const group of scoringType.display_stats ?? []) {
    const reception = (group.stats ?? []).find((stat) => stat.name === "Reception");
    if (reception) {
      const value = Number(reception.value);
      return Number.isFinite(value) ? value : null;
    }
  }
  return null;
}

function parseMeaningfulAdp(value: string | number | null | undefined, limit: number) {
  const adp = typeof value === "number" ? value : Number(value);
  return Number.isFinite(adp) && adp > 0 && adp < limit ? adp : null;
}

export async function fetchUnderdogAdp({
  season,
  fetchImpl = fetch,
}: FetchUnderdogAdpOptions): Promise<UnderdogAdpEntry[]> {
  if (!Number.isInteger(season)) {
    throw new Error("Underdog season must be an integer");
  }

  const [slatesPayload, contestStylesPayload, scoringTypesPayload, teamsPayload] =
    await Promise.all([
      fetchStatsJson("/sports/nfl/slates", fetchImpl),
      fetchStatsJson("/contest_styles", fetchImpl),
      fetchStatsJson("/scoring_types", fetchImpl),
      fetchStatsJson("/teams", fetchImpl),
    ]);

  const slates = requireArrayProperty<UnderdogSlate>(
    slatesPayload,
    "slates",
    "/sports/nfl/slates",
  );
  const title = `${season} Season`;
  const slate = slates.find(
    (candidate) =>
      candidate.title === title &&
      candidate.best_ball === true &&
      candidate.sport_id === "NFL",
  );
  if (!slate) {
    throw new Error(`Underdog slate not found: "${title}"`);
  }

  const contestStyles = requireArrayProperty<UnderdogContestStyle>(
    contestStylesPayload,
    "contest_styles",
    "/contest_styles",
  );
  const contestStyle = contestStyles.find(
    (candidate) =>
      slate.contest_style_ids.includes(candidate.id) &&
      candidate.best_ball === true &&
      candidate.sport_id === "NFL" &&
      candidate.status === "active",
  );
  if (!contestStyle) {
    throw new Error(`Underdog active NFL Best Ball contest style not found for ${title}`);
  }

  const scoringTypes = requireArrayProperty<UnderdogScoringType>(
    scoringTypesPayload,
    "scoring_types",
    "/scoring_types",
  );
  const scoringType = scoringTypes.find(
    (candidate) => candidate.id === contestStyle.scoring_type_id,
  );
  if (!scoringType) {
    throw new Error(
      `Underdog scoring type not found: ${contestStyle.scoring_type_id}`,
    );
  }
  if (receptionPoints(scoringType) !== 0.5) {
    throw new Error(
      "Underdog NFL Best Ball scoring must award 0.5 points per reception",
    );
  }

  if (!Number.isInteger(contestStyle.rounds) || contestStyle.rounds <= 0) {
    throw new Error("Underdog NFL Best Ball contest style has invalid rounds");
  }
  const meaningfulAdpLimit = contestStyle.rounds * STANDARD_DRAFT_TEAM_COUNT;

  const teams = requireArrayProperty<UnderdogTeam>(
    teamsPayload,
    "teams",
    "/teams",
  );
  const teamById = new Map(
    teams
      .filter((team) => team.sport_id === "NFL")
      .map((team) => [team.id, team.abbr]),
  );

  const playersPath = `/slates/${slate.id}/players`;
  const appearancesPath = `/slates/${slate.id}/scoring_types/${scoringType.id}/appearances`;
  const [playersPayload, appearancesPayload] = await Promise.all([
    fetchStatsJson(playersPath, fetchImpl),
    fetchStatsJson(appearancesPath, fetchImpl),
  ]);
  const players = requireArrayProperty<UnderdogPlayer>(
    playersPayload,
    "players",
    playersPath,
  );
  const appearances = requireArrayProperty<UnderdogAppearance>(
    appearancesPayload,
    "appearances",
    appearancesPath,
  );
  const playerById = new Map(players.map((player) => [player.id, player]));

  const entries: UnderdogAdpEntry[] = [];
  const seenPlayerIds = new Set<string>();
  for (const appearance of appearances) {
    const player = playerById.get(appearance.player_id);
    if (
      !player ||
      player.sport_id !== "NFL" ||
      !NFL_POSITIONS.has(player.position_name) ||
      !player.first_name?.trim() ||
      !player.last_name?.trim()
    ) {
      continue;
    }
    const adp = parseMeaningfulAdp(
      appearance.projection?.adp,
      meaningfulAdpLimit,
    );
    if (adp === null) {
      continue;
    }
    if (seenPlayerIds.has(player.id)) {
      throw new Error(`Underdog returned duplicate ranked player ${player.id}`);
    }
    seenPlayerIds.add(player.id);

    const firstName = player.first_name.trim();
    const lastName = player.last_name.trim();
    entries.push({
      underdogPlayerId: player.id,
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`,
      position: player.position_name,
      team: player.team_id ? (teamById.get(player.team_id) ?? null) : null,
      adp,
      season,
      scoringFormat: "half_ppr",
      sourceUpdatedAt: null,
    });
  }

  return entries.sort((left, right) => left.adp - right.adp);
}
