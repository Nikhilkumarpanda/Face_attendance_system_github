/* ================================================
   attendance.js  —  Face Scanner / Mark Attendance
   ================================================ */

var scanning     = false;
var camStream    = null;
var scanTimer    = null;
var hudClock     = null;
var sessionLog   = [];
var SCAN_DELAY   = 2500;   // ms between recognition attempts

/* ─── Start / Stop ───────────────────────────────────────────────── */

function toggleScan() {
    if (scanning) stopScan();
    else          startScan();
}

function startScan() {
    var btn = document.getElementById("scanBtn");
    btn.textContent = "Starting…";
    btn.disabled    = true;

    navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } })
    .then(function(stream) {
        camStream = stream;
        var video = document.getElementById("camFeed");
        video.srcObject = stream;
        video.style.display = "block";
        document.getElementById("camInactive").style.display = "none";

        /* Wait for the video to actually have pixels before scanning */
        video.onloadeddata = function() {
            beginScanning();
        };
    })
    .catch(function(err) {
        showErr("Camera error: " + err.message);
        btn.textContent = "Start Scanner";
        btn.disabled    = false;
    });
}

function beginScanning() {
    scanning = true;

    document.getElementById("detOverlay").classList.add("on");
    document.getElementById("hudTL").classList.add("on");
    document.getElementById("hudTR").classList.add("on");

    var btn = document.getElementById("scanBtn");
    btn.innerHTML =
        '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" width="13" height="13">' +
        '<rect x="2" y="2" width="10" height="10" rx="1.5"/></svg> Stop Scanner';
    btn.className = "btn btn-danger";
    btn.disabled  = false;

    startHUD();
    /* First scan after a short delay so camera has time to warm up */
    scanTimer = setTimeout(runScanCycle, 1000);
}

function stopScan() {
    scanning = false;
    clearTimeout(scanTimer);
    clearInterval(hudClock);

    if (camStream) {
        camStream.getTracks().forEach(function(t) { t.stop(); });
        camStream = null;
    }

    document.getElementById("camFeed").style.display    = "none";
    document.getElementById("camInactive").style.display = "flex";
    document.getElementById("detOverlay").classList.remove("on");
    document.getElementById("hudTL").classList.remove("on");
    document.getElementById("hudTR").classList.remove("on");
    document.getElementById("detBox").classList.remove("on");
    document.getElementById("detSweep").classList.remove("on");

    var btn = document.getElementById("scanBtn");
    btn.innerHTML =
        '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" width="13" height="13">' +
        '<path d="M1 3V2h2M11 2h2v1M1 11v1h2M11 12h2v-1"/>' +
        '<rect x="4" y="4" width="6" height="6" rx=".8"/></svg> Start Scanner';
    btn.className = "btn btn-primary";
    setConf(0);
}

/* ─── One scan cycle ─────────────────────────────────────────────── */

function runScanCycle() {
    if (!scanning) return;

    var video = document.getElementById("camFeed");

    /* Safety: video must have real dimensions */
    if (!video.videoWidth || video.videoWidth === 0) {
        scanTimer = setTimeout(runScanCycle, 500);
        return;
    }

    /* Sweep animation */
    var sweep = document.getElementById("detSweep");
    sweep.classList.add("on");
    setTimeout(function() { sweep.classList.remove("on"); }, 1600);

    var b64 = window.captureFrame(video, 0.8);

    window.API.post("/api/recognize", { image: b64 })
    .then(function(result) {
        if (!scanning) return;

        if (!result.found) {
            document.getElementById("detBox").classList.remove("on");
            document.getElementById("hudFaces").textContent = "FACES\u00a00";
            setConf(0);
            resetResult();
        } else {
            document.getElementById("detBox").classList.add("on");
            document.getElementById("hudFaces").textContent = "FACES\u00a01";
            document.getElementById("detTag").textContent   =
                (result.name || "").split(" ")[0].toUpperCase();
            setConf(result.confidence || 0);

            /* Mark attendance if not already done today */
            if (!result.already_marked) {
                window.API.post("/api/attendance/mark", {
                    student_id: result.student_id,
                    confidence: result.confidence
                })
                .then(function(markRes) {
                    result.already_marked = !markRes.ok;
                    showResult(result);
                    addToLog(result);
                    document.getElementById("sessionCount").textContent = sessionLog.length;
                })
                .catch(function() {
                    showResult(result);
                });
            } else {
                showResult(result);
            }
        }
    })
    .catch(function(err) {
        console.warn("Recognize error:", err.message);
    })
    .finally(function() {
        /* Schedule next scan */
        if (scanning) {
            scanTimer = setTimeout(runScanCycle, SCAN_DELAY);
        }
    });
}

/* ─── HUD clock ──────────────────────────────────────────────────── */

function startHUD() {
    function tick() {
        if (!scanning) return;
        document.getElementById("hudTime").textContent =
            new Date().toLocaleTimeString("en-US", { hour12: false });
        var fps = 28 + Math.floor(Math.random() * 4);
        document.getElementById("hudFPS").textContent = "FPS\u00a0" + fps;
    }
    tick();
    hudClock = setInterval(tick, 1000);
}

/* ─── UI helpers ─────────────────────────────────────────────────── */

