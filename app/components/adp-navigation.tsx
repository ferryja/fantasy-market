import Link from "next/link";

import type { GapSort } from "../../lib/adp-comparison";
import type { AdpMoverMode, AdpMoverWindow } from "../../lib/adp-movers";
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

function viewHref(
  provider: AdpProvider,
  scoringFormat: AdpScoringFormat,
  comparisonSourceSlug?: string,
  selectedViews: AdpView[] = [],
  gapSort: GapSort = null,
  averageSort = false,
  moverMode: AdpMoverMode = "normal",
  moverWindow: AdpMoverWindow = "24h",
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
  const moverQuery =
    moverMode === "normal" ? "" : `&mode=${moverMode}&window=${moverWindow}`;
  return `${comparisonHref}${averageQuery}${sortQuery}${moverQuery}`;
}

export function AdpNavigation({
  view,
  comparisonSourceSlug,
  selectedViews = [],
  gapSort = null,
  averageSort = false,
  moverMode = "normal",
  moverWindow = "24h",
}: {
  view: AdpView;
  comparisonSourceSlug?: string;
  selectedViews?: AdpView[];
  gapSort?: GapSort;
  averageSort?: boolean;
  moverMode?: AdpMoverMode;
  moverWindow?: AdpMoverWindow;
}) {
  return (
    <div className="market-navigation-controls">
      <nav aria-label="ADP provider" className="control-group">
        <span className="control-label">
          Base market <b>A</b>
        </span>
        <span className="segmented-controls">
          {providers.map((option) => {
            const isSelected = view.provider === option.provider;
            return (
              <Link
                aria-current={isSelected ? "page" : undefined}
                className={`control-pill ${isSelected ? "active" : ""}`}
                href={viewHref(
                  option.provider,
                  view.scoringFormat,
                  comparisonSourceSlug,
                  selectedViews,
                  gapSort,
                  averageSort,
                  moverMode,
                  moverWindow,
                )}
                key={option.provider}
              >
                {option.label}
              </Link>
            );
          })}
        </span>
      </nav>

      <nav aria-label="Scoring format" className="control-group">
        <span className="control-label">Scoring</span>
        <span className="segmented-controls">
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
                  className="control-pill disabled"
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
                className={`control-pill ${isSelected ? "active" : ""}`}
                href={viewHref(
                  view.provider,
                  option.scoringFormat,
                  comparisonSourceSlug,
                  selectedViews,
                  gapSort,
                  averageSort,
                  moverMode,
                  moverWindow,
                )}
                key={option.scoringFormat}
              >
                {option.label}
              </Link>
            );
          })}
        </span>
      </nav>

      {moverMode === "normal" ? (
        <nav aria-label="Compare against platform" className="control-group">
        <span className="control-label">
          Compare market <b>B</b>
        </span>
        <span className="segmented-controls">
          <Link
            aria-current={!comparisonSourceSlug ? "true" : undefined}
            className={`control-pill ${!comparisonSourceSlug ? "active" : ""}`}
            href={viewHref(
              view.provider,
              view.scoringFormat,
              undefined,
              selectedViews,
              gapSort,
              averageSort,
              moverMode,
              moverWindow,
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
                className={`control-pill ${isSelected ? "active" : ""}`}
                href={viewHref(
                  view.provider,
                  view.scoringFormat,
                  comparisonView.sourceSlug,
                  selectedViews,
                  gapSort,
                  averageSort,
                  moverMode,
                  moverWindow,
                )}
                key={comparisonView.sourceSlug}
              >
                {comparisonView.providerLabel} {comparisonView.label}
              </Link>
            );
          })}
        </span>
        </nav>
      ) : null}
    </div>
  );
}
