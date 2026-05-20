"""
database.py
===========
All SQLite read/write operations for FaceTrack.
The database file 'facetrack.db' is created automatically on first run.
"""

import sqlite3
import json
from datetime import datetime, date

DB_FILE = "facetrack.db"


def get_conn():
    """Return a SQLite connection with row_factory so rows behave like dicts."""
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Create tables if they don't exist yet."""
    conn = get_conn()
    cur  = conn.cursor()

    # Students table
    cur.execute("""
        CREATE TABLE IF NOT EXISTS students (
            id            TEXT PRIMARY KEY,
            name          TEXT NOT NULL,
            dept          TEXT,
            year          TEXT,
            email         TEXT,
            phone         TEXT,
            face_thumb    TEXT,   -- base64 JPEG for display in browser
            face_encoding TEXT,   -- JSON list of 128 floats (avg of 3 captures)
            created_at    TEXT DEFAULT (datetime('now','localtime'))
        )
    """)

    # Attendance table
    cur.execute("""
        CREATE TABLE IF NOT EXISTS attendance (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            date       TEXT NOT NULL,
            time       TEXT NOT NULL,
            confidence REAL,
            status     TEXT,      -- 'present' | 'late'
            marked_at  TEXT DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (student_id) REFERENCES students(id)
        )
    """)

    conn.commit()
    conn.close()


# ─────────────────────────────────────────────────────
#  STUDENTS
# ─────────────────────────────────────────────────────

def add_student(id, name, dept, year, email, phone, face_thumb, face_encoding):
    """Insert a new student. face_encoding is a Python list of 128 floats."""
    conn = get_conn()
    try:
        conn.execute("""
            INSERT INTO students (id, name, dept, year, email, phone, face_thumb, face_encoding)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (id, name, dept, year, email, phone, face_thumb, json.dumps(face_encoding)))
        conn.commit()
        return True, "OK"
    except sqlite3.IntegrityError:
        return False, "Student ID already exists."
    finally:
        conn.close()


def get_all_students():
    """Return all students as a list of dicts (without face_encoding for speed)."""
    conn = get_conn()
    rows = conn.execute("""
        SELECT id, name, dept, year, email, phone, face_thumb, created_at
        FROM students ORDER BY created_at DESC
    """).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_student_encodings():
    """Return all students with their face_encoding for recognition matching."""
    conn = get_conn()
    rows = conn.execute("SELECT id, name, face_encoding FROM students").fetchall()
    conn.close()
    result = []
    for r in rows:
        enc = json.loads(r["face_encoding"]) if r["face_encoding"] else None
        if enc:
            result.append({"id": r["id"], "name": r["name"], "encoding": enc})
    return result


def delete_student(student_id):
    conn = get_conn()
    conn.execute("DELETE FROM students WHERE id = ?", (student_id,))
    conn.execute("DELETE FROM attendance WHERE student_id = ?", (student_id,))
    conn.commit()
    conn.close()


def student_exists(student_id):
    conn = get_conn()
    row  = conn.execute("SELECT 1 FROM students WHERE id = ?", (student_id,)).fetchone()
    conn.close()
    return row is not None


# ─────────────────────────────────────────────────────
#  ATTENDANCE
# ─────────────────────────────────────────────────────

def is_marked_today(student_id):
    """Return True if this student already has an attendance record for today."""
    today = date.today().isoformat()
    conn  = get_conn()
    row   = conn.execute(
        "SELECT 1 FROM attendance WHERE student_id = ? AND date = ?",
        (student_id, today)
    ).fetchone()
    conn.close()
    return row is not None


def mark_attendance(student_id, confidence):
    """
    Write an attendance record for today.
    Status = 'present' if before 09:00, else 'late'.
    Returns (success, status_string, time_string).
    """
    if is_marked_today(student_id):
        return False, "already_marked", None

    now    = datetime.now()
    today  = now.date().isoformat()
    t_str  = now.strftime("%I:%M %p")
    status = "present" if now.hour < 9 else "late"

    conn = get_conn()
    conn.execute("""
        INSERT INTO attendance (student_id, date, time, confidence, status)
        VALUES (?, ?, ?, ?, ?)
    """, (student_id, today, t_str, confidence, status))
    conn.commit()
    conn.close()
    return True, status, t_str


def get_today_attendance():
    """Return today's attendance records joined with student data."""
    today = date.today().isoformat()
    conn  = get_conn()
    rows  = conn.execute("""
        SELECT
            a.id, a.student_id, a.date, a.time, a.confidence, a.status, a.marked_at,
            s.name, s.dept, s.year, s.face_thumb
        FROM attendance a
        JOIN students s ON s.id = a.student_id
        WHERE a.date = ?
        ORDER BY a.marked_at DESC
    """, (today,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_today_summary():
    """Return dict: total, present, late, absent counts + accuracy."""
    today    = date.today().isoformat()
    conn     = get_conn()
    total    = conn.execute("SELECT COUNT(*) FROM students").fetchone()[0]
    present  = conn.execute(
        "SELECT COUNT(*) FROM attendance WHERE date=? AND status='present'", (today,)
    ).fetchone()[0]
    late     = conn.execute(
        "SELECT COUNT(*) FROM attendance WHERE date=? AND status='late'", (today,)
    ).fetchone()[0]
    conn.close()

    marked = present + late
    absent = total - marked
    pct    = round((marked / total * 100) if total else 0, 1)
    return dict(total=total, present=present, late=late, absent=absent, pct=pct)
