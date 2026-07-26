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
    <form
      action="/"
      className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      method="get"
    >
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
        <legend className="font-semibold text-slate-900">Average ADP sources</legend>
        <p className="mt-1 text-sm text-slate-600">
          Select at least two sources, then apply. The average uses only available ADPs for
          each player.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {getAdpViews().map((option) => (
            <label
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50"
              key={option.sourceSlug}
            >
              <input
                defaultChecked={selectedSlugs.has(option.sourceSlug)}
                className="size-4 accent-indigo-600"
                name="average"
                type="checkbox"
                value={option.sourceSlug}
              />
              {sourceLabels[option.sourceSlug]}
            </label>
          ))}
        </div>
      </fieldset>
      <button
        className="mt-3 rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        type="submit"
      >
        Apply sources
      </button>
    </form>
  );
}
