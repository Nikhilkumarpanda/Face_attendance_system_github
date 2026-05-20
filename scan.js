/* ===========================
   scan.js — Scanner Logic
   =========================== */

let scanning = false;
let scanInterval = null;
let faceDetectTimeout = null;
let stream = null;

// Sample student database
const students = [
  { name: 'Arjun Sharma',  id: 'CS2301', dept: 'Computer Science', year: '2nd Year', avatar: 'AS', color: '#00e5ff' },
  { name: 'Priya Verma',   id: 'CS2302', dept: 'Computer Science', year: '2nd Year', avatar: 'PV', color: '#a855f7' },
  { name: 'Rahul Singh',   id: 'CS2303', dept: 'AI & ML',          year: '3rd Year', avatar: 'RS', color: '#00ff88' },
  { name: 'Sneha Patel',   id: 'CS2304', dept: 'Data Science',     year: '2nd Year', avatar: 'SP', color: '#ffd600' },
  { name: 'Amit Kumar',    id: 'CS2305', dept: 'Computer Science', year: '1st Year', avatar: 'AK', color: '#ff3d6b' },
  { name: 'Divya Gupta',   id: 'CS2306', dept: 'AI & ML',          year: '3rd Year', avatar: 'DG', color: '#00e5ff' },
];

let lastScanned = null;

async function toggleScan() {
  if (!scanning) {
    await startScan();
  } else {
    stopScan();
  }
}

async function startScan() {
  const btn = document.getElementById('scanBtn');
  btn.textContent = '⏳ STARTING...';
  btn.disabled = true;

  try {
    // Try to get real camera
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    const video = document.getElementById('cameraFeed');
    video.srcObject = stream;
    video.style.display = 'block';
    document.getElementById('cameraOverlay').style.display = 'none';
  } catch (e) {
    // No camera — simulate
    document.getElementById('cameraOverlay').style.display = 'none';
    document.getElementById('cameraFeed').style.display = 'none';
    showSimulatedFeed();
  }

  scanning = true;
  document.getElementById('hudOverlay').style.display = 'block';
  document.getElementById('scanLine').classList.add('active');
  btn.textContent = '■ STOP SCAN';
  btn.classList.add('scanning');
  btn.disabled = false;

  startHUD();
  simulateDetection();
}

function stopScan() {
  scanning = false;
  clearInterval(scanInterval);
  clearTimeout(faceDetectTimeout);

  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }

  const video = document.getElementById('cameraFeed');
  video.style.display = 'none';
  document.getElementById('cameraOverlay').style.display = 'flex';

  const simFeed = document.getElementById('simFeed');
  if (simFeed) simFeed.remove();

  document.getElementById('hudOverlay').style.display = 'none';
  document.getElementById('scanLine').classList.remove('active');
  document.getElementById('faceBox').classList.remove('visible');

  const btn = document.getElementById('scanBtn');
  btn.textContent = '▶ START SCAN';
  btn.classList.remove('scanning');

  setConfidence(0);
  document.getElementById('faceCount').textContent = 'FACES: 0';
}

// Simulated camera background
function showSimulatedFeed() {
  const viewport = document.getElementById('viewport');
  const sim = document.createElement('canvas');
  sim.id = 'simFeed';
  sim.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
  sim.width = 640; sim.height = 480;
  viewport.insertBefore(sim, viewport.firstChild);

  const ctx = sim.getContext('2d');
  let frame = 0;

  function drawFrame() {
    if (!scanning) return;
    ctx.fillStyle = '#050a12';
    ctx.fillRect(0, 0, 640, 480);

    // Noise pattern
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = `rgba(0,229,255,${Math.random() * 0.03})`;
      ctx.fillRect(Math.random() * 640, Math.random() * 480, 2, 2);
    }

    // Horizontal scan lines
    for (let y = 0; y < 480; y += 4) {
      ctx.fillStyle = `rgba(0,229,255,0.015)`;
      ctx.fillRect(0, y, 640, 1);
    }

    // Simulated face silhouette
    const cx = 320 + Math.sin(frame * 0.02) * 10;
    const cy = 200 + Math.cos(frame * 0.015) * 5;

    ctx.strokeStyle = 'rgba(0,229,255,0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 90, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Eyes
    ctx.fillStyle = 'rgba(0,229,255,0.3)';
    ctx.beginPath(); ctx.arc(cx - 25, cy - 15, 8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 25, cy - 15, 8, 0, Math.PI * 2); ctx.fill();

    // Mouth
    ctx.strokeStyle = 'rgba(0,229,255,0.25)';
    ctx.beginPath(); ctx.arc(cx, cy + 20, 18, 0, Math.PI); ctx.stroke();

    frame++;
    requestAnimationFrame(drawFrame);
  }
  drawFrame();
}

