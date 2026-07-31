import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteHeader } from "../app/components/site-header";

describe("SiteHeader", () => {
  it("renders the Fantasy IQ masthead and ADP/Stats product tabs", () => {
    const markup = renderToStaticMarkup(<SiteHeader season={2026} />);

    expect(markup).toContain('aria-label="Fantasy IQ home"');
    expect(markup).toContain('alt="Fantasy IQ FIQ logo"');
    expect(markup).toContain("Fantasy IQ");
    expect(markup).toContain("Market Intelligence");
    expect(markup).toContain("2026 feed live");
    expect(markup).toContain('aria-label="Primary"');
    expect(markup).toContain('href="/"');
    expect(markup).toContain('href="/stats"');
    expect(markup).toContain(">ADP</a>");
    expect(markup).toContain(">Stats</a>");
    expect(markup).toContain('aria-current="page"');
    expect(markup).not.toContain("channel-art");
  });

  it("marks Stats active without marking ADP active", () => {
    const markup = renderToStaticMarkup(
      <SiteHeader season={2025} activeTab="stats" />,
    );

    expect(markup).toMatch(/aria-current="page"[^>]*href="\/stats"/);
    expect(markup).not.toMatch(/aria-current="page"[^>]*href="\/"/);
  });
});
