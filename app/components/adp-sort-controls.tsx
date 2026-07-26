import Link from "next/link";

import type { GapSort } from "../../lib/adp-comparison";
import type { AdpView } from "../../lib/adp-view";

const controlClass =
  "rounded-md px-3 py-1.5 text-xs font-bold transition-colors";
const selectedClass = "bg-indigo-600 text-white";
const availableClass =
  "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 hover:text-slate-950";

export function AdpSortControls({
  view,
  comparisonView,
  gapSort,
}: {
  view: AdpView;
  comparisonView: AdpView;
  gapSort: GapSort;
}) {
  const baseHref = `/?provider=${view.provider}&format=${view.scoringFormat}&compare=${comparisonView.sourceSlug}`;
  const options: Array<{
    label: string;
    sort: GapSort;
    href: string;
  }> = [
    { label: "Base rank", sort: null, href: baseHref },
    {
      label: "Biggest values",
      sort: "value",
      href: `${baseHref}&gapSort=value`,
    },
    {
      label: "Biggest fades",
      sort: "fade",
      href: `${baseHref}&gapSort=fade`,
    },
  ];

  return (
    <nav aria-label="Sort comparison" className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">
        Sort
      </span>
      {options.map((option) => {
        const isSelected = option.sort === gapSort;
        return (
          <Link
            aria-current={isSelected ? "page" : undefined}
            className={`${controlClass} ${isSelected ? selectedClass : availableClass}`}
            href={option.href}
            key={option.label}
            scroll={false}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}
