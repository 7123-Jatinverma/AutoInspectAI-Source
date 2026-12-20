import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  ScanLine,
  CarFront,
  ClipboardCheck,
  ChartColumn,
  Activity,
  History,
  Info,
  Menu,
  ArrowRight,
  IndianRupee,
  FileText,
  Wrench,
  ShieldCheck,
  ChevronRight,
  Moon,
  Sun,
  Database,
  ScanSearch,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import { api, num, cash } from "./api";
import { Workspace, Report } from "./workspace";
const chartsPage = (name) =>
  React.lazy(() => import("./charts").then((m) => ({ default: m[name] })));
const Analytics = chartsPage("Analytics"),
  Performance = chartsPage("Performance"),
  About = chartsPage("About");

const names = [
  "Overview",
  "Car Valuation",
  "Damage Inspection",
  "Complete Assessment",
  "Dataset Analytics",
  "Model Performance",
  "Inspection History",
  "About Project",
];
const icons = [
  LayoutDashboard,
  CarFront,
  ScanLine,
  ClipboardCheck,
  ChartColumn,
  Activity,
  History,
  Info,
];
const routes = [
  "overview",
  "valuation",
  "damage",
  "assessment",
  "dataset",
  "performance",
  "history",
  "about",
];
function Home({ go, rows, metrics }) {
  return (
    <>
      <section className="hero">
        <div className="scope">
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="copy">
          <small>
            <span /> VEHICLE INTELLIGENCE
          </small>
          <h1>
            Know Your Car’s
            <br />
            <em>True Value.</em>
          </h1>
          <p>
            Estimate resale value, inspect visible damage and get a detailed
            report with AI.
          </p>
          <button onClick={() => go(3)}>
            Start Vehicle Assessment <ArrowRight size={18} />
          </button>
          <div className="links">
            <button onClick={() => go(1)}>
              <IndianRupee />
              Predict Car Price
            </button>
            <button onClick={() => go(2)}>
              <ScanLine />
              Damage Inspection
            </button>
          </div>
        </div>
      </section>
      <h2>Inspection toolkit</h2>
      <div className="cards">
        {[
          [
            IndianRupee,
            "Price Prediction",
            "Estimate resale value using historical Indian listings.",
            1,
          ],
          [
            ScanSearch,
            "AI Damage Detection",
            "Locate scratches, dents and four other damage types.",
            2,
          ],
          [
            Wrench,
            "Repair Cost Estimation",
            "Review itemised repair ranges in Indian rupees.",
            2,
          ],
          [
            FileText,
            "Inspection Reports",
            "Combine photos and valuation in a printable PDF.",
            3,
          ],
        ].map(([Icon, t, p, n], i) => (
          <button className={"panel tool c" + i} key={t} onClick={() => go(n)}>
            <b>
              <Icon />
            </b>
            <strong>{t}</strong>
            <p>{p}</p>
            <ChevronRight className="chev" />
          </button>
        ))}
      </div>
      <h2>How it works</h2>
      <div className="panel steps">
        {[
          "Enter vehicle details",
          "Upload photos",
          "Run AI analysis",
          "Get your report",
        ].map((s, i) => (
          <div key={s}>
            <b>0{i + 1}</b>
            {s}
          </div>
        ))}
      </div>
      <p>
        CarDekho v3 · {num(rows.length)} cleaned listings · Historical estimates
        through model year 2020{" "}
        {metrics.best &&
          " · " + metrics.best + " test MAE " + cash(metrics.results[0].mae)}
      </p>
    </>
  );
}
function Archive({ run }) {
  const [data, set] = useState([]),
    [report, view] = useState(),
    [q, search] = useState(""),
    [date, filter] = useState(""),
    [order, sort] = useState("Newest");
  const reload = () => run(async () => set(await api("inspections")));
  useEffect(() => {
    reload();
  }, []);
  if (report)
    return (
      <>
        <button onClick={() => view(null)}>Back to history</button>
        <Report r={report} />
      </>
    );
  return (
    <>
      <div className="row">
        <input
          placeholder="Search vehicle or ID"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <input
          type="date"
          aria-label="Inspection date"
          value={date}
          onChange={(e) => filter(e.target.value)}
        />
        <select onChange={(e) => sort(e.target.value)}>
          <option>Newest</option>
          <option>Oldest</option>
          <option>Highest value</option>
        </select>
      </div>
      {data
        .filter(
          (r) =>
            r.date.startsWith(date) &&
            JSON.stringify([r.vehicle, r.id])
              .toLowerCase()
              .includes(q.toLowerCase()),
        )
        .sort((a, b) =>
          order === "Highest value"
            ? b.final - a.final
            : order === "Newest"
              ? b.date.localeCompare(a.date)
              : a.date.localeCompare(b.date),
        )
        .map((r) => (
          <div className="panel row" key={r.id}>
            <strong>
              {r.vehicle.brand} {r.vehicle.model}
            </strong>
            {r.date.slice(0, 10)} · {cash(r.final)}
            <button
              onClick={() =>
                run(async () => view(await api("inspections/" + r.id)))
              }
            >
              View
            </button>
            <a href={"/api/report/" + r.id}>PDF</a>
            <button
              className="alt"
              onClick={() =>
                confirm("Delete this inspection and its saved photos?") &&
                run(async () => {
                  await api("inspections/" + r.id, undefined, "DELETE");
                  set(data.filter((x) => x !== r));
                })
              }
            >
              Delete
            </button>
          </div>
        ))}
      {!data.some(
        (r) =>
          r.date.startsWith(date) &&
          JSON.stringify([r.vehicle, r.id])
            .toLowerCase()
            .includes(q.toLowerCase()),
      ) && <p>No matching saved inspections.</p>}
    </>
  );
}
function App() {
  const demo = import.meta.env.VITE_PUBLIC_DEMO === "1";
  const current = () => demo && location.hash === "#history" ? 0 : Math.max(0, routes.indexOf(location.hash.slice(1)));
  const [page, setPage] = useState(current),
    [open, toggle] = useState(false),
    [dark, theme] = useState(false),
    [error, fail] = useState(""),
    [busy, loading] = useState(""),
    [rows, setRows] = useState([]),
    [metrics, setMetrics] = useState({}),
    [status, setStatus] = useState({});
  async function run(fn, msg = "Working…") {
    fail("");
    loading(msg);
    try {
      await fn();
    } catch (e) {
      fail(
        e.message === "Failed to fetch"
          ? "Cannot reach local server. Check start.bat and retry."
          : e.message,
      );
    } finally {
      loading("");
    }
  }
  const go = (i) => {
    location.hash = routes[i];
    toggle(false);
  };
  useEffect(() => {
    window.onhashchange = () => {
      setPage(current());
      fail("");
      window.scrollTo(0, 0);
    };
    run(async () => {
      const [r, m, s] = await Promise.all(
        ["dataset/records", "model/metrics", "status"].map((k) => api(k)),
      );
      setRows(r);
      setMetrics(m);
      setStatus(s);
    }, "Loading vehicle data…");
  }, []);
  return (
    <div className={dark ? "dark" : ""}>
      {open && <div className="shade" onClick={() => toggle(false)} />}
      <aside className={open ? "show" : ""}>
        <div className="logo">
          <b>
            <ScanLine />
          </b>
          AutoInspect <em>AI</em>
        </div>
        {names.map((t, i) => {
          if (demo && i === 6) return null;
          const Icon = icons[i];
          return (
            <React.Fragment key={t}>
              {[0, 4, 6].includes(i) && (
                <small>
                  {i === 0 ? "WORKSPACE" : i === 4 ? "INSIGHTS" : "LIBRARY"}
                </small>
              )}
              <button
                className={page === i ? "active" : ""}
                onClick={() => go(i)}
              >
                <Icon />
                {t}
              </button>
            </React.Fragment>
          );
        })}
        <footer>
          <ShieldCheck />
          {demo ? "Public demo" : "Local workspace"}
          <br />
          {demo ? "History disabled" : "Private by design"}
        </footer>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label="Navigation"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <strong>{names[page]}</strong>
          <span className="state">
            <i />
            {status.price ? "Model online" : "Model offline"}
          </span>
          <button
            aria-label="Toggle theme"
            className="theme"
            onClick={() => theme(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </header>
        <article key={page}>
          <React.Suspense fallback={<p>Loading dashboard…</p>}>
            {page === 0 ? (
              <Home {...{ go, rows, metrics }} />
            ) : page <= 3 ? (
              <Workspace {...{ page, rows, status, run }} />
            ) : page === 6 ? (
              <Archive run={run} />
            ) : page === 7 ? (
              <About />
            ) : !rows.length || !metrics.best ? (
              <p>Data unavailable. Run setup.bat and restart.</p>
            ) : page === 4 ? (
              <Analytics {...{ rows, metrics }} />
            ) : (
              <Performance m={metrics} />
            )}
          </React.Suspense>
        </article>
      </main>
      {error && (
        <button className="error" role="alert" onClick={() => fail("")}>
          {error} ×
        </button>
      )}
      {busy && (
        <div className="busy" role="status">
          <span />
          {busy}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
