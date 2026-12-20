import React, { useState } from "react";
import {
  BarChart,
  Bar,
  ScatterChart,
  Scatter,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { num, cash, unique } from "./api";
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const pairs = (obj) => Object.entries(obj).map(([x, y]) => ({ x, y }));
function plot(title, data, scatter = false) {
  const Chart = scatter ? ScatterChart : BarChart;
  return (
    <section className="panel" key={title}>
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={255}>
        <Chart data={data} margin={{ bottom: 38, right: 15 }}>
          <CartesianGrid vertical={false} stroke="#8b9bad33" />
          <XAxis
            dataKey="x"
            type={scatter ? "number" : "category"}
            domain={scatter ? ["dataMin", "auto"] : undefined}
            tick={{ fontSize: 10 }}
            angle={-25}
            textAnchor="end"
            interval={scatter ? "preserveEnd" : Math.floor(data.length / 12)}
          />
          <YAxis
            width={65}
            tick={{ fontSize: 10 }}
            tickFormatter={(n) =>
              n >= 100000 ? n / 100000 + "L" : n.toLocaleString("en-IN")
            }
            dataKey="y"
          />
          <Tooltip
            contentStyle={{ color: "#152941", borderRadius: 10 }}
            formatter={(v) => v.toLocaleString("en-IN")}
          />
          {scatter ? (
            <Scatter
              data={data}
              fill="#0e9c96"
              opacity={0.45}
              isAnimationActive={false}
            />
          ) : (
            <Bar
              dataKey="y"
              fill="#3474ee"
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          )}
        </Chart>
      </ResponsiveContainer>
    </section>
  );
}
function histogram(a, width) {
  const bins = {};
  for (let n of a) {
    let k = Math.floor(n / width) * width;
    bins[k] = (bins[k] || 0) + 1;
  }
  const keys = Object.keys(bins).map(Number);
  for (let edge = Math.min(...keys); edge < Math.max(...keys); edge += width)
    bins[edge] ??= 0;
  return pairs(bins)
    .sort((a, b) => a.x - b.x)
    .map((b) => ({ ...b, x: b.x / 100000 + "L" }));
}
function Table({ rows }) {
  if (!rows.length) return <p>No matching records</p>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {Object.keys(rows[0]).map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {Object.values(r).map((v, j) => (
                <td key={j}>{v?.toLocaleString("en-IN") ?? "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Heat({ data }) {
  const keys = ["km", "price", "year", "max_power", "engine"];
  function corr(a, b) {
    const d = data.filter((r) => r[a] != null && r[b] != null);
    let x = mean(d.map((r) => r[a])),
      y = mean(d.map((r) => r[b])),
      xx = 0,
      yy = 0,
      xy = 0;
    for (let row of d) {
      let u = row[a] - x,
        v = row[b] - y;
      xx += u * u;
      yy += v * v;
      xy += u * v;
    }
    return xy / Math.sqrt(xx * yy);
  }
  return (
    <div className="panel">
      <h3>Pearson correlation</h3>
      <div className="scroll">
        <table>
          <tbody>
            <tr>
              <th />
              {keys.map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
            {keys.map((k) => (
              <tr key={k}>
                <td>{k}</td>
                {keys.map((j) => {
                  let n = corr(k, j);
                  return (
                    <td
                      key={j}
                      style={{
                        background:
                          n > 0
                            ? "rgba(18,176,152," + n * 0.53 + ")"
                            : "rgba(244,117,78," + -n * 0.53 + ")",
                      }}
                    >
                      {isNaN(n) ? "—" : n.toFixed(2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export function Analytics({ rows, metrics }) {
  const [f, set] = useState({}),
    [q, search] = useState(""),
    [page, go] = useState(0);
  const data = rows.filter((r) =>
    Object.entries(f).every(([k, v]) => !v || String(r[k]) === v),
  );
  const prices = data.map((r) => r.price).sort((a, b) => a - b);
  const quart = (p) => {
    const i = (prices.length - 1) * p;
    return (
      prices[Math.floor(i)] * (1 - (i % 1)) + prices[Math.ceil(i)] * (i % 1)
    );
  };
  const width = 1.5 * (quart(0.75) - quart(0.25)),
    hi = quart(0.75) + width,
    lo = quart(0.25) - width;
  function group(key, avg = false) {
    let map = {};
    for (let r of data) (map[r[key]] ??= []).push(r.price);
    return pairs(map)
      .map(({ x, y }) => ({ x, y: avg ? Math.round(mean(y)) : y.length }))
      .sort((a, b) => b.y - a.y);
  }
  const found = data.filter((r) =>
    Object.values(r).join(" ").toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <h2>Historical listings</h2>
      <p>CarDekho v3 · 8,128 raw records · Prices in INR · L = lakh</p>
      <div className="fields">
        {["brand", "fuel", "transmission", "year"].map((k) => (
          <label key={k}>
            {k}
            <select
              onChange={(e) => {
                set({ ...f, [k]: e.target.value });
                go(0);
              }}
            >
              <option value="">All</option>
              {unique(rows, k).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {!data.length ? (
        <p>No matching listings.</p>
      ) : (
        <>
          <div className="cards">
            {Object.entries({
              Listings: num(data.length),
              Brands: unique(data, "brand").length,
              Variants: num(new Set(data.map((x) => x.brand + x.model)).size),
              Years:
                unique(data, "year")[0] + "–" + unique(data, "year").at(-1),
              Mean: cash(mean(prices)),
              Median: cash(quart(0.5)),
              Minimum: cash(prices[0]),
              Maximum: cash(prices.at(-1)),
            }).map(([k, v]) => (
              <div className="panel" key={k}>
                {k}
                <h3>{v}</h3>
              </div>
            ))}
          </div>
          <div className="two">
            {plot("Price · ₹1 lakh bins", histogram(prices, 100000))}
            {plot("Average price by brand", group("brand", true))}
            {plot("Fuel mix", group("fuel"))}
            {plot("Transmission mix", group("transmission"))}
            {plot("Most listed brands", group("brand").slice(0, 10))}
            {plot("Raw missing values · all listings", pairs(metrics.missing))}
            {["year", "km"].map((k) =>
              plot(
                k + " vs price · up to 650 points",
                data
                  .filter((_, i) => i % Math.ceil(data.length / 650) === 0)
                  .map((r) => ({ x: r[k], y: r.price })),
                true,
              ),
            )}
            <Heat data={data} />
            {plot(
              "Price outliers · 1.5 × IQR",
              pairs({
                Below: prices.filter((p) => p < lo).length,
                Inside: prices.filter((p) => p >= lo && p <= hi).length,
                Above: prices.filter((p) => p > hi).length,
              }),
            )}
          </div>
          <div className="panel">
            <h2>Listing explorer</h2>
            <input
              placeholder="Search listings"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                go(0);
              }}
            />
            <Table rows={found.slice(page * 10, page * 10 + 10)} />
            <div className="row">
              <button disabled={!page} onClick={() => go(page - 1)}>
                Previous
              </button>
              {page + 1} / {Math.max(1, Math.ceil(found.length / 10))}
              <button
                disabled={(page + 1) * 10 >= found.length}
                onClick={() => go(page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
export function Performance({ m }) {
  return (
    <>
      <div className="result">
        Selected by lowest three-fold validation MAE<h2>{m.best}</h2>
        {num(m.train)} training · {num(m.test)} held out · Trained {m.date}
      </div>
      <section className="panel">
        <h2>Local model comparison</h2>
        <p>Errors in ₹, MSE in ₹². Only CV MAE informed selection.</p>
        <Table
          rows={m.results.map((r) => ({
            Algorithm: r.name,
            "CV MAE": num(r.cv),
            MAE: num(r.mae),
            MSE: num(r.mse),
            RMSE: num(r.rmse),
            "R²": r.r2.toFixed(4),
          }))}
        />
      </section>
      <div className="two">
        {["mae", "rmse", "r2", "cv"].map((k) =>
          plot(
            k === "cv" ? "CV MAE" : k.toUpperCase(),
            m.results.map((r) => ({ x: r.name, y: r[k] })),
          ),
        )}
        {plot(
          "Actual vs predicted · INR",
          m.pairs.map(([x, y]) => ({ x, y })),
          true,
        )}
        {plot(
          "Actual − predicted · ₹25,000 bins",
          histogram(
            m.pairs.map(([x, y]) => x - y),
            25000,
          ),
        )}
        {plot("Feature importance · impurity reduction", pairs(m.importance))}
        <Vision />
      </div>
    </>
  );
}
function Vision() {
  return (
    <section className="panel">
      <h2>YOLO11m · CPU</h2>
      <p>
        <a href="https://huggingface.co/shanexf/car-damage-yolo11m-ft">
          shanexf / car-damage-yolo11m-ft
        </a>{" "}
        · CarDD and negative Carparts-Seg images.
      </p>
      <p>Dent, scratch, crack, broken lamp, flat tyre and shattered glass.</p>
      <p>
        Author-reported validation only · precision 0.877, recall 0.878, mAP50
        0.924 and mAP50–95 0.839. No local benchmark.
      </p>
    </section>
  );
}
export function About() {
  return (
    <>
      <div className="panel">
        <h2>AutoInspect AI</h2>
        <p>
          M.Tech Advanced Computing · Intelligent used car valuation and vehicle
          damage assessment for India.
        </p>
        <p>
          Regression uses{" "}
          <a href="https://www.kaggle.com/datasets/nehalbirla/vehicle-dataset-from-cardekho">
            CarDekho v3
          </a>{" "}
          historical prices. The newest manufacturing year is 2020. Predictions
          cannot represent live offers. Repair assumptions are editable in
          config/repair_costs.json.
        </p>
        <p>
          {import.meta.env.VITE_PUBLIC_DEMO === "1" ? "This cloud demo keeps photos and reports in server memory until eviction or shutdown. Download your PDF before leaving." : <>Photos are processed locally. Saved reports retain images in SQLite
          until deleted. Unsaved previews remain in server memory until eviction
          or shutdown.</>}
        </p>
        <a href="/docs">Explore the API</a>
      </div>
      <Vision />
    </>
  );
}
