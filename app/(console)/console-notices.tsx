"use client";

import { useSearchParams } from "next/navigation";

const DAY_MS = 86_400_000;

function invalidWindow(from: string | null, to: string | null) {
  if (!from || !to) return false;
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return true;
  return end < start || end - start > 366 * DAY_MS;
}

export function ConsoleNotices() {
  const params = useSearchParams();
  const notices: string[] = [];

  if (params.get("notice") === "not-authorized") {
    notices.push(
      "Your role does not allow that page. You were returned to the overview, and the request itself was refused on the server.",
    );
  }
  if (invalidWindow(params.get("from"), params.get("to"))) {
    notices.push(
      "That date window could not be used: the start must be on or before the end and inside one year. The default 30-day window is shown instead.",
    );
  }
  if (notices.length === 0) return null;

  return (
    <>
      {notices.map((text) => (
        <div className="simulation-banner" role="alert" key={text}>
          <span className="badge badge-amber">NOTICE</span>
          <span>{text}</span>
        </div>
      ))}
    </>
  );
}
