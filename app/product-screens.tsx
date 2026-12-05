import { readdirSync } from "node:fs";
import path from "node:path";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import "./product-screens.css";

/*
 * Real captures of the running deployment, written by
 * .github/workflows/capture-screenshots.yml. Nothing here is hand-drawn, and a
 * capture that has not run yet is simply left out of the section.
 */
const desktopScreens = [
  {
    file: "dashboard-desktop.webp",
    route: "/dashboard",
    title: "Operations overview.",
    caption: " Active points, open work and recorded material for the window the operator selected.",
    alt: "Operations overview with the date, zone and material filters, tiles for active collection points, open collection work, completed collections and recorded material, and the simulation notice.",
  },
  {
    file: "collections-desktop.webp",
    route: "/collections",
    title: "Collection register.",
    caption: " Every scheduled, started and completed job with its point and assigned collector.",
    alt: "Collection register listing each collection with its point, zone, assigned collector and status.",
  },
  {
    file: "reports-desktop.webp",
    route: "/reports",
    title: "Period reporting.",
    caption: " Server-computed totals from completed records, exported as CSV or PDF.",
    alt: "Reports page with the chosen period, totals by material category and the CSV and PDF export controls.",
  },
  {
    file: "settings-desktop.webp",
    route: "/settings",
    title: "Administration.",
    caption: " Single-use invitations, least-privilege roles and suspension controls.",
    alt: "Administration page with the invite team member form, the single-use link notice and the team accounts table.",
  },
  {
    file: "login-desktop.webp",
    route: "/login",
    title: "Staff sign in.",
    caption: " Invitation-only access, with the public request route beside it.",
    alt: "Staff sign-in page with the work email and password fields, the invitation-only notice and the link for members of the public to report a collection issue.",
  },
  {
    file: "report-desktop.webp",
    route: "/report",
    title: "Public request.",
    caption: " Residents report an issue without an account; staff answer it in the queue.",
    alt: "Public request form where a resident reports a missed or overflowing collection without signing in.",
  },
];

const phoneScreens = [
  {
    file: "dashboard-phone.webp",
    title: "Phone · Overview",
    alt: "Operations overview on a phone, with the filter summary and KPI tiles stacked in a single column.",
  },
  {
    file: "login-phone.webp",
    title: "Phone · Sign in",
    alt: "Staff sign-in page on a phone, with the work email and password fields full width.",
  },
];

export function ProductScreens() {
  let files: string[] = [];
  try {
    files = readdirSync(path.join(process.cwd(), "public", "screenshots"));
  } catch {
    // The capture workflow has not run yet, so the section stays hidden.
    return null;
  }
  const desktop = desktopScreens.filter((screen) => files.includes(screen.file));
  const phone = phoneScreens.filter((screen) => files.includes(screen.file));
  if (desktop.length === 0) {
    return null;
  }

  return (
    <section className="lo-section lo-section--tinted" id="screens" aria-labelledby="lo-screens-title">
      <div className="lo-container">
        <div className="lo-section__head lo-section__head--split">
          <div>
            <p className="lo-eyebrow">06 · Inside the product</p>
            <h2 id="lo-screens-title">Screens from the running app.</h2>
          </div>
          <p>
            Captured from this deployment by a scheduled job — not drawn as mockups. Figures come from the
            demo workspace, which is labelled <strong>DEMO DATA</strong> on every console page.
          </p>
        </div>

        <ul className="wos-screens__grid">
          {desktop.map((screen) => (
            <li key={screen.file}>
              <figure className="wos-screen">
                <div className="wos-screen__frame">
                  <span className="wos-screen__chrome" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <em>{screen.route}</em>
                  </span>
                  <Image
                    src={`/screenshots/${screen.file}`}
                    alt={screen.alt}
                    width={960}
                    height={600}
                    sizes="(max-width: 1020px) 100vw, 440px"
                  />
                </div>
                <figcaption>
                  <strong>{screen.title}</strong>
                  {screen.caption}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>

        {phone.length > 0 && (
          <div className="wos-screens__phones">
            {phone.map((screen) => (
              <figure className="wos-screen wos-screen--phone" key={screen.file}>
                <div className="wos-screen__frame">
                  <Image
                    src={`/screenshots/${screen.file}`}
                    alt={screen.alt}
                    width={390}
                    height={844}
                    sizes="(max-width: 560px) 45vw, 240px"
                  />
                </div>
                <figcaption>
                  <strong>{screen.title}</strong>
                </figcaption>
              </figure>
            ))}
            <div className="wos-screens__note">
              <p className="lo-eyebrow">The same pages, on a phone</p>
              <p>
                Wide tables become stacked records, filters stay within reach, and CSV or PDF exports download
                from the page itself, so a collector can close a job from the roadside.
              </p>
              <Link className="lo-button lo-button--outline" href="/login">
                Open the workspace <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
