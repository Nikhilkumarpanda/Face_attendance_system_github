"""
server.py  —  FaceTrack Flask Server
Run:  python server.py
Open: http://localhost:5000
"""

import sys
import os
import io
import base64
import traceback

# ── 1. Print immediately so you know the script started ──────────────
print()
print("=" * 55)
print("  FaceTrack  —  Starting")
print("=" * 55)
print(f"  Python  : {sys.version.split()[0]}")
print(f"  Dir     : {os.getcwd()}")
print()

# ── 2. Import Flask ───────────────────────────────────────────────────
try:
    from flask import Flask, request, jsonify, send_from_directory, abort
    from flask_cors import CORS
    print("  [OK] Flask")
except ImportError:
    print("  [FAIL] Flask missing.  Run:  pip install flask flask-cors")
    sys.exit(1)

# ── 3. Import Pillow ──────────────────────────────────────────────────
try:
    from PIL import Image
    print("  [OK] Pillow")
except ImportError:
    print("  [FAIL] Pillow missing.  Run:  pip install Pillow")
    sys.exit(1)

# ── 4. Import NumPy ───────────────────────────────────────────────────
try:
    import numpy as np
    print("  [OK] NumPy")
except ImportError:
    print("  [FAIL] NumPy missing.  Run:  pip install numpy")
    sys.exit(1)

# ── 5. Import face_recognition (optional — stub mode if missing) ──────
try:
    import face_recognition
    FR_AVAILABLE = True
    print("  [OK] face_recognition  (real AI recognition enabled)")
except ImportError:
    FR_AVAILABLE = False
    print("  [!!] face_recognition NOT installed  (stub mode)")
    print("       Install:  pip install face_recognition")

# ── 6. Import our database module ────────────────────────────────────
try:
    import database as db
    print("  [OK] database.py")
except Exception as e:
    print(f"  [FAIL] database.py  —  {e}")
    traceback.print_exc()
    sys.exit(1)

# ── 7. Initialise SQLite (creates facetrack.db if it doesn't exist) ──
try:
    db.init_db()
    print(f"  [OK] SQLite  →  {os.path.abspath(db.DB_FILE)}")
except Exception as e:
    print(f"  [FAIL] SQLite init  —  {e}")
    sys.exit(1)

print()
print("  Open:  http://localhost:5000")
print("  Stop:  Ctrl + C")
print("=" * 55)
print()

# ─────────────────────────────────────────────────────────────────────
#  FLASK APP
# ─────────────────────────────────────────────────────────────────────

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


# ── Static pages ──────────────────────────────────────────────────────
@app.route("/")
def index():
    return send_from_directory(BASE_DIR, "index.html")

@app.route("/<path:fname>")
def static_file(fname):
    safe = os.path.normpath(os.path.join(BASE_DIR, fname))
    if not safe.startswith(BASE_DIR):
        abort(403)
    return send_from_directory(BASE_DIR, fname)


# ── STUDENTS ──────────────────────────────────────────────────────────

@app.route("/api/students", methods=["GET"])
def get_students():
    students = db.get_all_students()
    print(f"[GET]  /api/students  →  {len(students)} record(s)")
    return jsonify(students)


@app.route("/api/students", methods=["POST"])
def add_student():
    data = request.get_json(silent=True) or {}

    sid    = data.get("id",    "").strip().upper()
    name   = data.get("name",  "").strip()
    dept   = data.get("dept",  "")
    year   = data.get("year",  "")
    email  = data.get("email", "")
    phone  = data.get("phone", "")
    images = data.get("images", [])   # list of base64 strings

    print(f"[POST] /api/students  id={sid}  name={name}  photos={len(images)}")

    if not sid:
        return jsonify({"error": "Student ID is required"}), 400
    if not name:
        return jsonify({"error": "Name is required"}), 400
    if not images:
        return jsonify({"error": "At least one photo is required"}), 400

    # Extract face encodings
    encodings = []
    for i, img_b64 in enumerate(images):
        enc = _extract_encoding(img_b64)
        if enc is not None:
            encodings.append(enc)
            print(f"         photo {i+1}: face found ✓")
        else:
            print(f"         photo {i+1}: no face detected")

    if FR_AVAILABLE and len(encodings) == 0:
        return jsonify({
            "error": "No face detected in any photo. "
                     "Use a well-lit, front-facing photo with no obstructions."
        }), 400

    avg_enc   = _average(encodings)
    thumb_b64 = _make_thumb(images[0])

    ok, msg = db.add_student(sid, name, dept, year, email, phone, thumb_b64, avg_enc)
    if not ok:
        return jsonify({"error": msg}), 409

    print(f"         saved  ✓")
    return jsonify({"ok": True, "message": f"{name} registered successfully."}), 201


@app.route("/api/students/<sid>", methods=["DELETE"])
def delete_student(sid):
    print(f"[DEL]  /api/students/{sid}")
    db.delete_student(sid.upper())
    return jsonify({"ok": True})


# ── RECOGNITION ───────────────────────────────────────────────────────

