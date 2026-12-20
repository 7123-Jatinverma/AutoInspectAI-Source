import React, { useState, useEffect } from "react";
import { UploadCloud, Download, ArrowRight } from "lucide-react";
import { api, cash, num, unique, url } from "./api";
const range = (a, b) => cash(a) + " – " + cash(b);
function Vehicle({ rows, v, set, submit, reset, page }) {
  const [query, search] = useState("");
  const models = unique(
    rows.filter((x) => x.brand === v.brand),
    "model",
  );
  function update(k, val) {
    if (k === "brand" || k === "model") search("");
    if (k === "brand") set({ brand: val, model: "", km: v.km });
    else if (k === "model") {
      const r = rows.find((x) => x.brand === v.brand && x.model === val);
      set(
        r
          ? {
              ...v,
              model: val,
              year: r.year,
              fuel: r.fuel,
              transmission: r.transmission,
              owner: r.owner,
              engine: r.engine,
              max_power: r.max_power || null,
            }
          : { ...v, model: val },
      );
    } else set({ ...v, [k]: val });
  }
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h2>Vehicle details</h2>
      <p>
        Choose an exact variant to prefill a sample specification. Check every
        field against your vehicle. Historical data covers 1983–2020.
      </p>
      {models.length > 12 && (
        <input
          type="search"
          placeholder="Filter variants by name"
          aria-label="Filter variants by name"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <div className="fields">
        {Object.entries({
          brand: "Brand",
          model: "Model & variant",
          year: "Manufacturing year",
          km: "Kilometres driven",
          fuel: "Fuel type",
          transmission: "Transmission",
          owner: "Ownership",
          engine: "Engine (cc)",
          max_power: "Power (bhp)",
        }).map(([key, t]) => {
          const bounds = {
            year: [1983, 2020],
            km: [0, 2360457],
            engine: [1, 5000],
            max_power: [0.01, 600],
          }[key];
          const attrs = {
            value: v[key] ?? "",
            required: !["engine", "max_power"].includes(key),
            onChange: (e) =>
              update(
                key,
                bounds
                  ? e.target.value === ""
                    ? null
                    : Number(e.target.value)
                  : e.target.value,
              ),
          };
          return (
            <label key={key}>
              {t}
              {bounds ? (
                <input
                  {...attrs}
                  type="number"
                  min={bounds[0]}
                  max={bounds[1]}
                  step={key === "max_power" ? 0.01 : 1}
                  placeholder={attrs.required ? "Enter value" : "Optional"}
                />
              ) : (
                <select {...attrs} disabled={key === "model" && !v.brand}>
                  <option value="">Select {t}</option>
                  {(key === "model"
                    ? models.filter(
                        (x) =>
                          x === v.model ||
                          x.toLowerCase().includes(query.toLowerCase()),
                      )
                    : unique(rows, key)
                  ).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              )}
            </label>
          );
        })}
      </div>
      <div className="row">
        <button>
          {page === 1 ? "Predict Price" : "Continue to photos"} <ArrowRight />
        </button>
        <button
          className="alt"
          type="button"
          onClick={() => {
            search("");
            reset();
          }}
        >
          Reset form
        </button>
      </div>
    </form>
  );
}
function Compare({ photos }) {
  return photos.map((p, i) => (
    <section key={p.id} className="panel">
      <strong>
        View {i + 1} · {p.boxes.length} detections ·{" "}
        {Math.round(p.threshold * 100)}% threshold
      </strong>
      <div className="two">
        {["original", "annotated"].map((k) => (
          <div key={k}>
            <p>{k === "original" ? "Original" : "Detector output"}</p>
            <img alt={k} src={url(p[k])} />
          </div>
        ))}
      </div>
      {p.poor && (
        <p>Low resolution or contrast. Try a clearer photo in daylight.</p>
      )}
      {!p.boxes.length && (
        <p>
          No visible damage detected at this threshold. This does not rule out
          damage.
        </p>
      )}
      <a download={"view-" + (i + 1) + ".jpg"} href={url(p.annotated)}>
        Download annotated image
      </a>
    </section>
  ));
}
function Costs({ r }) {
  return (
    <div className="panel">
      <h2>Repair breakdown</h2>
      {r.items.map((x) => (
        <div className="line" key={x.photo + "-" + x.index}>
          <span>
            View {x.photo + 1} · #{x.index + 1} {x.name.replaceAll("_", " ")} ·{" "}
            {(x.score * 100).toFixed(1)}%
          </span>
          <b className={x.level}>{x.level}</b>
          {range(x.low, x.high)}
        </div>
      ))}
      {!r.items.length && <p>No findings included.</p>}
      <h3>
        {r.quote != null ? "Workshop override" : "Total"} ·{" "}
        {range(r.low, r.high)}
      </h3>
      Midpoint {cash(r.cost)} · {r.segment}
      <p>
        Illustrative costs vary by workshop, parts, vehicle and location.
        Severity is approximate and uses category and image area. A workshop
        quote replaces the total.
      </p>
    </div>
  );
}
export function Report({ r }) {
  const v = r.vehicle;
  return (
    <>
      <section className="result">
        <small>
          {r.date.slice(0, 10)} · {r.id}
        </small>
        <h2>
          {v.year} {v.brand} {v.model}
        </h2>
        {num(v.km)} km · {v.fuel} · {v.transmission} · {v.owner} ·{" "}
        {v.engine || "—"} cc · {v.max_power || "—"} bhp
        <h1>{cash(r.final)}</h1>Adjusted midpoint · {r.reduction}% reduction
        <p>
          Adjusted range {range(r.min, r.max)}
          <br />
          Baseline {cash(r.price)} − repair midpoint {cash(r.cost)}
        </p>
        {r.model} · Historical baseline, not necessarily pristine. The
        adjustment is arithmetic.
      </section>
      <Costs r={r} />
      <Compare photos={r.photos} />
      <p>
        {!r.photos.length ? "No photos assessed. " : ""}YOLO11m can miss or
        misidentify damage. Raw boxes include excluded findings. Photos cannot
        establish internal condition or structural integrity.
      </p>
    </>
  );
}
export function Workspace({ rows, status, page, run }) {
  const [step, next] = useState(page === 2 ? 2 : 1),
    [v, set] = useState({}),
    [files, upload] = useState([]),
    [threshold, adjust] = useState(35),
    [photos, show] = useState([]),
    [exclude, excludeSet] = useState([]),
    [segment, select] = useState("Standard"),
    [quote, override] = useState(""),
    [cost, estimate] = useState(),
    [r, result] = useState(),
    [saved, save] = useState(false),
    [current, focus] = useState(0);
  const review = {
    photos: photos.map((p) => p.id),
    exclude,
    segment,
    quote: quote === "" ? null : Number(quote),
  };
  const reset = () => {
    set({});
    upload([]);
    focus(0);
    show([]);
    excludeSet([]);
    override("");
    select("Standard");
    estimate(null);
    result(null);
    save(false);
    next(page === 2 ? 2 : 1);
  };
  useEffect(() => {
    if (step !== 3) return;
    let live = true;
    estimate(null);
    const timer = setTimeout(() => {
      run(async () => {
        const data = await api("estimate-repair", review);
        if (live) estimate(data);
      });
    }, 220);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [step, photos, exclude, segment, quote]);
  function add(list) {
    run(async () => {
      if (
        files.length + list.length > 8 ||
        [...list].some(
          (f) =>
            f.size > 8388608 ||
            !["image/jpeg", "image/png", "image/webp"].includes(f.type),
        )
      )
        throw Error(
          "Choose up to eight JPG, PNG or WebP files of 8 MB or less each.",
        );
      const added = await Promise.all(
        [...list].map(
          (file) =>
            new Promise((resolve, reject) => {
              let reader = new FileReader();
              reader.onload = () => resolve({ file, src: reader.result });
              reader.onerror = reject;
              reader.readAsDataURL(file);
            }),
        ),
      );
      focus(files.length);
      upload([...files, ...added]);
    });
  }
  function analyze() {
    run(async () => {
      const images = [];
      for (let f of files) {
        let body = new FormData();
        body.append("file", f.file);
        images.push(
          await api("detect-damage?threshold=" + threshold / 100, body),
        );
      }
      show(images);
      excludeSet([]);
      next(3);
    }, "Inspecting photos on CPU…");
  }
  return (
    <>
      {page === 3 && (
        <div className="steps panel">
          {["Vehicle", "Photos", "Review", "Valuation", "Report"].map(
            (s, i) => (
              <div key={s} className={step === i + 1 ? "on" : ""}>
                <b>{i + 1}</b>
                {s}
              </div>
            ),
          )}
        </div>
      )}
      {step === 1 && (
        <Vehicle
          {...{ rows, v, page, reset }}
          set={(x) => {
            set(x);
            result(null);
          }}
          submit={() =>
            run(async () => {
              result(await api("predict-price", v));
              if (page === 3) next(2);
            })
          }
        />
      )}
      {step === 1 && r && (
        <div className="result" role="status">
          Estimated resale value<h1>{cash(r.price)}</h1>
          {v.year} {v.brand} {v.model} · {num(v.km)} km · {v.fuel} · {v.owner} ·{" "}
          {v.transmission}
          <p>
            {r.model} · Historical listing estimate. Age, power and usage affect
            the result.
          </p>
        </div>
      )}
      {step === 2 && (
        <section className="panel">
          <h2>Inspect vehicle photos</h2>
          <p>
            Include front, rear, sides and close-ups. Use clear vehicle photos
            only. Vehicle presence is not verified.
          </p>
          {!status.weights && (
            <p>Missing detector weights. Run setup.bat to enable analysis.</p>
          )}
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              add(e.dataTransfer.files);
            }}
          >
            <UploadCloud size={40} /> Drop photos or click to browse{" "}
            <p>JPG, PNG or WebP · 8 MB each · Up to 8 views</p>
            {import.meta.env.VITE_PUBLIC_DEMO === "1" && <p>Photos are processed on a cloud server. Avoid faces, plates and personal details. Previews expire as the cache fills or the server restarts.</p>}
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {files.length > 0 && (
            <>
              <img
                className="preview"
                alt="Selected vehicle"
                src={files[current]?.src}
              />
              <div className="row">
                {files.map((f, i) => (
                  <button className="thumb" key={i} onClick={() => focus(i)}>
                    <img alt={"Select photo " + (i + 1)} src={f.src} />
                  </button>
                ))}
                <button
                  className="alt"
                  onClick={() => {
                    upload(files.filter((_, i) => i !== current));
                    focus(0);
                  }}
                >
                  Remove selected
                </button>
              </div>
            </>
          )}
          <label>
            Confidence threshold · {threshold}%
            <input
              type="range"
              min="5"
              max="95"
              value={threshold}
              onChange={(e) => adjust(e.target.value)}
            />
          </label>
          <div className="row">
            <button disabled={!files.length} onClick={analyze}>
              Analyze Damage
            </button>
            {page === 3 && (
              <>
                <button className="alt" onClick={() => next(1)}>
                  Back
                </button>
                <button
                  className="alt"
                  onClick={() => {
                    show([]);
                    next(3);
                  }}
                >
                  Skip photos
                </button>
              </>
            )}
          </div>
        </section>
      )}
      {step === 3 && (
        <>
          <Compare photos={photos} />
          <section className="panel">
            <h2>Review · {photos.flatMap((p) => p.boxes).length} detections</h2>
            <p>
              Uncheck duplicates across views and incorrect findings. Confidence
              indicates detection certainty, not severity.
            </p>
            {photos.map((p, i) =>
              p.boxes.map((b, j) => {
                let key = p.id + "-" + j;
                return (
                  <label className="line" key={key}>
                    <input
                      type="checkbox"
                      checked={!exclude.includes(key)}
                      onChange={(e) =>
                        excludeSet(
                          e.target.checked
                            ? exclude.filter((x) => x !== key)
                            : [...exclude, key],
                        )
                      }
                    />
                    View {i + 1} · #{j + 1} {b.name.replaceAll("_", " ")} ·{" "}
                    {(100 * b.score).toFixed(1)}%
                  </label>
                );
              }),
            )}
            <div className="two">
              <label>
                Vehicle segment
                <select
                  value={segment}
                  onChange={(e) => select(e.target.value)}
                >
                  {Object.keys(status.segments || {}).map((k) => (
                    <option key={k} value={k}>
                      {k} × {status.segments[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Workshop total (₹)
                <input
                  type="number"
                  min="0"
                  placeholder="Optional override"
                  value={quote}
                  onChange={(e) => override(e.target.value)}
                />
              </label>
            </div>
          </section>
          {cost && <Costs r={cost} />}
          <div className="row">
            <button className="alt" onClick={() => next(2)}>
              Edit photos
            </button>
            {page === 3 && (
              <button
                disabled={!cost}
                onClick={() =>
                  run(async () => {
                    result(
                      await api("complete-assessment", {
                        ...review,
                        vehicle: v,
                      }),
                    );
                    next(4);
                  })
                }
              >
                Calculate valuation
              </button>
            )}
          </div>
        </>
      )}
      {step >= 4 && (
        <>
          <Report r={r} />
          <div className="row">
            {step === 4 ? (
              <>
                <button className="alt" onClick={() => next(3)}>
                  Back to review
                </button>
                <button onClick={() => next(5)}>Create final report</button>
              </>
            ) : (
              <>
                <a className="button" href={"/api/report/" + r.id}>
                  <Download />
                  Download PDF Report
                </a>
                {import.meta.env.VITE_PUBLIC_DEMO !== "1" && <button
                  disabled={saved}
                  onClick={() =>
                    run(async () => {
                      await api("inspections/" + r.id, {});
                      save(true);
                    })
                  }
                >
                  {saved ? "Inspection saved" : "Save Inspection"}
                </button>}
                <button className="alt" onClick={reset}>
                  Start New Assessment
                </button>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
