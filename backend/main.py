import os, json, sqlite3, uuid
from contextvars import ContextVar
import re
import secrets
from datetime import datetime
from pathlib import Path
from contextlib import closing
from collections import OrderedDict
from threading import RLock

import pandas as pd
import joblib
from fastapi import FastAPI, HTTPException, UploadFile, Query, Response
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from ml.train import features
from backend.vision import inspect
from backend.report import pdf
from scripts.assets import asset

app = FastAPI(title="AutoInspect AI")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)
public_demo = os.getenv("PUBLIC_DEMO") == "1"
visitor = ContextVar("visitor", default="")
db = ":memory:" if public_demo else os.getenv("INSPECTIONS_DB", "data/history.sqlite")

if public_demo:
    @app.middleware("http")
    async def isolate(request, call_next):
        cookie = request.cookies.get("__Host-autoinspect", "")
        fresh = not re.fullmatch("[0-9a-f]{64}", cookie)
        if fresh:
            cookie = secrets.token_hex(32)
        if request.method == "POST":
            size = request.headers.get("content-length", "")
            if not size.isdigit() or len(size) > 9 or int(size) > 9 * 1024**2:
                return JSONResponse({"detail": "Invalid upload size"}, status_code=413)
        token = visitor.set(cookie)
        try:
            response = await call_next(request)
        finally:
            visitor.reset(token)
        if fresh:
            response.set_cookie("__Host-autoinspect", cookie, secure=True,
                                httponly=True, samesite="lax", path="/")
        response.headers["Cache-Control"] = "private, no-store"
        return response


def cache_key(key):
    return (visitor.get(), key) if public_demo else key

with closing(sqlite3.connect(db)) as con:
    con.execute(
        "CREATE TABLE IF NOT EXISTS inspections(id TEXT PRIMARY KEY, summary TEXT, body TEXT)"
    )
rates = json.loads(Path("config/repair_costs.json").read_text())
df = (
    pd.read_csv("data/listings.csv")
    if Path("data/listings.csv").exists()
    else pd.DataFrame()
)
metrics = (
    json.loads(Path("evaluation/results.json").read_text())
    if Path("evaluation/results.json").exists()
    else {}
)
model = (
    joblib.load("models/price.joblib") if Path("models/price.joblib").exists() else None
)
photos = OrderedDict()
drafts = OrderedDict()
lock = RLock()


def cache(store, data, limit):
    with lock:
        data["id"] = uuid.uuid4().hex[:16]
        store[cache_key(data["id"])] = data
        if len(store) > limit:
            store.popitem(last=False)
        return data


class Vehicle(BaseModel):
    brand: str
    model: str
    year: int = Field(ge=1983, le=2020)
    km: int = Field(ge=0, le=2360457)
    fuel: str
    transmission: str
    owner: str
    engine: float | None = Field(None, gt=0, le=5000)
    max_power: float | None = Field(None, gt=0, le=600)


class Review(BaseModel):
    photos: list[str] = Field(default_factory=list, max_length=8)
    exclude: list[str] = []
    segment: str = "Standard"
    quote: int | None = Field(None, ge=0, le=100000000)


class Assessment(Review):
    vehicle: Vehicle


@app.get("/api/health")
@app.get("/api/status")
def status():
    try:
        asset("vision")
        ready = True
    except ValueError:
        ready = False
    return dict(
        price=model is not None,
        weights=ready,
        records=len(df),
        segments=rates["segments"],
    )


@app.get("/api/dataset/records")
def records():
    return Response(df.to_json(orient="records"), media_type="application/json")


@app.get("/api/dataset/statistics")
def statistics():
    return json.loads(df.describe().to_json()) if len(df) else {}


@app.get("/api/model/metrics")
def scores():
    return {k: v for k, v in metrics.items() if k != "brands"}


@app.get("/api/brands")
def brands():
    return list(metrics.get("brands", {}))


@app.get("/api/models")
def variants(brand: str):
    return metrics.get("brands", {}).get(brand, [])


