import Image from "next/image";
import Link from "next/link";

interface SiteHeaderProps {
  season: number;
  activeTab?: "adp" | "stats" | "draft-boards" | "predictions" | "trade-calculator" | "rankings";
}

export function SiteHeader({ season, activeTab = "adp" }: SiteHeaderProps) {
  const adpActive = activeTab === "adp";
  const statsActive = activeTab === "stats";
  const draftBoardsActive = activeTab === "draft-boards";
  const predictionsActive = activeTab === "predictions";
  const tradeCalculatorActive = activeTab === "trade-calculator";
  const rankingsActive = activeTab === "rankings";

  return (
    <>
      <header className="site-masthead">
        <div className="site-masthead-inner">
          <Link aria-label="Fantasy IQ home" className="brand-lockup" href="/">
            <Image
              alt="Fantasy IQ FIQ logo"
              className="brand-logo"
              height={60}
              priority
              src="/fiq-logo.jpg"
              width={60}
            />
            <span className="brand-wordmark">
              <strong>Fantasy IQ</strong>
              <span>Market Intelligence</span>
            </span>
          </Link>
          <span aria-hidden="true" className="masthead-rule" />
          <span className="live-status">
            <i aria-hidden="true" />
            {season} feed live
          </span>
        </div>
      </header>
      <nav aria-label="Primary" className="product-navigation">
        <Link
          aria-current={adpActive ? "page" : undefined}
          className={`product-navigation-link${adpActive ? " active" : ""}`}
          href="/"
        >
          ADP
        </Link>
        <Link
          aria-current={statsActive ? "page" : undefined}
          className={`product-navigation-link${statsActive ? " active" : ""}`}
          href="/stats"
        >
          Stats
        </Link>
        <Link
          aria-current={draftBoardsActive ? "page" : undefined}
          className={`product-navigation-link${draftBoardsActive ? " active" : ""}`}
          href="/draft-boards"
        >
          Draft Boards
        </Link>
        <Link
          aria-current={predictionsActive ? "page" : undefined}
          className={`product-navigation-link${predictionsActive ? " active" : ""}`}
          href="/predictions"
        >
          Predictions
        </Link>
        <Link
          aria-current={tradeCalculatorActive ? "page" : undefined}
          className={`product-navigation-link${tradeCalculatorActive ? " active" : ""}`}
          href="/trade-calculator"
        >
          Trade Calculator
        </Link>
        <Link
          aria-current={rankingsActive ? "page" : undefined}
          className={`product-navigation-link${rankingsActive ? " active" : ""}`}
          href="/rankings"
        >
          My Rankings
        </Link>
      </nav>
    </>
  );
}
