import { Assistant } from "./Assistant";
import { createRoot } from "react-dom/client";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  BrowserRouter,
  Link,
  NavLink,
  Routes,
  Route,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { useForm } from "react-hook-form";

import {
  Layers,
  LayoutDashboard,
  Files,
  Bookmark,
  Building2,
  Settings,
  LogOut,
  Play,
  Pause,
  FileSearch,
  ListChecks,
  CalendarClock,
  BookOpenCheck,
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  KeyRound,
  ShieldCheck,
  ChevronDown,
  RefreshCw,
  Info,
  Server,
  Database,
  Cpu,
} from "lucide-react";
import { act, get, cache, http } from "./client";
import { lazy, Suspense, Component, type ReactNode } from "react";

import { Toast } from "./Toast";

import { useLive } from "./live";

import "./style.css";
import "./portal.css";
import "./workspace.css";
const Dashboard = lazy(() =>
  import("./Dashboard").then((m) => ({ default: m.Dashboard })),
);
const Profile = lazy(() =>
  import("./Profile").then((m) => ({ default: m.Profile })),
);
const Tenders = lazy(() =>
  import("./Tenders").then((m) => ({ default: m.Tenders })),
);
const Detail = lazy(() =>
  import("./Tenders").then((m) => ({ default: m.Detail })),
);
const Switcher = lazy(() =>
  import("./Explore").then((m) => ({ default: m.Switcher })),
);
class ScreenBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <article role="alert">
        <h2>This page could not load</h2>
        <p>Check your connection and reload the page.</p>
        <button onClick={() => location.reload()}>Reload page</button>
      </article>
    ) : (
      this.props.children
    );
  }
}
function Loading() {
  return (
    <div role="status" className="screen-loading">
      <span className="sr-only">Loading workspace</span>
      <i />
      <i />
      <i />
    </div>
  );
}
const objectives = [
  [
    FileSearch,
    "Find key requirements",
    "Search tender PDFs for fees, qualifications and required documents.",
  ],
  [
    ListChecks,
    "Check company eligibility",
    "Compare clauses with your turnover, experience and certifications.",
  ],
  [
    BookOpenCheck,
    "Verify each finding",
    "Open the source page and review any missing or unclear evidence.",
  ],
  [
    CalendarClock,
    "Plan submissions",
    "Compare shortlisted tenders and track confirmed deadlines.",
  ],
] as const;
function Showcase() {
  const [expanded, toggle] = useState(false);
  const [active, select] = useState(0);
  const [paused, pause] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  return (
    <div className="showcase">
      <section
        className={paused ? "objectives paused" : "objectives"}
        aria-label="How TenderIQ works"
      >
        <img
          className="review-art"
          width="1122"
          height="1402"
          fetchPriority="high"
          src="/glass-1122.webp"
          srcSet="/glass-640.webp 640w, /glass-1122.webp 1122w"
          sizes="(max-width:800px) 100vw, 55vw"
          decoding="async"
          alt="Curved glass buildings in the morning light"
        />
        <h2>
          Review tenders <em>with confidence.</em>
        </h2>
        <p>
          TenderIQ helps you find bidding requirements, check company
          eligibility and track deadlines.
        </p>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="objective-list"
          onClick={() => toggle(!expanded)}
        >
          How TenderIQ works <ChevronDown size={18} />
        </button>
        <ul id="objective-list" className={expanded ? "expanded" : ""}>
          {objectives.map(([Icon, title, copy], i) => (
            <li key={title} className={i === active ? "current" : ""}>
              <button
                className="goal"
                aria-pressed={active === i}
                onClick={() => {
                  select(i);
                  pause(true);
                }}
              >
                <Icon aria-hidden="true" />
                <span>
                  <strong>{title}</strong>
                  <span>{copy}</span>
                </span>
                {active === i && (
                  <i
                    aria-hidden="true"
                    onAnimationEnd={() => select((i + 1) % objectives.length)}
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
        <div className="goal-controls">
          <span>0{active + 1} / 04</span>
          {objectives.map(([, title], i) => (
            <button
              type="button"
              key={title}
              className="slide-dot"
              aria-label={"Show " + title}
              aria-pressed={i === active}
              onClick={() => {
                select(i);
                pause(true);
              }}
            >
              <i className={active === i ? "lit" : ""} />
            </button>
          ))}
          <button
            aria-label={paused ? "Play highlights" : "Pause highlights"}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        </div>
      </section>
    </div>
  );
}
function Login({ register = false }) {
  const nav = useNavigate();
  const [failure, setFailure] = useState("");
  const [shown, reveal] = useState(false);
  const { state } = useLocation();
  const {
    register: field,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string; password: string }>();
  const length = register ? (watch("password") || "").length : 0;
  return (
    <form
      className="login"
      noValidate
      onSubmit={handleSubmit(async (body) => {
        setFailure("");
        try {
          await http.post(register ? "/auth/register" : "/auth/login", body);
          if (!register) await cache.invalidateQueries({ queryKey: ["me"] });
          nav(register ? "/login" : "/", {
            state: register ? { created: true } : null,
          });
        } catch (error) {
          setFailure(
            error instanceof Error
              ? error.message
              : "Unable to sign in. Please retry.",
          );
        }
      })}
    >
      <div className="auth-seal">
        <ShieldCheck size={18} />
        {register ? "New workspace" : "Secure sign-in"}
      </div>
      <h1>{register ? "Create your account" : "Welcome back"}</h1>
      <p>
        {register
          ? "Use your email to set up TenderIQ."
          : state?.created
            ? "Account created. Sign in to get started."
            : "Sign in to continue reviewing your bids."}
      </p>
      <label htmlFor="account-email">Email</label>
      <div className="entry">
        <Mail size={18} />
        <input
          id="account-email"
          autoComplete="email"
          type="email"
          placeholder="you@company.com"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : undefined}
          {...field("email", {
            required: true,
            setValueAs: (s: string) => s.trim(),
            pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
          })}
        />
      </div>
      {errors.email && (
        <small id="email-error" role="alert">
          Enter a valid email address.
        </small>
      )}
      <label htmlFor="account-password">Password</label>
      <div className="entry">
        <KeyRound size={18} />
        <input
          id="account-password"
          type={shown ? "text" : "password"}
          autoComplete={register ? "new-password" : "current-password"}
          placeholder={
            register ? "At least 8 characters" : "Enter your password"
          }
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? "password-error" : undefined}
          {...field("password", {
            required: true,
            minLength: 8,
            validate: (value) =>
              new TextEncoder().encode(value).length <= 72 ||
              "Password must fit within 72 bytes.",
          })}
        />
        <button
          className="reveal"
          type="button"
          aria-label={shown ? "Hide password" : "Show password"}
          onClick={() => reveal(!shown)}
        >
          {shown ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {register && (
        <div className="length">
          <span>
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} className={length > i ? "filled" : ""} />
            ))}
          </span>
          8 character minimum
        </div>
      )}
      {errors.password && (
        <small id="password-error" role="alert">
          {errors.password.message || "Enter at least 8 characters."}
        </small>
      )}
      {failure && (
        <div role="alert" className="login-error">
          {failure}
        </div>
      )}
      <button
        className="enter"
        aria-busy={isSubmitting}
        disabled={isSubmitting}
      >
        {register ? "Register" : "Sign in"}
        {isSubmitting ? (
          <RefreshCw className="animate-spin" size={19} />
        ) : (
          <ArrowRight size={19} />
        )}
      </button>
      <div className="alternate">
        {register ? "Already registered? " : "New to TenderIQ? "}
        <Link to="/welcome">Explore TenderIQ</Link>
        {" · "}
        <Link to={register ? "/login" : "/register"}>
          {register ? "Sign in" : "Create account"}
        </Link>
      </div>
    </form>
  );
}
const services = [
  ["api", "API", Server],
  ["database", "Database", Database],
  ["ai", "AI service", Cpu],
] as const;
const accents = ["#00756d", "#155da8", "#096751", "#143f69"];
import { useState, useEffect } from "react";
function TextSize() {
  const [large, setLarge] = useState(
    () => localStorage.getItem("portal-font") === "large",
  );
  useEffect(() => {
    document.documentElement.classList.toggle("large-print", large);
  }, [large]);
  return (
    <button
      className="text-size"
      type="button"
      aria-pressed={large}
      onClick={() => {
        setLarge(!large);
        localStorage.setItem("portal-font", large ? "normal" : "large");
      }}
    >
      {large ? "A  Standard text" : "A+  Larger text"}
    </button>
  );
}
function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title =
      (
        {
          "/login": "Sign in",
          "/register": "Create account",
          "/companies": "Companies",
          "/settings": "Settings",
          "/bookmarks": "Bookmarks",
          "/tenders": "My tenders",
          "/": "Overview",
        } as Record<string, string>
      )[pathname] || "Tender review";
    document.title += " | TenderIQ";
  }, [pathname]);
  const [accent, setAccent] = useState(
    () =>
      accents.find((a) => a === localStorage.getItem("tender-accent")) ??
      accents[0],
  );
  const me = useQuery({ queryKey: ["me"], queryFn: () => get("/me") });
  const nav = useNavigate();
  const live = useLive(me.data?.email);
  const health = useQuery({
    queryKey: ["health"],
    enabled: Boolean(me.data),
    retry: false,
    queryFn: async () => {
      const r = await fetch("/api/health", {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      const { data } = await r.json();
      if (
        ![200, 503].includes(r.status) ||
        !services.every(([key]) => typeof data?.[key] === "boolean")
      )
        throw Error("Status unavailable");
      return data as Record<string, boolean>;
    },
    refetchInterval: 15000,
  });
  const status = health.isError ? undefined : health.data;
  const online = services.every(([key]) => status?.[key]);
  if (me.isLoading)
    return <main className="animate-pulse">Opening workspace…</main>;
  return (
    <div
      style={{ "--accent": accent } as React.CSSProperties}
      className={me.data ? "workspace" : "welcome"}
    >
      <a className="skip-main" href="#content">
        Skip to content
      </a>

      <aside>
        <div className="wordmark">
          <Layers aria-hidden="true" />
          Tender<span>IQ</span>
        </div>
        {!me.data && <Showcase />}{" "}
        {me.data && (
          <>
            <div className="sync" role="status">
              <span className={live ? "signal online" : "signal"} />
              {live ? "Live updates" : "Connecting..."}
            </div>
            <Suspense fallback={null}>
              <Switcher />
            </Suspense>
            <nav aria-label="Main navigation">
              <NavLink to="/">
                <LayoutDashboard />
                Overview
              </NavLink>
              <NavLink to="/tenders">
                <Files />
                My tenders
              </NavLink>
              <NavLink to="/bookmarks">
                <Bookmark />
                Bookmarks
              </NavLink>
              <NavLink to="/companies">
                <Building2 />
                Companies
              </NavLink>
              <NavLink to="/settings">
                <Settings />
                Settings
              </NavLink>
            </nav>
            <div id="assistant-slot" />
            <div className="account-mini">
              <span>{me.data.email.slice(0, 1).toUpperCase()}</span>
              <div>
                Signed in as<b>{me.data.email}</b>
              </div>
            </div>
            <button
              aria-label="Sign out"
              className="logout"
              onClick={async () => {
                if (await act("/auth/logout")) {
                  cache.clear();
                  nav("/login");
                }
              }}
            >
              <LogOut /> Sign out
            </button>
          </>
        )}
      </aside>
      <main id="content" tabIndex={-1}>
        {!me.data && (
          <div className="auth-bar">
            <div className="wordmark">
              <Layers aria-hidden="true" />
              Tender<span>IQ</span>
            </div>
            <TextSize />
          </div>
        )}
        <div key={pathname} className="route-content">
          <ScreenBoundary key={pathname}>
            <Suspense fallback={<Loading />}>
              {me.data ? (
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/tenders" element={<Tenders />} />
                  <Route path="/bookmarks" element={<Tenders saved />} />
                  <Route path="/tenders/:id" element={<Detail />} />
                  <Route
                    path="/settings"
                    element={
                      <>
                        <div className="page-head">
                          <div>
                            <span className="kicker">Preferences</span>
                            <h1>Account</h1>
                          </div>
                        </div>
                        <div className="preferences">
                          <article className="starter">
                            <span className="kicker">Signed in</span>
                            <h2>{me.data.email}</h2>
                            <Link to="/companies">Manage company profiles</Link>
                          </article>
                          <article>
                            <h2>Workspace appearance</h2>
                            <TextSize />
                            <p>Choose your dashboard accent on this device.</p>
                            <div className="chips palette">
                              {["Lagoon", "Ocean", "Forest", "Navy"].map(
                                (name, i) => (
                                  <button
                                    key={name}
                                    style={{ background: accents[i] }}
                                    aria-pressed={accent === accents[i]}
                                    onClick={() => {
                                      setAccent(accents[i]);
                                      localStorage.setItem(
                                        "tender-accent",
                                        accents[i],
                                      );
                                    }}
                                  >
                                    {accent === accents[i] ? "✓ " : ""}
                                    {name}
                                  </button>
                                ),
                              )}
                            </div>
                          </article>
                        </div>
                      </>
                    }
                  />
                  <Route path="/companies" element={<Profile />} />
                  <Route path="*" element={<Dashboard />} />
                </Routes>
              ) : (
                <Routes>
                  <Route
                    path="/welcome"
                    element={
                      <section className="login">
                        <span className="kicker">
                          TenderIQ / Bid preparation
                        </span>
                        <h1>
                          Understand every tender. Make better bidding
                          decisions.
                        </h1>
                        <p>
                          Transform complex tender documents into clear
                          requirements, eligibility insights and evidence-backed
                          answers with AI.
                        </p>
                        <ol className="grid gap-4 my-6">
                          <li>
                            <strong>01 · Organize the bid</strong>
                            <br />
                            Upload documents and track the confirmed deadline.
                          </li>
                          <li>
                            <strong>02 · Check the evidence</strong>
                            <br />
                            Search locally or opt in to Gemini for generated
                            answers.
                          </li>
                          <li>
                            <strong>03 · Review the decision</strong>
                            <br />
                            Resolve gaps, inspect contract risks and export the
                            report.
                          </li>
                        </ol>
                        <Link
                          to="/register"
                          className="inline-block bg-teal-800 text-white px-5 py-3 rounded-xl"
                          style={{
                            color: "#ffffff",
                            backgroundColor: "#075e54",
                          }}
                        >
                          Get Started
                        </Link>{" "}
                        <details>
                          <summary>Explore Demo</summary>
                          <p>
                            Sign in and open My tenders to try Cedar or Orchid,
                            two fictional tenders. Review the turnover clause,
                            then ask about the deadline.
                          </p>
                        </details>
                        <Link to="/login">Sign in</Link>
                      </section>
                    }
                  />
                  <Route path="/login" element={<Login />} />
                  <Route
                    path="/register"
                    element={<Login key="register" register />}
                  />
                  <Route path="*" element={<Login />} />
                </Routes>
              )}
            </Suspense>
          </ScreenBoundary>
        </div>
        {me.data && !/^\/tenders\/[^/]+\/?$/.test(pathname) && (
          <Assistant key={"assistant:" + pathname} />
        )}
        {me.data && (
          <footer className="service-footer">
            <p>
              <Info size={17} />
              Verify the original tender documents before bidding.
            </p>
            <details>
              <summary>
                <span className={online ? "signal online" : "signal"} />
                {online
                  ? "All systems online"
                  : status
                    ? "Service interruption"
                    : health.isFetching
                      ? "Checking services"
                      : "Status unavailable"}
                <ChevronDown size={15} />
              </summary>
              <section aria-label="System overview">
                <strong>System overview</strong>
                {services.map(([key, label, Icon]) => (
                  <div key={key}>
                    <Icon size={16} />
                    {label}
                    <span className={status?.[key] ? "up" : "down"}>
                      {!status
                        ? "Unknown"
                        : status[key]
                          ? "Online"
                          : "Unavailable"}
                    </span>
                  </div>
                ))}
                <div aria-live="polite">
                  {health.isFetching
                    ? "Checking..."
                    : health.isError
                      ? "Check failed"
                      : health.dataUpdatedAt
                        ? "Checked " +
                          new Date(health.dataUpdatedAt).toLocaleTimeString()
                        : null}
                  <button
                    disabled={health.isFetching}
                    onClick={() => health.refetch()}
                  >
                    <RefreshCw
                      size={14}
                      className={health.isFetching ? "animate-spin" : ""}
                    />
                    Refresh
                  </button>
                </div>
              </section>
            </details>
          </footer>
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <BrowserRouter>
      <Toast />
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
);
