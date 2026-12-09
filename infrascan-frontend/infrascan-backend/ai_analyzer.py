"""
InfraScan AI Analyzer — Lightweight YOLOv8 crack segmentation using ONNX Runtime.
Falls back to Ultralytics YOLO locally if an ONNX model is not present.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps

BASE_DIR = Path(__file__).parent
ONNX_MODEL = BASE_DIR / "models" / "crack-seg.onnx"
TRAINED_ONNX = BASE_DIR.parent / "ai-model" / "runs" / "infrascan-crack-model" / "weights" / "best.onnx"
TRAINED_PT = BASE_DIR.parent / "ai-model" / "runs" / "infrascan-crack-model" / "weights" / "best.pt"
BASE_PT = BASE_DIR.parent / "ai-model" / "yolo26n-seg.pt"
RESULTS_DIR = BASE_DIR / "results"

INPUT_SIZE = 640


def _letterbox(img: Image.Image, new_size: int = INPUT_SIZE):
    """Resize and pad image to (new_size, new_size) while preserving aspect ratio."""
    orig_w, orig_h = img.size
    scale = min(new_size / orig_w, new_size / orig_h)
    resized_w = int(round(orig_w * scale))
    resized_h = int(round(orig_h * scale))

    resized = img.resize((resized_w, resized_h), Image.BILINEAR)
    canvas = Image.new("RGB", (new_size, new_size), (114, 114, 114))
    pad_x = (new_size - resized_w) // 2
    pad_y = (new_size - resized_h) // 2
    canvas.paste(resized, (pad_x, pad_y))
    return canvas, scale, pad_x, pad_y


def _nms(boxes: np.ndarray, scores: np.ndarray, iou_thresh: float = 0.45) -> list[int]:
    """Pure-NumPy Non-Maximum Suppression."""
    if len(boxes) == 0:
        return []
    x1, y1, x2, y2 = boxes[:, 0], boxes[:, 1], boxes[:, 2], boxes[:, 3]
    areas = np.maximum(0.0, x2 - x1) * np.maximum(0.0, y2 - y1)
    order = scores.argsort()[::-1]

    keep = []
    while order.size > 0:
        i = int(order[0])
        keep.append(i)
        if order.size == 1:
            break
        xx1 = np.maximum(x1[i], x1[order[1:]])
        yy1 = np.maximum(y1[i], y1[order[1:]])
        xx2 = np.minimum(x2[i], x2[order[1:]])
        yy2 = np.minimum(y2[i], y2[order[1:]])
        inter = np.maximum(0.0, xx2 - xx1) * np.maximum(0.0, yy2 - yy1)
        iou = inter / np.maximum(areas[i] + areas[order[1:]] - inter, 1e-6)
        order = order[np.where(iou <= iou_thresh)[0] + 1]
    return keep


def _sigmoid(x: np.ndarray) -> np.ndarray:
    x = np.clip(x, -50.0, 50.0)
    return 1.0 / (1.0 + np.exp(-x))


def _classify_severity(crack_count: int, damage_percentage: float) -> str:
    """Severity classification calibrated for crack segmentation."""
    if crack_count == 0:
        return "Low"
    if crack_count == 1:
        return "Medium"
    if crack_count >= 3 or damage_percentage >= 2.0:
        return "High"
    return "Medium"


class CrackAnalyzer:
    """Lazy-loaded crack segmentation analyzer (ONNX Runtime preferred)."""

    def __init__(self):
        self._session = None
        self._input_name = None
        self._pt_model = None

    def _get_onnx_path(self) -> Path | None:
        if ONNX_MODEL.exists():
            return ONNX_MODEL
        if TRAINED_ONNX.exists():
            return TRAINED_ONNX
        return None

    def load_model(self):
        onnx_path = self._get_onnx_path()
        if onnx_path is not None:
            if self._session is None:
                import onnxruntime as ort

                opts = ort.SessionOptions()
                opts.intra_op_num_threads = 2
                opts.inter_op_num_threads = 1
                print(f"[InfraScan] Loading ONNX model from {onnx_path}")
                self._session = ort.InferenceSession(
                    str(onnx_path),
                    sess_options=opts,
                    providers=["CPUExecutionProvider"],
                )
                self._input_name = self._session.get_inputs()[0].name
            return ("onnx", self._session)

        if self._pt_model is None:
            from ultralytics import YOLO

            if TRAINED_PT.exists():
                print(f"[InfraScan] Loading trained model from {TRAINED_PT}")
                self._pt_model = YOLO(str(TRAINED_PT))
            elif BASE_PT.exists():
                print(f"[InfraScan] Loading base model from {BASE_PT}")
                self._pt_model = YOLO(str(BASE_PT))
            else:
                print("[InfraScan] Downloading yolov8n-seg.pt")
                self._pt_model = YOLO("yolov8n-seg.pt")
        return ("pt", self._pt_model)

    def _analyze_onnx(self, image_path: str, session) -> dict:
        img = ImageOps.exif_transpose(Image.open(image_path)).convert("RGB")
        orig_w, orig_h = img.size
        total_pixels = orig_w * orig_h

        letterboxed, scale, pad_x, pad_y = _letterbox(img, INPUT_SIZE)
        arr = np.asarray(letterboxed, dtype=np.float32) / 255.0
        blob = np.transpose(arr, (2, 0, 1))[None, ...]  # (1, 3, 640, 640)

        outputs = session.run(None, {self._input_name: blob})
        preds = outputs[0][0].T  # (8400, 4 + num_classes + 32)
        protos = outputs[1][0]   # (32, 160, 160)

        num_masks = protos.shape[0]
        boxes_xywh = preds[:, :4]
        class_scores = preds[:, 4:-num_masks]
        mask_coeffs = preds[:, -num_masks:]

        confidences = class_scores.max(axis=1)
        keep_mask = confidences >= 0.25

        boxes_xywh = boxes_xywh[keep_mask]
        confidences = confidences[keep_mask]
        mask_coeffs = mask_coeffs[keep_mask]

        # Convert cx, cy, w, h -> x1, y1, x2, y2 in 640x640 space
        boxes_xyxy = np.empty_like(boxes_xywh)
        boxes_xyxy[:, 0] = boxes_xywh[:, 0] - boxes_xywh[:, 2] / 2.0
        boxes_xyxy[:, 1] = boxes_xywh[:, 1] - boxes_xywh[:, 3] / 2.0
        boxes_xyxy[:, 2] = boxes_xywh[:, 0] + boxes_xywh[:, 2] / 2.0
        boxes_xyxy[:, 3] = boxes_xywh[:, 1] + boxes_xywh[:, 3] / 2.0

        keep_idx = _nms(boxes_xyxy, confidences, iou_thresh=0.45)

        crack_count = len(keep_idx)
        union_mask = np.zeros((orig_h, orig_w), dtype=bool)
        kept_boxes = []
        kept_confs = []

        if crack_count > 0:
            proto_h, proto_w = protos.shape[1], protos.shape[2]
            proto_flat = protos.reshape(num_masks, -1)

            # Crop region in prototype space corresponding to the unpadded image
            px1 = int(np.floor(pad_x * proto_w / INPUT_SIZE))
            py1 = int(np.floor(pad_y * proto_h / INPUT_SIZE))
            px2 = int(np.ceil((INPUT_SIZE - pad_x) * proto_w / INPUT_SIZE))
            py2 = int(np.ceil((INPUT_SIZE - pad_y) * proto_h / INPUT_SIZE))
            px1, py1 = max(0, px1), max(0, py1)
            px2, py2 = min(proto_w, max(px1 + 1, px2)), min(proto_h, max(py1 + 1, py2))

            for idx in keep_idx:
                box = boxes_xyxy[idx]
                conf = float(confidences[idx])

                # Map box back to original image coordinates
                ox1 = int(np.clip((box[0] - pad_x) / scale, 0, orig_w))
                oy1 = int(np.clip((box[1] - pad_y) / scale, 0, orig_h))
                ox2 = int(np.clip((box[2] - pad_x) / scale, 0, orig_w))
                oy2 = int(np.clip((box[3] - pad_y) / scale, 0, orig_h))
                kept_boxes.append((ox1, oy1, ox2, oy2))
                kept_confs.append(conf)

                # Decode instance mask
                raw_mask = (mask_coeffs[idx] @ proto_flat).reshape(proto_h, proto_w)
                prob_mask = _sigmoid(raw_mask)[py1:py2, px1:px2]
                mask_img = Image.fromarray((prob_mask * 255).astype(np.uint8)).resize(
                    (orig_w, orig_h), Image.BILINEAR
                )
                bin_mask = np.asarray(mask_img) > 127

                # Clip mask to its bounding box
                clipped = np.zeros_like(bin_mask)
                clipped[oy1:oy2, ox1:ox2] = bin_mask[oy1:oy2, ox1:ox2]
                union_mask |= clipped

        mask_area = int(np.sum(union_mask))
        damage_percentage = round((mask_area / total_pixels) * 100, 2) if total_pixels > 0 else 0.0
        avg_confidence = round(sum(kept_confs) / len(kept_confs) * 100, 1) if kept_confs else 0.0
        severity = _classify_severity(crack_count, damage_percentage)

        # Render annotated image with Pillow
        overlay = Image.new("RGBA", (orig_w, orig_h), (0, 0, 0, 0))
        if mask_area > 0:
            mask_rgba = np.zeros((orig_h, orig_w, 4), dtype=np.uint8)
            mask_rgba[union_mask] = (239, 68, 68, 110)
            overlay = Image.fromarray(mask_rgba, mode="RGBA")

        annotated = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
        draw = ImageDraw.Draw(annotated)
        line_w = max(2, min(orig_w, orig_h) // 200)
        for (ox1, oy1, ox2, oy2), conf in zip(kept_boxes, kept_confs):
            draw.rectangle([ox1, oy1, ox2, oy2], outline=(239, 68, 68), width=line_w)
            label = f"crack {conf:.0%}"
            text_y = max(0, oy1 - 14)
            draw.rectangle([ox1, text_y, ox1 + len(label) * 7 + 6, text_y + 14], fill=(239, 68, 68))
            draw.text((ox1 + 3, text_y + 2), label, fill=(255, 255, 255))

        result_filename = f"result_{Path(image_path).stem}.jpg"
        annotated.save(str(RESULTS_DIR / result_filename), quality=90)

        return {
            "severity": severity,
            "damage_percentage": damage_percentage,
            "confidence": avg_confidence,
            "crack_count": crack_count,
            "result_image": result_filename,
        }

    def _analyze_pt(self, image_path: str, model) -> dict:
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
            avg_confidence = round(sum(confidences) / len(confidences) * 100, 1) if confidences else 0.0

        severity = _classify_severity(crack_count, damage_percentage)
        result_filename = f"result_{Path(image_path).stem}.jpg"
        annotated = result.plot()
        Image.fromarray(annotated[:, :, ::-1]).save(str(RESULTS_DIR / result_filename), quality=90)

        return {
            "severity": severity,
            "damage_percentage": damage_percentage,
            "confidence": avg_confidence,
            "crack_count": crack_count,
            "result_image": result_filename,
        }

    def analyze(self, image_path: str) -> dict:
        """Run crack detection on an image and return analysis results."""
        RESULTS_DIR.mkdir(exist_ok=True)
        backend, model = self.load_model()
        if backend == "onnx":
            return self._analyze_onnx(image_path, model)
        return self._analyze_pt(image_path, model)


analyzer = CrackAnalyzer()
