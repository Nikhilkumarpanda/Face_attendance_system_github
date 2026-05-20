/* ================================================
   register.js — Student Registration
   ================================================ */

let cameraStream   = null;
let cameraActive   = false;
let capturedImages = [];
const CAPTURES_NEEDED = 3;

/* ── Camera control ── */
async function toggleCamera() {
  if (cameraActive) stopCamera();
  else              await startCamera();
}

async function startCamera() {
  const btn = document.getElementById('btnCamera');
  btn.textContent = 'Starting…';
  btn.disabled    = true;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast('Camera not supported. Open via localhost or HTTPS.', 'error');
    btn.textContent = 'Open Camera';
    btn.disabled    = false;
    return;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false,
    });
  } catch (err) {
    let msg = 'Camera error: ' + err.message;
    if (err.name === 'NotAllowedError')  msg = 'Camera permission denied. Please allow access.';
    if (err.name === 'NotFoundError')    msg = 'No camera found on this device.';
    if (err.name === 'NotReadableError') msg = 'Camera is in use by another app.';
    showToast(msg, 'error');
    btn.textContent = 'Open Camera';
    btn.disabled    = false;
    return;
  }

  const video = document.getElementById('regVideo');
  video.srcObject = cameraStream;

  /*
   * FIX: Do NOT use the oncanplay/onerror Promise pattern.
   *
   * Problems with that approach:
   *  - video.onerror fires for harmless warnings, rejecting the Promise
   *    and making startCamera() silently abort (button stays "Starting…")
   *  - canplay can fire before the first real frame is decoded
   *  - on some browsers video.play() returns a pending promise that
   *    never settles if the page is hidden/backgrounded
   *
   * Solution: call play() and just wait a fixed tick for the video
   * pipeline to warm up. The readyState + videoWidth guard inside
   * capturePhoto() is the actual safety net.
   */
  video.play().catch(() => {}); // ignore benign AbortError on fast stop
  video.style.display = 'block';

  document.getElementById('camIdle').style.display         = 'none';
  document.getElementById('camOverlay').style.display      = 'block';
  document.getElementById('captureProgress').style.display = 'flex';
  document.getElementById('capHint').style.display         = 'block';
  document.getElementById('camBox').classList.add('active');

  cameraActive   = true;
  capturedImages = [];
  updateDots();
  updateThumbnails();

  btn.textContent = 'Stop Camera';
  btn.disabled    = false;
  document.getElementById('btnCapture').disabled = false;
  document.getElementById('camTip').textContent  = 'ALIGN FACE IN FRAME';
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
  }
  const video = document.getElementById('regVideo');
  video.srcObject     = null;
  video.style.display = 'none';

  document.getElementById('camIdle').style.display         = 'flex';
  document.getElementById('camOverlay').style.display      = 'none';
  document.getElementById('captureProgress').style.display = 'none';
  document.getElementById('capHint').style.display         = 'none';
  document.getElementById('camBox').classList.remove('active');
  document.getElementById('btnCamera').textContent  = 'Open Camera';
  document.getElementById('btnCapture').disabled    = true;
  cameraActive = false;
}

/* ── Capture photo ── */
function capturePhoto() {
  if (!cameraActive || capturedImages.length >= CAPTURES_NEEDED) return;

  const video = document.getElementById('regVideo');

  /*
   * FIX: readyState 2 (HAVE_CURRENT_DATA) means at least one frame exists.
   * Also check videoWidth > 0 — on some browsers readyState is 2 but the
   * frame is still blank if the decoder hasn't produced output yet.
   * If not ready, wait 200 ms and retry automatically instead of failing.
   */
  if (video.readyState < 2 || video.videoWidth === 0) {
    showToast('Camera warming up — try again in a moment.', 'error');
    // Auto-retry once after 300ms
    setTimeout(() => {
      if (video.readyState >= 2 && video.videoWidth > 0) capturePhoto();
    }, 300);
    return;
  }

  /* Draw the frame to an offscreen canvas and get a JPEG data URL */
  const canvas = document.createElement('canvas');
  canvas.width  = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');

  /*
   * FIX: drawImage must happen synchronously right here — don't pass
   * the video element to a helper that creates its own canvas, because
   * by the time that runs the video frame may have advanced/changed.
   * We draw directly and then call toDataURL immediately.
   */
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const b64 = canvas.toDataURL('image/jpeg', 0.92);

  /* Basic sanity check: a blank/black JPEG is ~900 bytes. If we get
     something that small the frame was empty — warn and bail. */
  if (b64.length < 5000) {
    showToast('Frame was empty. Make sure the camera is unobstructed.', 'error');
    return;
  }

  capturedImages.push(b64);

  /* Flash overlay */
  const flash = document.getElementById('capturedFlash');
  flash.style.display = 'flex';
  setTimeout(() => (flash.style.display = 'none'), 500);

  updateDots();
  updateThumbnails();

  const tips = ['TURN SLIGHTLY LEFT', 'TURN SLIGHTLY RIGHT', 'ALL 3 CAPTURED ✓'];
  document.getElementById('camTip').textContent = tips[capturedImages.length - 1] || '';

  if (capturedImages.length >= CAPTURES_NEEDED) {
    document.getElementById('btnCapture').disabled = true;
    setBadge('captureBadge', '3 Photos Captured', 'present');
    setTimeout(stopCamera, 900);
  }
}

