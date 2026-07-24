import Link from "next/link";

import {
  isScoringFormatAvailable,
  type AdpProvider,
  type AdpScoringFormat,
  type AdpView,
} from "../../lib/adp-view";

const providers: Array<{ provider: AdpProvider; label: string }> = [
  { provider: "sleeper", label: "Sleeper" },
  { provider: "espn", label: "ESPN" },
  { provider: "underdog", label: "Underdog" },
];
const scoringFormats: Array<{
  scoringFormat: AdpScoringFormat;
  label: string;
}> = [
  { scoringFormat: "half_ppr", label: "Half-PPR" },
  { scoringFormat: "ppr", label: "PPR" },
];

const controlClass =
  "rounded-md px-4 py-2 text-sm font-semibold transition-colors";
const selectedClass = "bg-indigo-600 text-white";
const availableClass = "text-slate-600 hover:bg-slate-100 hover:text-slate-950";
const unavailableClass = "cursor-not-allowed text-slate-300";

function viewHref(provider: AdpProvider, scoringFormat: AdpScoringFormat) {
  const supportedFormat =
    provider === "espn"
      ? "ppr"
      : provider === "underdog"
        ? "half_ppr"
        : scoringFormat;
  return `/?provider=${provider}&format=${supportedFormat}`;
}

export function AdpNavigation({ view }: { view: AdpView }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
      <nav
        aria-label="ADP provider"
        className="inline-flex w-fit rounded-lg border border-slate-200 bg-white p-1 shadow-sm"
      >
        {providers.map((option) => {
          const isSelected = view.provider === option.provider;
          return (
            <Link
              aria-current={isSelected ? "page" : undefined}
              className={`${controlClass} ${isSelected ? selectedClass : availableClass}`}
              href={viewHref(option.provider, view.scoringFormat)}
              key={option.provider}
            >
              {option.label}
            </Link>
          );
        })}
      </nav>

      <nav
        aria-label="Scoring format"
        className="inline-flex w-fit rounded-lg border border-slate-200 bg-white p-1 shadow-sm"
      >
        {scoringFormats.map((option) => {
          const isAvailable = isScoringFormatAvailable(
            view.provider,
            option.scoringFormat,
          );
          const isSelected = view.scoringFormat === option.scoringFormat;
          if (!isAvailable) {
            return (
              <span
                aria-disabled="true"
                className={`${controlClass} ${unavailableClass}`}
                key={option.scoringFormat}
                title={`${option.label} is not available from ${view.providerLabel}`}
              >
                {option.label}
              </span>
            );
          }

          return (
            <Link
              aria-current={isSelected ? "page" : undefined}
              className={`${controlClass} ${isSelected ? selectedClass : availableClass}`}
              href={viewHref(view.provider, option.scoringFormat)}
              key={option.scoringFormat}
            >
              {option.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
