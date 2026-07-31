import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdpSortControls } from "../app/components/adp-sort-controls";
import {
  resolveAdpView,
  resolveComparisonView,
  resolveConsensusViews,
} from "./adp-view";

describe("AdpSortControls", () => {
  it("renders base, comparison-gap, and selected-source average sort choices", () => {
    const view = resolveAdpView("sleeper", "half_ppr");
    const comparisonView = resolveComparisonView("underdog-half-ppr", view)!;
    const markup = renderToStaticMarkup(
      <AdpSortControls
        averageSort
        comparisonView={comparisonView}
        gapSort={null}
        searchQuery="mccaffrey"
        selectedViews={resolveConsensusViews([
          "sleeper-half-ppr",
          "espn-fsp",
        ])}
        view={view}
      />,
    );

    expect(markup).toContain('aria-label="Sort ADP table"');
    expect(markup).toContain("Base rank");
    expect(markup).toContain("Biggest values");
    expect(markup).toContain("Biggest fades");
    expect(markup).toContain("Lowest average ADP");
    expect(markup).toContain("q=mccaffrey");
    expect(markup).toContain(
      'href="/?provider=sleeper&amp;format=half_ppr&amp;compare=underdog-half-ppr&amp;average=sleeper-half-ppr&amp;average=espn-fsp&amp;q=mccaffrey"',
    );
    expect(markup).toContain(
      'href="/?provider=sleeper&amp;format=half_ppr&amp;compare=underdog-half-ppr&amp;average=sleeper-half-ppr&amp;average=espn-fsp&amp;q=mccaffrey&amp;gapSort=value"',
    );
    expect(markup).toContain(
      'href="/?provider=sleeper&amp;format=half_ppr&amp;compare=underdog-half-ppr&amp;average=sleeper-half-ppr&amp;average=espn-fsp&amp;q=mccaffrey&amp;gapSort=fade"',
    );
    expect(markup).toContain(
      'href="/?provider=sleeper&amp;format=half_ppr&amp;compare=underdog-half-ppr&amp;average=sleeper-half-ppr&amp;average=espn-fsp&amp;q=mccaffrey&amp;averageSort=adp"',
    );
    expect(markup).toContain('aria-current="page"');
  });
});
