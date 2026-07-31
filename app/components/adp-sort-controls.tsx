import Link from "next/link";

import type { GapSort } from "../../lib/adp-comparison";
import type { AdpView } from "../../lib/adp-view";

const controlClass = "sort-control";
const selectedClass = "active";
const availableClass = "";

export function AdpSortControls({
  view,
  comparisonView,
  selectedViews,
  gapSort,
  averageSort,
  searchQuery,
}: {
  view: AdpView;
  comparisonView: AdpView | null;
  selectedViews: AdpView[];
  gapSort: GapSort;
  averageSort: boolean;
  searchQuery?: string;
}) {
  const comparisonQuery = comparisonView
    ? `&compare=${comparisonView.sourceSlug}`
    : "";
  const averageQuery = selectedViews
    .map((item) => `&average=${item.sourceSlug}`)
    .join("");
  const searchQuerySuffix = searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : "";
  const baseHref = `/?provider=${view.provider}&format=${view.scoringFormat}${comparisonQuery}${averageQuery}${searchQuerySuffix}`;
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
    <nav aria-label="Sort ADP table" className="sort-controls">
      <span className="sort-label">Sort</span>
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
