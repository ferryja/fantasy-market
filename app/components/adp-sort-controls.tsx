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
  const comparisonQuery = comparisonView
    ? `&compare=${comparisonView.sourceSlug}`
    : "";
  const averageQuery = selectedViews
    .map((item) => `&average=${item.sourceSlug}`)
    .join("");
  const baseHref = `/?provider=${view.provider}&format=${view.scoringFormat}${comparisonQuery}${averageQuery}`;
  const options: Array<{
    label: string;
    href: string;
    isSelected: boolean;
  }> = [
    {
      label: "Base rank",
      href: baseHref,
      isSelected: !gapSort && !averageSort,
    },
  ];

  if (comparisonView) {
    options.push(
      {
        label: "Biggest values",
        href: `${baseHref}&gapSort=value`,
        isSelected: gapSort === "value" && !averageSort,
      },
      {
        label: "Biggest fades",
        href: `${baseHref}&gapSort=fade`,
        isSelected: gapSort === "fade" && !averageSort,
      },
    );
  }

  if (selectedViews.length >= 2) {
    options.push({
      label: "Lowest average ADP",
      href: `${baseHref}&averageSort=adp`,
      isSelected: averageSort,
    });
  }

  return (
    <nav aria-label="Sort ADP table" className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-bold tracking-wide text-slate-500 uppercase">
        Sort
      </span>
      {options.map((option) => (
        <Link
          aria-current={option.isSelected ? "page" : undefined}
          className={`${controlClass} ${option.isSelected ? selectedClass : availableClass}`}
          href={option.href}
          key={option.label}
          scroll={false}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
