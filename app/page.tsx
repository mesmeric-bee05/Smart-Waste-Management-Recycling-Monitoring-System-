import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Inbox,
  Landmark,
  MapPin,
  Recycle,
  Scale,
  ShieldCheck,
  Trees,
} from "lucide-react";
import { OperationsPreviewCard } from "@/components/operations-preview-card";
import "./landing.css";

export const metadata: Metadata = {
  title: "Every collection, on the record",
  description:
    "WasteOps is one workspace for registered collection points, assigned work, recorded material weights, resident requests and auditable period reports.",
};

const facts = [
  { value: "06", label: "Material categories", note: "Plastic, paper, glass, metal, organic, residual." },
  { value: "03", label: "Staff roles", note: "Administrator, supervisor, collector." },
  { value: "100%", label: "Server-computed totals", note: "Every figure traces to completed work." },
  { value: "00", label: "Sensors, GPS, dispatch", note: "Software-only build; nothing is connected." },
];

const capabilities = [
  {
    icon: MapPin,
    tag: "Registry",
    title: "Collection point register",
    description:
      "A unique code, zone, capacity, accepted categories and checked coordinates for every point — on a map view or a keyboard-friendly list.",
  },
  {
    icon: ClipboardList,
    tag: "Scheduling",
    title: "Schedules and assignments",
    description:
      "Schedule work against a registered point, assign a collector, and move the job through scheduled, in progress and completed with exceptions handled explicitly.",
  },
  {
    icon: Scale,
    tag: "Evidence",
    title: "Recorded material weights",
    description:
      "Non-negative kilograms per category with a UTC timestamp and an optional completion note. Nothing is inferred from sensors, and unfinished work cannot be reported as done.",
  },
  {
    icon: Inbox,
    tag: "Public intake",
    title: "Resident request handling",
    description:
      "The public can raise a request against a registered area without seeing internal records; staff acknowledge, resolve or reject it with a clear audit entry.",
  },
  {
    icon: BarChart3,
    tag: "Reporting",
    title: "Filtered period reports",
    description:
      "Filter by date range, zone and category. Totals are computed on the server from completed collections, then exported as CSV or PDF and written to the log.",
  },
  {
    icon: ShieldCheck,
    tag: "Accountability",
    title: "Append-only audit trail",
    description:
      "Sign-ins, status changes, exports and administrative actions are appended to a log that cannot be edited or removed from the interface — only added to.",
  },
];

const chain = [
  { label: "Registered", subject: "Collection point" },
  { label: "Scheduled", subject: "Assigned work" },
  { label: "Recorded", subject: "Material weights" },
  { label: "Reported", subject: "Period totals" },
  { label: "Audited", subject: "Who, what, when" },
];

const steps = [
  {
    number: "01",
    title: "Plan the round",
    role: "Administrator · Supervisor",
    description:
      "Register collection points and zones, schedule the work and assign each collection to a collector. Codes, capacity, categories and coordinates are validated before anything is saved.",
  },
  {
    number: "02",
    title: "Record what happened",
    role: "Collector",
    description:
      "A collector starts only the collections assigned to them, records kilograms per material category at completion, and adds a note when something needs explaining. Every change is timestamped and attributed.",
  },
  {
    number: "03",
    title: "Review the outcome",
    role: "Supervisor · Administrator",
    description:
      "Dashboards and reports are recalculated from completed records, never from estimates. Export a filtered period report and the audit log records who exported what, and when.",
  },
];

const scenarios = [
  {
    icon: Building2,
    title: "A single depot",
    description:
      "One organization, a small collector team and a register you know by sight. The workspace stays out of the way of the round.",
  },
  {
    icon: Trees,
    title: "An estate or campus",
    description:
      "A zone per building or block, resident requests from the public, and a monthly report the facilities lead can check line by line.",
  },
  {
    icon: Landmark,
    title: "A multi-zone municipality",
    description:
      "Zones, supervisors and a long audit trail, where every action is tied to a named person and a UTC timestamp.",
  },
];

const roles = [
  {
    name: "Administrator",
    chip: "Full access",
    summary: "Accountable for the organization, its people and its records.",
    items: [
      "Invite staff and set their roles",
      "Suspend or reinstate accounts",
      "Manage organization settings",
      "Read the audit log and export reports",
      "Everything supervisors and collectors can do",
    ],
  },
  {
    name: "Supervisor",
    chip: "Operations",
    summary: "Owns the daily plan, the register and the reporting.",
    items: [
      "Manage collection points and zones",
      "Schedule and assign collections",
      "Handle resident requests",
      "Export filtered period reports",
      "No access to settings or the audit log",
    ],
  },
  {
    name: "Collector",
    chip: "Field access",
    summary: "Works only with the collections assigned to them.",
    items: [
      "Review the dashboard and assigned work",
      "Start and complete own collections",
      "Record material weights and notes",
      "Change their own password",
      "No access to points, reports or administration",
    ],
  },
];

