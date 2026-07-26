import type { AdpComparisonRow } from "./adp-comparison";
import type { LatestAdpRow } from "./supabase";

export interface ConsensusAdpRow extends AdpComparisonRow {
  averageAdp: number | null;
  averageSourceCount: number;
}

function getAverage(
  playerId: string,
  rowsBySource: Array<Map<string, LatestAdpRow>>,
) {
  const values = rowsBySource.flatMap((rows) => {
    const row = rows.get(playerId);
    return row ? [row.adp] : [];
  });
  return {
    averageAdp:
      values.length === 0
        ? null
        : values.reduce((total, value) => total + value, 0) / values.length,
    averageSourceCount: values.length,
  };
}

export function buildConsensusAdp(
  rows: AdpComparisonRow[],
  selectedSourceRows: LatestAdpRow[][],
): ConsensusAdpRow[] {
  const rowsBySource = selectedSourceRows.map(
    (sourceRows) => new Map(sourceRows.map((row) => [row.playerId, row])),
  );
  const seenPlayerIds = new Set(rows.map((row) => row.playerId));
  const result: ConsensusAdpRow[] = rows.map((row) => ({
    ...row,
    ...getAverage(row.playerId, rowsBySource),
  }));

  for (const sourceRows of selectedSourceRows) {
    for (const row of sourceRows) {
      if (seenPlayerIds.has(row.playerId)) continue;
      seenPlayerIds.add(row.playerId);
      result.push({
        ...row,
        baseAdp: null,
        comparisonAdp: null,
        gap: null,
        ...getAverage(row.playerId, rowsBySource),
      });
    }
  }

  return result;
}

export function resolveAverageSort(
  value: string | string[] | undefined,
): boolean {
  const selected = Array.isArray(value) ? value[0] : value;
  return selected === "adp";
}

export function sortConsensusAdp(
  rows: ConsensusAdpRow[],
): ConsensusAdpRow[] {
  return [...rows].sort((left, right) => {
    if (left.averageAdp === null) return right.averageAdp === null ? 0 : 1;
    if (right.averageAdp === null) return -1;
    return left.averageAdp - right.averageAdp;
  });
}
