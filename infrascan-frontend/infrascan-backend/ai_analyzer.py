"""
InfraScan AI Analyzer — YOLOv8 crack segmentation inference module.
"""
import os
from pathlib import Path

import numpy as np
from PIL import Image

TRAINED_MODEL = Path(__file__).parent.parent / "ai-model" / "runs" / "infrascan-crack-model" / "weights" / "best.pt"
MODEL_PATH = Path(__file__).parent.parent / "ai-model" / "yolo26n-seg.pt"
RESULTS_DIR = Path(__file__).parent / "results"


class CrackAnalyzer:
    """Lazy-loaded YOLO crack segmentation analyzer."""

    def __init__(self):
        self._model = None

    def load_model(self):
        if self._model is None:
            from ultralytics import YOLO

            if TRAINED_MODEL.exists():
                print(f"[InfraScan] Loading trained model from {TRAINED_MODEL}")
                self._model = YOLO(str(TRAINED_MODEL))
            elif MODEL_PATH.exists():
                print(f"[InfraScan] Loading base model from {MODEL_PATH}")
                self._model = YOLO(str(MODEL_PATH))
            else:
                print("[InfraScan] No local weights found, downloading yolov8n-seg.pt")
                self._model = YOLO("yolov8n-seg.pt")
        return self._model

    def analyze(self, image_path: str) -> dict:
        """Run crack detection on an image and return analysis results."""
        RESULTS_DIR.mkdir(exist_ok=True)
        model = self.load_model()

        results = model(image_path, conf=0.25, iou=0.45)
        result = results[0]

        crack_count = len(result.boxes) if result.boxes is not None else 0

        damage_percentage = 0.0
        avg_confidence = 0.0

        if result.masks is not None and len(result.masks) > 0:
            img = Image.open(image_path)
            total_pixels = img.width * img.height

            mask_area = 0
            confidences = []
            for i, mask in enumerate(result.masks.data):
                mask_np = mask.cpu().numpy()
                mask_area += int(np.sum(mask_np > 0.5))
                if result.boxes is not None and i < len(result.boxes):
                    confidences.append(float(result.boxes.conf[i]))

            damage_percentage = round((mask_area / total_pixels) * 100, 2)
            avg_confidence = (
                round(sum(confidences) / len(confidences) * 100, 1)
                if confidences
                else 0.0
            )

        # Severity classification calibrated for real-world crack segmentation.
        # Uses both crack_count and damage_percentage together for accuracy.
        if crack_count == 0:
            severity = "Low"
        elif crack_count == 1:
            severity = "Medium"           # single crack = needs monitoring
        elif crack_count >= 3 or damage_percentage >= 2.0:
            severity = "High"             # multiple cracks or significant area
        else:
            severity = "Medium"           # 2 cracks, minor damage

        # Save annotated result image
        result_filename = f"result_{Path(image_path).stem}.jpg"
        result_path = str(RESULTS_DIR / result_filename)

        annotated = result.plot()  # BGR numpy array
        annotated_rgb = annotated[:, :, ::-1]
        Image.fromarray(annotated_rgb).save(result_path, quality=90)

        return {
            "severity": severity,
            "damage_percentage": damage_percentage,
            "confidence": avg_confidence,
            "crack_count": crack_count,
            "result_image": result_filename,
        }


analyzer = CrackAnalyzer()
