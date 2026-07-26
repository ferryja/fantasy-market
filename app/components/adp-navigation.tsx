import Link from "next/link";

import type { GapSort } from "../../lib/adp-comparison";
import {
  getComparisonViews,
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

function viewHref(
  provider: AdpProvider,
  scoringFormat: AdpScoringFormat,
  comparisonSourceSlug?: string,
  selectedViews: AdpView[] = [],
  gapSort: GapSort = null,
  averageSort = false,
) {
  const supportedFormat =
    provider === "espn"
      ? "ppr"
      : provider === "underdog"
        ? "half_ppr"
        : scoringFormat;
  const baseHref = `/?provider=${provider}&format=${supportedFormat}`;
  const comparisonHref = comparisonSourceSlug
    ? `${baseHref}&compare=${comparisonSourceSlug}`
    : baseHref;
  const averageQuery = selectedViews
    .map((view) => `&average=${view.sourceSlug}`)
    .join("");
  const sortQuery = averageSort
    ? "&averageSort=adp"
    : gapSort
      ? `&gapSort=${gapSort}`
      : "";
  return `${comparisonHref}${averageQuery}${sortQuery}`;
}

export function AdpNavigation({
  view,
  comparisonSourceSlug,
  selectedViews = [],
  gapSort = null,
  averageSort = false,
}: {
  view: AdpView;
  comparisonSourceSlug?: string;
  selectedViews?: AdpView[];
  gapSort?: GapSort;
  averageSort?: boolean;
}) {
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
              href={viewHref(
                option.provider,
                view.scoringFormat,
                comparisonSourceSlug,
                selectedViews,
                gapSort,
                averageSort,
              )}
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
              href={viewHref(
                view.provider,
                option.scoringFormat,
                comparisonSourceSlug,
                selectedViews,
                gapSort,
                averageSort,
              )}
              key={option.scoringFormat}
            >
              {option.label}
            </Link>
          );
        })}
      </nav>

      <nav
        aria-label="Compare against platform"
        className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm"
      >
        <span className="px-2 text-xs font-bold tracking-wide text-slate-500 uppercase">
          Compare
        </span>
        <Link
          aria-current={!comparisonSourceSlug ? "true" : undefined}
          className={`${controlClass} ${!comparisonSourceSlug ? selectedClass : availableClass}`}
          href={viewHref(
            view.provider,
            view.scoringFormat,
            undefined,
            selectedViews,
            gapSort,
            averageSort,
          )}
        >
          No comparison
        </Link>
        {getComparisonViews(view).map((comparisonView) => {
          const isSelected =
            comparisonSourceSlug === comparisonView.sourceSlug;
          return (
            <Link
              aria-current={isSelected ? "true" : undefined}
              className={`${controlClass} ${isSelected ? selectedClass : availableClass}`}
              href={viewHref(
                view.provider,
                view.scoringFormat,
                comparisonView.sourceSlug,
                selectedViews,
                gapSort,
                averageSort,
              )}
              key={comparisonView.sourceSlug}
            >
              {comparisonView.providerLabel} {comparisonView.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
