"""
InfraScan — YOLOv8 Crack Detection Model Training Script.
"""
from ultralytics import YOLO
from pathlib import Path


BASE_DIR = Path(__file__).parent
MODEL_PATH = BASE_DIR / "yolo26n-seg.pt"
DATASET_YAML = BASE_DIR / "datasets" / "crack-seg" / "crack-seg.yaml"


def train():
    """Train the InfraScan crack detection model."""
    if MODEL_PATH.exists():
        print(f"Loading model from {MODEL_PATH}")
        model = YOLO(str(MODEL_PATH))
    else:
        print("Custom weights not found, using default yolov8n-seg.pt")
        model = YOLO("yolov8n-seg.pt")

    model.train(
        data=str(DATASET_YAML),
        epochs=10,           # Reduced to 10 for faster training (~20-30 mins on CPU)
        imgsz=320,           # Smaller image size = much faster per epoch
        batch=8,             # Larger batch = faster training
        device="cpu",
        workers=0,           # Windows requires 0
        project=str(BASE_DIR / "runs"),
        name="infrascan-crack-model",
        exist_ok=True,
        patience=5,          # Stop early if no improvement after 5 epochs
        save=True,
        save_period=5,
        plots=False,         # Skip plot generation to save time
        verbose=True,
        cache=True,          # Cache images in RAM for faster loading
        close_mosaic=5,      # Disable mosaic augmentation sooner
        amp=False,           # Disable mixed precision (not needed for CPU)
    )

    print("Training complete! Best model saved to runs/infrascan-crack-model/weights/best.pt")


if __name__ == "__main__":
    train()
