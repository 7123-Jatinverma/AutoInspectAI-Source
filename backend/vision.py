import base64
import io
import logging
import threading
from functools import lru_cache
from fastapi import HTTPException
from PIL import Image, ImageOps, ImageStat, ImageDraw, ImageFont
from scripts.assets import asset

lock = threading.Lock()


@lru_cache
def detector():
    path = asset("vision")
    from ultralytics import YOLO

    return YOLO(str(path))


def jpeg(image):
    b = io.BytesIO()
    image.save(b, "JPEG", quality=87)
    return base64.b64encode(b.getvalue()).decode()


def inspect(raw, threshold):
    if len(raw) > 8 * 1024**2:
        raise HTTPException(413, "Photo exceeds 8 MB")
    try:
        image = Image.open(io.BytesIO(raw), formats=["JPEG", "PNG", "WEBP"])
        if image.width * image.height > 24000000 or min(image.size) < 64:
            raise ValueError()
        image = ImageOps.exif_transpose(image).convert("RGB")
        image.thumbnail((1280, 1280))
    except Exception:
        raise HTTPException(422, "Use a valid JPEG, PNG or WebP from 64 px to 24 MP")
    try:
        with lock:
            result = detector().predict(
                image,
                device="cpu",
                imgsz=640,
                conf=threshold,
                verbose=False,
                max_det=40,
            )[0]
    except Exception:
        logging.exception("Vision unavailable")
        raise HTTPException(
            503,
            "Damage analysis unavailable. Check vision dependencies and weights or skip photos.",
        )
    boxes = []
    annotated = image.copy()
    draw = ImageDraw.Draw(annotated)
    font = ImageFont.load_default(size=max(12, image.width // 55))
    for box in result.boxes:
        name = (
            result.names[int(box.cls.item())]
            .lower()
            .replace(" ", "_")
            .replace("-", "_")
        )
        a, b, c, d = map(int, box.xyxy[0].tolist())
        area = (c - a) * (d - b) / (image.width * image.height)
        severity = (
            2
            if name in ["broken_lamp", "shattered_glass", "flat_tire"] or area > 0.15
            else int(area > 0.035)
        )
        score = box.conf.item()
        boxes.append(dict(name=name, score=score, xy=[a, b, c, d], severity=severity))
        draw.rectangle((a, b, c, d), outline="#00eaff", width=3)
        draw.text(
            (a, b),
            f"{len(boxes)} {name} {score:.0%}",
            font=font,
            fill="white",
            stroke_width=2,
            stroke_fill="#08243f",
        )
    poor = min(image.size) < 300 or ImageStat.Stat(image.convert("L")).stddev[0] < 20
    return dict(
        original=jpeg(image),
        annotated=jpeg(annotated),
        boxes=boxes,
        poor=poor,
        threshold=threshold,
    )
