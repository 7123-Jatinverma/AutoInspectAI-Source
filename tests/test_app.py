import os
import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch
from io import BytesIO
from PIL import Image
from fastapi.testclient import TestClient

tmp = tempfile.TemporaryDirectory()
os.environ["INSPECTIONS_DB"] = str(Path(tmp.name) / "test.sqlite")
os.environ["YOLO_CONFIG_DIR"] = str(Path("data").resolve())
import backend.main as app
from scripts.assets import asset
from backend.report import money
from ml.train import clean

client = TestClient(app.app)
vehicle = dict(
    brand="Maruti",
    model="Swift Dzire VDI",
    km=80000,
    year=2014,
    engine=1248,
    max_power=74,
    fuel="Diesel",
    transmission="Manual",
    owner="First Owner",
)


class Checks(unittest.TestCase):
    def test_data(self):
        data, _ = clean()
        self.assertEqual(len(data), 6926)
        self.assertEqual(data.duplicated().sum(), 0)
        self.assertEqual(len(client.get("/api/dataset/records").json()), len(data))
        self.assertEqual(len(client.get("/api/model/metrics").json()["pairs"]), 1386)
        self.assertEqual(money(1234567), "INR 12,34,567")
        self.assertEqual(client.get("/api/dataset/statistics").status_code, 200)
        self.assertTrue(client.get("/api/status").json()["price"])

    def test_predictions(self):
        def predict(**changes):
            return client.post("/api/predict-price", json={**vehicle, **changes})

        self.assertGreater(predict().json()["price"], 0)
        for bad in [
            dict(brand="Unknown"),
            dict(km=-1),
            dict(year=2024),
            dict(engine=-1),
        ]:
            self.assertEqual(predict(**bad).status_code, 422)
        with patch.object(app, "model", None):
            self.assertEqual(predict().status_code, 503)

    def test_unavailable(self):
        self.assertEqual(
            client.post(
                "/api/detect-damage", files={"file": ("fake.jpg", b"bad")}
            ).status_code,
            422,
        )
        self.assertEqual(
            client.post(
                "/api/detect-damage", files={"file": ("big.png", bytes(8388609))}
            ).status_code,
            413,
        )
        with patch(
            "scripts.assets.ASSETS",
            {"vision": ("data/missing.pt", "https://example.invalid", "bad")},
        ):
            self.assertFalse(client.get("/api/status").json()["weights"])
            with self.assertRaises(ValueError):
                asset("vision")
        self.assertEqual(
            client.post(
                "/api/estimate-repair", json={"photos": ["expired"]}
            ).status_code,
            410,
        )

    def test_quote(self):
        r = client.post(
            "/api/complete-assessment", json=dict(vehicle=vehicle, quote=99999999)
        ).json()
        self.assertEqual(r["final"], 0)
        self.assertEqual(r["reduction"], 100)
        self.assertEqual(
            client.post("/api/estimate-repair", json={"quote": -1}).status_code, 422
        )

    @unittest.skipUnless(
        Path("data/sample.jpg").exists() and Path("models/damage.pt").exists(),
        "Optional vision fixture needed",
    )
    def test_vision(self):
        photos = []
        for fmt in ["JPEG", "WEBP", "PNG"]:
            buf = BytesIO()
            Image.open("data/sample.jpg").convert("RGB").save(buf, fmt)
            p = client.post(
                "/api/detect-damage?threshold=0.35",
                files={"file": ("view." + fmt, buf.getvalue())},
            ).json()
            self.assertNotEqual(p["original"], p["annotated"])
            self.assertGreater(len(p["boxes"]), 0)
            self.assertTrue(
                all(len(b["xy"]) == 4 and b["score"] >= 0.35 for b in p["boxes"])
            )
            photos.append(p["id"])
        review = dict(vehicle=vehicle, photos=photos, exclude=[photos[0] + "-0"])
        r = client.post("/api/complete-assessment", json=review).json()
        self.assertEqual(len(r["items"]), sum(len(x["boxes"]) for x in r["photos"]) - 1)
        self.assertEqual(r["low"], sum(x["low"] for x in r["items"]))
        self.assertEqual(r["final"], max(0, r["price"] - r["cost"]))
        key = r["id"]
        route = "/api/inspections/" + key
        self.assertEqual(client.post(route).status_code, 200)
        app.drafts.clear()
        self.assertEqual(client.get(route).json()["final"], r["final"])
        self.assertTrue(client.get("/api/report/" + key).content.startswith(b"%PDF"))
        client.delete(route)
        self.assertEqual(client.get(route).status_code, 404)
