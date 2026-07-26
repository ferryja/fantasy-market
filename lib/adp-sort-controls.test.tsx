import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdpSortControls } from "../app/components/adp-sort-controls";
import { resolveAdpView, resolveComparisonView } from "./adp-view";

describe("AdpSortControls", () => {
  it("renders clear base, value-first, and fade-first sort choices", () => {
    const view = resolveAdpView("sleeper", "half_ppr");
    const comparisonView = resolveComparisonView("underdog-half-ppr", view)!;
    const markup = renderToStaticMarkup(
      <AdpSortControls
        comparisonView={comparisonView}
        gapSort="value"
        view={view}
      />,
    );

    expect(markup).toContain('aria-label="Sort comparison"');
    expect(markup).toContain("Base rank");
    expect(markup).toContain("Biggest values");
    expect(markup).toContain("Biggest fades");
    expect(markup).toContain(
      'href="/?provider=sleeper&amp;format=half_ppr&amp;compare=underdog-half-ppr"',
    );
    expect(markup).toContain(
      'href="/?provider=sleeper&amp;format=half_ppr&amp;compare=underdog-half-ppr&amp;gapSort=value"',
    );
    expect(markup).toContain(
      'href="/?provider=sleeper&amp;format=half_ppr&amp;compare=underdog-half-ppr&amp;gapSort=fade"',
    );
    expect(markup).toContain('aria-current="page"');
  });
});
