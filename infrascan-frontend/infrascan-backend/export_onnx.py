"""
Build-time helper for Render: ensures models/crack-seg.onnx exists,
exporting from .pt if needed and removing heavy build-only packages afterwards.
"""
import shutil
import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).parent
MODELS_DIR = BASE_DIR / "models"
TARGET_ONNX = MODELS_DIR / "crack-seg.onnx"
TRAINED_ONNX = BASE_DIR.parent / "ai-model" / "runs" / "infrascan-crack-model" / "weights" / "best.onnx"
TRAINED_PT = BASE_DIR.parent / "ai-model" / "runs" / "infrascan-crack-model" / "weights" / "best.pt"
BASE_PT = BASE_DIR.parent / "ai-model" / "yolo26n-seg.pt"


def main():
    if TARGET_ONNX.exists() or TRAINED_ONNX.exists():
        print("[InfraScan Build] ONNX model already present, skipping export.")
        return

    MODELS_DIR.mkdir(exist_ok=True)
    print("[InfraScan Build] Installing temporary export dependencies...")
    subprocess.check_call([
        sys.executable, "-m", "pip", "install", "--no-cache-dir",
        "--extra-index-url", "https://download.pytorch.org/whl/cpu",
        "torch", "ultralytics", "onnx", "onnxslim",
    ])

    from ultralytics import YOLO

    if TRAINED_PT.exists():
        src = str(TRAINED_PT)
    elif BASE_PT.exists():
        src = str(BASE_PT)
    else:
        src = "yolov8n-seg.pt"

    print(f"[InfraScan Build] Exporting {src} to ONNX...")
    model = YOLO(src)
    exported = Path(model.export(format="onnx", imgsz=640, simplify=True))
    shutil.move(str(exported), str(TARGET_ONNX))
    print(f"[InfraScan Build] Saved ONNX model to {TARGET_ONNX}")

    # Clean up downloaded .pt if it was placed in cwd
    for pt_file in Path(".").glob("*.pt"):
        pt_file.unlink(missing_ok=True)

    print("[InfraScan Build] Removing temporary build packages...")
    subprocess.call([
        sys.executable, "-m", "pip", "uninstall", "-y",
        "torch", "torchvision", "ultralytics", "onnx", "onnxslim",
    ])


if __name__ == "__main__":
    main()