function setConf(val) {
    var fill = document.getElementById("confFill");
    var pct  = document.getElementById("confPct");
    if (fill) {
        fill.style.width      = val + "%";
        fill.style.background = val > 85 ? "var(--green)" : val > 60 ? "var(--amber)" : "var(--red)";
    }
    if (pct) pct.textContent = Math.round(val) + "%";
}

function showResult(r) {
    document.getElementById("resultEmpty").style.display = "none";
    document.getElementById("resultData").classList.add("on");

    /* Real photo or initials */
    var wrap = document.getElementById("resAvatarWrap");
    if (wrap) wrap.innerHTML = window.avatarHTML(r.face_thumb, r.name, "xl");

    document.getElementById("resName").textContent   = r.name   || "—";
    document.getElementById("resIdLine").textContent = "ID: " + (r.student_id || "—");
    document.getElementById("rDept").textContent     = r.dept   || "—";
    document.getElementById("rYear").textContent     = r.year   || "—";
    document.getElementById("rConf").textContent     = (r.confidence || 0).toFixed(1) + "%";

    var now = new Date();
    document.getElementById("rTime").textContent   =
        now.toLocaleTimeString("en-US", { hour:"2-digit", minute:"2-digit", hour12:true });
    document.getElementById("rStatus").textContent =
        r.already_marked ? "Already marked" : (now.getHours() < 9 ? "Present" : "Late");

    var badge = document.getElementById("resultBadge");
    badge.textContent = "Identified";
    badge.className   = "badge present";

    var bar = document.getElementById("confirmBar");
    var msg = document.getElementById("confirmMsg");
    if (r.already_marked) {
        bar.style.cssText = "display:flex;align-items:center;gap:8px;padding:9px 12px;border-radius:var(--r);background:var(--amber-bg);border:1px solid rgba(245,158,11,.2);color:var(--amber);font-size:12.5px;font-weight:600;";
        msg.textContent = "Already Marked Today";
    } else {
        bar.style.cssText = "display:flex;align-items:center;gap:8px;padding:9px 12px;border-radius:var(--r);background:var(--green-bg);border:1px solid rgba(34,197,94,.2);color:var(--green);font-size:12.5px;font-weight:600;";
        msg.textContent = "Attendance Marked Successfully";
    }
}

function resetResult() {
    document.getElementById("resultEmpty").style.display = "flex";
    document.getElementById("resultData").classList.remove("on");
    var badge = document.getElementById("resultBadge");
    badge.textContent = "Waiting";
    badge.className   = "";
    badge.style.cssText = "background:var(--surface-2);color:var(--text-3);border:1px solid var(--border-1);font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px;";
}

function addToLog(r) {
    /* Avoid duplicate entries for the same student in one session */
    for (var i = 0; i < sessionLog.length; i++) {
        if (sessionLog[i].id === r.student_id) return;
    }
    sessionLog.unshift({ id: r.student_id, name: r.name, conf: r.confidence });

    var log   = document.getElementById("scanLog");
    var empty = log.querySelector(".log-empty");
    if (empty) empty.remove();

    var now   = new Date();
    var tStr  = now.toLocaleTimeString("en-US", { hour:"2-digit", minute:"2-digit", hour12:true });

    var item  = document.createElement("div");
    item.className = "scan-log-item";
    item.innerHTML =
        window.avatarHTML(r.face_thumb, r.name, "sm") +
        '<div style="flex:1;"><div class="scan-log-name">' + r.name + '</div>' +
        '<div class="scan-log-time">' + r.student_id + '</div></div>' +
        '<div class="scan-log-time">' + tStr + '</div>' +
        '<div class="scan-log-conf">' + (r.confidence || 0).toFixed(0) + '%</div>';

    log.insertBefore(item, log.firstChild);
    while (log.children.length > 8) log.removeChild(log.lastChild);
}

function clearLog() {
    sessionLog = [];
    document.getElementById("scanLog").innerHTML =
        '<div class="log-empty" style="text-align:center;padding:20px 0;font-size:12px;color:var(--text-3);">No scans yet this session</div>';
    document.getElementById("sessionCount").textContent = "0";
}

function showErr(msg) { console.error(msg); }

/* ─── Manual lookup ──────────────────────────────────────────────── */

function manualLookup() {
    document.getElementById("manualModal").classList.add("open");
}

function doManual() {
    var id  = (document.getElementById("manualId").value || "").trim().toUpperCase();
    var res = document.getElementById("manualResult");
    if (!id) { res.innerHTML = '<span style="color:var(--red);">Please enter a student ID.</span>'; return; }

    window.API.post("/api/attendance/mark", { student_id: id, confidence: 100 })
    .then(function(r) {
        if (r.error) {
            res.innerHTML = '<span style="color:var(--red);">' + r.error + '</span>';
        } else if (!r.ok) {
            res.innerHTML = '<span style="color:var(--amber);">Already marked today.</span>';
        } else {
            res.innerHTML = '<span style="color:var(--green);">✓ Marked as <strong>' +
                            r.status + '</strong> at ' + r.time + '</span>';
        }
    })
    .catch(function(err) {
        res.innerHTML = '<span style="color:var(--red);">Error: ' + err.message + '</span>';
    });
}