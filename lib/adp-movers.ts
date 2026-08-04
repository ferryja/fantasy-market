import type { LatestAdpRow } from "./supabase";

export type AdpMoverMode = "normal" | "risers" | "fallers";
export type AdpMoverWindow = "24h" | "3d" | "7d" | "1m";

export interface AdpMoverRow extends LatestAdpRow {
  currentAdp: number;
  previousAdp: number;
  adpChange: number;
}

export const ADP_MOVER_WINDOWS: Array<{
  value: AdpMoverWindow;
  label: string;
  milliseconds: number;
}> = [
  { value: "24h", label: "24 hours", milliseconds: 24 * 60 * 60 * 1_000 },
  { value: "3d", label: "3 days", milliseconds: 3 * 24 * 60 * 60 * 1_000 },
  { value: "7d", label: "7 days", milliseconds: 7 * 24 * 60 * 60 * 1_000 },
  { value: "1m", label: "1 month", milliseconds: 30 * 24 * 60 * 60 * 1_000 },
];

export function resolveAdpMoverMode(
  value: string | string[] | undefined,
): AdpMoverMode {
  const selected = Array.isArray(value) ? value[0] : value;
  return selected === "risers" || selected === "fallers" ? selected : "normal";
}

export function resolveAdpMoverWindow(
  value: string | string[] | undefined,
): AdpMoverWindow {
  const selected = Array.isArray(value) ? value[0] : value;
  return ADP_MOVER_WINDOWS.some((window) => window.value === selected)
    ? (selected as AdpMoverWindow)
    : "24h";
}

export function buildAdpMovers(
  latestRows: LatestAdpRow[],
  baselineRows: LatestAdpRow[],
  mode: Exclude<AdpMoverMode, "normal">,
): AdpMoverRow[] {
  const baselineByPlayer = new Map(
    baselineRows.map((row) => [row.playerId, row.adp]),
  );

  return latestRows
    .flatMap((row) => {
      const previousAdp = baselineByPlayer.get(row.playerId);
      if (previousAdp === undefined) return [];
      const adpChange = previousAdp - row.adp;
      if (mode === "risers" ? adpChange <= 0 : adpChange >= 0) return [];
      return [{
        ...row,
        currentAdp: row.adp,
        previousAdp,
        adpChange,
      }];
    })
    .sort((left, right) =>
      mode === "risers"
        ? right.adpChange - left.adpChange
        : left.adpChange - right.adpChange,
    );
}
