/* ================================================
   app.js — Shared API helpers + Dashboard logic
   ================================================ */

window.API = {
  async get(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async post(url, body) {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.json();   // always return JSON even on error
  },
  async del(url) {
    await fetch(url, { method: "DELETE" });
  },
};
const API = window.API;

/* ── Initials helper ── */
window.initials = (name) =>
  (name || "?").split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

/* ── Capture a JPEG frame from a <video> element ── */
window.captureFrame = function (videoEl, quality = 0.85) {
  const c = document.createElement("canvas");
  c.width  = videoEl.videoWidth  || 640;
  c.height = videoEl.videoHeight || 480;
  c.getContext("2d").drawImage(videoEl, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", quality);
};

/* ── Weekly attendance bar chart ── */
window.drawWeekChart = function (canvasId, data) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const W   = (canvas.width = canvas.offsetWidth || 500);
  canvas.height = 160;
  const H = 160;

  const days    = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const present = data?.present || [0, 0, 0, 0, 0, 0, 0];
  const absent  = data?.absent  || [0, 0, 0, 0, 0, 0, 0];
  const maxVal  = Math.max(...present, ...absent, 10);

  const padL = 36, padR = 12, padT = 10, padB = 26;
  const cW   = W - padL - padR;
  const cH   = H - padT - padB;
  const barW = cW / days.length;
  const bw   = Math.floor(barW * 0.28);

  ctx.clearRect(0, 0, W, H);

  /* Gridlines + Y labels */
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth   = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padT + cH * (1 - i / 4);
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillStyle  = "rgba(74,85,104,0.9)";
    ctx.font       = "10px DM Mono, monospace";
    ctx.textAlign  = "right";
    ctx.fillText(Math.round((maxVal * i) / 4), padL - 5, y + 3.5);
  }

  days.forEach((day, i) => {
    const cx    = padL + i * barW + barW / 2;
    const baseY = padT + cH;

    const pH = (present[i] / maxVal) * cH;
    if (pH > 0) {
      ctx.fillStyle = "rgba(59,130,246,0.85)";
      ctx.beginPath();
      ctx.roundRect(cx - bw - 1.5, baseY - pH, bw, pH, [2, 2, 0, 0]);
      ctx.fill();
    }
    const aH = (absent[i] / maxVal) * cH;
    if (aH > 0) {
      ctx.fillStyle = "rgba(239,68,68,0.75)";
      ctx.beginPath();
      ctx.roundRect(cx + 1.5, baseY - aH, bw, aH, [2, 2, 0, 0]);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(74,85,104,0.85)";
    ctx.font      = "10.5px DM Sans, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(day, cx, H - 6);
  });
};

/* ── Counter animation ── */
window.animCount = function (el, target, suffix, dec) {
  dec = dec || 0;
  let start = null;
  const dur  = 1200;
  const step = (ts) => {
    if (!start) start = ts;
    const p = Math.min((ts - start) / dur, 1);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = (e * target).toFixed(dec) + (suffix || "");
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

/* ════════════════════════════════════════════════
   DASHBOARD  (runs only on index.html)
   ════════════════════════════════════════════════ */
async function initDashboard() {
  if (!document.getElementById("k1")) return;

  try {
    const summary = await API.get("/api/attendance/summary");
    animCount(document.getElementById("k1"), summary.total,   "");
    animCount(document.getElementById("k2"), summary.present, "");
    animCount(document.getElementById("k3"), summary.absent,  "");
    animCount(document.getElementById("k4"), summary.pct,     "%", 1);

    /* Dept bars */
    const students = await API.get("/api/students");
    renderDeptBars(students);

    /* Recent attendance table */
    const today = await API.get("/api/attendance/today");
    renderRecentTable(today.slice(0, 6));

    /* Chart — use real data if available, else zeros */
    setTimeout(() => drawWeekChart("weekChart", null), 80);
  } catch (e) {
    console.warn("Dashboard load error:", e);
  }
}

function renderDeptBars(students) {
  const el = document.getElementById("deptBars");
  if (!el) return;

  const depts = ["Computer Science", "AI & ML", "Data Science", "Electronics"];
  el.innerHTML = "";

  depts.forEach((d) => {
    const sub = students.filter((s) => s.dept === d);
    if (!sub.length) return;
    const pct = 100; // all registered; real % comes from today's attendance
    const col = "var(--accent)";
    el.insertAdjacentHTML("beforeend", `
      <div style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:5px;font-size:12px;">
          <span style="color:var(--text-2);font-weight:500;">${d}</span>
          <span class="mono" style="color:${col};font-size:11.5px;">${sub.length} students</span>
        </div>
        <div class="prog"><div class="prog-fill b" style="width:100%;"></div></div>
      </div>
    `);
  });
  if (!el.innerHTML) el.innerHTML = '<p style="font-size:12px;color:var(--text-3);">No students registered yet.</p>';
}

function renderRecentTable(records) {
  const tbody = document.getElementById("recentBody");
  if (!tbody) return;

  if (!records.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-3);padding:20px;">No attendance recorded yet today</td></tr>`;
    return;
  }

  tbody.innerHTML = records.map((r) => {
    const col = r.confidence > 90 ? "var(--green)" : "var(--amber)";
    return `
      <tr>
        <td>
          <div class="cell-user">
            ${r.face_thumb
              ? `<img src="${r.face_thumb}" style="width:26px;height:26px;border-radius:50%;object-fit:cover;border:1px solid var(--border-2);" />`
              : `<div class="av av-sm">${initials(r.name)}</div>`}
            <div>
              <div class="cell-user-name">${r.name}</div>
              <div class="cell-user-sub">${r.dept}</div>
            </div>
          </div>
        </td>
        <td class="mono" style="font-size:11.5px;color:var(--text-3);">${r.student_id}</td>
        <td class="mono" style="font-size:12px;">${r.time}</td>
        <td>
          <div style="display:flex;align-items:center;gap:7px;">
            <div style="width:44px;height:3px;background:var(--surface-3);border-radius:2px;overflow:hidden;">
              <div style="height:100%;width:${r.confidence}%;background:${col};border-radius:2px;"></div>
            </div>
            <span class="mono" style="font-size:11px;color:${col};">${r.confidence?.toFixed(1)}%</span>
          </div>
        </td>
        <td><span class="badge ${r.status}"><span class="badge-dot"></span>${r.status.charAt(0).toUpperCase() + r.status.slice(1)}</span></td>
      </tr>
    `;
  }).join("");
}

window.addEventListener("DOMContentLoaded", () => {
  const dateEl = document.getElementById("todayDate");
  if (dateEl) dateEl.textContent =
    new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  initDashboard();
});