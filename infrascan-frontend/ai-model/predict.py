"""
InfraScan Crack Detection — Inference Script
Usage: python predict.py <image_path> [--conf 0.25] [--no-save]
"""
import argparse
from pathlib import Path

import numpy as np
from ultralytics import YOLO


def predict(image_path, model_path=None, conf=0.25, save=True):
    """Run crack detection on a single image."""
    base_dir = Path(__file__).parent

    if model_path:
        mp = Path(model_path)
    else:
        trained = base_dir / "runs" / "infrascan-crack-model" / "weights" / "best.pt"
        pretrained = base_dir / "yolo26n-seg.pt"
        mp = trained if trained.exists() else pretrained

    print(f"Loading model: {mp}")
    model = YOLO(str(mp))

    results = model(image_path, conf=conf, iou=0.45)
    result = results[0]

    crack_count = len(result.boxes) if result.boxes is not None else 0
    damage_pct = 0.0
    avg_conf = 0.0

    if result.masks is not None and len(result.masks) > 0:
        from PIL import Image
        img = Image.open(image_path)
        total_pixels = img.width * img.height
        mask_area = sum(int(np.sum(m.cpu().numpy() > 0.5)) for m in result.masks.data)
        damage_pct = round((mask_area / total_pixels) * 100, 2)
        confidences = [float(c) for c in result.boxes.conf] if result.boxes is not None else []
        avg_conf = round(sum(confidences) / len(confidences) * 100, 1) if confidences else 0.0

    if crack_count == 0 or damage_pct < 2:
        severity = "Low"
    elif damage_pct < 8:
        severity = "Medium"
    else:
        severity = "High"

    print(f"\n{'='*50}")
    print("InfraScan Crack Analysis Report")
    print(f"{'='*50}")
    print(f"Image:    {image_path}")
    print(f"Cracks:   {crack_count}")
    print(f"Damage:   {damage_pct}%")
    print(f"Confidence: {avg_conf}%")
    print(f"Severity: {severity}")
    print(f"{'='*50}")

    if save:
        save_dir = base_dir / "predictions"
        save_dir.mkdir(exist_ok=True)
        result_path = str(save_dir / f"result_{Path(image_path).stem}.jpg")
        annotated = result.plot()
        from PIL import Image as PILImage
        PILImage.fromarray(annotated[:, :, ::-1]).save(result_path, quality=90)
        print(f"Saved: {result_path}")

    return {"severity": severity, "damage_percentage": damage_pct,
            "confidence": avg_conf, "crack_count": crack_count}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="InfraScan Crack Detection")
    parser.add_argument("image", help="Path to image")
    parser.add_argument("--model", default=None, help="Model weights path")
    parser.add_argument("--conf", type=float, default=0.25, help="Confidence threshold")
    parser.add_argument("--no-save", action="store_true", help="Don't save annotated image")
    args = parser.parse_args()
    predict(args.image, model_path=args.model, conf=args.conf, save=not args.no_save)
