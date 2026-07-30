import type { GapSort } from "../../lib/adp-comparison";
import { getAdpViews, type AdpView } from "../../lib/adp-view";

const sourceLabels: Record<AdpView["sourceSlug"], string> = {
  "sleeper-half-ppr": "Sleeper Half-PPR",
  "sleeper-ppr": "Sleeper PPR",
  "espn-fsp": "ESPN (via Fantasy Six Pack)",
  "underdog-half-ppr": "Underdog Half-PPR",
};

export function AdpConsensusControls({
  view,
  comparisonView,
  selectedViews,
  gapSort,
  averageSort,
}: {
  view: AdpView;
  comparisonView: AdpView | null;
  selectedViews: AdpView[];
  gapSort: GapSort;
  averageSort: boolean;
}) {
  const selectedSlugs = new Set(selectedViews.map((item) => item.sourceSlug));

  return (
    <form action="/" className="consensus-control-group" method="get">
      <input name="provider" type="hidden" value={view.provider} />
      <input name="format" type="hidden" value={view.scoringFormat} />
      {comparisonView ? (
        <input name="compare" type="hidden" value={comparisonView.sourceSlug} />
      ) : null}
      {averageSort ? (
        <input name="averageSort" type="hidden" value="adp" />
      ) : gapSort ? (
        <input name="gapSort" type="hidden" value={gapSort} />
      ) : null}

      <fieldset>
        <legend className="control-label">
          Consensus feeds <b>{selectedViews.length} selected</b>
        </legend>
        <p className="control-help">
          Select at least two sources. Missing ADPs are skipped per player.
        </p>
        <div className="source-list">
          {getAdpViews().map((option) => (
            <label className="source-option" key={option.sourceSlug}>
              <input
                defaultChecked={selectedSlugs.has(option.sourceSlug)}
                name="average"
                type="checkbox"
                value={option.sourceSlug}
              />
              {sourceLabels[option.sourceSlug]}
            </label>
          ))}
        </div>
      </fieldset>
      <button className="apply-feeds" type="submit">
        Apply feeds
      </button>
    </form>
  );
}
