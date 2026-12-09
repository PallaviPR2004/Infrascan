# -AI-Powered-Crack-Damage-Assessment-for-Civil-Infrastructure
# InfraScan — AI-Powered Crack & Damage Assessment

## How to Run

### Step 1 — Install backend dependencies (once)
```
cd infrascan-frontend\infrascan-backend
pip install -r requirements.txt
```

### Step 2 — Start the backend
Double-click **`start-backend.bat`** or:
```
cd infrascan-frontend\infrascan-backend
python app.py
```
Backend runs at **http://localhost:5000**

### Step 3 — Start the frontend
Double-click **`start-frontend.bat`** or:
```
cd infrascan-frontend
npm install
npm run dev
```
Frontend runs at **http://localhost:5173**

---

## Train the AI Model (optional — improves accuracy)
Double-click **`train-model.bat`** or:
```
cd infrascan-frontend\ai-model
python train.py
```
- Uses 63 train images in `datasets/crack-seg/images/train/`
- Saves best model to `runs/infrascan-crack-model/weights/best.pt`
- Backend auto-loads the trained model once it exists

---

## API Endpoints (port 5000)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/register` | Register `{name, email, password}` |
| POST | `/api/login` | Login `{email, password}` |
| GET | `/api/inspections` | List all inspections |
| POST | `/api/inspections` | Create + AI-analyze (multipart: structure_name, structure_type, location, latitude, longitude, image) |
| GET | `/api/inspections/<id>` | Get single inspection |
| DELETE | `/api/inspections/<id>` | Delete inspection |
| POST | `/api/analyze` | Standalone AI analysis (multipart: image) |
| GET | `/uploads/<file>` | Serve original images |
| GET | `/results/<file>` | Serve AI-annotated images |

---

## Project Structure
```
AI-InfraScan Project/
├── start-backend.bat        ← Run backend
├── start-frontend.bat       ← Run frontend
├── train-model.bat          ← Train AI model
├── README.md
└── infrascan-frontend/
    ├── src/
    │   ├── App.jsx           ← Main React app (fully connected to backend)
    │   ├── App.css           ← All styles
    │   └── LocationPicker.jsx← Leaflet map + GPS picker
    ├── vite.config.js        ← Proxies /api → localhost:5000
    ├── ai-model/
    │   ├── train.py          ← YOLOv8 training script
    │   ├── predict.py        ← CLI inference tool
    │   ├── yolo26n-seg.pt    ← Base model weights
    │   └── datasets/crack-seg/images/
    │       ├── train/        ← 63 training images
    │       └── test/         ← 112 test images (also used as val)
    └── infrascan-backend/
        ├── app.py            ← Flask API (all endpoints)
        ├── database.py       ← SQLite schema
        ├── ai_analyzer.py    ← YOLOv8 inference module
        └── requirements.txt
```

---

## Features
- **AI crack detection** — YOLOv8 segmentation, severity (Low/Medium/High), damage %, confidence score
- **Click any row** in the inspection table to view original + AI-annotated images side by side
- **Dashboard** — Overview, Inspections, Structures, Map, Reports, CSV export
- **Auth** — Register/login backed by SQLite; falls back to localStorage if backend is offline
- **Location picker** — Interactive Leaflet map, GPS detection, Nominatim search
- **Offline mode** — Full demo with hardcoded data if backend is not running
