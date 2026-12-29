import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Search,
  ArrowUpRight,
  FileText,
  CornerDownLeft,
  X,
  ScanText,
  Bookmark,
  LayoutDashboard,
  Building2,
  Settings,
  Upload,
} from "lucide-react";
import { get } from "./client";
import type { Tender } from "./Tenders";

export function Switcher() {
  const modal = useRef<HTMLDialogElement>(null),
    focus = useRef<HTMLInputElement>(null),
    nav = useNavigate();
  const [opened, set] = useState(false),
    [term, type] = useState(""),
    [pos, move] = useState(0);
  const { data = [], error } = useQuery<Tender[]>({
    queryKey: ["tenders"],
    queryFn: () => get("/tenders"),
    enabled: opened,
  });
  function show() {
    type("");
    move(0);
    set(true);
    modal.current?.showModal();
    focus.current?.focus();
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const entries = [
    { label: "Upload or browse tenders", to: "/tenders", Icon: Upload },
    { label: "Workspace overview", to: "/", Icon: LayoutDashboard },
    { label: "Company profiles", to: "/companies", Icon: Building2 },
    { label: "Saved bookmarks", to: "/bookmarks", Icon: Bookmark },
    { label: "Appearance and settings", to: "/settings", Icon: Settings },
    ...data.map((t) => ({
      label: t.title,
      to: "/tenders/" + t.id,
      Icon: FileText,
    })),
  ].filter((e) => e.label.toLowerCase().includes(term.trim().toLowerCase()));
  const index = Math.min(pos, entries.length - 1);
  function visit(path: string) {
    modal.current?.close();
    nav(path);
  }
  useEffect(() => {
    if (opened)
      modal.current
        ?.querySelector("[aria-current=true]")
        ?.scrollIntoView({ block: "nearest" });
  }, [index, opened]);
  return (
    <>
      <button className="quick" onClick={show} aria-label="Quick search">
        <Search size={16} />
        Find anything<kbd>Ctrl K</kbd>
      </button>
      <dialog
        ref={modal}
        className="finder"
        aria-label="Quick navigation"
        onClose={() => set(false)}
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <div>
          <header>
            <Search />
            <input
              ref={focus}
              aria-label="Find pages and tenders"
              placeholder="Search pages and tender files"
              value={term}
              onChange={(e) => {
                type(e.target.value);
                move(0);
              }}
              onKeyDown={(e) => {
                if (!entries.length) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  visit(entries[index].to);
                }
                if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                  e.preventDefault();
                  move(
                    (index +
                      (e.key === "ArrowDown" ? 1 : -1) +
                      entries.length) %
                      entries.length,
                  );
                }
              }}
            />
            <button
              aria-label="Close search"
              onClick={() => modal.current?.close()}
            >
              <X />
            </button>
          </header>
          <section>
            {opened &&
              entries.map(({ label, to, Icon }, i) => (
                <button
                  key={to}
                  aria-current={i === index}
                  onClick={() => visit(to)}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                  {i === index ? (
                    <CornerDownLeft size={16} />
                  ) : (
                    <ArrowUpRight size={16} />
                  )}
                </button>
              ))}
            {!entries.length && <p>No matches. Try a shorter title.</p>}
            {error && <p>Unable to load tender files.</p>}
          </section>
          <small>
            Arrow keys to move &nbsp; / &nbsp; Enter to open &nbsp; / &nbsp; Esc
            to close
          </small>
        </div>
      </dialog>
    </>
  );
}

export function PageMap({
  pages,
  page,
  open,
}: {
  pages: string[];
  page: number;
  open: (n: number) => void;
}) {
  const [query, search] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = pages.flatMap((text, i) =>
    text.toLowerCase().includes(needle) ? [i] : [],
  );
  const max = Math.max(1, ...pages.map((t) => t.length));
  return (
    <section className="atlas">
      <header>
        <div>
          <span className="kicker">Document map</span>
          <h2>
            <ScanText />
            {pages.length} {pages.length === 1 ? "page" : "pages"}
          </h2>
        </div>
        <input
          type="search"
          aria-label="Find text in PDF"
          placeholder="Find a clause or keyword"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches.length) open(matches[0] + 1);
          }}
        />
      </header>
      <div className="strips">
        {pages.map((t, i) => (
          <button
            key={i}
            aria-label={"Open PDF page " + (i + 1)}
            title={"Page " + (i + 1) + (t ? "" : " - no text")}
            className={
              !t.trim() ? "blank" : needle && !matches.includes(i) ? "dim" : ""
            }
            aria-current={page === i + 1}
            onClick={() => open(i + 1)}
          >
            <i style={{ height: Math.round(10 + (40 * t.length) / max) }} />
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
      <small aria-live="polite">
        {needle
          ? matches.length + " matching pages"
          : "Bar height shows extracted text length. Select a page to open it."}
      </small>
      {needle && (
        <div className="hits">
          {matches.map((i) => {
            const text = pages[i],
              at = text.toLowerCase().indexOf(needle);
            return (
              <button key={i} onClick={() => open(i + 1)}>
                <b>p. {i + 1}</b>
                <span>
                  {text.slice(Math.max(0, at - 35), at)}
                  <mark>{text.slice(at, at + needle.length)}</mark>
                  {text.slice(at + needle.length, at + needle.length + 65)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
