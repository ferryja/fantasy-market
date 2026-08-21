export type Conference = "AFC" | "NFC";
export type DivisionName = "East" | "North" | "South" | "West";
export type DivisionId =
  | "afc-east"
  | "afc-north"
  | "afc-south"
  | "afc-west"
  | "nfc-east"
  | "nfc-north"
  | "nfc-south"
  | "nfc-west";

export interface NflTeam {
  id: string;
  name: string;
  color: string;
}

export interface NflDivision {
  id: DivisionId;
  conference: Conference;
  name: DivisionName;
  teams: readonly NflTeam[];
}

export type DivisionPredictions = Record<DivisionId, string[]>;

export const NFL_DIVISIONS: readonly NflDivision[] = [
  {
    id: "afc-east",
    conference: "AFC",
    name: "East",
    teams: [
      { id: "BUF", name: "Buffalo Bills", color: "#00338d" },
      { id: "MIA", name: "Miami Dolphins", color: "#008e97" },
      { id: "NE", name: "New England Patriots", color: "#c60c30" },
      { id: "NYJ", name: "New York Jets", color: "#125740" },
    ],
  },
  {
    id: "afc-north",
    conference: "AFC",
    name: "North",
    teams: [
      { id: "BAL", name: "Baltimore Ravens", color: "#241773" },
      { id: "CIN", name: "Cincinnati Bengals", color: "#fb4f14" },
      { id: "CLE", name: "Cleveland Browns", color: "#ff3c00" },
      { id: "PIT", name: "Pittsburgh Steelers", color: "#ffb612" },
    ],
  },
  {
    id: "afc-south",
    conference: "AFC",
    name: "South",
    teams: [
      { id: "HOU", name: "Houston Texans", color: "#03202f" },
      { id: "IND", name: "Indianapolis Colts", color: "#002c5f" },
      { id: "JAX", name: "Jacksonville Jaguars", color: "#006778" },
      { id: "TEN", name: "Tennessee Titans", color: "#4b92db" },
    ],
  },
  {
    id: "afc-west",
    conference: "AFC",
    name: "West",
    teams: [
      { id: "DEN", name: "Denver Broncos", color: "#fb4f14" },
      { id: "KC", name: "Kansas City Chiefs", color: "#e31837" },
      { id: "LAC", name: "Los Angeles Chargers", color: "#0080c6" },
      { id: "LV", name: "Las Vegas Raiders", color: "#a5acaf" },
    ],
  },
  {
    id: "nfc-east",
    conference: "NFC",
    name: "East",
    teams: [
      { id: "DAL", name: "Dallas Cowboys", color: "#003594" },
      { id: "NYG", name: "New York Giants", color: "#0b2265" },
      { id: "PHI", name: "Philadelphia Eagles", color: "#004c54" },
      { id: "WAS", name: "Washington Commanders", color: "#5a1414" },
    ],
  },
  {
    id: "nfc-north",
    conference: "NFC",
    name: "North",
    teams: [
      { id: "CHI", name: "Chicago Bears", color: "#0b162a" },
      { id: "DET", name: "Detroit Lions", color: "#0076b6" },
      { id: "GB", name: "Green Bay Packers", color: "#203731" },
      { id: "MIN", name: "Minnesota Vikings", color: "#4f2683" },
    ],
  },
  {
    id: "nfc-south",
    conference: "NFC",
    name: "South",
    teams: [
      { id: "ATL", name: "Atlanta Falcons", color: "#a71930" },
      { id: "CAR", name: "Carolina Panthers", color: "#0085ca" },
      { id: "NO", name: "New Orleans Saints", color: "#d3bc8d" },
      { id: "TB", name: "Tampa Bay Buccaneers", color: "#d50a0a" },
    ],
  },
  {
    id: "nfc-west",
    conference: "NFC",
    name: "West",
    teams: [
      { id: "ARI", name: "Arizona Cardinals", color: "#97233f" },
      { id: "LAR", name: "Los Angeles Rams", color: "#003594" },
      { id: "SF", name: "San Francisco 49ers", color: "#aa0000" },
      { id: "SEA", name: "Seattle Seahawks", color: "#002244" },
    ],
  },
] as const;

export const DEFAULT_DIVISION_PREDICTIONS = Object.fromEntries(
  NFL_DIVISIONS.map((division) => [
    division.id,
    division.teams.map((team) => team.id),
  ]),
) as DivisionPredictions;

export function moveTeam(
  predictions: DivisionPredictions,
  divisionId: DivisionId,
  teamId: string,
  direction: -1 | 1,
): DivisionPredictions {
  const current = predictions[divisionId];
  const from = current.indexOf(teamId);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= current.length) {
    return predictions;
  }
  const nextDivision = [...current];
  [nextDivision[from], nextDivision[to]] = [nextDivision[to], nextDivision[from]];
  return { ...predictions, [divisionId]: nextDivision };
}

export function encodePredictions(predictions: DivisionPredictions): string {
  return NFL_DIVISIONS.map((division) =>
    predictions[division.id].join(","),
  ).join("|");
}

export function decodePredictions(value: string | null | undefined): DivisionPredictions | null {
  if (!value) {
    return null;
  }
  const groups = value.split("|");
  if (groups.length !== NFL_DIVISIONS.length) {
    return null;
  }
  const decoded = {} as DivisionPredictions;
  for (let index = 0; index < NFL_DIVISIONS.length; index += 1) {
    const division = NFL_DIVISIONS[index];
    const supplied = groups[index].split(",");
    const expected = division.teams.map((team) => team.id);
    if (
      supplied.length !== expected.length ||
      new Set(supplied).size !== supplied.length ||
      !supplied.every((teamId) => expected.includes(teamId))
    ) {
      return null;
    }
    decoded[division.id] = supplied;
  }
  return decoded;
}

export function findTeam(division: NflDivision, teamId: string): NflTeam {
  const team = division.teams.find((candidate) => candidate.id === teamId);
  if (!team) {
    throw new Error(`Unknown ${division.id} team: ${teamId}`);
  }
  return team;
}

export function teamLogoUrl(teamId: string): string {
  return `https://a.espncdn.com/i/teamlogos/nfl/500/${teamId.toLowerCase()}.png`;
}

export function buildPredictionShareUrl(
  baseUrl: string,
  predictions: DivisionPredictions,
  sharedAt: string,
): string {
  const url = new URL(baseUrl);
  url.search = "";
  url.searchParams.set("p", encodePredictions(predictions));
  url.searchParams.set("sharedAt", sharedAt);
  return url.toString();
}

export function formatPredictionTimestamp(
  timestamp: string,
  timeZone?: string,
): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(timestamp));
}
