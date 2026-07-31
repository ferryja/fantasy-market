function canonical(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function normalizePlayerSearch(value: string | undefined): string {
  return canonical(value?.trim() ?? "");
}

export function filterPlayersByName<T extends { fullName: string }>(
  rows: T[],
  query: string | undefined,
): T[] {
  const normalizedQuery = normalizePlayerSearch(query);
  if (!normalizedQuery) return rows;
  return rows.filter((row) => canonical(row.fullName).includes(normalizedQuery));
}
