"""
InfraScan Backend — Flask API with YOLOv8 AI crack detection.
"""
import os
import uuid
from pathlib import Path
from datetime import datetime

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename

from database import init_db, get_db
from ai_analyzer import analyzer

app = Flask(__name__)
raw_origins = os.environ.get("ALLOWED_ORIGINS", "*").strip()
cors_origins = "*" if raw_origins == "*" else [o.strip() for o in raw_origins.split(",") if o.strip()]
CORS(app, resources={r"/*": {"origins": cors_origins}})

BASE_DIR = Path(__file__).parent
UPLOAD_DIR = BASE_DIR / "uploads"
RESULTS_DIR = BASE_DIR / "results"
ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "bmp", "tiff"}

UPLOAD_DIR.mkdir(exist_ok=True)
RESULTS_DIR.mkdir(exist_ok=True)

# Initialize database on startup
init_db()


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def next_inspection_id():
    """Generate the next INS-XXXX id."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT inspection_id FROM inspections ORDER BY id DESC LIMIT 1"
        ).fetchone()
    if row:
        num = int(row["inspection_id"].replace("INS-", "")) + 1
    else:
        num = 1
    return f"INS-{num:04d}"


# ─── Health ───────────────────────────────────────────────

@app.route("/", methods=["GET"])
def home():
    return jsonify({"message": "InfraScan backend is running!", "status": "success"})


@app.route("/api/health", methods=["GET"])
def health_check():
    return jsonify({
        "application": "InfraScan",
        "backend": "Flask",
        "database": "SQLite",
        "ai_model": "YOLOv8-seg",
        "status": "healthy",
    })


# ─── Auth ─────────────────────────────────────────────────

@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    name = data.get("name", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not name or not email or not password:
        return jsonify({"error": "Name, email, and password are required."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    password_hash = generate_password_hash(password)

    try:
        with get_db() as conn:
            conn.execute(
                "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                (name, email, password_hash),
            )
            conn.commit()
            user = conn.execute(
                "SELECT id, name, email FROM users WHERE email = ?", (email,)
            ).fetchone()
        return jsonify({"user_id": user["id"], "name": user["name"], "email": user["email"]}), 201
    except Exception:
        return jsonify({"error": "An account with this email already exists."}), 409


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    with get_db() as conn:
        user = conn.execute(
            "SELECT * FROM users WHERE email = ?", (email,)
        ).fetchone()

    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401

    return jsonify({"user_id": user["id"], "name": user["name"], "email": user["email"]})


# ─── Inspections ──────────────────────────────────────────

@app.route("/api/inspections", methods=["GET"])
def get_inspections():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM inspections ORDER BY created_at DESC"
        ).fetchall()
    return jsonify([dict(r) for r in rows])


@app.route("/api/inspections/<inspection_id>", methods=["GET"])
def get_inspection(inspection_id):
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM inspections WHERE inspection_id = ?", (inspection_id,)
        ).fetchone()
    if not row:
        return jsonify({"error": "Inspection not found."}), 404
    return jsonify(dict(row))


@app.route("/api/inspections", methods=["POST"])
def create_inspection():
    structure_name = request.form.get("structure_name", "").strip()
    structure_type = request.form.get("structure_type", "Building")
    location = request.form.get("location", "")
    latitude = request.form.get("latitude")
    longitude = request.form.get("longitude")

    if not structure_name:
        return jsonify({"error": "Structure name is required."}), 400

    image = request.files.get("image")
    if not image or not allowed_file(image.filename):
        return jsonify({"error": "A valid image file is required (JPG, PNG, WEBP)."}), 400

    # Save uploaded image with unique name
    ext = image.filename.rsplit(".", 1)[1].lower()
    unique_name = f"{uuid.uuid4().hex[:12]}.{ext}"
    image_path = str(UPLOAD_DIR / unique_name)
    image.save(image_path)

    inspection_id = next_inspection_id()

    # Run AI analysis
    status = "Completed"
    severity = "Pending"
    damage_pct = None
    confidence = None
    crack_count = 0
    result_image = None

    try:
        ai_result = analyzer.analyze(image_path)
        severity = ai_result["severity"]
        damage_pct = ai_result["damage_percentage"]
        confidence = ai_result["confidence"]
        crack_count = ai_result["crack_count"]
        result_image = ai_result["result_image"]
        status = "Completed"
    except Exception as e:
        import traceback
        print(f"[InfraScan] AI analysis failed: {e}")
        traceback.print_exc()
        status = "Review required"
        severity = "Pending"

    lat = float(latitude) if latitude else None
    lon = float(longitude) if longitude else None

    with get_db() as conn:
        conn.execute(
            """INSERT INTO inspections
               (inspection_id, structure_name, structure_type, location,
                latitude, longitude, status, severity, damage_percentage,
                confidence, crack_count, image_filename, result_image_filename)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (inspection_id, structure_name, structure_type, location,
             lat, lon, status, severity, damage_pct,
             confidence, crack_count, unique_name, result_image),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM inspections WHERE inspection_id = ?", (inspection_id,)
        ).fetchone()

    return jsonify(dict(row)), 201


@app.route("/api/inspections/<inspection_id>", methods=["DELETE"])
def delete_inspection(inspection_id):
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM inspections WHERE inspection_id = ?", (inspection_id,)
        ).fetchone()
        if not row:
            return jsonify({"error": "Inspection not found."}), 404

        # Delete image files
        for fname in [row["image_filename"], row["result_image_filename"]]:
            if fname:
                for d in [UPLOAD_DIR, RESULTS_DIR]:
                    p = d / fname
                    if p.exists():
                        p.unlink()

        conn.execute("DELETE FROM inspections WHERE inspection_id = ?", (inspection_id,))
        conn.commit()

    return jsonify({"message": f"Inspection {inspection_id} deleted."})


# ─── Standalone AI Analysis ──────────────────────────────

@app.route("/api/analyze", methods=["POST"])
def analyze_image():
    image = request.files.get("image")
    if not image or not allowed_file(image.filename):
        return jsonify({"error": "A valid image file is required."}), 400

    ext = image.filename.rsplit(".", 1)[1].lower()
    temp_name = f"temp_{uuid.uuid4().hex[:8]}.{ext}"
    temp_path = str(UPLOAD_DIR / temp_name)
    image.save(temp_path)

    try:
        result = analyzer.analyze(temp_path)
        result["result_image_url"] = f"/results/{result['result_image']}"
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": f"Analysis failed: {str(e)}"}), 500
    finally:
        if os.path.exists(temp_path):
            os.unlink(temp_path)


# ─── Static file serving ─────────────────────────────────

@app.route("/uploads/<path:filename>")
def serve_upload(filename):
    return send_from_directory(UPLOAD_DIR, filename)


@app.route("/results/<path:filename>")
def serve_result(filename):
    return send_from_directory(RESULTS_DIR, filename)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(debug=False, host="0.0.0.0", port=port, use_reloader=False, threaded=True)
