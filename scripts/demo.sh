#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export YOLO_CONFIG_DIR=/tmp/autoinspect-vision
export MPLCONFIGDIR=/tmp/autoinspect-mpl
export YOLO_OFFLINE=true
export OMP_NUM_THREADS=2

if [[ ! -f .venv/bin/python ]]; then
  python -m venv .venv
fi
source .venv/bin/activate
if ! dpkg-query -W libgl1 >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y libgl1
fi
python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.15.0 torchvision==0.29.2
python -m pip install -r requirements.txt -r vision.txt fastapi==0.115.14 httpx==0.28.1
npm --prefix frontend ci --no-audit --no-fund
npm --prefix frontend run build
python scripts/assets.py data
python scripts/assets.py vision
if [[ ! -s models/price.joblib || ! -s data/listings.csv || ! -s evaluation/results.json ]]; then
  python -m ml.train
fi
exec python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1
