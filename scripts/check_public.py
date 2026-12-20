"""Run in a fresh process with python -m scripts.check_public."""
import os
from unittest.mock import patch
from fastapi.testclient import TestClient

os.environ["PUBLIC_DEMO"] = "1"
from backend.main import app

a, b = [TestClient(app, base_url="https://testserver") for _ in range(2)]
for client in (a, b):
    assert client.get("/api/health").status_code == 200
    for method, suffix in (("GET", ""), ("GET", "/key"), ("POST", "/key"), ("DELETE", "/key")):
        assert client.request(method, "/api/inspections" + suffix, json={}).status_code in (404, 405)
with patch("backend.main.inspect", return_value={"boxes": []}):
    key = a.post("/api/detect-damage", files={"file": ("test.jpg", b"test")}).json()["id"]
review = {"photos": [key]}
assert a.post("/api/estimate-repair", json=review).status_code == 200
assert b.post("/api/estimate-repair", json=review).status_code == 410
vehicle = dict(brand="Maruti", model="Swift Dzire VDI", km=80000, year=2014,
               engine=1248, max_power=74, fuel="Diesel", transmission="Manual", owner="First Owner")
report = a.post("/api/complete-assessment", json={"vehicle": vehicle}).json()["id"]
assert a.get("/api/report/" + report).content.startswith(b"%PDF")
assert b.get("/api/report/" + report).status_code == 404
print("History blocked, photos and PDFs isolated")
