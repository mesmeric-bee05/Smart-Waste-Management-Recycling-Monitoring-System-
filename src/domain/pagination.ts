export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;
const MAX_PAGE_NUMBER = 100_000;

export type RawSearchParams = Record<string, string | string[] | undefined>;

export type PageParams = { page: number; pageSize: number; skip: number; take: number };

export type PagedResult<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  from: number;
  to: number;
  hasPrevious: boolean;
  hasNext: boolean;
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function positiveInteger(value: string | undefined) {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Reads `page` and `size` from a page's search params. Values are clamped so a
 * crafted URL (huge page, negative size, junk text) can never turn into an
 * unbounded database read.
 */
export function parsePageParams(
  searchParams: RawSearchParams = {},
  defaultPageSize = DEFAULT_PAGE_SIZE,
): PageParams {
  const page = positiveInteger(firstValue(searchParams.page)) ?? 1;
  const requestedSize = positiveInteger(firstValue(searchParams.size));
  const pageSize = Math.min(requestedSize ?? defaultPageSize, MAX_PAGE_SIZE);
  const boundedPage = Math.min(page, MAX_PAGE_NUMBER);
  return { page: boundedPage, pageSize, skip: (boundedPage - 1) * pageSize, take: pageSize };
}

/**
 * Clamps a requested page against the real row count and returns the exact
 * window to query, so `page=999` on a two-page list shows page 2 instead of an
 * empty table.
 */
export function pageWindow(
  total: number,
  params: PageParams,
): Omit<PagedResult<never>, "items"> & { skip: number; take: number } {
  const safeTotal = Math.max(0, total);
  const totalPages = Math.max(1, Math.ceil(safeTotal / params.pageSize));
  const page = Math.min(Math.max(1, params.page), totalPages);
  const skip = (page - 1) * params.pageSize;
  return {
    total: safeTotal,
    page,
    pageSize: params.pageSize,
    totalPages,
    from: safeTotal === 0 ? 0 : skip + 1,
    to: safeTotal === 0 ? 0 : Math.min(safeTotal, skip + params.pageSize),
    hasPrevious: page > 1,
    hasNext: page < totalPages,
    skip,
    take: params.pageSize,
  };
}

/** Builds a page href that keeps the list's other query values (for example report filters). */
export function pageHref(basePath: string, searchParams: RawSearchParams, page: number) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === "page") continue;
    const single = firstValue(value)?.trim();
    if (single) query.set(key, single);
  }
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return suffix ? `${basePath}?${suffix}` : basePath;
}
