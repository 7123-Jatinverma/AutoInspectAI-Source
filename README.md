# AutoInspect AI

project for Indian used-car price estimation and visible damage review. FastAPI serves the built React dashboard and REST API on one loopback port. No account, paid service, GPU or external prediction API is required.

![AutoInspect AI overview](docs/overview.png)

## Windows quick start

Use 64-bit Python 3.12, Node.js with npm, and an internet connection for setup. Tested with Python 3.12.1 and Node 21.6.1. Allow several GB for the environment and pip cache. Review the asset terms below before setup.

```powershell
.\setup.bat
.\start.bat
```

Open [the dashboard](http://127.0.0.1:8000) or [interactive OpenAPI docs](http://127.0.0.1:8000/docs). Keep the terminal open. Ctrl+C stops the server. If the port is occupied by this app, use the existing tab. Set NO_BROWSER=1 to suppress browser launch. Startup loads saved artifacts and never retrains.

## Demonstration

1. Choose Complete Assessment. Select Maruti and Swift Dzire VDI. Review the editable sample specifications. Enter 80,000 km or your own reading.
2. Add photos from the front, rear, sides or close up. Up to eight JPEG, PNG or WebP images, 8 MB each, at least 64 pixels on each side and at most 24 megapixels. The first CPU pass loads YOLO. Skip photos to proceed without vision.
3. Inspect the numbered boxes, adjust confidence by returning to Edit photos, and uncheck false positives and duplicate views of one defect. Only accepted findings affect the bill. Raw annotations stay available for auditing.
4. Choose a segment or enter a workshop total in INR. Review the baseline, midpoint, cost range, adjusted range and percentage reduction.
5. Create the final report and download the PDF. Save Inspection separately for persistent history, date and text search, sorting, PDF retrieval and deletion.

Standalone Car Valuation and Damage Inspection support shorter demos. Dataset Analytics filters the historical rows in the browser. Model Performance displays the measured comparison, residuals, predicted vs actual prices and global feature importance.

## Structure and architecture

| Path                      | Responsibility                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------ |
| frontend/src              | React views, local theme, native fetch, Recharts, Lucide, responsive CSS             |
| frontend/public           | Local automotive hero image                                                          |
| backend/main.py           | FastAPI validation, valuation, review, temporary drafts and SQLite                   |
| backend/vision.py         | CPU inference, image normalization and annotation                                    |
| backend/report.py         | ReportLab report with paired photographs                                             |
| ml/train.py               | Cleaning, feature engineering, tuning, selection and evaluation                      |
| scripts                   | Integrity-checked asset acquisition and browser launcher                             |
| config/repair_costs.json  | Editable category bands and segment multipliers                                      |
| data, models, evaluation  | Generated locally and excluded from Git                                              |
| tests, frontend/check.cjs | Python integration suite and Edge workflow                                           |
| docs                      | [Research notes and diagrams](docs/academic.md), [results and viva](docs/results.md) |

## Manual setup and development

From the project root in PowerShell, run each command in order. The two vision commands are optional.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts/assets.py data
.\.venv\Scripts\python.exe -m ml.train
.\.venv\Scripts\python.exe -m pip install -r vision.txt
.\.venv\Scripts\python.exe scripts/assets.py vision
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ..
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

For hot reload, run npm.cmd run dev from frontend in a second terminal. Vite proxies /api to port 8000. Rebuild after UI changes. For another local PC, copy the source, then run setup and start there. Use one Uvicorn worker because draft and image caches are process-local. Set ORIGINS to a comma-separated list of allowed browser origins if required. INSPECTIONS_DB overrides the SQLite file path. This unauthenticated demo is intended only for local use. Avoid exposing it to a network.

**Retrain** with `.\.venv\Scripts\python.exe -m ml.train` while the server is stopped. Restart after training or changing the costs. A fresh setup automatically trains when any price artifact is absent. Never load untrusted Joblib or PyTorch files.

## Data and model attribution

- [Nehal Birla et al., Vehicle dataset, Kaggle](https://www.kaggle.com/datasets/nehalbirla/vehicle-dataset-from-cardekho), archive version 4, member Car details v3.csv. The card lists Open Database License for the database and Database Contents License for contents. Collection date unknown. Historical 1983–2020 model years. Prices already in INR. 8,128 source rows, 6,926 cleaned, 32 first-token brand labels and 2,058 brand/variant combinations. Newer model years are unsupported.
- [shanexf/car-damage-yolo11m-ft](https://huggingface.co/shanexf/car-damage-yolo11m-ft) · damage_best.pt at revision 0f389e0277d4c92bdeb97f69f6c5a17a76325a02. The model card refers to the [CarDD licensing agreement](https://cardd-ustc.github.io/) and provides no separate explicit redistribution license. Review usage permissions before use. Weights and datasets are downloaded directly from their publishers and excluded from Git. Check [Ultralytics terms](https://www.ultralytics.com/license) before distribution. No rights over third-party assets are granted here.
- [Hero photograph](https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1600&q=90) via [Unsplash](https://unsplash.com/license). Inter Variable is bundled via Fontsource. The project owner should choose a compatible source license before public distribution.

**Manual fallback** if download fails, get the original Kaggle archive from the link above and place it unchanged at data/cardekho.zip. Get damage_best.pt from the pinned repository revision and save as models/damage.pt. SHA-256 hashes in scripts/assets.py must match. HTML, unexpected archives and changed weights are rejected. If Kaggle repacks the file, verify the new archive contents and provenance before updating the pin and retraining. Vision setup failure leaves price and analytics available. Check server logs for inference errors.

## API guide

All paths below start with /api. Inspect the generated /docs for schemas and try requests there.

| Method | Path                                                  | Purpose                                                                       |
| ------ | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| GET    | /health, /status, /brands, /models?brand=Maruti       | Availability and catalog                                                      |
| GET    | /dataset/statistics, /dataset/records, /model/metrics | Cleaned records and evaluation                                                |
| POST   | /predict-price                                        | Vehicle JSON to INR baseline                                                  |
| POST   | /detect-damage?threshold=0.35                         | One multipart file field named file, returns photo ID, base64 JPEGs and boxes |
| POST   | /estimate-repair                                      | Photo IDs, excluded photoID-index keys, segment and optional quote            |
| POST   | /complete-assessment                                  | Review plus vehicle, returns draft ID and valuation                           |
| GET    | /report/{id}                                          | PDF for a draft or saved assessment                                           |
| POST   | /inspections/{id}                                     | Persist a draft                                                               |
| GET    | /inspections, /inspections/{id}                       | History summaries and saved detail                                            |
| DELETE | /inspections/{id}                                     | Remove saved inspection                                                       |

The server keeps the last 32 processed views and six drafts in memory. Saved inspections contain normalized photographs and personal details in unencrypted data/history.sqlite. Deleting an inspection removes the history record. Cached images may remain until eviction or shutdown. Avoid sensitive images and use protected local storage.

## Tests

The optional vision fixture comes from [Naiscorp demo pictures](https://huggingface.co/Naiscorp/car-damage-detection/blob/main/demo_pictures/input.jpg). It is excluded from Git. Use it only for local integration checks. Browser tests need Microsoft Edge, this fixture, vision setup and a running server.

```powershell
curl.exe -fLsS https://huggingface.co/Naiscorp/car-damage-detection/resolve/main/demo_pictures/input.jpg -o data/sample.jpg
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
Set-Location frontend
npm.cmd test
```

The Python vision test skips if its fixture or checkpoint is absent. The browser test saves and removes its own inspection. It writes the overview screenshot. For reproducible experiments, see [measured results](docs/results.md).

## GitHub upload

Create an empty repository after reviewing asset terms. From the root, replace the example remote with yours. Review the staged names before committing. Do not force-add generated artifacts.

```powershell
git init -b main
git add .gitignore CHECKLIST.md README.md setup.bat start.bat requirements.txt vision.txt backend config docs frontend ml scripts tests
git diff --cached --name-only
git commit -m "Build local AutoInspect AI assessment platform"
git remote add origin https://github.com/YOUR_ACCOUNT/AutoInspectAI.git
git push -u origin main
```

## Limitations

The price is a historical estimate. Listing prices may already reflect damage, so subtraction can double-count it. Repair values are illustrative, and an empty detection list is inconclusive. The detector has no vehicle-presence check, depth measurement or hidden-fault capability. Human review and an independent workshop inspection remain necessary.
