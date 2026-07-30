import Image from "next/image";
import Link from "next/link";

export function SiteHeader({ season }: { season: number }) {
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
        <Link aria-current="page" className="product-navigation-link active" href="/">
          ADP
        </Link>
      </nav>
    </>
  );
}