/* ── Thumbnail strip ── */
function updateThumbnails() {
  const strip = document.getElementById('thumbStrip');
  if (!strip) return;
  strip.innerHTML = '';
  capturedImages.forEach((b64, i) => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:relative;flex-shrink:0;';

    const img  = document.createElement('img');
    img.src    = b64;
    img.title  = `Photo ${i + 1}`;
    img.style.cssText =
      'width:56px;height:56px;object-fit:cover;border-radius:6px;' +
      'border:1.5px solid rgba(34,197,94,.45);display:block;';

    const lbl = document.createElement('div');
    lbl.textContent = i + 1;
    lbl.style.cssText =
      'position:absolute;bottom:3px;right:4px;font-size:9px;font-weight:700;' +
      'color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.8);';

    wrap.appendChild(img);
    wrap.appendChild(lbl);
    strip.appendChild(wrap);
  });
}

function updateDots() {
  document.querySelectorAll('.cap-dot').forEach((d, i) => {
    d.style.background  = i < capturedImages.length ? 'var(--green)'       : 'var(--surface-3)';
    d.style.borderColor = i < capturedImages.length ? 'rgba(34,197,94,.4)' : 'var(--border-2)';
  });
  /* Update live counter badge */
  const badge = document.getElementById('capCount');
  if (badge) {
    badge.textContent   = `${capturedImages.length} / ${CAPTURES_NEEDED}`;
    badge.style.display = cameraActive ? 'block' : 'none';
  }
  /* Step indicator */
  const s2 = document.getElementById('step2dot');
  const s3 = document.getElementById('step3dot');
  if (s2 && s3) {
    if (capturedImages.length >= CAPTURES_NEEDED) {
      s2.className = 'step-dot done'; s2.innerHTML = '✓';
      s3.className = 'step-dot active';
    } else if (cameraActive || capturedImages.length > 0) {
      s2.className = 'step-dot active'; s2.innerHTML = '2';
    }
  }
}

function setBadge(id, text, type) {
  const b = document.getElementById(id);
  if (!b) return;
  b.textContent = text;
  const styles = {
    present: 'background:var(--green-bg);color:var(--green);border:1px solid rgba(34,197,94,.2);',
    absent:  'background:var(--surface-3);color:var(--text-3);border:1px solid var(--border-1);',
    error:   'background:var(--red-bg);color:var(--red);border:1px solid rgba(239,68,68,.2);',
  };
  b.style.cssText =
    (styles[type] || styles.absent) +
    'font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px;';
}

/* ── Registration submit ── */
async function registerStudent() {
  const name  = document.getElementById('fName').value.trim();
  const id    = document.getElementById('fId').value.trim().toUpperCase();
  const dept  = document.getElementById('fDept').value;
  const year  = document.getElementById('fYear').value;
  const email = document.getElementById('fEmail').value.trim();
  const phone = document.getElementById('fPhone').value.trim();

  if (!name)                        { showToast('Please enter the student name.',   'error'); return; }
  if (!id)                          { showToast('Please enter a student ID.',        'error'); return; }
  if (capturedImages.length === 0)  { showToast('Capture at least 1 face photo.',   'error'); return; }

  const btn      = document.getElementById('btnRegisterStudent');
  const origHTML = btn ? btn.innerHTML : '';
  if (btn) { btn.innerHTML = 'Registering…'; btn.disabled = true; }

  try {
    const result = await API.post('/api/students', {
      id, name, dept, year, email, phone,
      images: capturedImages,
    });

    if (result.error) { showToast(result.error, 'error'); return; }

    showToast(result.message || `${name} registered successfully!`);
    resetForm();
    const students = await loadStudentList();
    updateStats(students);
  } catch (e) {
    showToast('Server error: ' + e.message, 'error');
  } finally {
    if (btn) { btn.innerHTML = origHTML; btn.disabled = false; }
  }
}

