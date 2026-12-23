"""Saves the wall as one small file, garden.json, which the page shows at once instead of waiting for the database.

Drawings added later still come from the database, so the page is never behind. Run this now and then to keep
the first visit fast, and after adding ids to hidden.json:

    uv run --with pillow scripts/snapshot.py

It only reads. It never changes or deletes a drawing.
"""
import base64
import io
import json
import re
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
source = (ROOT / "wall.js").read_text()
project = re.search(r"PROJECT = '([^']+)'", source)[1]
key = re.search(r"KEY = '([^']+)'", source)[1]
hidden = set(json.loads((ROOT / "hidden.json").read_text())["hidden"])

docs, token = [], ""
while True:
    url = f"https://firestore.googleapis.com/v1/projects/{project}/databases/(default)/documents/drawings?pageSize=300&key={key}&pageToken={token}"
    page = json.load(urllib.request.urlopen(url))
    docs += page.get("documents", [])
    token = page.get("nextPageToken", "")
    if not token:
        break

# Of a drawing that was saved twice, the copy with the most hearts stays.
docs.sort(key=lambda doc: -int(doc["fields"].get("reactions", {}).get("integerValue", 0)))
drawings, seen = [], set()
newest = ""
for doc in docs:
    fields = doc["fields"]
    id = doc["name"].rsplit("/", 1)[1]
    date = fields.get("timestamp", {}).get("stringValue") or doc["createTime"]
    newest = max(newest, date)
    data = fields["imageData"]["stringValue"]
    # Pressing the button twice used to save a drawing twice.
    if id in hidden or data in seen:
        continue
    seen.add(data)
    image = Image.open(io.BytesIO(base64.b64decode(data.split(",", 1)[1]))).convert("RGBA")
    out = io.BytesIO()
    image.save(out, "WEBP", lossless=True, quality=100, method=6)
    drawings.append({"id": id, "kind": fields["category"]["stringValue"], "date": date, "image": "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode()})

drawings.sort(key=lambda d: d["date"], reverse=True)
# A wrong clock on someone's device must not hide what is drawn tomorrow.
newest = min(newest, datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"))
(ROOT / "garden.json").write_text(json.dumps({"until": newest, "drawings": drawings}, separators=(",", ":")))
print(f"{len(drawings)} drawings, {len(docs) - len(drawings)} hidden or saved twice, {(ROOT / 'garden.json').stat().st_size // 1024} KB")
