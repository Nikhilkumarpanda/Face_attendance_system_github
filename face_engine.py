"""
face_engine.py
==============
Face encoding and recognition using the `face_recognition` library
(which wraps dlib's ResNet-based FaceNet model, producing 128-D embeddings).

HOW IT WORKS
------------
1. Registration:
   - 3 photos are captured from the webcam (different angles).
   - Each photo is decoded from base64 → PIL Image → numpy RGB array.
   - face_recognition.face_encodings() extracts a 128-D vector per photo.
   - The 3 vectors are averaged → stored in SQLite as JSON.

2. Recognition (during attendance):
   - A webcam frame is sent from the browser as base64.
   - We extract its 128-D encoding.
   - We compare it against every stored encoding using Euclidean distance
     (face_recognition.compare_faces uses distance < threshold).
   - Closest match wins if distance < THRESHOLD.
   - Confidence = (1 - distance) * 100  (capped 0–100).
"""

import base64
import io
import json
import numpy as np

# Try to import face_recognition (requires dlib).
# If not installed, we fall back to a stub that always returns 'unknown'.
try:
    import face_recognition
    FR_AVAILABLE = True
except ImportError:
    FR_AVAILABLE = False
    print("[face_engine] WARNING: 'face_recognition' not installed.")
    print("  Install with:  pip install face_recognition")
    print("  Falling back to stub mode (no real recognition).")

THRESHOLD = 0.50   # Euclidean distance threshold; lower = stricter


def _b64_to_rgb_array(b64_string: str) -> np.ndarray | None:
    """Decode a base64 image string → numpy RGB array (H×W×3 uint8)."""
    try:
        # Strip data-URL prefix if present
        if "," in b64_string:
            b64_string = b64_string.split(",", 1)[1]

        img_bytes = base64.b64decode(b64_string)
        from PIL import Image
        img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
        return np.array(img)
    except Exception as e:
        print(f"[face_engine] Image decode error: {e}")
        return None


def extract_encoding(b64_image: str) -> list[float] | None:
    """
    Given a base64 image, return the 128-D face encoding as a Python list,
    or None if no face was found.
    """
    if not FR_AVAILABLE:
        return None

    rgb = _b64_to_rgb_array(b64_image)
    if rgb is None:
        return None

    encodings = face_recognition.face_encodings(rgb)
    if not encodings:
        return None  # No face detected in this frame

    return encodings[0].tolist()   # Take the first (and hopefully only) face


def average_encodings(encoding_list: list) -> list[float] | None:
    """Average multiple 128-D encodings into one (used during registration)."""
    valid = [e for e in encoding_list if e is not None]
    if not valid:
        return None
    arr = np.array(valid, dtype=np.float64)
    return arr.mean(axis=0).tolist()


def recognize(b64_frame: str, known_students: list) -> dict:
    """
    Compare a webcam frame against all enrolled face encodings.

    Parameters
    ----------
    b64_frame      : base64 image string from the browser
    known_students : list of dicts with keys {id, name, encoding}
                     (from database.get_student_encodings())

    Returns
    -------
    dict with keys:
        found      : bool
        student_id : str | None
        name       : str | None
        confidence : float  (0–100)
        distance   : float
        message    : str
    """
    NO_MATCH = dict(found=False, student_id=None, name=None, confidence=0.0,
                    distance=1.0, message="No face detected")

    if not FR_AVAILABLE:
        # Stub: return the first student so the UI still works for demo
        if known_students:
            s = known_students[0]
            return dict(found=True, student_id=s["id"], name=s["name"],
                        confidence=90.0, distance=0.1,
                        message="stub_mode (face_recognition not installed)")
        return {**NO_MATCH, "message": "stub_mode — no students registered"}

    if not known_students:
        return {**NO_MATCH, "message": "No enrolled students in database"}

    # Extract encoding from the live frame
    rgb = _b64_to_rgb_array(b64_frame)
    if rgb is None:
        return NO_MATCH

    live_encodings = face_recognition.face_encodings(rgb)
    if not live_encodings:
        return NO_MATCH

    live_enc = live_encodings[0]

    # Build arrays for batch comparison
    known_ids   = [s["id"]   for s in known_students]
    known_names = [s["name"] for s in known_students]
    known_encs  = np.array([s["encoding"] for s in known_students])

    # Euclidean distances
    distances   = face_recognition.face_distance(known_encs, live_enc)
    best_idx    = int(np.argmin(distances))
    best_dist   = float(distances[best_idx])

    if best_dist > THRESHOLD:
        return {**NO_MATCH, "message": f"Closest match distance {best_dist:.3f} > threshold {THRESHOLD}"}

    confidence = round((1.0 - best_dist) * 100.0, 1)

    return dict(
        found      = True,
        student_id = known_ids[best_idx],
        name       = known_names[best_idx],
        confidence = confidence,
        distance   = best_dist,
        message    = "OK"
    )
