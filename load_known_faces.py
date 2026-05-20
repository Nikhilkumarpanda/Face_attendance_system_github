"""
load_known_faces.py
===================
Drop student photos in the known_faces/ folder, then run:
    python load_known_faces.py

Filename format:  STUDENTID_FirstName_LastName.jpg
Examples:
    CS2301_Arjun_Sharma.jpg
    CS2302_Priya_Verma.jpg
    AI2401_Sneha_Patel.png

Optional: create  known_faces/students_info.csv  for dept/year/email/phone.
"""

import sys
import os
import io
import base64

print()
print("=" * 55)
print("  FaceTrack  —  Load Known Faces")
print("=" * 55)
print("  Python  :", sys.version.split()[0])
print("  Dir     :", os.getcwd())
print()

KNOWN_DIR  = "known_faces"
VALID_EXT  = {".jpg", ".jpeg", ".png"}
DEF_DEPT   = "Computer Science"
DEF_YEAR   = "1st Year"

# ── Pillow + NumPy ────────────────────────────────────────────────────
try:
    from PIL import Image
    import numpy as np
    print("  [OK] Pillow + NumPy")
except ImportError as e:
    print("  [FAIL]", e)
    print("  Run:  pip install Pillow numpy")
    sys.exit(1)

# ── face_recognition ──────────────────────────────────────────────────
try:
    import face_recognition
    FR = True
    print("  [OK] face_recognition")
except ImportError:
    FR = False
    print("  [!!] face_recognition not installed — encodings will be empty")

# ── database ──────────────────────────────────────────────────────────
try:
    import database as db
    db.init_db()
    print("  [OK] Database →", os.path.abspath(db.DB_FILE))
except Exception as e:
    print("  [FAIL] database.py:", e)
    sys.exit(1)

# ── Check known_faces folder ──────────────────────────────────────────
if not os.path.isdir(KNOWN_DIR):
    print()
    print("  [ERROR] Folder 'known_faces/' not found.")
    print("  Create it and put photos inside named like:")
    print("       CS2301_Arjun_Sharma.jpg")
    sys.exit(1)

print()

# ── Optional CSV metadata ─────────────────────────────────────────────
meta = {}
csv_path = os.path.join(KNOWN_DIR, "students_info.csv")
if os.path.isfile(csv_path):
    import csv
    try:
        with open(csv_path, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                sid = row.get("id", "").strip().upper()
                if sid:
                    meta[sid] = {
                        "dept":  row.get("dept",  DEF_DEPT),
                        "year":  row.get("year",  DEF_YEAR),
                        "email": row.get("email", ""),
                        "phone": row.get("phone", "")
                    }
        print("  CSV metadata loaded for", len(meta), "student(s)")
    except Exception as e:
        print("  [WARN] Could not read CSV:", e)

# ── Helpers ───────────────────────────────────────────────────────────

def make_thumb(rgb_arr, size=200):
    img = Image.fromarray(rgb_arr).convert("RGB")
    img.thumbnail((size, size))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=75)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()

def parse_name(filename):
    """'CS2301_Arjun_Sharma.jpg' → ('CS2301', 'Arjun Sharma')"""
    stem  = os.path.splitext(filename)[0]
    parts = stem.split("_")
    if len(parts) < 2:
        return None, None
    return parts[0].upper(), " ".join(parts[1:])

# ── Process images ────────────────────────────────────────────────────
files = sorted([
    f for f in os.listdir(KNOWN_DIR)
    if os.path.splitext(f)[1].lower() in VALID_EXT
])

if not files:
    print("  No image files found in known_faces/")
    print("  Add photos named like:  CS2301_Arjun_Sharma.jpg")
    sys.exit(0)

print("  Found", len(files), "image(s)\n")
print("  {:<36}  {:<10}  {}".format("FILE", "ID", "RESULT"))
print("  " + "-"*65)

ok_n = skip_n = err_n = 0

for fname in files:
    if fname in ("README.txt", "students_info.csv"):
        continue

    sid, name = parse_name(fname)
    if not sid:
        print("  {:<36}  {:<10}  ✗ Bad filename (use ID_First_Last.jpg)".format(fname, "?"))
        skip_n += 1
        continue

    fpath = os.path.join(KNOWN_DIR, fname)
    try:
        img = Image.open(fpath).convert("RGB")
        rgb = np.array(img)
    except Exception as e:
        print("  {:<36}  {:<10}  ✗ Cannot open: {}".format(fname, sid, e))
        err_n += 1
        continue

    # Face encoding
    if FR:
        encs = face_recognition.face_encodings(rgb)
        if not encs:
            print("  {:<36}  {:<10}  ✗ No face detected".format(fname, sid))
            err_n += 1
            continue
        encoding = encs[0].tolist()
    else:
        encoding = []

    thumb = make_thumb(rgb)
    info  = meta.get(sid, {})

    ok, msg = db.add_student(
        sid, name,
        info.get("dept",  DEF_DEPT),
        info.get("year",  DEF_YEAR),
        info.get("email", ""),
        info.get("phone", ""),
        thumb, encoding
    )

    if ok:
        print("  {:<36}  {:<10}  ✓  {}".format(fname, sid, name))
        ok_n += 1
    elif "already" in msg.lower():
        print("  {:<36}  {:<10}  —  Already in DB".format(fname, sid))
        skip_n += 1
    else:
        print("  {:<36}  {:<10}  ✗  DB error: {}".format(fname, sid, msg))
        err_n += 1

# ── Summary ───────────────────────────────────────────────────────────
print()
print("=" * 55)
print("  ✓ Saved   :", ok_n)
print("  — Skipped :", skip_n)
print("  ✗ Errors  :", err_n)
print()
if ok_n > 0:
    print("  Next:  python server.py  then open  http://localhost:5000")
print("=" * 55)
print()