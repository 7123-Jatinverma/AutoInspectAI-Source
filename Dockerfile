FROM python:3.12-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 YOLO_CONFIG_DIR=/tmp/vision \
    YOLO_OFFLINE=true MPLCONFIGDIR=/tmp/mpl INSPECTIONS_DB=/history/history.sqlite
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/* && useradd -m -u 1000 inspector && mkdir /history && chown inspector /history
COPY requirements.txt vision.txt ./
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.15.0 torchvision==0.29.2 \
    && pip install --no-cache-dir -r requirements.txt -r vision.txt fastapi==0.115.14 httpx==0.28.1
COPY . .
USER inspector
RUN python -c "from scripts.assets import asset; asset('vision')" && test -s frontend/dist/index.html && test -s models/price.joblib
CMD ["sh", "-c", "exec python -m uvicorn backend.hosted:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
