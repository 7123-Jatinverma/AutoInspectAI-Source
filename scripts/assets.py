import hashlib
import sys
from pathlib import Path
from urllib.request import urlopen

ASSETS = {
    "data": (
        "data/cardekho.zip",
        "https://www.kaggle.com/api/v1/datasets/download/nehalbirla/vehicle-dataset-from-cardekho",
        "31AE89671A23175F4B3BD9553D6DFBCD50F13908152D98D23AC9D4F5A9EAB543",
    ),
    "vision": (
        "models/damage.pt",
        "https://huggingface.co/shanexf/car-damage-yolo11m-ft/resolve/0f389e0277d4c92bdeb97f69f6c5a17a76325a02/damage_best.pt",
        "C3897968F77C7624A32A269EA6C8D92100F14D4383743F8BE353DE2F92E2D3E1",
    ),
}


def asset(key, download=False):
    file, url, digest = ASSETS[key]
    path = Path(file)
    path.parent.mkdir(exist_ok=True)
    if (
        path.exists()
        and hashlib.sha256(path.read_bytes()).hexdigest().upper() == digest
    ):
        return path
    if download:
        with urlopen(url, timeout=120) as response:
            data = response.read(50000000)
        if hashlib.sha256(data).hexdigest().upper() == digest:
            path.write_bytes(data)
            return path
    raise ValueError(f"Missing or incorrect SHA256 for {file}. Check source: {url}")


if __name__ == "__main__":
    print(asset(sys.argv[1], True))
