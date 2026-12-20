#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PUBLIC_DEMO=1 VITE_PUBLIC_DEMO=1 YOLO_OFFLINE=true OMP_NUM_THREADS=2
export YOLO_CONFIG_DIR=/tmp/autoinspect-vision MPLCONFIGDIR=/tmp/autoinspect-mpl
npm --prefix frontend run build -- --outDir dist-public
exec .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8001 --workers 1 --limit-concurrency 16 --no-access-log
