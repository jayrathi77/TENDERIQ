import { PageMap } from "./Explore";
import { CloudUpload, FileText, Bookmark, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useState } from "react";
import { get, act } from "./client";
import { Analysis } from "./Analysis";
import { Assistant } from "./Assistant";
export type Tender = {
  id: string;
  title: string;
  createdAt: string;
  deadline: string | null;
  documents: { status: string; error: string | null }[];
  bookmarks: unknown[];
};
export function Tenders({ saved = false }) {
  const { data = [], error } = useQuery<Tender[]>({
    queryKey: ["tenders"],
    queryFn: () => get("/tenders"),
    refetchInterval: 5000,
  });
  const [busy, set] = useState(false);
  const [percent, progress] = useState(0);
  const [issue, show] = useState("");
  const nav = useNavigate();
  const [auto, setAuto] = useState(false);
  async function sample(name: string) {
    show("");
    set(true);
    try {
      const response = await fetch("/" + name + ".pdf");
      if (!response.ok) throw Error();
      const pdf = new File([await response.blob()], "Sample " + name + ".pdf", {
        type: "application/pdf",
      });
      await send(pdf);
    } catch {
      show("Sample unavailable. Try again or upload a PDF.");
    } finally {
      set(false);
    }
  }
  async function send(file?: File, others: File[] = []) {
    if (!file || busy) return;
    const body = new FormData();
    for (const pdf of [file, ...others]) body.append("pdf", pdf);
    set(true);
    progress(0);
    const t = await act("/tenders", body, false, progress);
    progress(0);
    set(false);
    if (t) {
      if (auto) sessionStorage.setItem("extract:/tenders/" + t.id, "yes");
      nav("/tenders/" + t.id);
    }
  }
  const rows = data.filter((t) => !saved || t.bookmarks.length);
  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker">
            {saved ? "Shortlist" : "Document library"}
          </span>
          <h1>{saved ? "Bookmarks" : "My tenders"}</h1>
        </div>
        {saved && <Link to="/tenders">Browse tenders</Link>}
      </div>
      {error?.message}
      {!saved && (
        <article
          className="dropzone text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void send(
              e.dataTransfer.files[0],
              Array.from(e.dataTransfer.files).slice(1),
            );
          }}
        >
          <label className="upload-target">
            <CloudUpload size={32} />
            <strong>Drop tender PDFs here</strong>
            <span>Up to 5 files, 500 pages and 15 MB combined</span>
            <span className="browse-pdf">
              {busy ? "Uploading…" : "Choose PDFs"}
            </span>
            <input
              type="file"
              multiple
              accept="application/pdf"
              disabled={busy}
              onChange={(e) =>
                send(
                  e.target.files?.[0],
                  Array.from(e.target.files ?? []).slice(1),
                )
              }
            />
          </label>
          <label className="upload-consent">
            <input
              className="inline w-auto"
              type="checkbox"
              disabled={busy}
              checked={auto}
              onChange={(e) => setAuto(e.target.checked)}
            />{" "}
            Automatically send PDF text to Gemini for extraction after upload.
            Keep the tender open until processing finishes.
          </label>
          <small>
            Multiple PDFs form one review copy in selection order. Keep signed
            originals. Verify amendment precedence manually.
          </small>
        </article>
      )}
      {busy && (
        <div role="status">
          {" "}
          {percent === 100
            ? "Saving document..."
            : "Uploading " + percent + "%"}
          <progress value={percent} max="100" className="block w-full" />
        </div>
      )}
      {issue && <p role="alert">{issue}</p>}
      {saved && !rows.length && (
        <article className="starter">
          <span className="kicker">Shortlist</span>
          <h2>Keep bids within reach</h2>
          {data.length ? (
            data.map((t) => (
              <div key={t.id}>
                <button
                  className="secondary"
                  onClick={() => act("/tenders/" + t.id + "/bookmark")}
                >
                  Save to bookmarks
                </button>
                {t.title}
              </div>
            ))
          ) : (
            <Link to="/tenders">Browse tenders or upload a PDF</Link>
          )}
        </article>
      )}
      {!data.length && (
        <>
          <h2>Explore sample tenders</h2>
          <small>
            Preview a fictional PDF or add it to your workspace for analysis.
          </small>
          <div className="grid sm:grid-cols-2 gap-4">
            {["Orchid", "Cedar"].map((name, i) => (
              <article key={name} className="starter">
                <span className="kicker">Sample / 0{i + 1}</span>
                <h2>{name}.pdf</h2>
                <button disabled={busy} onClick={() => sample(name)}>
                  Analyze {name}
                </button>
                <a target="_blank" rel="noreferrer" href={"/" + name + ".pdf"}>
                  Preview PDF
                </a>
              </article>
            ))}
          </div>
        </>
      )}
      {rows.length > 0 && (
        <div className="list-title">
          <h2>{saved ? "Saved tenders" : "Uploaded tenders"}</h2>
          <span>{rows.length}</span>
        </div>
      )}
      {rows.map((t) => (
        <article className="file-row" key={t.id}>
          <Link to={"/tenders/" + t.id}>
            <FileText size={20} />
            {t.title}
          </Link>
          <span className="file-state" data-stage={t.documents[0]?.status}>
            {t.documents[0]?.status}
          </span>
          <div>
            <button
              className="secondary"
              onClick={() => act("/tenders/" + t.id + "/bookmark")}
            >
              <Bookmark
                size={16}
                fill={t.bookmarks.length ? "currentColor" : "none"}
              />
              {t.bookmarks.length ? "Unbookmark" : "Bookmark"}
            </button>
            <button
              className="secondary"
              onClick={() =>
                confirm("Delete file, analysis and conversations?") &&
                act("/tenders/" + t.id, null, true)
              }
            >
              <Trash2 size={16} />
              Delete
            </button>
          </div>
        </article>
      ))}
    </>
  );
}
export function Detail() {
  const { id } = useParams(),
    path = "/tenders/" + id;
  const { data: d, error } = useQuery({
    queryKey: [path],
    queryFn: () => get(path),
    refetchInterval: (q) =>
      ["READY", "FAILED"].includes(q.state.data?.status) ? false : 3000,
  });
  const [split, resize] = useState(50);
  const [side, toggle] = useState(false);
  const [page, go] = useState(1);
  const unreadable = ((d?.pages ?? []) as string[]).flatMap((text, i) =>
    text.trim() ? [] : [i + 1],
  );
  if (error)
    return (
      <article>
        <p>{error.message}</p>
        <Link to="/tenders">Back to tenders</Link>
      </article>
    );
  if (!d) return <p>{"Opening tender…"}</p>;
  return (
    <>
      <Link to="/tenders">← My tenders</Link>
      <div className="page-head">
        <h1>{d.title}</h1>
        <span className="file-state" data-stage={d.status}>
          {d.status}
        </span>
      </div>
      {d.sources?.length > 0 && (
        <article>
          <h2>Documents and amendments</h2>
          <p>
            Page references use combined numbering. Check revised terms before
            confirming deadlines.
          </p>
          {d.sources.map((s: { name: string; start: number; end: number }) => (
            <button
              className="secondary"
              key={s.start}
              disabled={d.status !== "READY"}
              onClick={() => openPage(go, s.start)}
            >
              {s.name} · pp. {s.start}–{s.end}
            </button>
          ))}
        </article>
      )}
      {d.error && <p role="alert">{d.error}</p>}
      {d.status === "FAILED" && (
        <button onClick={() => act(path + "/retry")}>Retry</button>
      )}
      {d.status === "READY" && (
        <>
          <article role="alert" hidden={!unreadable.length}>
            {unreadable.length > 0 && (
              <>
                No readable text on pages {unreadable.join(", ")}. Check the
                original PDF for missing clauses before relying on analysis or
                search.
                <button onClick={() => openPage(go, unreadable[0])}>
                  Review first unreadable page
                </button>
              </>
            )}
          </article>
          <PageMap
            key={path}
            pages={d.pages}
            page={page}
            open={(n) => openPage(go, n)}
          />
          <div className="hidden lg:block">
            <button
              className="secondary"
              onClick={() => {
                toggle(!side);
                const el = document.getElementById(
                  "viewer",
                ) as HTMLDetailsElement;
                el.open = !side;
              }}
            >
              {side ? "Close split view" : "Read PDF beside chat"}
            </button>
            {side && (
              <label>
                Document width
                <input
                  type="range"
                  min={35}
                  max={65}
                  value={split}
                  onChange={(e) => resize(+e.target.value)}
                />
              </label>
            )}
          </div>
          <div
            className={side ? "lg:grid gap-4 items-start" : ""}
            style={{
              gridTemplateColumns:
                "minmax(0," + split + "fr) minmax(0," + (100 - split) + "fr)",
            }}
          >
            <details
              id="viewer"
              className={
                side ? "lg:sticky lg:top-4 lg:max-h-[85vh] overflow-auto" : ""
              }
            >
              <summary>Document viewer · Page {page}</summary>
              {d.sources?.map(
                (s: { name: string; start: number; end: number }) =>
                  page >= s.start &&
                  page <= s.end && (
                    <p key={s.start}>
                      {s.name} · Original page {page - s.start + 1}
                    </p>
                  ),
              )}
              <select
                aria-label="Page"
                value={page}
                onChange={(e) => go(+e.target.value)}
              >
                {d.pages.map((text: string, i: number) => (
                  <option key={i} value={i + 1}>
                    Page {i + 1}
                    {!text.trim() && " (no readable text)"}
                  </option>
                ))}
              </select>
              <a
                className="pdf-link"
                target="_blank"
                rel="noreferrer"
                href={"/api" + path + "/pdf#page=" + page}
              >
                {d.sources
                  ? "Open combined review PDF"
                  : "Open original PDF in a new tab"}
              </a>
              <iframe
                title="Original PDF"
                key={page}
                src={"/api" + path + "/pdf#page=" + page}
                className="w-full h-96"
              />
              <article>
                {d.pages[page - 1] || "No readable text on this page."}
              </article>
            </details>
            <div className={side ? "flex flex-col-reverse min-w-0" : ""}>
              <div>
                <Analysis
                  key={path + "review"}
                  path={path}
                  open={(n) => openPage(go, n)}
                />
              </div>
              <Assistant
                key={path}
                tender={{ path, title: d.title, open: (n) => openPage(go, n) }}
              />
            </div>
          </div>
        </>
      )}
    </>
  );
}
export function openPage(go: (n: number) => void, n: number) {
  go(n);
  const el = document.querySelector("details#viewer") as HTMLDetailsElement;
  el.open = true;
  el.scrollIntoView();
}
