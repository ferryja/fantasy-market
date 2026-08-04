import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdpNavigation } from "../app/components/adp-navigation";
import { resolveAdpView, resolveConsensusViews } from "./adp-view";

describe("AdpNavigation", () => {
  it("renders separate provider and scoring controls for ESPN", () => {
    const markup = renderToStaticMarkup(
      <AdpNavigation view={resolveAdpView("espn", "half_ppr")} />,
    );

    expect(markup).toContain('aria-label="ADP provider"');
    expect(markup).toContain("Base market");
    expect(markup).toContain('aria-label="Scoring format"');
    expect(markup).toContain(">Scoring<");
    expect(markup).toContain("Compare market");
    expect(markup).toContain('href="/?provider=sleeper&amp;format=ppr"');
    expect(markup).toContain('href="/?provider=espn&amp;format=ppr"');
    expect(markup).toContain('aria-current="page"');
    expect(markup).toContain('aria-disabled="true"');
    expect(markup).toContain("Half-PPR");
    expect(markup).toContain("PPR");
    expect(markup).toContain('href="/?provider=underdog&amp;format=half_ppr"');
    expect(markup).toContain('aria-label="Compare against platform"');
    expect(markup).toContain("No comparison");
    expect(markup).toContain("Underdog Half-PPR");
  });

  it("selects Underdog and disables unavailable PPR", () => {
    const markup = renderToStaticMarkup(
      <AdpNavigation view={resolveAdpView("underdog", "ppr")} />,
    );

    expect(markup).toContain("Underdog");
    expect(markup).toContain('href="/?provider=underdog&amp;format=half_ppr"');
    expect(markup).toContain('aria-disabled="true"');
    expect(markup).toContain("PPR is not available from Underdog");
  });

  it("preserves a valid comparison while switching the base view", () => {
    const markup = renderToStaticMarkup(
      <AdpNavigation
        averageSort
        comparisonSourceSlug="underdog-half-ppr"
        selectedViews={resolveConsensusViews([
          "sleeper-half-ppr",
          "espn-fsp",
        ])}
        view={resolveAdpView("sleeper", "half_ppr")}
      />,
    );

    expect(markup).toContain(
      'href="/?provider=sleeper&amp;format=ppr&amp;compare=underdog-half-ppr&amp;average=sleeper-half-ppr&amp;average=espn-fsp&amp;averageSort=adp"',
    );
    expect(markup).toContain('aria-current="true"');
  });

  it("keeps the mover mode and window when the platform changes", () => {
    const markup = renderToStaticMarkup(
      <AdpNavigation
        moverMode="fallers"
        moverWindow="7d"
        view={resolveAdpView("sleeper", "half_ppr")}
      />,
    );

    expect(markup).toContain(
      'href="/?provider=underdog&amp;format=half_ppr&amp;mode=fallers&amp;window=7d"',
    );
    expect(markup).not.toContain("Compare market");
  });
});
