import { describe, expect, it } from "vitest";
import { pageNumbers } from "@/components/pagination";
import { pageHref, parsePageParams, pageWindow } from "@/domain/pagination";

describe("parsePageParams", () => {
  it("defaults to the first page at the default size", () => {
    expect(parsePageParams({})).toEqual({ page: 1, pageSize: 25, skip: 0, take: 25 });
  });

  it("reads page and size from search params", () => {
    expect(parsePageParams({ page: "3", size: "50" })).toEqual({
      page: 3,
      pageSize: 50,
      skip: 100,
      take: 50,
    });
  });

  it("ignores junk, negative and zero values", () => {
    expect(parsePageParams({ page: "abc", size: "-4" })).toEqual({
      page: 1,
      pageSize: 25,
      skip: 0,
      take: 25,
    });
    expect(parsePageParams({ page: "0", size: "0" })).toEqual({ page: 1, pageSize: 25, skip: 0, take: 25 });
  });

  it("caps the page size and the page number", () => {
    expect(parsePageParams({ size: "100000" }).pageSize).toBe(100);
    expect(parsePageParams({ page: "1000000000" }).page).toBe(100_000);
  });

  it("uses the first value when a param repeats", () => {
    expect(parsePageParams({ page: ["2", "9"] }).page).toBe(2);
  });
});

describe("pageWindow", () => {
  it("reports an empty result", () => {
    const window = pageWindow(0, parsePageParams({}));
    expect(window).toMatchObject({ total: 0, page: 1, totalPages: 1, from: 0, to: 0 });
  });

  it("clamps a page past the end to the last page", () => {
    const window = pageWindow(30, parsePageParams({ page: "9", size: "25" }));
    expect(window).toMatchObject({ page: 2, totalPages: 2, skip: 25, take: 25, from: 26, to: 30 });
  });

  it("marks previous and next correctly", () => {
    const window = pageWindow(120, parsePageParams({ page: "3", size: "25" }));
    expect(window).toMatchObject({
      page: 3,
      totalPages: 5,
      from: 51,
      to: 75,
      hasPrevious: true,
      hasNext: true,
    });
  });
});

describe("pageHref", () => {
  it("omits page=1 and keeps other filters", () => {
    expect(pageHref("/requests", { size: "10", q: "bin" }, 1)).toBe("/requests?size=10&q=bin");
  });

  it("adds the page without dropping filters", () => {
    expect(pageHref("/requests", { size: "10", q: "bin", page: "1" }, 4)).toBe(
      "/requests?size=10&q=bin&page=4",
    );
  });
});

describe("pageNumbers", () => {
  it("lists every page for short lists", () => {
    expect(pageNumbers(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("uses gaps around the current page for long lists", () => {
    expect(pageNumbers(6, 20)).toEqual([1, "gap", 5, 6, 7, "gap", 20]);
  });

  it("does not duplicate the first or last page", () => {
    expect(pageNumbers(1, 20)).toEqual([1, 2, "gap", 20]);
    expect(pageNumbers(20, 20)).toEqual([1, "gap", 19, 20]);
  });
});
