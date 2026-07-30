import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdpConsensusControls } from "../app/components/adp-consensus-controls";
import { resolveAdpView, resolveComparisonView, resolveConsensusViews } from "./adp-view";

describe("AdpConsensusControls", () => {
  it("renders all available sources as checkboxes and preserves the current view", () => {
    const view = resolveAdpView("sleeper", "half_ppr");
    const comparisonView = resolveComparisonView("underdog-half-ppr", view);
    const selectedViews = resolveConsensusViews([
      "sleeper-half-ppr",
      "espn-fsp",
    ]);
    const markup = renderToStaticMarkup(
      <AdpConsensusControls
        averageSort
        comparisonView={comparisonView}
        gapSort={null}
        selectedViews={selectedViews}
        view={view}
      />,
    );

    expect(markup).toContain("Consensus feeds");
    expect(markup).toContain("2 selected");
    expect(markup).toContain("Sleeper Half-PPR");
    expect(markup).toContain("Sleeper PPR");
    expect(markup).toContain("ESPN (via Fantasy Six Pack)");
    expect(markup).toContain("Underdog Half-PPR");
    expect(markup.match(/type="checkbox"/g)).toHaveLength(4);
    expect(markup.match(/checked=""/g)).toHaveLength(2);
    expect(markup).toContain('name="provider" value="sleeper"');
    expect(markup).toContain('name="format" value="half_ppr"');
    expect(markup).toContain(
      'name="compare" value="underdog-half-ppr"',
    );
    expect(markup).toContain('name="averageSort" value="adp"');
    expect(markup).toContain("Apply feeds");
  });
});