// HUD clock + fps
function startHUD() {
  setInterval(() => {
    if (!scanning) return;
    const now = new Date();
    document.getElementById('hudTime').textContent =
      now.toLocaleTimeString('en-US', { hour12: false });
    const fps = (28 + Math.floor(Math.random() * 5));
    document.getElementById('fpsCounter').textContent = `FPS: ${fps}`;
  }, 1000);
}

// Simulate face detection + recognition
function simulateDetection() {
  // Show face box after 1.5s
  setTimeout(() => {
    if (!scanning) return;
    document.getElementById('faceBox').classList.add('visible');
    document.getElementById('faceCount').textContent = 'FACES: 1';

    // Animate confidence
    let conf = 0;
    const confInterval = setInterval(() => {
      if (!scanning) { clearInterval(confInterval); return; }
      conf = Math.min(conf + 2, 94 + Math.floor(Math.random() * 5));
      setConfidence(conf);
      if (conf >= 94) {
        clearInterval(confInterval);
        recognizeFace();
      }
    }, 40);

  }, 1500);

  // Re-scan every 8 seconds
  scanInterval = setInterval(() => {
    if (!scanning) return;
    document.getElementById('faceBox').classList.remove('visible');
    document.getElementById('faceCount').textContent = 'FACES: 0';
    setConfidence(0);
    resetResult();

    setTimeout(() => {
      if (!scanning) return;
      document.getElementById('faceBox').classList.add('visible');
      document.getElementById('faceCount').textContent = 'FACES: 1';

      let conf = 0;
      const ci = setInterval(() => {
        if (!scanning) { clearInterval(ci); return; }
        conf = Math.min(conf + 3, 91 + Math.floor(Math.random() * 8));
        setConfidence(conf);
        if (conf >= 91) { clearInterval(ci); recognizeFace(); }
      }, 35);
    }, 1200);
  }, 8000);
}

function setConfidence(val) {
  document.getElementById('confFill').style.width = val + '%';
  document.getElementById('confVal').textContent = val + '%';
  const fill = document.getElementById('confFill');
  fill.style.background = val > 80 ? 'var(--green)' : val > 50 ? 'var(--amber)' : 'var(--red)';
}

function recognizeFace() {
  // Pick a random student (skip last one for variety)
  let student;
  do { student = students[Math.floor(Math.random() * students.length)]; }
  while (student === lastScanned);
  lastScanned = student;

  const conf = 91 + Math.floor(Math.random() * 8);
  const now = new Date();
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  // Update badge
  const badge = document.getElementById('resultBadge');
  badge.textContent = 'RECOGNIZED';
  badge.style.color = 'var(--green)';
  badge.style.borderColor = 'var(--green)';

  // Show result
  document.getElementById('resultPlaceholder').style.display = 'none';
  const success = document.getElementById('resultSuccess');
  success.classList.add('visible');

  document.getElementById('resultAvatar').textContent = student.avatar;
  document.getElementById('resultAvatar').style.background =
    `linear-gradient(135deg, ${student.color}, #a855f7)`;
  document.getElementById('resultName').textContent = student.name;
  document.getElementById('resultIdText').textContent = `ID: ${student.id}`;
  document.getElementById('resDept').textContent = student.dept;
  document.getElementById('resYear').textContent = student.year;
  document.getElementById('resTime').textContent = timeStr;
  document.getElementById('resConf').textContent = conf + '%';
  document.getElementById('resStatus').textContent = 'Present ✓';

  // Add to recent scans
  addRecentScan(student, timeStr, conf);
}

function resetResult() {
  document.getElementById('resultPlaceholder').style.display = 'flex';
  document.getElementById('resultSuccess').classList.remove('visible');
  const badge = document.getElementById('resultBadge');
  badge.textContent = 'WAITING';
  badge.style.color = '';
  badge.style.borderColor = '';
}

function addRecentScan(student, time, conf) {
  const list = document.getElementById('recentScans');
  const item = document.createElement('div');
  item.style.cssText = `
    display:flex;align-items:center;gap:0.7rem;
    padding:0.5rem 0.7rem;border-radius:6px;
    background:rgba(0,229,255,0.04);border:1px solid rgba(0,229,255,0.1);
    animation:slideIn 0.3s ease;font-size:0.82rem;
  `;
  item.innerHTML = `
    <div style="width:28px;height:28px;border-radius:50%;
      background:linear-gradient(135deg,${student.color},#a855f7);
      display:flex;align-items:center;justify-content:center;
      font-family:'Syne';font-size:0.55rem;font-weight:700;color:#050a12;flex-shrink:0;">
      ${student.avatar}
    </div>
    <div style="flex:1;">
      <div style="font-weight:600;color:var(--text);">${student.name}</div>
      <div style="color:var(--muted);font-size:0.75rem;">${time}</div>
    </div>
    <span style="font-family:'JetBrains Mono',monospace;font-size:0.6rem;color:var(--green);">${conf}%</span>
  `;
  list.insertBefore(item, list.firstChild);
  // Keep only 5 items
  while (list.children.length > 5) list.removeChild(list.lastChild);
}
