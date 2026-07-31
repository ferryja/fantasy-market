import type { PlayerGameStat, PlayerSeasonStat, StatsSortKey } from "./player-stats";

type GradeableStat = PlayerSeasonStat | PlayerGameStat;

type Grade = "low usage" | "average usage" | "strong usage" | "not graded";

interface Threshold {
  low: number;
  high: number;
  value: (row: GradeableStat) => number | null;
}

const byPosition = <T>(values: Record<string, T>, position: string): T =>
  values[position] ?? values.RB;

function thresholdFor(row: GradeableStat, key: StatsSortKey): Threshold | null {
  switch (key) {
    case "offenseSnapPct":
      return { low: byPosition({ QB: 0.45, RB: 0.3, WR: 0.4, TE: 0.4 }, row.position), high: byPosition({ QB: 0.85, RB: 0.65, WR: 0.75, TE: 0.75 }, row.position), value: (item) => item.offenseSnapPct };
    case "carryShare":
      return { low: byPosition({ QB: 0.02, RB: 0.2, WR: 0.05, TE: 0.02 }, row.position), high: byPosition({ QB: 0.08, RB: 0.5, WR: 0.2, TE: 0.08 }, row.position), value: (item) => item.carryShare };
    case "targets":
      return { low: byPosition({ QB: 0, RB: 2, WR: 2, TE: 2.5 }, row.position), high: byPosition({ QB: 0, RB: 5, WR: 7, TE: 6 }, row.position), value: (item) => "games" in item ? (item.games ? item.targets / item.games : null) : item.targets };
    case "fantasyPointsPpr":
    case "fantasyPointsPprPerGame":
      return { low: byPosition({ QB: 13, RB: 8, WR: 8, TE: 6 }, row.position), high: byPosition({ QB: 22, RB: 17, WR: 17, TE: 14 }, row.position), value: (item) => "fantasyPointsPprPerGame" in item ? item.fantasyPointsPprPerGame : item.fantasyPointsPpr };
    case "yardsPerCarry":
      return { low: 3.6, high: 5, value: (item) => item.yardsPerCarry };
    default:
      return null;
  }
}

function score(row: GradeableStat, key: StatsSortKey): number | null {
  const threshold = thresholdFor(row, key);
  if (!threshold) return null;
  const value = threshold.value(row);
  if (value === null || threshold.high <= threshold.low) return null;
  return Math.max(-1, Math.min(1, ((value - threshold.low) / (threshold.high - threshold.low)) * 2 - 1));
}

export function getSeasonStatLabel(row: GradeableStat, key: StatsSortKey): Grade {
  const result = score(row, key);
  if (result === null) return "not graded";
  if (result < -0.25) return "low usage";
  if (result > 0.35) return "strong usage";
  return "average usage";
}

export function getSeasonStatColor(row: GradeableStat, key: StatsSortKey): { backgroundColor: string; color: string } {
  const result = score(row, key);
  if (result === null) return { backgroundColor: "transparent", color: "inherit" };
  const red = result < 0 ? 255 : Math.round(255 * (1 - result));
  const green = result > 0 ? 49 : Math.round(190 + 65 * (result + 1));
  return { backgroundColor: `rgba(${red}, ${green}, 90, ${0.12 + Math.abs(result) * 0.28})`, color: result > 0.45 ? "#9af5be" : result < -0.45 ? "#ff9ca8" : "#f7d478" };
}
