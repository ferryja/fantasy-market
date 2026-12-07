import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteHeader } from "../app/components/site-header";

describe("SiteHeader", () => {
  it("renders the Fantasy IQ masthead and all primary product tabs", () => {
    const markup = renderToStaticMarkup(<SiteHeader season={2026} />);

    expect(markup).toContain('aria-label="Fantasy IQ home"');
    expect(markup).toContain('alt="Fantasy IQ FIQ logo"');
    expect(markup).toContain("Fantasy IQ");
    expect(markup).toContain("Market Intelligence");
    expect(markup).toContain("2026 feed live");
    expect(markup).toContain('aria-label="Primary"');
    expect(markup).toContain('href="/"');
    expect(markup).toContain('href="/stats"');
    expect(markup).toContain('href="/draft-boards"');
    expect(markup).toContain('href="/predictions"');
    expect(markup).toContain('href="/trade-calculator"');
    expect(markup).toContain('href="/rankings"');
    expect(markup).toContain(">ADP</a>");
    expect(markup).toContain(">Stats</a>");
    expect(markup).toContain(">Draft Boards</a>");
    expect(markup).toContain(">Predictions</a>");
    expect(markup).toContain(">Trade Calculator</a>");
    expect(markup).toContain(">My Rankings</a>");
    expect(markup).toContain('aria-current="page"');
    expect(markup).not.toContain("channel-art");
  });

  it("marks Draft Boards active without marking the other tabs active", () => {
    const markup = renderToStaticMarkup(
      <SiteHeader season={2026} activeTab="draft-boards" />,
    );

    expect(markup).toMatch(/aria-current="page"[^>]*href="\/draft-boards"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/stats"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/"/);
  });

  it("marks Stats active without marking ADP active", () => {
    const markup = renderToStaticMarkup(
      <SiteHeader season={2025} activeTab="stats" />,
    );

    expect(markup).toMatch(/aria-current="page"[^>]*href="\/stats"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/"/);
  });

  it("marks Division Predictions active without marking the other tabs active", () => {
    const markup = renderToStaticMarkup(
      <SiteHeader season={2026} activeTab="predictions" />,
    );

    expect(markup).toMatch(/aria-current="page"[^>]*href="\/predictions"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/draft-boards"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/stats"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/"/);
  });

  it("marks Trade Calculator active without marking the other tabs active", () => {
    const markup = renderToStaticMarkup(
      <SiteHeader season={2026} activeTab="trade-calculator" />,
    );

    expect(markup).toMatch(/aria-current="page"[^>]*href="\/trade-calculator"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/stats"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/"/);
  });

  it("marks My Rankings active without marking the calculator active", () => {
    const markup = renderToStaticMarkup(
      <SiteHeader season={2026} activeTab="rankings" />,
    );

    expect(markup).toMatch(/aria-current="page"[^>]*href="\/rankings"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/trade-calculator"/);
  });
});