@app.route("/api/recognize", methods=["POST"])
def recognize():
    data  = request.get_json(silent=True) or {}
    image = data.get("image", "")

    if not image:
        return jsonify({"error": "No image provided"}), 400

    known  = db.get_student_encodings()
    result = _recognize(image, known)

    if result["found"]:
        sid = result["student_id"]
        result["already_marked"] = db.is_marked_today(sid)

        # Attach extra info for the result panel
        for s in db.get_all_students():
            if s["id"] == sid:
                result["face_thumb"] = s.get("face_thumb", "")
                result["dept"]       = s.get("dept", "")
                result["year"]       = s.get("year", "")
                break

        print(f"[REC]  {result['name']}  conf={result['confidence']:.1f}%  "
              f"already_marked={result['already_marked']}")
    else:
        print(f"[REC]  no match  ({result.get('message', '')})")

    return jsonify(result)


# ── ATTENDANCE ────────────────────────────────────────────────────────

@app.route("/api/attendance/mark", methods=["POST"])
def mark_attendance():
    data       = request.get_json(silent=True) or {}
    student_id = data.get("student_id", "").strip().upper()
    confidence = float(data.get("confidence", 100))

    print(f"[MARK] student={student_id}  conf={confidence}")

    if not student_id:
        return jsonify({"error": "student_id is required"}), 400
    if not db.student_exists(student_id):
        return jsonify({"error": f"Student '{student_id}' not found"}), 404

    ok, status, time_str = db.mark_attendance(student_id, confidence)
    if not ok:
        return jsonify({"ok": False, "message": "Already marked today"}), 200

    print(f"       marked '{status}' at {time_str}  ✓")
    return jsonify({"ok": True, "status": status, "time": time_str})


@app.route("/api/attendance/today", methods=["GET"])
def today_attendance():
    records = db.get_today_attendance()
    print(f"[GET]  /api/attendance/today  →  {len(records)} record(s)")
    return jsonify(records)


@app.route("/api/attendance/summary", methods=["GET"])
def summary():
    s = db.get_today_summary()
    print(f"[GET]  /api/attendance/summary  total={s['total']}  "
          f"present={s['present']}  absent={s['absent']}")
    return jsonify(s)


# ─────────────────────────────────────────────────────────────────────
#  PURE FUNCTIONS  (no Flask dependency)
# ─────────────────────────────────────────────────────────────────────

THRESHOLD = 0.50   # Euclidean distance; lower = stricter match


def _b64_to_rgb(b64):
    """Decode a base64 image string → numpy RGB array, or None on failure."""
    try:
        raw = b64.split(",", 1)[1] if "," in b64 else b64
        img = Image.open(io.BytesIO(base64.b64decode(raw))).convert("RGB")
        return np.array(img)
    except Exception as e:
        print(f"  [WARN] _b64_to_rgb: {e}")
        return None


def _extract_encoding(b64):
    """Extract a 128-D face encoding from a base64 image. Returns list or None."""
    if not FR_AVAILABLE:
        return None
    rgb = _b64_to_rgb(b64)
    if rgb is None:
        return None
    encs = face_recognition.face_encodings(rgb)
    return encs[0].tolist() if encs else None


def _average(encoding_list):
    """Average a list of 128-D encodings. Returns list or empty list."""
    valid = [e for e in encoding_list if e is not None]
    if not valid:
        return []
    return np.array(valid, dtype=np.float64).mean(axis=0).tolist()


def _recognize(b64_frame, known_students):
    """Compare a live frame against all known encodings. Returns result dict."""
    NO_MATCH = {
        "found": False, "student_id": None, "name": None,
        "confidence": 0.0, "distance": 1.0, "message": "No face detected"
    }

    # Stub mode — face_recognition not installed
    if not FR_AVAILABLE:
        if known_students:
            s = known_students[0]
            return {
                "found": True,
                "student_id": s["id"],
                "name": s["name"],
                "confidence": 91.0,
                "distance": 0.09,
                "message": "stub_mode"
            }
        return {**NO_MATCH, "message": "stub_mode — no students in DB"}

    if not known_students:
        return {**NO_MATCH, "message": "No enrolled students"}

    rgb = _b64_to_rgb(b64_frame)
    if rgb is None:
        return NO_MATCH

    live_encs = face_recognition.face_encodings(rgb)
    if not live_encs:
        return NO_MATCH

    live_enc   = live_encs[0]
    known_ids  = [s["id"]   for s in known_students]
    known_nms  = [s["name"] for s in known_students]
    known_encs = np.array([s["encoding"] for s in known_students])

    distances  = face_recognition.face_distance(known_encs, live_enc)
    best_i     = int(np.argmin(distances))
    best_dist  = float(distances[best_i])

    if best_dist > THRESHOLD:
        return {**NO_MATCH,
                "message": f"Best distance {best_dist:.3f} > threshold {THRESHOLD}"}

    return {
        "found":      True,
        "student_id": known_ids[best_i],
        "name":       known_nms[best_i],
        "confidence": round((1.0 - best_dist) * 100.0, 1),
        "distance":   best_dist,
        "message":    "OK"
    }


def _make_thumb(b64, size=200):
    """Shrink a base64 image to a small JPEG thumbnail. Returns base64 string."""
    try:
        raw = b64.split(",", 1)[1] if "," in b64 else b64
        img = Image.open(io.BytesIO(base64.b64decode(raw))).convert("RGB")
        img.thumbnail((size, size))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=75)
        return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
    except Exception as e:
        print(f"  [WARN] _make_thumb: {e}")
        return b64


# ─────────────────────────────────────────────────────────────────────
#  ENTRY POINT
#  NOTE: use_reloader=False prevents Flask from starting twice,
#        which was causing the silent-exit bug.
# ─────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=5000,
        debug=True,
        use_reloader=False   # <-- critical fix: prevents double-start
    )