function resetForm() {
  ['fName', 'fId', 'fEmail', 'fPhone'].forEach(fid => {
    const el = document.getElementById(fid);
    if (el) el.value = '';
  });
  capturedImages = [];
  updateDots();
  updateThumbnails();
  setBadge('captureBadge', 'Not Captured', 'absent');
  /* Reset step indicators */
  const s1 = document.getElementById('step1dot');
  const s2 = document.getElementById('step2dot');
  const s3 = document.getElementById('step3dot');
  if (s1) { s1.className = 'step-dot active'; s1.innerHTML = '1'; }
  if (s2) { s2.className = 'step-dot';        s2.innerHTML = '2'; }
  if (s3) { s3.className = 'step-dot';        s3.innerHTML = '3'; }
}

/* ── Student list ── */
async function loadStudentList() {
  try {
    const students = await API.get('/api/students');
    renderStudentTable(students);
    return students;
  } catch (e) {
    console.warn('Load students error:', e);
    return [];
  }
}

function renderStudentTable(students) {
  const q        = (document.getElementById('regSearch')?.value || '').toLowerCase();
  const filtered = students.filter(s =>
    s.name.toLowerCase().includes(q) ||
    s.id.toLowerCase().includes(q)   ||
    s.dept.toLowerCase().includes(q)
  );

  const body = document.getElementById('regBody');
  if (!body) return;

  if (!filtered.length) {
    body.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-3);padding:24px;">No students registered yet</td></tr>`;
    document.getElementById('regCount').textContent = '0 students';
    return;
  }

  body.innerHTML = filtered.map(s => `
    <tr>
      <td>
        <div class="cell-user">
          ${s.face_thumb
            ? `<img src="${s.face_thumb}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1px solid var(--border-2);flex-shrink:0;">`
            : `<div class="av av-sm">${initials(s.name)}</div>`}
          <div>
            <div class="cell-user-name">${s.name}</div>
            <div class="cell-user-sub">${s.dept}</div>
          </div>
        </div>
      </td>
      <td class="mono" style="font-size:11.5px;color:var(--text-3);">${s.id}</td>
      <td style="font-size:12.5px;color:var(--text-2);">${s.dept}</td>
      <td style="font-size:12.5px;color:var(--text-3);">${s.year}</td>
      <td><span class="badge present"><span class="badge-dot"></span>Enrolled</span></td>
      <td>
        <button class="btn btn-ghost btn-sm"
          onclick="removeStudent('${s.id}','${s.name}')"
          style="font-size:11px;color:var(--red);border-color:var(--red-bg);">
          Remove
        </button>
      </td>
    </tr>
  `).join('');

  document.getElementById('regCount').textContent =
    `${filtered.length} student${filtered.length !== 1 ? 's' : ''}`;
}

async function removeStudent(id, name) {
  if (!confirm(`Remove ${name}? This will also delete their attendance records.`)) return;
  await API.del(`/api/students/${id}`);
  showToast(`${name} removed.`);
  const students = await loadStudentList();
  updateStats(students);
}

async function updateStats(students) {
  if (!students) students = await loadStudentList();
  const total    = students.length;
  const enrolled = students.filter(s => s.face_thumb).length;
  document.getElementById('totalReg').textContent    = total;
  document.getElementById('enrolledReg').textContent = enrolled;
  document.getElementById('pendingReg').textContent  = total - enrolled;
}

/* ── Toast ── */
function showToast(msg, type) {
  const t = document.getElementById('toast');
  const m = document.getElementById('toastMsg');
  if (!t || !m) return;
  m.textContent       = msg;
  t.style.display     = 'flex';
  t.style.borderColor = type === 'error' ? 'rgba(239,68,68,.3)' : 'rgba(34,197,94,.3)';
  const icon = t.querySelector('svg');
  if (icon) icon.setAttribute('stroke', type === 'error' ? 'var(--red)' : 'var(--green)');
  clearTimeout(t._hideTimer);
  t._hideTimer = setTimeout(() => (t.style.display = 'none'), 3500);
}

/* ── Step indicator (called from HTML oninput) ── */
function updateStepIndicator() {
  const nameOk = document.getElementById('fName').value.trim().length > 0;
  const idOk   = document.getElementById('fId').value.trim().length > 0;
  const s1 = document.getElementById('step1dot');
  const s2 = document.getElementById('step2dot');
  if (!s1 || !s2) return;
  if (nameOk && idOk) {
    s1.className = 'step-dot done'; s1.innerHTML = '✓';
    if (capturedImages.length === 0) { s2.className = 'step-dot active'; s2.innerHTML = '2'; }
  } else {
    s1.className = 'step-dot active'; s1.innerHTML = '1';
  }
}

/* ── Init ── */
window.addEventListener('DOMContentLoaded', async () => {
  const students = await loadStudentList();
  updateStats(students);
  document.getElementById('regSearch')?.addEventListener('input', async () => {
    const s = await API.get('/api/students');
    renderStudentTable(s);
  });
});