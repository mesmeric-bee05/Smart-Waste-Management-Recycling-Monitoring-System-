import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pageHref, type PagedResult, type RawSearchParams } from "@/domain/pagination";

/** Page numbers to show: all of them for short lists, a window with gaps for long ones. */
export function pageNumbers(page: number, totalPages: number): (number | "gap")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const numbers = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...numbers].filter((value) => value >= 1 && value <= totalPages).sort((a, b) => a - b);
  const output: (number | "gap")[] = [];
  for (const value of sorted) {
    const previous = output.at(-1);
    if (typeof previous === "number" && value - previous > 1) output.push("gap");
    output.push(value);
  }
  return output;
}

export function Pagination({
  basePath,
  result,
  searchParams = {},
  label = "records",
}: {
  basePath: string;
  result: Pick<
    PagedResult<unknown>,
    "page" | "totalPages" | "total" | "from" | "to" | "hasPrevious" | "hasNext"
  >;
  searchParams?: RawSearchParams;
  label?: string;
}) {
  const { page, totalPages, total, from, to } = result;
  return (
    <nav className="pagination" aria-label="Pagination">
      <p className="pagination-summary" aria-live="polite">
        {total === 0
          ? `No ${label} to show`
          : `Showing ${from.toLocaleString("en-US")}–${to.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} ${label}`}
      </p>
      {totalPages > 1 && (
        <div className="pagination-controls">
          {result.hasPrevious ? (
            <Link
              className="button button-quiet pagination-step"
              href={pageHref(basePath, searchParams, page - 1)}
              rel="prev"
            >
              <ChevronLeft size={14} aria-hidden="true" />
              Previous
            </Link>
          ) : (
            <span className="button button-quiet pagination-step" aria-disabled="true">
              <ChevronLeft size={14} aria-hidden="true" />
              Previous
            </span>
          )}
          <ul className="pagination-pages">
            {pageNumbers(page, totalPages).map((entry, index) =>
              entry === "gap" ? (
                <li key={`gap-${index}`} className="pagination-gap" aria-hidden="true">
                  …
                </li>
              ) : (
                <li key={entry}>
                  <Link
                    className={`pagination-page${entry === page ? " pagination-page-current" : ""}`}
                    href={pageHref(basePath, searchParams, entry)}
                    aria-current={entry === page ? "page" : undefined}
                    aria-label={`Page ${entry}`}
                  >
                    {entry}
                  </Link>
                </li>
              ),
            )}
          </ul>
          {result.hasNext ? (
            <Link
              className="button button-quiet pagination-step"
              href={pageHref(basePath, searchParams, page + 1)}
              rel="next"
            >
              Next
              <ChevronRight size={14} aria-hidden="true" />
            </Link>
          ) : (
            <span className="button button-quiet pagination-step" aria-disabled="true">
              Next
              <ChevronRight size={14} aria-hidden="true" />
            </span>
          )}
        </div>
      )}
    </nav>
  );
}
