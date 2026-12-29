import "./chat.css";
import {
  ArrowUp,
  SlidersHorizontal,
  ArrowUpRight,
  CalendarClock,
  BadgeCheck,
  ChartNoAxesColumn,
  Sparkles,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { act, get } from "./client";
type ChatRow = {
  id: string;
  title: string;
  chatMessages: {
    role: string;
    content: string;
    citations: { chunk: { page: number; content: string } }[];
  }[];
};
export function Chat({
  path,
  open,
}: {
  path: string;
  open: (n: number) => void;
}) {
  const url = path + "/chat";
  const { data = [], error } = useQuery<ChatRow[]>({
    queryKey: [url],
    queryFn: () => get(url),
  });
  const [session, set] = useState(""),
    [question, ask] = useState(""),
    [external, consent] = useState(false),
    [k, limit] = useState(4),
    [busy, wait] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const messages = data.find((x) => x.id === session)?.chatMessages;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages?.length, session]);
  async function submit() {
    if (busy || !question.trim()) return;
    wait(true);
    try {
      const sid = await act(url, {
        question,
        k,
        external,
        session: session || undefined,
      });
      if (sid) {
        set(sid);
        ask("");
      }
    } finally {
      wait(false);
    }
  }
  return (
    <article id="section-Assistant" className={busy ? "iq-working" : ""}>
      <div className="iq-banner">
        <div className="iq-orb" aria-hidden="true">
          {Array.from({ length: 16 }, (_, i) => (
            <i
              key={i}
              style={{
                transform: "rotate(" + i * 11.25 + "deg) rotateX(48deg)",
              }}
            />
          ))}
          <Sparkles size={27} />
        </div>
        <div>
          <span className="iq-mode">
            {external ? "Gemini answers" : "Local search"}
          </span>
          <h2>TenderIQ Assistant</h2>
          <div role="status">
            {busy ? (
              <>
                <span className="iq-wave" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                Finding evidence in your tender…
              </>
            ) : (
              "Ask about this tender and check the source pages."
            )}
          </div>
        </div>
      </div>
      <div className="iq-main">
        {data.length > 0 && (
          <div className="iq-history">
            {" "}
            <select
              disabled={busy}
              aria-label="Conversation"
              value={session}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">New conversation</option>
              {data.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </select>
            {session && (
              <button
                disabled={busy}
                className="secondary"
                onClick={async () => {
                  if (
                    confirm("Clear this conversation?") &&
                    (await act(url + "/" + session, null, true))
                  )
                    set("");
                }}
              >
                Clear chat
              </button>
            )}
          </div>
        )}
        {error && <div role="alert">{error.message}</div>}
        <div ref={log} role="log" className="iq-log">
          {messages?.map((m, i) => (
            <div className={"iq-message " + m.role} key={i}>
              <b>
                {m.role === "assistant" ? (
                  <>
                    <Sparkles size={15} />
                    assistant
                  </>
                ) : (
                  "You"
                )}
              </b>
              <p>{m.content}</p>
              <button
                className="secondary"
                onClick={async (e) => {
                  const button = e.currentTarget;
                  try {
                    await navigator.clipboard.writeText(m.content);
                    button.textContent = "Copied";
                  } catch {
                    button.textContent = "Select text to copy";
                  }
                }}
              >
                Copy message
              </button>
              {m.citations.map(({ chunk }, j) => (
                <p className="iq-source" key={j}>
                  <button
                    className="secondary"
                    onClick={() => open(chunk.page)}
                  >
                    Page {chunk.page}
                  </button>
                  {chunk.content}
                </p>
              ))}
            </div>
          ))}
        </div>
        {!session && !busy && (
          <div className="iq-welcome">
            <span>How can I help?</span>Ask about a clause or try one of these
            questions. I will show you where to look in the PDF.
          </div>
        )}
        {busy && (
          <div role="status" className="iq-progress">
            <span className="iq-wave" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
            Searching your tender?
          </div>
        )}
        <div className="iq-prompts">
          {[
            "What is the minimum turnover?",
            "When is the submission deadline?",
            "Which certificates are required?",
          ].map((prompt, i) => {
            const Icon = [ChartNoAxesColumn, CalendarClock, BadgeCheck][i];
            return (
              <button
                key={prompt}
                type="button"
                disabled={busy}
                onClick={() => {
                  ask(prompt);
                  input.current?.focus();
                }}
              >
                <Icon size={19} />
                {prompt}
                <ArrowUpRight className="iq-next" size={16} />
              </button>
            );
          })}
        </div>
        <div className="iq-compose">
          <textarea
            ref={input}
            aria-label="Question"
            placeholder="Ask a question about this tender…"
            rows={2}
            readOnly={busy}
            value={question}
            onChange={(e) => ask(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <button
            type="button"
            disabled={busy || !question.trim()}
            onClick={submit}
          >
            <ArrowUp size={18} />
            Ask
          </button>
        </div>
        <details className="iq-settings">
          <summary>
            <SlidersHorizontal size={15} />
            Search settings{" "}
            <span>{external ? "Gemini answers" : "Local search"}</span>
          </summary>
          <div className="iq-options">
            <label>
              <input
                type="checkbox"
                checked={external}
                disabled={busy}
                onChange={(e) => consent(e.target.checked)}
              />
              Send my question and retrieved excerpts to Gemini for generated
              answers in this view
            </label>
            <label>
              Excerpts to retrieve
              <select
                title="Number of excerpts to retrieve"
                disabled={busy}
                value={k}
                onChange={(e) => limit(+e.target.value)}
              >
                {Array.from({ length: 10 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
          </div>
        </details>
        {!session && <small>The first search may take a little longer.</small>}
      </div>
    </article>
  );
}
