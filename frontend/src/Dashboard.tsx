import {
  Files,
  ChartNoAxesCombined,
  CircleCheck,
  ScanSearch,
  Plus,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Check,
  CalendarDays,
  ChartColumn,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { get } from "./client";
import { Discovery } from "./Discovery";
import { useEffect, useState } from "react";
type Match = {
  passed: number;
  failed: number;
  unresolved: number;
  percent: number | null;
};
type Entry = {
  incomplete?: boolean;
  scores?: Record<string, Match>;
  id: string;
  title: string;
  deadline: string;
  date: string;
  saved: boolean;
  status: string;
  facts: [string, string][];
  results: string[];
};
export function Dashboard() {
  const {
    data: rows = [],
    error,
    isLoading,
    refetch,
  } = useQuery<Entry[]>({
    queryKey: ["overview"],
    queryFn: () => get("/overview"),
    refetchInterval: 15000,
  });
  const [search, find] = useState(""),
    [filter, choose] = useState("All"),
    [sort, order] = useState("Recent"),
    [page, go] = useState(0),
    [ids, compare] = useState<string[]>([]);
  const [profile, setProfile] = useState("");
  const companies = useQuery<{ id: string; name: string }[]>({
    queryKey: ["companies"],
    queryFn: () => get("/companies"),
  });
  if (error)
    return (
      <article role="alert">
        {error.message} <button onClick={() => refetch()}>Retry</button>
      </article>
    );
  if (isLoading)
    return <article className="animate-pulse">Loading workspace…</article>;
  const company =
    companies.data?.find((c) => c.id === profile) ?? companies.data?.[0];
  const match = (t: Entry) => (company ? t.scores?.[company.id] : undefined);
  const category = (t: Entry) => {
    const s = match(t);
    if (t.deadline && Date.parse(t.deadline) <= Date.now()) return "Closed";
    if (s?.failed) return "Failed";
    if (s?.percent == null) return "Unchecked";
    return s.unresolved || t.incomplete || !t.deadline
      ? "Review"
      : "Checks passed";
  };
  const groups = ["Checks passed", "Review", "Unchecked", "Failed", "Closed"];
  const selected = rows
    .filter((x) => ids.includes(x.id))
    .sort(
      (a, b) =>
        groups.indexOf(category(a)) - groups.indexOf(category(b)) ||
        (match(b)?.percent ?? -1) - (match(a)?.percent ?? -1),
    );
  const results = rows.flatMap((x) => x.results);
  const statuses = [
    "Satisfied",
    "Not Satisfied",
    "Needs Manual Review",
    "Missing Company Information",
    "Not Applicable",
  ];
  const counts = statuses.map((status, i) => ({
    status,
    label: ["Passed", "Failed", "Review", "Missing", "N/A"][i],
    count: results.filter((x) => x === status).length,
  }));
  const visible = rows
    .filter(
      (x) =>
        x.title.toLowerCase().includes(search.toLowerCase()) &&
        (filter === "All" ||
          (filter === "Saved" ? x.saved : x.status === filter)),
    )
    .sort((a, b) =>
      sort === "Title"
        ? a.title.localeCompare(b.title)
        : sort === "Deadline"
          ? (a.deadline || "z").localeCompare(b.deadline || "z")
          : b.date.localeCompare(a.date),
    );
  return (
    <>
      <div className="dashhead">
        <div>
          <span className="kicker">
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </span>
          <h1>Workspace overview</h1>
        </div>
        <Link to="/tenders">
          <Plus />
          Upload tender
        </Link>
      </div>
      <div className="metrics grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ["Tenders", rows.length],
          ["Analyzed", rows.filter((x) => x.results.length).length],
          ["Satisfied checks", counts[0].count],
          [
            "Need review",
            rows.filter((x) =>
              x.results.some((s) => statuses.slice(2, 4).includes(s)),
            ).length,
          ],
        ].map(([label, n], i) => (
          <article key={label} className="!m-0">
            {
              [
                <Files />,
                <ChartNoAxesCombined />,
                <CircleCheck />,
                <ScanSearch />,
              ][i]
            }
            <small>{label}</small>
            <h2 className="!text-3xl">{n}</h2>
          </article>
        ))}
      </div>
      <div className="board">
        <div className="library-column">
          <Guide rows={rows} profile={!!companies.data?.length} />
          <DeadlineInbox rows={rows} />
          {company && !!rows.length && (
            <article>
              <h2>Company eligibility</h2>
              <label>
                Assess tenders for
                <select
                  value={company.id}
                  onChange={(e) => setProfile(e.target.value)}
                >
                  {companies.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap gap-3 my-3">
                {groups.map((group) => (
                  <span
                    key={group}
                    className="rounded-lg bg-slate-100 text-slate-800 px-3 py-2"
                  >
                    {group}{" "}
                    <b>{rows.filter((t) => category(t) === group).length}</b>
                  </span>
                ))}
              </div>
              <small>
                Select two to four tenders to compare their requirements and
                results.
              </small>
            </article>
          )}
          <section className="library">
            {" "}
            <div className="library-title">
              <h2>Tender library</h2>
              <span>
                {visible.length} of {rows.length}
              </span>
            </div>
            <div className="filters">
              <input
                aria-label="Search"
                placeholder="Search by title"
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  go(0);
                }}
              />
              <select
                aria-label="Filter"
                value={filter}
                onChange={(e) => {
                  choose(e.target.value);
                  go(0);
                }}
              >
                {[
                  "All",
                  "Saved",
                  "UPLOADED",
                  "PROCESSING",
                  "READY",
                  "FAILED",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <select aria-label="Sort" onChange={(e) => order(e.target.value)}>
                <option>Recent</option>
                <option>Title</option>
                <option>Deadline</option>
              </select>
            </div>
            <div className="library-body">
              {!rows.length ? (
                <Link className="first-pdf" to="/tenders">
                  <Files size={28} />
                  Add your first tender PDF{" "}
                  <ArrowUpRight className="inline" size={16} />
                </Link>
              ) : (
                !visible.length && (
                  <p>
                    No matching tenders.{" "}
                    <button
                      className="secondary"
                      onClick={() => {
                        find("");
                        choose("All");
                        go(0);
                      }}
                    >
                      Reset filters
                    </button>
                  </p>
                )
              )}
              {visible.length > 0 && (
                <div className="register-head" aria-hidden="true">
                  <span>Tender document</span>
                  <span>Status</span>
                  <span>Uploaded</span>
                  <span>Compare</span>
                </div>
              )}
              {visible.slice(page * 6, page * 6 + 6).map((x) => (
                <div className="register-row" key={x.id}>
                  <Link to={"/tenders/" + x.id}>
                    {x.saved ? "★ " : ""}
                    {x.title}
                    {company && (
                      <small className="block">
                        {category(x)}{" "}
                        {match(x)?.percent != null &&
                          " / " + match(x)?.percent + "%"}
                      </small>
                    )}
                  </Link>{" "}
                  <span className="file-state" data-stage={x.status}>
                    {x.status}
                  </span>
                  <time>
                    {new Date(x.date).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </time>
                  <label className="!inline">
                    <input
                      type="checkbox"
                      className="!inline !w-auto"
                      checked={ids.includes(x.id)}
                      disabled={!ids.includes(x.id) && selected.length >= 4}
                      onChange={(e) =>
                        compare(
                          e.target.checked
                            ? [...ids, x.id]
                            : ids.filter((i) => i !== x.id),
                        )
                      }
                    />{" "}
                    Compare
                  </label>
                </div>
              ))}
              {visible.length > 6 && (
                <>
                  <button disabled={!page} onClick={() => go(page - 1)}>
                    Previous
                  </button>
                  <button
                    disabled={(page + 1) * 6 >= visible.length}
                    onClick={() => go(page + 1)}
                  >
                    Next
                  </button>
                </>
              )}
            </div>
          </section>
        </div>{" "}
        <div className="insights">
          <article>
            <h2>
              <ChartColumn />
              Checks across companies
            </h2>
            {results.length ? (
              <ul className="results-chart">
                {counts.map(({ status, count, label }, i) => (
                  <li key={status} title={status}>
                    <span>{label}</span>
                    <div>
                      <i
                        style={{
                          width: (100 * count) / results.length + "%",
                          background: [
                            "#188665",
                            "#c45350",
                            "#bd761e",
                            "#6d5acd",
                            "#9ca4bb",
                          ][i],
                        }}
                      />
                    </div>
                    <b>{count}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="chart-empty">
                <div aria-hidden="true">
                  {[26, 43, 31, 62, 48, 76, 57].map((h) => (
                    <i key={h} style={{ height: h }} />
                  ))}
                </div>
                <p>
                  Run an eligibility check to see how your company matches
                  tender requirements.
                </p>
              </div>
            )}
          </article>
          <article>
            <h2>
              <CalendarDays />
              Upcoming deadlines
            </h2>
            <DeadlineList rows={rows} />
          </article>
          <Discovery />
        </div>
      </div>{" "}
      {selected.length >= 2 && (
        <article className="comparison">
          <h2>Tender comparison {company && " / " + company.name}</h2>
          <p>
            Open tenders with passing checks appear first, followed by review,
            unchecked, failed and closed tenders. Within each group, higher
            match scores appear first. Check deadlines and source documents
            before bidding.
          </p>
          <button className="secondary" onClick={() => compare([])}>
            Clear comparison
          </button>
          <div className="overflow-x-auto" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Tender</th>
                  {selected.map((t) => (
                    <th key={t.id} scope="col">
                      <Link to={"/tenders/" + t.id}>{t.title}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Eligibility</th>
                  {selected.map((t) => {
                    const s = match(t);
                    return (
                      <td key={t.id}>
                        <strong>
                          {category(t)} {s?.percent != null && s.percent + "%"}
                        </strong>
                        {t.incomplete && (
                          <p>Review unreadable or unprocessed pages.</p>
                        )}
                        {s && (
                          <>
                            <p>
                              {s.passed} passed / {s.failed} failed /{" "}
                              {s.unresolved} unresolved
                            </p>
                            <a
                              href={
                                "/api/tenders/" +
                                t.id +
                                "/report/" +
                                company?.id
                              }
                              download
                            >
                              Download report
                            </a>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th scope="row">Confirmed deadline</th>
                  {selected.map((t) => (
                    <td key={t.id}>
                      {t.deadline
                        ? new Date(t.deadline).toLocaleString("en-IN")
                        : "Unconfirmed"}
                    </td>
                  ))}
                </tr>
                {Array.from(
                  new Set([
                    "estimatedValue",
                    "emd",
                    "fee",
                    "turnover",
                    "experience",
                    "projects",
                    "certification",
                    "document",
                    "technical",
                    ...selected.flatMap((t) => t.facts.map(([k]) => k)),
                  ]),
                ).map((kind) => (
                  <tr key={kind}>
                    <th scope="row">
                      {kind === "emd" ? "EMD" : kind.replace(/([A-Z])/g, " $1")}
                    </th>
                    {selected.map((t) => (
                      <td key={t.id}>
                        {t.facts
                          .filter(([k]) => k === kind)
                          .map(([, v]) => v)
                          .join(" / ") || "Not recorded"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}
    </>
  );
}
function Guide({ rows, profile }: { rows: Entry[]; profile: boolean }) {
  const [selected, select] = useState<number | null>(null);
  const ready = rows.filter((r) => r.status === "READY");
  const target = ready.find((r) => !r.results.length) ?? ready[0];
  const steps = [
    {
      label: "Profile",
      done: profile,
      title: profile ? "Your company profile" : "Introduce your company",
      copy: "Add financial details, past projects and certifications to check bids against your experience.",
      action: profile ? "Manage profiles" : "Create profile",
      to: "/companies",
    },
    {
      label: "Upload",
      done: !!ready.length,
      title: "Bring in a tender",
      copy: "Upload a PDF to search its pages, review clauses and save evidence for each requirement.",
      action: "Open tenders",
      to: "/tenders",
    },
    {
      label: "Review",
      done: rows.some((r) => r.results.length),
      title: target?.results.length
        ? "Explore your results"
        : "Check eligibility",
      copy: target
        ? target.title
        : "Verify the source text and compare each requirement with your company profile.",
      action: target ? "Open analysis" : "View tenders",
      to: target ? "/tenders/" + target.id : "/tenders",
    },
  ];
  const index = selected ?? (!profile ? 0 : !ready.length ? 1 : 2);
  const current = steps[index];
  return (
    <section className="guide" aria-label="Tender workflow">
      <div className="steps">
        {steps.map((step, i) => (
          <button
            key={step.label}
            aria-pressed={i === index}
            onClick={() => select(i)}
          >
            {step.done ? <Check size={13} /> : <span>0{i + 1}</span>}
            {step.label}
          </button>
        ))}
      </div>
      <div className="step-detail" key={index} aria-live="polite">
        <h2>{current.title}</h2>
        <p>{current.copy}</p>
        <Link to={current.to}>
          {current.action}
          <ArrowUpRight size={16} />
        </Link>
      </div>
    </section>
  );
}
function calendar(t: Entry) {
  const stamp = (ms: number) =>
    new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const end = Date.parse(t.deadline);
  const title = t.title.replace(/[\r\n]+/g, " ").replace(/[\\;,]/g, "\\$&");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TenderIQ//Submission//EN",
    "BEGIN:VEVENT",
    "UID:" + t.id + "@tenderiq",
    "DTSTAMP:" + stamp(Date.now()),
    "DTSTART:" + stamp(end),
    "SUMMARY:Submission deadline - " + title,
    "URL:" + location.origin + "/tenders/" + t.id,
    ...["P7D", "P1D", "PT1H"].flatMap((period) => [
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Tender submission due",
      "TRIGGER:-" + period,
      "END:VALARM",
    ]),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  return (
    "data:text/calendar;charset=utf-8," + encodeURIComponent(lines.join("\r\n"))
  );
}

function DeadlineInbox({ rows }: { rows: Entry[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const due = rows
    .filter(({ deadline }) => {
      const left = Date.parse(deadline) - now;
      return left > 0 && left <= 7 * 86400000;
    })
    .sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));

  const [alerts, enable] = useState(
    () =>
      localStorage.getItem("tenderIQ.alerts") === "on" &&
      "Notification" in window &&
      Notification.permission === "granted",
  );
  const [warning, warn] = useState("");
  useEffect(() => {
    if (!alerts) return;
    for (const t of due) {
      const left = Date.parse(t.deadline) - now;
      const stage =
        left <= 3600000 ? "1 hour" : left <= 86400000 ? "24 hours" : "7 days";
      const key = ["tenderIQ", t.id, t.deadline, stage].join("/");
      if (localStorage.getItem(key)) continue;
      try {
        const alert = new Notification("Submission due within " + stage, {
          body: t.title + " - " + new Date(t.deadline).toLocaleString(),
          tag: t.id,
        });
        alert.onclick = () => {
          window.focus();
          location.assign("/tenders/" + t.id);
        };
        localStorage.setItem(key, "sent");
      } catch {
        enable(false);
        warn("Browser alerts unavailable. Use the calendar download instead.");
        break;
      }
    }
  }, [due, alerts, now]);
  if (!rows.some((t) => Date.parse(t.deadline) > now)) return null;
  return (
    <article aria-labelledby="deadline-reminders">
      <h2 id="deadline-reminders">Deadline reminders</h2>
      <p>
        Get alerts at 7 days, 24 hours and 1 hour while this dashboard is open.
        Import a deadline into your calendar for offline reminders.
      </p>
      {"Notification" in window && (
        <button
          className="secondary"
          onClick={async () => {
            if (
              !alerts &&
              (await Notification.requestPermission()) !== "granted"
            ) {
              warn(
                "Allow notifications in your browser settings or use the calendar download.",
              );
              return;
            }
            warn("");
            localStorage.setItem("tenderIQ.alerts", alerts ? "off" : "on");
            enable(!alerts);
          }}
        >
          {alerts ? "Disable browser reminders" : "Enable browser reminders"}
        </button>
      )}
      <p role="status">{warning}</p>
      <ul aria-live="polite">
        {due.map((tender) => {
          const date = Date.parse(tender.deadline);
          return (
            <li key={tender.id}>
              <Link to={"/tenders/" + tender.id}>{tender.title}</Link>
              <span>
                {" "}
                ·{" "}
                {date - now <= 86400000
                  ? "Due within 24 hours"
                  : "Due within 7 days"}{" "}
                ·{" "}
              </span>
              <time dateTime={tender.deadline}>
                {new Date(date).toLocaleString("en-IN")}
              </time>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

function DeadlineList({ rows }: { rows: Entry[] }) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const deadlines = rows
    .filter((x) => x.deadline && Date.parse(x.deadline) > now)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  return (
    <>
      {" "}
      <Week deadlines={deadlines} />
      {!deadlines.length && <small>No confirmed upcoming dates.</small>}
      {deadlines.map((x) => (
        <p key={x.id}>
          <Link to={"/tenders/" + x.id}>{x.title}</Link> ·{" "}
          {new Date(x.deadline).toLocaleString()}{" "}
          <a download="TenderIQ-deadline.ics" href={calendar(x)}>
            Add to calendar
          </a>{" "}
          {Date.parse(x.deadline) - now < 7 * 86400000 && (
            <b className="countdown">
              {remaining(Date.parse(x.deadline) - now)} left
            </b>
          )}
        </p>
      ))}
    </>
  );
}
function Week({ deadlines }: { deadlines: Entry[] }) {
  const [offset, move] = useState(0);
  const now = new Date();
  const days = Array.from(
    { length: 7 },
    (_, i) =>
      new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset * 7 + i,
      ),
  );
  const format = (date: Date) =>
    date.toLocaleDateString("en-GB", { month: "short", day: "numeric" });
  return (
    <div className="week">
      <div>
        <button aria-label="Previous week" onClick={() => move(offset - 1)}>
          <ChevronLeft size={16} />
        </button>
        <button onClick={() => move(0)} title="Return to today">
          {format(days[0])} &ndash; {format(days[6])}
        </button>
        <button aria-label="Next week" onClick={() => move(offset + 1)}>
          <ChevronRight size={16} />
        </button>
      </div>
      <div>
        {days.map((day) => {
          const due = deadlines.filter(
            (r) => new Date(r.deadline).toDateString() === day.toDateString(),
          );
          const content = (
            <>
              <span>{day.toLocaleDateString("en", { weekday: "short" })}</span>
              <strong>{day.getDate()}</strong>
            </>
          );
          return due.length ? (
            <Link
              key={day.getTime()}
              title={due.map((r) => r.title).join(", ")}
              to={"/tenders/" + due[0].id}
            >
              {content}
            </Link>
          ) : (
            <div
              key={day.getTime()}
              className={
                day.toDateString() === now.toDateString() ? "today" : ""
              }
            >
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
}
function remaining(ms: number) {
  const s = Math.ceil(ms / 1000);
  return (
    Math.floor(s / 86400) +
    "d " +
    [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":")
  );
}