const reportRows = [
  ["Scope", "All zones · 01–30 Nov"],
  ["Collections included", "128 completed"],
  ["Material recorded", "4,820 kg"],
  ["Recyclable categories", "62% of recorded"],
  ["Generated", "Server-computed · audited"],
];

const auditRows = [
  ["02:14 UTC", "Sign-in", "Supervisor"],
  ["04:02 UTC", "Point created", "Administrator"],
  ["06:41 UTC", "Collection completed", "Collector"],
  ["06:42 UTC", "Report exported (CSV)", "Supervisor"],
];

export default function HomePage() {
  return (
    <div className="lo-shell">
      <a className="lo-skip" href="#platform">
        Skip to content
      </a>

      <header className="lo-header">
        <div className="lo-container lo-header__inner">
          <Link className="lo-brand" href="/" aria-label="WasteOps home">
            <span className="lo-brand__mark" aria-hidden="true">
              <Recycle size={19} />
            </span>
            <span className="lo-brand__name">WasteOps</span>
            <span className="lo-brand__divider" aria-hidden="true" />
            <span className="lo-brand__descriptor">Circular operations</span>
          </Link>

          <nav className="lo-nav" aria-label="Landing page sections">
            <Link href="#platform">Platform</Link>
            <Link href="#workflow">Workflow</Link>
            <Link href="#fits">Fit</Link>
            <Link href="#roles">Permissions</Link>
            <Link href="#reporting">Reporting</Link>
          </nav>

          <div className="lo-header__actions">
            <Link className="lo-header__public" href="/report">
              Public request
            </Link>
            <Link className="lo-button lo-button--accent" href="/login">
              Staff sign in <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="lo-hero" aria-labelledby="lo-hero-title">
          <span className="lo-hero__mesh" aria-hidden="true" />
          <div className="lo-container lo-hero__inner">
            <div className="lo-hero__copy">
              <p className="lo-eyebrow">
                <span className="lo-eyebrow__dot" aria-hidden="true" />
                Waste collection operations
              </p>
              <h1 id="lo-hero-title">
                Every collection,
                <br />
                <span>on the record.</span>
              </h1>
              <p className="lo-hero__lede">
                One workspace for the whole round: registered collection points, assigned work,
                recorded material weights, resident requests and period reports. Every figure comes
                from a record your team completed — not an estimate.
              </p>
              <div className="lo-hero__actions">
                <Link className="lo-button lo-button--accent lo-button--large" href="/login">
                  Staff sign in <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className="lo-button lo-button--ghost lo-button--large" href="/report">
                  Submit a public request <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </div>
              <ul className="lo-proof" aria-label="What the workspace enforces">
                <li>
                  <ShieldCheck size={15} aria-hidden="true" /> Role-checked on the server
                </li>
                <li>
                  <BarChart3 size={15} aria-hidden="true" /> Totals computed, not typed
                </li>
                <li>
                  <ClipboardList size={15} aria-hidden="true" /> Append-only audit trail
                </li>
                <li>
                  <FileText size={15} aria-hidden="true" /> CSV and PDF exports
                </li>
              </ul>
              <p className="lo-hero__note">
                Accounts are issued by your organization administrator. There is no public
                self-registration.
              </p>
            </div>

            <div className="lo-hero__visual">
              <div className="lo-visual__frame">
                <p className="lo-visual__label">
                  <span aria-hidden="true" /> Illustrative product view
                  <span className="lo-visual__badge">SAMPLE</span>
                </p>
                <OperationsPreviewCard />
              </div>
            </div>
          </div>
        </section>

        <section className="lo-facts" aria-label="What this build includes">
          <div className="lo-container lo-facts__grid">
            {facts.map((fact) => (
              <div className="lo-fact" key={fact.label}>
                <span className="lo-fact__value">{fact.value}</span>
                <span className="lo-fact__label">{fact.label}</span>
                <span className="lo-fact__note">{fact.note}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="lo-section" id="platform" aria-labelledby="lo-platform-title">
          <div className="lo-container">
            <div className="lo-section__head">
              <p className="lo-eyebrow">01 · The platform</p>
              <h2 id="lo-platform-title">The whole round in one workspace.</h2>
              <p>
                Six linked parts: registering a point, planning the work, recording what was
                collected, answering residents, reporting the period and keeping the trail of who did
                what. Nothing is entered twice, and nothing is reported from memory.
              </p>
            </div>

            <ul className="lo-capabilities">
              {capabilities.map(({ icon: Icon, tag, title, description }) => (
                <li className="lo-capability" key={title}>
                  <div className="lo-capability__top">
                    <span className="lo-capability__icon" aria-hidden="true">
                      <Icon size={19} />
                    </span>
                    <span className="lo-capability__tag">{tag}</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          className="lo-section lo-section--tinted"
          id="workflow"
          aria-labelledby="lo-workflow-title"
        >
          <div className="lo-container">
            <div className="lo-section__head lo-section__head--split">
              <div>
                <p className="lo-eyebrow">02 · The workflow</p>
                <h2 id="lo-workflow-title">One direction. No shortcuts.</h2>
              </div>
              <p>
                A collection cannot be reported before it is completed, and a completed collection
                cannot be erased. It is part of the record.
              </p>
            </div>

            <ul className="lo-chain" aria-label="The path a record takes">
              {chain.map((link, index) => (
                <li className="lo-chain__link" key={link.label}>
                  <span className="lo-chain__index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="lo-chain__label">{link.label}</span>
                  <span className="lo-chain__subject">{link.subject}</span>
                  {index < chain.length - 1 ? (
                    <span className="lo-chain__arrow" aria-hidden="true" />
                  ) : null}
                </li>
              ))}
            </ul>

            <ol className="lo-steps">
              {steps.map((step) => (
                <li className="lo-step" key={step.number}>
                  <div className="lo-step__top">
                    <span className="lo-step__number">{step.number}</span>
                    <span className="lo-step__role">{step.role}</span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </li>
              ))}
            </ol>

            <p className="lo-steps__note">
              Sample bin readings and vehicle positions appear only in the opt-in simulation views,
              and are labelled <strong>SIMULATED</strong> everywhere they are shown.
            </p>
          </div>
        </section>

        <section className="lo-section" id="fits" aria-labelledby="lo-fits-title">
          <div className="lo-container">
            <div className="lo-section__head">
              <p className="lo-eyebrow">03 · Fit</p>
              <h2 id="lo-fits-title">Built for the team that answers for the numbers.</h2>
              <p>
                One organization per workspace, with zones inside it. The register, the schedule and
                the report always describe the same set of records.
              </p>
            </div>

            <div className="lo-scenarios">
              {scenarios.map(({ icon: Icon, title, description }) => (
                <article className="lo-scenario" key={title}>
                  <span className="lo-scenario__icon" aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>

            <p className="lo-scenarios__note">
              Scenarios, not customers. This page shows no client logo and no invented testimonial.
            </p>
          </div>
        </section>

        <section
          className="lo-section lo-section--tinted"
          id="roles"
          aria-labelledby="lo-roles-title"
        >
          <div className="lo-container">
            <div className="lo-section__head">
              <p className="lo-eyebrow">04 · Permissions</p>
              <h2 id="lo-roles-title">Access follows the job, not the menu.</h2>
              <p>
                Permissions are enforced on the server for every page, action and export. Hiding a
                link is never the control — the request itself is checked.
              </p>
            </div>

            <div className="lo-roles">
              {roles.map((role, index) => (
                <article className={`lo-role${index === 0 ? " lo-role--primary" : ""}`} key={role.name}>
                  <div className="lo-role__top">
                    <h3>{role.name}</h3>
                    <span className="lo-role__chip">{role.chip}</span>
                  </div>
                  <p className="lo-role__summary">{role.summary}</p>
                  <ul className="lo-role__list">
                    {role.items.map((item) => (
                      <li key={item}>
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <p className="lo-roles__note">
              Sign-in is refused for suspended accounts, and protected pages redirect by role before
              any data is read.
            </p>
          </div>
        </section>

        <section className="lo-section" id="reporting" aria-labelledby="lo-reporting-title">
          <div className="lo-container lo-reporting">
            <div className="lo-reporting__copy">
              <p className="lo-eyebrow">05 · Reporting</p>
              <h2 id="lo-reporting-title">Reports you can defend in a meeting.</h2>
              <p>
                Every figure is traceable to a completed collection. A report shows the scope it used,
                the moment it was generated and who generated it.
              </p>
              <ul className="lo-checklist">
                <li>Totals calculated on the server from completed records</li>
                <li>Filters for date range, zone and material category</li>
                <li>CSV and PDF exports, each written to the audit trail</li>
                <li>Carbon figures labelled as estimates with the documented factor</li>
              </ul>
            </div>

            <div className="lo-report-stack">
              <div className="lo-report" aria-label="Illustrative period report summary">
                <div className="lo-report__head">
                  <span className="lo-report__title">Period report</span>
                  <span className="lo-report__sample">SAMPLE</span>
                </div>
                <dl className="lo-report__rows">
                  {reportRows.map(([label, value]) => (
                    <div className="lo-report__row" key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="lo-report__foot">
                  <span className="lo-report__format">CSV</span>
                  <span className="lo-report__format">PDF</span>
                  <p>
                    Illustrative values only. Your report is built from records in your own
                    workspace.
                  </p>
                </div>
              </div>

              <div className="lo-ledger" aria-label="Illustrative audit trail entries">
                <div className="lo-ledger__head">
                  <span>
                    <Clock size={14} aria-hidden="true" /> Audit trail
                  </span>
                  <span className="lo-ledger__sample">SAMPLE</span>
                </div>
                <ul className="lo-ledger__rows">
                  {auditRows.map(([time, action, actor]) => (
                    <li key={`${time}-${action}`}>
                      <time>{time}</time>
                      <span>{action}</span>
                      <em>{actor}</em>
                    </li>
                  ))}
                </ul>
                <p className="lo-ledger__note">Append-only. Entries cannot be edited or removed.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="lo-section" id="boundaries" aria-labelledby="lo-boundaries-title">
          <div className="lo-container">
            <div className="lo-boundary">
              <span className="lo-boundary__icon" aria-hidden="true">
                <ShieldCheck size={22} />
              </span>
              <div className="lo-boundary__copy">
                <p className="lo-boundary__eyebrow">What is not connected</p>
                <h2 id="lo-boundaries-title">Software first. Hardware later.</h2>
                <p>
                  This build does not connect to physical bin sensors, live vehicle GPS, fleet
                  dispatch systems or industrial controls. Any sample reading or vehicle position is
                  labelled <strong>SIMULATED</strong> in the workspace, on the map and in exports.
                </p>
              </div>
              <Link className="lo-boundary__link" href="/report">
                Send a public request <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        <section className="lo-section lo-section--cta" aria-labelledby="lo-cta-title">
          <div className="lo-container">
            <div className="lo-cta">
              <span className="lo-cta__mesh" aria-hidden="true" />
              <div className="lo-cta__copy">
                <p className="lo-eyebrow lo-eyebrow--light">Get started</p>
                <h2 id="lo-cta-title">Start with a single collection point.</h2>
                <p>
                  Sign in with an account issued by your administrator, or raise a request as a member
                  of the public. Both routes work from any phone, tablet or desktop.
                </p>
              </div>
              <div className="lo-cta__actions">
                <Link className="lo-button lo-button--accent lo-button--large" href="/login">
                  Staff sign in <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link className="lo-button lo-button--ghost lo-button--large" href="/report">
                  Public request <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lo-footer">
        <div className="lo-container lo-footer__inner">
          <Link className="lo-footer__brand" href="/" aria-label="WasteOps home">
            <Recycle size={16} aria-hidden="true" />
            <span>WasteOps</span>
          </Link>
          <p>Collection activity, recorded and reviewable.</p>
          <nav className="lo-footer__links" aria-label="Footer">
            <Link href="/login">Staff sign in</Link>
            <Link href="/report">Public request</Link>
            <Link href="#boundaries">Data boundaries</Link>
          </nav>
        </div>
        {/* The section nav is hidden on phones, so the same links live here. */}
        <div className="lo-container lo-footer__sections">
          <nav aria-label="Landing page sections">
            <Link href="#platform">Platform</Link>
            <Link href="#workflow">Workflow</Link>
            <Link href="#fits">Fit</Link>
            <Link href="#roles">Permissions</Link>
            <Link href="#reporting">Reporting</Link>
          </nav>
        </div>
        <div className="lo-container lo-footer__legal">
          <span>Software-only release · no live sensors, GPS or dispatch connected.</span>
          <span>Fictional sample data is labelled SIMULATED or SAMPLE.</span>
        </div>
      </footer>
    </div>
  );
}
