import { useState, useEffect } from "react";
import { useQuery, useQueries } from "@tanstack/react-query";
import { act, get, http, cache } from "./client";
type Row = {
  kind: string;
  page: number;
  value: string | null;
  unit: string | null;
  source: string;
  conditional: boolean;
  mandatory: boolean | null;
  reviewed: boolean;
  eligibilityResults?: { companyId: string; status: string }[];
};
const blank: Row = {
  kind: "turnover",
  page: 1,
  value: null,
  unit: null,
  source: "",
  mandatory: null,
  conditional: true,
  reviewed: false,
};
export function Analysis({
  path,
  open,
}: {
  path: string;
  open: (n: number) => void;
}) {
  const {
    data: rows = [],
    error,
    isSuccess,
  } = useQuery<Row[]>({
    queryKey: [path, "facts"],
    queryFn: () => get(path + "/facts"),
  });
  const { data: companies = [] } = useQuery<
    { name: string; id: string; certifications: { name: string }[] }[]
  >({ queryKey: ["companies"], queryFn: () => get("/companies") });
  const [cid, select] = useState(""),
    [draft, edit] = useState<Row | null>(null),
    [index, set] = useState(-1),
    [busy, wait] = useState(false);
  const company = companies.find((c) => c.id === cid) ?? companies[0];
  const [gapsOnly, showGaps] = useState(false);
  useEffect(() => {
    const key = "extract:" + path;
    if (!isSuccess || sessionStorage.getItem(key) !== "yes") return;
    sessionStorage.removeItem(key);
    if (rows.length) return;
    wait(true);
    void act(path + "/extract", { onlyIfEmpty: true }).finally(() =>
      wait(false),
    );
  }, [path, isSuccess, rows.length]);
  const decision = useQuery<{
    decision: string;
    percent: number | null;
    unresolved: number;
    total: number;
    passed: number;
    failed: number;
  }>({
    queryKey: [path, "decision", company?.id],
    queryFn: () => get(path + "/assessment/" + company?.id),
    enabled: !!company && !!rows.length,
    refetchInterval: 60000,
  });
  const risks = useQuery<
    {
      title: string;
      severity: string;
      source: string;
      page: number;
      reason: string;
      action: string;
    }[]
  >({ queryKey: [path, "risks"], queryFn: () => get(path + "/risks") });
  const results = rows.map(
    (x) =>
      x.eligibilityResults?.find((y) => y.companyId === company?.id)?.status,
  );
  const passed = results.filter((x) => x === "Satisfied").length,
    failed = results.filter((x) => x === "Not Satisfied").length;
  const checked = results.filter(Boolean).length;
  const summary = rows.filter((x) =>
    [
      "title",
      "issuer",
      "reference",
      "description",
      "estimatedValue",
      "emd",
      "fee",
      "deadline",
      "opening",
      "payment",
    ].includes(x.kind),
  );
  const missing = rows.filter(
    (x, i) =>
      x.kind === "document" && results[i] === "Missing Company Information",
  );
  async function run(action: string, body?: unknown) {
    wait(true);
    const result = await act(path + "/" + action, body);
    wait(false);
    if (result) edit(null);
  }
  return (
    <>
      <nav aria-label="Tender sections" className="flex flex-wrap gap-4 my-4">
        {["Requirements", "Compliance", "Documents", "Risks", "Assistant"].map(
          (name) => (
            <button
              className="secondary"
              key={name}
              onClick={() =>
                document
                  .getElementById("section-" + name)
                  ?.scrollIntoView({ block: "center" })
              }
            >
              {name}
            </button>
          ),
        )}
      </nav>
      {!!summary.length && (
        <article>
          <h2>Tender summary</h2>
          {summary.map((x, i) => (
            <p key={i}>
              <strong>
                {(
                  { emd: "EMD", estimatedValue: "Estimated value" } as Record<
                    string,
                    string
                  >
                )[x.kind] || x.kind[0].toUpperCase() + x.kind.slice(1)}
              </strong>{" "}
              {x.value || x.source} {x.unit}{" "}
              <button className="secondary" onClick={() => open(x.page)}>
                Page {x.page}
              </button>{" "}
              {!x.reviewed && "Unverified"}
            </p>
          ))}
        </article>
      )}
      <article>
        <h2 id="section-Requirements">Requirement review</h2>
        {error?.message}
        <p>
          Verify each source and its financial period before confirming. A new
          extraction sends document text to Gemini and replaces saved edits.
        </p>
        <button
          disabled={busy}
          onClick={() => {
            if (!rows.length || confirm("Replace all requirements?"))
              run("extract");
          }}
        >
          Extract with Gemini
        </button>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            edit(blank);
            set(-1);
          }}
        >
          Add requirement
        </button>
        {busy && " Working…"}
        {draft && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const next = rows.slice();
              next[index < 0 ? next.length : index] = draft;
              run("facts", next);
            }}
          >
            <label>
              Type
              <select
                value={draft.kind}
                onChange={(e) => edit({ ...draft, kind: e.target.value })}
              >
                {"title reference issuer description estimatedValue emd fee deadline opening turnover averagePeriod experience certification projects document technical exemption payment gst msme"
                  .split(" ")
                  .map((k) => (
                    <option key={k}>{k}</option>
                  ))}
              </select>
            </label>
            <label>
              Page
              <input
                type="number"
                min="1"
                value={draft.page}
                onChange={(e) => edit({ ...draft, page: +e.target.value })}
              />
            </label>
            <label>
              Exact source
              <textarea
                required
                value={draft.source}
                onChange={(e) => edit({ ...draft, source: e.target.value })}
              />
            </label>
            {(["value", "unit"] as const).map((k) => (
              <label key={k}>
                {k}
                {draft.kind === "deadline" && k === "value"
                  ? " · ISO date with time zone"
                  : ""}
                <input
                  value={draft[k] ?? ""}
                  onChange={(e) =>
                    edit({ ...draft, [k]: e.target.value || null })
                  }
                />
              </label>
            ))}
            <label>
              Mandatory
              <select
                value={String(draft.mandatory)}
                onChange={(e) =>
                  edit({
                    ...draft,
                    mandatory:
                      e.target.value === "null"
                        ? null
                        : e.target.value === "true",
                  })
                }
              >
                <option value="null">Unknown</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </label>
            {(["conditional", "reviewed"] as const).map((k) => (
              <label key={k}>
                <input
                  className="inline w-auto"
                  type="checkbox"
                  checked={draft[k]}
                  onChange={(e) => edit({ ...draft, [k]: e.target.checked })}
                />{" "}
                {k}
              </label>
            ))}
            <button disabled={busy}>Save evidence</button>
            <button type="button" onClick={() => edit(null)}>
              Cancel
            </button>
          </form>
        )}
        <h3 id="section-Compliance">Compliance matrix</h3>
        {company ? (
          <>
            <label>
              Compare company
              <select
                value={company.id}
                onChange={(e) => select(e.target.value)}
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={busy || !rows.length}
              onClick={() => run("evaluate", { companyId: company.id })}
            >
              Analyze eligibility
            </button>
            <a href={"/api" + path + "/report/" + company.id} download>
              Download PDF report
            </a>
            {companies.length > 1 && (
              <CompanyComparison
                key={path}
                {...{ path, companies, select, wait }}
                disabled={busy || !rows.length}
              />
            )}
          </>
        ) : (
          <p>Create a company profile to compare.</p>
        )}
        {!!company && !!rows.length && (
          <section aria-live="polite">
            <h3>Bid recommendation</h3>
            <p>
              {decision.error?.message ||
                decision.data?.decision ||
                "Checking..."}
            </p>
            {decision.data?.percent != null && (
              <div className="my-3">
                <strong>Requirement coverage {decision.data.percent}%</strong>
                <progress
                  className="block w-full accent-teal-700"
                  aria-label="Requirement coverage"
                  max={100}
                  value={decision.data.percent}
                />
                <small>
                  {decision.data.passed} of {decision.data.total} applicable
                  requirements passed. Unresolved checks count toward the total.
                </small>
              </div>
            )}
            {!!missing.length && (
              <>
                <h3>Missing documents ({missing.length})</h3>
                <p>
                  These names have no current match in the company profile. Add
                  available documents and rerun eligibility.
                </p>
                {missing.map((x, i) => (
                  <button
                    className="secondary"
                    key={i}
                    onClick={() => open(x.page)}
                  >
                    {x.value || x.source} &middot; Page {x.page}
                  </button>
                ))}
              </>
            )}
          </section>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            "Checked " + checked,
            "Satisfied " + passed,
            "Failed " + failed,
            "Unresolved " +
              (rows.length -
                passed -
                failed -
                results.filter((x) => x === "Not Applicable").length),
          ].map((s) => (
            <strong className="bg-teal-50 p-3 rounded-lg" key={s}>
              {s}
            </strong>
          ))}
        </div>
        {!!checked && (
          <label>
            <input
              type="checkbox"
              className="inline w-auto"
              checked={gapsOnly}
              onChange={(e) => showGaps(e.target.checked)}
            />{" "}
            Show failed and unresolved checks only
          </label>
        )}
        {rows.map((x, i) =>
          gapsOnly &&
          !!checked &&
          ["Satisfied", "Not Applicable"].includes(results[i] ?? "") ? null : (
            <div className="border-b border-slate-200 py-4" key={i}>
              <b>
                {x.kind} · {x.value ?? "Unknown"} {x.unit}
              </b>{" "}
              · {x.reviewed ? "Reviewed" : "Pending review"}
              <p>
                {x.mandatory === null
                  ? "Verify obligation"
                  : x.mandatory
                    ? "Mandatory"
                    : "Optional"}
                {x.conditional ? " · Conditional" : ""} · {x.source}
              </p>
              <p>
                Company ·{" "}
                {x.kind === "certification" || x.kind === "document"
                  ? company?.certifications.map((y) => y.name).join(", ")
                  : String(
                      (company as unknown as Record<string, unknown>)?.[
                        x.kind === "projects" ? "completed" : x.kind
                      ] ?? "—",
                    )}{" "}
                · <strong>{results[i] || "Unchecked"}</strong>
              </p>
              <button className="secondary" onClick={() => open(x.page)}>
                Page {x.page}
              </button>
              <button
                onClick={() => {
                  edit(x);
                  set(i);
                }}
              >
                Review
              </button>
            </div>
          ),
        )}
        <h2 id="section-Documents">Mandatory document checklist</h2>
        {!rows.some((x) => x.kind === "document" && x.mandatory) && (
          <p>No mandatory documents recorded. Verify the original tender.</p>
        )}
        {rows.map(
          (x, i) =>
            x.kind === "document" &&
            x.mandatory && (
              <p key={i}>
                <strong>{x.value || x.source}</strong> /{" "}
                {results[i] === "Satisfied"
                  ? "Listed in profile"
                  : results[i] === "Missing Company Information"
                    ? "Missing from profile"
                    : "Verify manually"}{" "}
                <button className="secondary" onClick={() => open(x.page)}>
                  Page {x.page}
                </button>
              </p>
            ),
        )}
      </article>
      <article id="section-Risks">
        <h2>Contract risks {risks.data && " · " + risks.data.length}</h2>
        <p>
          Rule-based screening of readable text. High flags cover penalties,
          termination and debarment. Medium flags cover cost and delivery
          obligations. Verify exceptions in the PDF.
        </p>
        {risks.error?.message ||
          (risks.isPending
            ? "Scanning clauses…"
            : !risks.data?.length
              ? "No matching language found. Review the original document."
              : null)}
        {risks.data?.map((x) => (
          <details
            key={x.title + x.page}
            className="my-3 rounded-xl border border-slate-200 p-4"
          >
            <summary className="cursor-pointer font-semibold">
              <span
                className={
                  x.severity === "High" ? "text-red-700" : "text-amber-800"
                }
              >
                {x.severity}
              </span>{" "}
              · {x.title} · p. {x.page}
            </summary>
            <blockquote className="my-3 border-l-4 border-teal-600 pl-3 break-words">
              {x.source}
            </blockquote>
            <p>
              {x.reason} {x.action}
            </p>
            <button className="secondary" onClick={() => open(x.page)}>
              Page {x.page}
            </button>
          </details>
        ))}
      </article>
    </>
  );
}

