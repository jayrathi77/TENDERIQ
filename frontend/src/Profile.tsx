import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { act, get } from "./client";
type Company = {
  id: string;
  name: string;
  industry: string;
  projectHistories: {
    title: string;
    completedAt: string;
    value: string | null;
  }[];
  certifications: { name: string }[];
} & Record<string, unknown>;
const fields = [
  "name",
  "industry",
  "location",
  "established",
  "turnover",
  "financialYear",
  "experience",
  "completed",
];
export function Profile() {
  const { data = [], error } = useQuery<Company[]>({
    queryKey: ["companies"],
    queryFn: () => get("/companies"),
  });
  const [editing, set] = useState<Company | null | undefined>();
  const c = editing;
  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker">Eligibility</span>
          <h1>Company profiles</h1>
        </div>
        {c === undefined && (
          <button onClick={() => set(null)}>Add company</button>
        )}
      </div>
      {error?.message}
      {c === undefined ? (
        <>
          {!data.length && (
            <article className="starter">
              <span className="kicker">Sample company</span>
              <h2>Orchid Works</h2>
              <p>Construction / Pune</p>
              <div className="chips">
                <span>INR 3 crore turnover</span>
                <span>ISO 9001</span>
                <span>5 projects</span>
              </div>
              <button
                onClick={() =>
                  set({
                    id: "",
                    name: "Fictional Orchid Works",
                    industry: "Construction",
                    location: "Pune",
                    turnover: "30000000",
                    financialYear: "2025-26",
                    established: 2017,
                    experience: 8,
                    completed: 5,
                    gst: true,
                    pan: true,
                    msme: null,
                    certifications: [{ name: "ISO 9001" }],
                    projectHistories: [],
                  })
                }
              >
                Try sample profile
              </button>
              <small>Edit the details before saving.</small>
            </article>
          )}
          {data.map((x) => (
            <article key={x.id}>
              <h2>{x.name}</h2>
              <div className="grid sm:grid-cols-3 gap-3">
                {[...fields.slice(1), "gst", "pan", "msme"].map((k) => (
                  <p key={k}>
                    {k} · <b>{String(x[k] ?? "Unknown")}</b>
                  </p>
                ))}
              </div>
              <p>{x.certifications.map((y) => y.name).join(", ")}</p>
              {x.projectHistories.map((y) => (
                <p key={y.title}>
                  {y.title} · {y.completedAt.slice(0, 10)} · ₹
                  {y.value ?? "unknown"}
                </p>
              ))}
              <Evidence company={x.id} />
              <button onClick={() => set(x)}>Edit</button>
              <button
                className="secondary"
                onClick={() =>
                  confirm("Delete company and its results?") &&
                  act("/companies/" + x.id, null, true)
                }
              >
                Delete
              </button>
            </article>
          ))}
        </>
      ) : (
        <form
          className="company-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body: Record<string, unknown> = {};
            for (const k of fields)
              body[k] = !f.get(k)
                ? null
                : ["established", "experience", "completed"].includes(k)
                  ? Number(f.get(k))
                  : f.get(k);
            for (const k of ["gst", "pan", "msme"])
              body[k] = f.get(k) ? f.get(k) === "true" : null;
            body.certifications = String(f.get("certs"))
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean);
            body.projects = String(f.get("projects"))
              .split("\n")
              .filter(Boolean)
              .map((line) => {
                const [title, completedAt, value] = line
                  .split("|")
                  .map((x) => x.trim());
                return { title, completedAt, value: value || null };
              });
            if (await act("/companies" + (c?.id ? "/" + c.id : ""), body))
              set(undefined);
          }}
        >
          <h2>{c?.id ? "Edit company" : "New company"}</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {fields.map((k, i) => (
              <label key={k}>
                {
                  [
                    "Name",
                    "Industry",
                    "Location",
                    "Established year",
                    "Annual turnover (INR)",
                    "Financial year",
                    "Experience (years)",
                    "Completed projects",
                  ][i]
                }
                <input
                  name={k}
                  required={i < 2}
                  defaultValue={String(c?.[k] ?? "")}
                />
              </label>
            ))}
            {["gst", "pan", "msme"].map((k) => (
              <label key={k}>
                {k.toUpperCase()}
                <select name={k} defaultValue={String(c?.[k] ?? "")}>
                  <option value="">Unknown</option>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </label>
            ))}
          </div>
          <label>
            Certifications and available documents, comma separated. Use exact
            requirement names (e.g. ISO 9001, PAN card).
            <input
              name="certs"
              defaultValue={c?.certifications.map((y) => y.name).join(", ")}
            />
          </label>
          <label>
            Projects, one per line · Title | YYYY-MM-DD | INR
            <textarea
              name="projects"
              defaultValue={c?.projectHistories
                .map((y) =>
                  [y.title, y.completedAt.slice(0, 10), y.value].join(" | "),
                )
                .join("\n")}
            />
          </label>
          <button>Save profile</button>
          <button
            className="secondary"
            type="button"
            onClick={() => set(undefined)}
          >
            Cancel
          </button>
        </form>
      )}
    </>
  );
}

function Evidence({ company }: { company: string }) {
  const path = "/companies/" + company + "/evidence";
  const [busy, setBusy] = useState(false);
  const { data = [], error } = useQuery<
    { id: string; name: string; matchedPage: number | null }[]
  >({ queryKey: [path], queryFn: () => get(path) });
  return (
    <details className="my-4">
      <summary>Supporting documents ({data.length})</summary>
      <p>
        Use the exact required document name. Text matching cannot confirm
        authenticity, ownership or expiry. Recheck eligibility after changes.
      </p>
      {error?.message}
      {data.map((file) => (
        <p key={file.id}>
          <a download href={"/api" + path + "/" + file.id}>
            {file.name}
          </a>{" "}
          /{" "}
          {file.matchedPage
            ? "Name found on page " + file.matchedPage
            : "Name not found. Review manually."}{" "}
          <button
            className="secondary"
            onClick={() =>
              confirm(
                "Remove this document and invalidate previous results?",
              ) && act(path + "/" + file.id, null, true)
            }
          >
            Remove
          </button>
        </p>
      ))}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          setBusy(true);
          try {
            if (await act(path, new FormData(form))) form.reset();
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Document name
          <input required minLength={2} maxLength={160} name="name" />
        </label>
        <label>
          Supporting PDF (5 MB max)
          <input type="file" name="pdf" required accept="application/pdf" />
        </label>
        <label>
          <input type="checkbox" required className="inline w-auto" /> I have
          checked this document belongs to this company and is valid.
        </label>
        <button disabled={busy}>
          {busy ? "Checking PDF..." : "Upload document"}
        </button>
      </form>
    </details>
  );
}
