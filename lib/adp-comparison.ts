import type { LatestAdpRow } from "./supabase";

export interface AdpComparisonRow extends LatestAdpRow {
  baseAdp: number | null;
  comparisonAdp: number | null;
  gap: number | null;
}

export function buildAdpComparison(
  baseRows: LatestAdpRow[],
  comparisonRows: LatestAdpRow[],
): AdpComparisonRow[] {
  const comparisonByPlayer = new Map(
    comparisonRows.map((row) => [row.playerId, row]),
  );
  const basePlayerIds = new Set(baseRows.map((row) => row.playerId));

  const matchedBaseRows = baseRows.map((baseRow) => {
    const comparisonRow = comparisonByPlayer.get(baseRow.playerId);
    return {
      ...baseRow,
      baseAdp: baseRow.adp,
      comparisonAdp: comparisonRow?.adp ?? null,
      gap: comparisonRow ? comparisonRow.adp - baseRow.adp : null,
    };
  });

  const comparisonOnlyRows = comparisonRows
    .filter((row) => !basePlayerIds.has(row.playerId))
    .map((row) => ({
      ...row,
      baseAdp: null,
      comparisonAdp: row.adp,
      gap: null,
    }));

  return [...matchedBaseRows, ...comparisonOnlyRows];
}

export type GapSort = "value" | "fade" | null;

export function resolveGapSort(
  value: string | string[] | undefined,
): GapSort {
  const selected = Array.isArray(value) ? value[0] : value;
  return selected === "value" || selected === "fade" ? selected : null;
}

export function sortAdpComparison(
  rows: AdpComparisonRow[],
  sort: GapSort,
): AdpComparisonRow[] {
  if (!sort) {
    return rows;
  }

  return [...rows].sort((left, right) => {
    if (left.gap === null) return right.gap === null ? 0 : 1;
    if (right.gap === null) return -1;
    return sort === "value" ? right.gap - left.gap : left.gap - right.gap;
  });
}

export function getGapMagnitude(rows: AdpComparisonRow[]): number {
  return Math.max(
    0,
    ...rows.map((row) => Math.abs(row.gap ?? 0)),
  );
}

export function getGapColor(
  gap: number,
  maximumMagnitude: number,
): { backgroundColor: string; color: string } {
  if (gap === 0 || maximumMagnitude <= 0) {
    return {
      backgroundColor: "hsl(215 16% 94%)",
      color: "hsl(215 20% 35%)",
    };
  }

  const intensity = Math.min(Math.abs(gap) / maximumMagnitude, 1);
  const hue = gap > 0 ? 145 : 0;
  const saturation = Math.round(22 + 60 * intensity);
  const lightness = Math.round(94 - (gap > 0 ? 56 : 48) * intensity);

  return {
    backgroundColor: `hsl(${hue} ${saturation}% ${lightness}%)`,
    color: intensity >= 0.55 ? "white" : `hsl(${hue} 55% 25%)`,
  };
}
