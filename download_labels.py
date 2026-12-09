import urllib.request
import zipfile
import io
from pathlib import Path

url = "https://github.com/ultralytics/assets/releases/download/v0.0.0/crack-seg.zip"
print("Downloading official crack-seg dataset with labels...")
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
with urllib.request.urlopen(req, timeout=120) as resp:
    data = resp.read()
print(f"Downloaded {len(data)/1024/1024:.2f} MB. Extracting labels...")

z = zipfile.ZipFile(io.BytesIO(data))
dest = Path(r"c:\Users\poorn\Downloads\AI-InfraScan Project\infrascan-frontend\ai-model\datasets\crack-seg")

label_count = 0
for member in z.namelist():
    if "labels/" in member and member.endswith(".txt"):
        rel = member
        if "crack-seg/" in rel:
            rel = rel.split("crack-seg/", 1)[1]
        target_path = dest / rel
        target_path.parent.mkdir(parents=True, exist_ok=True)
        with open(target_path, "wb") as f:
            f.write(z.read(member))
        label_count += 1

# Remove stale .cache files so YOLO re-scans properly
for cache_file in dest.rglob("*.cache"):
    cache_file.unlink()
    print(f"Removed stale cache: {cache_file.name}")

print(f"Done! Successfully extracted {label_count} label files.")
