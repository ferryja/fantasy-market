export type AdpScoringFormat = "half_ppr" | "ppr";

export interface AdpView {
  scoringFormat: AdpScoringFormat;
  sourceSlug: "sleeper-half-ppr" | "sleeper-ppr";
  label: "Half-PPR" | "PPR";
}

const HALF_PPR_VIEW: AdpView = {
  scoringFormat: "half_ppr",
  sourceSlug: "sleeper-half-ppr",
  label: "Half-PPR",
};

const PPR_VIEW: AdpView = {
  scoringFormat: "ppr",
  sourceSlug: "sleeper-ppr",
  label: "PPR",
};

export function resolveAdpView(
  value: string | string[] | undefined,
): AdpView {
  const selected = Array.isArray(value) ? value[0] : value;
  return selected === "ppr" ? PPR_VIEW : HALF_PPR_VIEW;
}