function CompanyComparison({
  path,
  companies,
  select,
  wait,
  disabled,
}: {
  path: string;
  companies: { name: string; id: string }[];
  select: (id: string) => void;
  wait: (busy: boolean) => void;
  disabled: boolean;
}) {
  const [picked, pick] = useState<string[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [progress, update] = useState("");
  const checked = companies.filter((c) => done.includes(c.id));
  const answers = useQueries({
    queries: checked.map((c) => ({
      queryKey: [path, "decision", c.id],
      queryFn: (): Promise<{
        decision: string;
        percent: number | null;
        passed: number;
        failed: number;
        unresolved: number;
      }> => get(path + "/assessment/" + c.id),
      refetchInterval: 60000,
    })),
  });
  async function compare(group: typeof companies) {
    wait(true);
    setDone([]);
    setFailed([]);
    const ok: string[] = [],
      errors: string[] = [];
    try {
      for (const c of group) {
        update(
          "Checking " +
            (ok.length + errors.length + 1) +
            " of " +
            group.length +
            " — " +
            c.name,
        );
        try {
          await http.post(path + "/evaluate", { companyId: c.id });
          ok.push(c.id);
        } catch {
          errors.push(c.id);
        }
      }
      await cache.invalidateQueries({ queryKey: [path] });
      setDone(ok);
      setFailed(errors);
    } finally {
      update("");
      wait(false);
    }
  }
  const chosen = companies.filter((c) => picked.includes(c.id));
  return (
    <details className="my-4 rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold">
        Compare multiple companies
      </summary>
      <p>
        Use the same tender requirements for each profile. Select a company name
        in the results to inspect its compliance matrix below.
      </p>
      <fieldset disabled={disabled}>
        <legend>Choose companies</legend>
        {companies.map((c) => (
          <label key={c.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={picked.includes(c.id)}
              onChange={(e) =>
                pick(
                  e.target.checked
                    ? [...picked, c.id]
                    : picked.filter((id) => id !== c.id),
                )
              }
            />
            {c.name}
          </label>
        ))}
        <div className="flex flex-wrap gap-2 my-3">
          <button
            type="button"
            disabled={chosen.length < 2}
            onClick={() => compare(chosen)}
          >
            Compare selected ({chosen.length})
          </button>
          <button type="button" onClick={() => compare(companies)}>
            Compare all ({companies.length})
          </button>
        </div>
      </fieldset>
      <p role="status">{progress}</p>
      {companies
        .filter((c) => failed.includes(c.id))
        .map((c) => (
          <p key={c.id} role="alert">
            Could not evaluate {c.name}. Retry the comparison.
          </p>
        ))}
      {!!checked.length && (
        <div className="overflow-x-auto">
          <table>
            <caption>Company comparison for this tender</caption>
            <thead>
              <tr>
                {[
                  "Company",
                  "Coverage",
                  "Passed",
                  "Failed",
                  "Unresolved",
                  "Recommendation",
                  "Report",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {checked.map((c, i) => {
                const { data, error, isFetching } = answers[i];
                return (
                  <tr key={c.id}>
                    <th scope="row">
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => select(c.id)}
                      >
                        {c.name}
                      </button>
                    </th>
                    {error || !data || isFetching ? (
                      <td colSpan={6}>
                        {error ? "Assessment unavailable" : "Loading…"}
                      </td>
                    ) : (
                      <>
                        <td>
                          {data.percent == null ? "—" : data.percent + "%"}
                        </td>
                        <td>{data.passed}</td>
                        <td>{data.failed}</td>
                        <td>{data.unresolved}</td>
                        <td>{data.decision}</td>
                        <td>
                          <a href={"/api" + path + "/report/" + c.id} download>
                            PDF
                          </a>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