@app.post("/api/predict-price")
def predict(v: Vehicle):
    if model is None or not metrics or df.empty:
        raise HTTPException(503, "Run setup.bat to train the valuation model")
    if v.model not in variants(v.brand) or any(
        getattr(v, k) not in df[k].values for k in ["fuel", "transmission", "owner"]
    ):
        raise HTTPException(422, "Unsupported vehicle details")
    value = round(float(model.predict(features(pd.DataFrame([v.model_dump()])))[0]))
    return dict(price=max(0, value), model=metrics["best"])


@app.post("/api/detect-damage")
def detect(file: UploadFile, threshold: float = Query(0.35, ge=0.05, le=0.95)):
    return cache(photos, inspect(file.file.read(8 * 1024**2 + 1), threshold), 32)


def calculate(review):
    if review.segment not in rates["segments"] or len(set(review.photos)) != len(
        review.photos
    ):
        raise HTTPException(422, "Check segment and remove duplicate photos")
    items = []
    images = []
    for i, key in enumerate(review.photos):
        p = photos.get(cache_key(key))
        if p is None:
            raise HTTPException(410, "Photo expired. Analyze again.")
        images.append(p)
        for j, b in enumerate(p["boxes"]):
            if f"{key}-{j}" in review.exclude:
                continue
            scale = rates["segments"][review.segment]
            low, high = [
                round(x * scale) for x in rates["rates"][b["name"]][b["severity"]]
            ]
            items.append(
                dict(
                    **b,
                    index=j,
                    photo=i,
                    low=low,
                    high=high,
                    level=["Minor", "Moderate", "Severe"][b["severity"]],
                )
            )
    low, high = [sum(x[k] for x in items) for k in ["low", "high"]]
    if review.quote is not None:
        low = high = review.quote
    return dict(
        items=items,
        low=low,
        high=high,
        cost=round((low + high) / 2),
        segment=review.segment,
        quote=review.quote,
    ), images


@app.post("/api/estimate-repair")
def repair(review: Review):
    return calculate(review)[0]


@app.post("/api/complete-assessment")
def complete(a: Assessment):
    r, images = calculate(a)
    r.update(predict(a.vehicle))
    price = r["price"]
    final = max(0, price - r["cost"])
    r.update(
        vehicle=a.vehicle.model_dump(),
        photos=images,
        date=datetime.now().astimezone().isoformat(timespec="seconds"),
        min=max(0, price - r["high"]),
        max=max(0, price - r["low"]),
        final=final,
        reduction=round(100 * (price - final) / price, 2) if price else 0,
    )
    return cache(drafts, r, 6)


@app.post("/api/inspections/{key}")
def save(key: str):
    r = drafts.get(key)
    if not r:
        raise HTTPException(410, "Draft expired. Generate the assessment again.")
    summary = {k: v for k, v in r.items() if k != "photos"}
    with closing(sqlite3.connect(db)) as c, c:
        c.execute(
            "INSERT OR IGNORE INTO inspections VALUES (?,?,?)",
            (key, json.dumps(summary), json.dumps(r)),
        )
    return summary


@app.get("/api/inspections")
def history():
    with closing(sqlite3.connect(db)) as c:
        return [
            json.loads(x[0])
            for x in c.execute("SELECT summary FROM inspections ORDER BY rowid DESC")
        ]


@app.get("/api/inspections/{key}")
def read(key: str):
    with closing(sqlite3.connect(db)) as c:
        row = c.execute("SELECT body FROM inspections WHERE id=?", (key,)).fetchone()
    if not row:
        raise HTTPException(404, "Inspection not found")
    return json.loads(row[0])


@app.delete("/api/inspections/{key}")
def delete(key: str):
    with closing(sqlite3.connect(db)) as c, c:
        c.execute("DELETE FROM inspections WHERE id=?", (key,))
    drafts.pop(key, None)
    return {"deleted": key}


@app.get("/api/report/{key}")
def report(key: str):
    draft = drafts.get(cache_key(key))
    if public_demo and not draft:
        raise HTTPException(404, "Report unavailable")
    return Response(
        pdf(draft or read(key)),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="AutoInspect-{key}.pdf"'
        },
    )


if public_demo:
    app.router.routes[:] = [
        route for route in app.routes if not route.path.startswith("/api/inspections")
    ]

ui = Path("frontend/dist-public" if public_demo else "frontend/dist")
if ui.is_dir():
    app.mount("/", StaticFiles(directory=ui, html=True))
