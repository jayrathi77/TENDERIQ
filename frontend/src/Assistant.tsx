import { createPortal } from "react-dom";
import { ChevronRight, FileText, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { get } from "./client";
import type { Tender } from "./Tenders";
import { Chat } from "./Chat";
import "./assistant.css";

function Guide() {
  return (
    <svg className="iq-guide" viewBox="0 0 60 60" aria-hidden="true">
      <path d="M30 16V9" stroke="#74ffde" strokeWidth="3" />
      <circle cx="30" cy="7" r="3.5" fill="#8bffe4" />
      <rect x="3" y="26" width="54" height="14" rx="6" fill="#48dacb" />
      <rect x="7" y="13" width="46" height="39" rx="17" fill="#97e3ee" />
      <rect x="7" y="13" width="46" height="36" rx="17" fill="#f0ffff" />
      <rect x="12" y="19" width="36" height="25" rx="12" fill="#07364a" />
      <g className="iq-eyes" fill="#64ffe2">
        <rect x="20" y="26" width="5" height="8" rx="2.5" />
        <rect x="35" y="26" width="5" height="8" rx="2.5" />
      </g>
      <path
        d="M27 36Q30 39 33 36"
        stroke="#85ffe5"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
function TenderPicker({ close }: { close: () => void }) {
  const {
    data = [],
    isPending,
    error,
  } = useQuery<Tender[]>({
    queryKey: ["tenders"],
    queryFn: () => get("/tenders"),
    refetchInterval: 5000,
  });
  const ready = data.filter((t) => t.documents[0]?.status === "READY");
  return (
    <div className="iq-picker">
      <h2>Which tender can I help with?</h2>
      {isPending ? (
        <p>Loading tenders…</p>
      ) : error ? (
        <p role="alert">{error.message}</p>
      ) : ready.length ? (
        <>
          <p>Choose a tender to ask questions and see the source pages.</p>
          {ready.map((t) => (
            <Link key={t.id} to={"/tenders/" + t.id + "?assistant=1"}>
              <FileText size={18} />
              <span>{t.title}</span>
              <ChevronRight size={18} />
            </Link>
          ))}
        </>
      ) : (
        <p>
          Upload a PDF or try a sample. Your tender will appear here once
          processing finishes.
        </p>
      )}
      <Link
        to="/tenders"
        onClick={() => {
          close();
          window.scrollTo(0, 0);
        }}
      >
        <Plus size={18} />
        Upload or try a sample
      </Link>
    </div>
  );
}

export function Assistant({
  tender,
}: {
  tender?: { title: string; path: string; open: (page: number) => void };
}) {
  const [params, change] = useSearchParams();
  const [shown, show] = useState(
    Boolean(tender && params.get("assistant") === "1"),
  );
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById("assistant-slot")), []);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (tender && params.get("assistant") === "1") {
      const next = new URLSearchParams(params);
      next.delete("assistant");
      change(next, { replace: true });
    }
  }, [params, change, tender]);
  useEffect(() => {
    if (!shown) return;
    panel.current?.focus({ preventScroll: true });
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        show(false);
        requestAnimationFrame(() =>
          launcher.current?.focus({ preventScroll: true }),
        );
      }
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [shown]);
  return (
    <>
      {!shown &&
        slot &&
        createPortal(
          <button
            type="button"
            className="iq-launch"
            ref={launcher}
            aria-label="Open TenderIQ Assistant"
            aria-haspopup="dialog"
            onClick={() => show(true)}
          >
            <span>
              <Guide />
            </span>
            Ask TenderIQ
          </button>,
          slot,
        )}
      <div
        className={shown ? "iq-dock" : ""}
        ref={panel}
        hidden={!shown && !tender}
        role={shown ? "dialog" : undefined}
        aria-label={shown ? "TenderIQ Assistant" : undefined}
        tabIndex={shown ? -1 : undefined}
      >
        {shown && (
          <div className="iq-bar">
            <Guide />
            <div className="iq-identity">
              <strong>TenderIQ Assistant</strong>
              <div title={tender?.title}>
                {tender?.title || "Document search"}
              </div>
            </div>
            <button
              aria-label="Minimize assistant"
              onClick={() => {
                show(false);
                requestAnimationFrame(() =>
                  launcher.current?.focus({ preventScroll: true }),
                );
              }}
            >
              <Minus size={20} />
            </button>
          </div>
        )}
        {tender ? (
          <Chat
            key={tender.path}
            path={tender.path}
            open={(n) => {
              show(false);
              tender.open(n);
            }}
          />
        ) : shown ? (
          <TenderPicker close={() => show(false)} />
        ) : null}
      </div>
    </>
  );
}
