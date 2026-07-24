export type AdpScoringFormat = "half_ppr" | "ppr";
export type AdpProvider = "sleeper" | "espn" | "underdog";

export interface AdpView {
  provider: AdpProvider;
  providerLabel: "Sleeper" | "ESPN" | "Underdog";
  scoringFormat: AdpScoringFormat;
  sourceSlug:
    | "sleeper-half-ppr"
    | "sleeper-ppr"
    | "espn-fsp"
    | "underdog-half-ppr";
  label: "Half-PPR" | "PPR";
  attribution: string;
}

const HALF_PPR_VIEW: AdpView = {
  provider: "sleeper",
  providerLabel: "Sleeper",
  scoringFormat: "half_ppr",
  sourceSlug: "sleeper-half-ppr",
  label: "Half-PPR",
  attribution: "Sleeper Half-PPR projections API",
};

const PPR_VIEW: AdpView = {
  provider: "sleeper",
  providerLabel: "Sleeper",
  scoringFormat: "ppr",
  sourceSlug: "sleeper-ppr",
  label: "PPR",
  attribution: "Sleeper PPR projections API",
};

const ESPN_PPR_VIEW: AdpView = {
  provider: "espn",
  providerLabel: "ESPN",
  scoringFormat: "ppr",
  sourceSlug: "espn-fsp",
  label: "PPR",
  attribution: "ESPN ADP via Fantasy Six Pack and Google Sheets",
};

const UNDERDOG_HALF_PPR_VIEW: AdpView = {
  provider: "underdog",
  providerLabel: "Underdog",
  scoringFormat: "half_ppr",
  sourceSlug: "underdog-half-ppr",
  label: "Half-PPR",
  attribution: "Underdog NFL Best Ball public rankings API",
};

export function isScoringFormatAvailable(
  provider: AdpProvider,
  scoringFormat: AdpScoringFormat,
): boolean {
  return (
    provider === "sleeper" ||
    (provider === "espn" && scoringFormat === "ppr") ||
    (provider === "underdog" && scoringFormat === "half_ppr")
  );
}

export function resolveAdpView(
  providerOrFormat: string | string[] | undefined,
  format?: string | string[] | undefined,
): AdpView {
  const selectedProvider = Array.isArray(providerOrFormat)
    ? providerOrFormat[0]
    : providerOrFormat;
  if (selectedProvider === "espn") {
    return ESPN_PPR_VIEW;
  }
  if (selectedProvider === "underdog") {
    return UNDERDOG_HALF_PPR_VIEW;
  }

  const selectedFormat = Array.isArray(format)
    ? format[0]
    : format ?? selectedProvider;
  return selectedFormat === "ppr" ? PPR_VIEW : HALF_PPR_VIEW;
}
