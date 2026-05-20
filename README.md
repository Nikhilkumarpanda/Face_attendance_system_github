# FaceTrack — Face Attendance System
### Python + Flask + SQLite + face_recognition

---

## HOW DATA IS STORED

```
facetrack.db  (SQLite file — auto-created on first run)
├── students table
│   ├── id           TEXT  — e.g. "CS2301"
│   ├── name         TEXT  — "Arjun Sharma"
│   ├── dept         TEXT  — "Computer Science"
│   ├── year         TEXT  — "2nd Year"
│   ├── email        TEXT
│   ├── phone        TEXT
│   ├── face_thumb   TEXT  — JPEG as base64 string (for display)
│   ├── face_encoding TEXT — 128-D numpy array as JSON (for recognition)
│   └── created_at   TEXT
│
└── attendance table
    ├── id           INTEGER  — auto-increment PK
    ├── student_id   TEXT     — FK → students.id
    ├── date         TEXT     — "2025-05-16"
    ├── time         TEXT     — "09:02 AM"
    ├── confidence   REAL     — 0.0 – 100.0
    ├── status       TEXT     — "present" | "late"
    └── marked_at    TEXT
```

**Face images** are stored inside SQLite as base64-encoded JPEG strings.  
**Face encodings** are 128-dimensional vectors (FaceNet embeddings via dlib) stored as JSON arrays.  
No external image files are needed — everything lives in one `.db` file.

---

## SETUP

### 1. Prerequisites
- Python 3.9+
- A webcam

### 2. Install dependencies
```bash
pip install flask flask-cors face_recognition Pillow numpy
```

> `face_recognition` needs `dlib`. If it fails:
> ```bash
> pip install cmake
> pip install dlib
> pip install face_recognition
> ```
> On Windows you may need Visual Studio Build Tools.  
> On Ubuntu: `sudo apt install build-essential cmake libopenblas-dev liblapack-dev`

### 3. Run the server
```bash
python server.py
```

### 4. Open in browser
```
http://localhost:5000
```

---

## USAGE FLOW

1. **Register Student** (`/register.html`)  
   - Fill in name, ID, department, year  
   - Click "Open Camera" → take 3 photos from different angles  
   - System extracts 128-D face encoding from each photo and averages them  
   - Student + encoding saved to SQLite  

2. **Mark Attendance** (`/attendance.html`)  
   - Click "Start Scanner"  
   - Webcam frame is sent to `/api/recognize` every 2 seconds  
   - Server compares against all stored encodings using Euclidean distance  
   - Match threshold: distance < 0.5 (configurable in `face_engine.py`)  
   - Attendance record written to SQLite  

3. **Present List** (`/present.html`)  
   - Reads today's attendance from SQLite  
   - Shows present / absent / late breakdown  
   - Export to CSV  

---

## API ENDPOINTS

| Method | URL | Description |
|--------|-----|-------------|
| GET  | `/api/students` | List all registered students |
| POST | `/api/students` | Register new student + face |
| DELETE | `/api/students/<id>` | Remove student |
| POST | `/api/recognize` | Identify face from image |
| POST | `/api/attendance/mark` | Manually mark attendance |
| GET  | `/api/attendance/today` | Today's attendance records |
| GET  | `/api/attendance/summary` | Stats for dashboard |
