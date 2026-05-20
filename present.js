/* ================================================
   present.js  —  Present List (real data from API)
   ================================================ */

var PAGE_SIZE   = 10;
var currentPage = 1;
var allRecords  = [];    /* merged: every student with attendance status */

/* ─── Load from API ──────────────────────────────────────────────── */

function loadData() {
    Promise.all([
        window.API.get("/api/attendance/today"),
        window.API.get("/api/students")
    ])
    .then(function(results) {
        var today    = results[0];
        var students = results[1];

        /* Build one record per student */
        allRecords = students.map(function(s) {
            var att = today.find(function(a) { return a.student_id === s.id; });
            return {
                student_id: s.id,
                name:       s.name,
                dept:       s.dept || "—",
                year:       s.year || "—",
                face_thumb: s.face_thumb || "",
                time:       att ? att.time       : "—",
                confidence: att ? att.confidence : 0,
                status:     att ? att.status     : "absent"
            };
        });

        renderSummary();
        renderTable();
        renderDeptSummary();
        renderAbsentList();
        setTimeout(renderTimeline, 80);
    })
    .catch(function(err) {
        console.error("present.js loadData error:", err);
    });
}

/* ─── Summary strip ──────────────────────────────────────────────── */

function renderSummary() {
    var present = allRecords.filter(function(r) { return r.status === "present"; }).length;
    var late    = allRecords.filter(function(r) { return r.status === "late";    }).length;
    var absent  = allRecords.filter(function(r) { return r.status === "absent";  }).length;
    var total   = allRecords.length;
    var pct     = total ? Math.round(((present + late) / total) * 100) : 0;
    var col     = pct >= 80 ? "var(--green)" : pct >= 60 ? "var(--amber)" : "var(--red)";

    setText("sumTotal",   total);
    setText("sumPresent", present);
    setText("sumLate",    late);
    setText("sumAbsent",  absent);
    setText("sumPct",     pct + "%");

    var bar = document.getElementById("pctBar");
    if (bar) {
        bar.style.background = col;
        setTimeout(function() { bar.style.width = pct + "%"; }, 50);
    }
    var lbl = document.getElementById("pctLabel");
    if (lbl) lbl.textContent = (present + late) + " of " + total + " attended";
}

/* ─── Main table ─────────────────────────────────────────────────── */

function renderTable() {
    var q       = val("searchQ").toLowerCase();
    var statusF = val("statusF");
    var deptF   = val("deptF");

    var filtered = allRecords.filter(function(r) {
        return (!q       || r.name.toLowerCase().includes(q) || r.student_id.toLowerCase().includes(q)) &&
               (!statusF || r.status === statusF) &&
               (!deptF   || r.dept   === deptF);
    });

    var total = filtered.length;
    var start = (currentPage - 1) * PAGE_SIZE;
    var page  = filtered.slice(start, start + PAGE_SIZE);

    var body = document.getElementById("mainBody");
    if (!body) return;

    if (!page.length) {
        body.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-3);padding:24px;">No records found</td></tr>';
    } else {
        body.innerHTML = page.map(function(r, i) {
            var col = r.confidence > 90 ? "var(--green)" : r.confidence > 70 ? "var(--amber)" : "var(--text-3)";
            var confPct  = r.confidence ? r.confidence.toFixed(1) + "%" : "—";
            return [
                "<tr>",
                '<td class="mono" style="font-size:11px;color:var(--text-3);">' + (start+i+1) + "</td>",
                "<td><div class='cell-user'>",
                window.avatarHTML(r.face_thumb, r.name, "sm"),
                "<div><div class='cell-user-name'>" + r.name + "</div>",
                "<div class='cell-user-sub'>" + r.dept + "</div></div></div></td>",
                '<td class="mono" style="font-size:11.5px;color:var(--text-3);">' + r.student_id + "</td>",
                '<td style="font-size:12.5px;color:var(--text-2);">' + r.dept + "</td>",
                '<td style="font-size:12.5px;color:var(--text-3);">' + r.year + "</td>",
                '<td class="mono" style="font-size:12px;">' + r.time + "</td>",
                "<td><div style='display:flex;align-items:center;gap:7px;'>",
                "<div style='width:44px;height:3px;background:var(--surface-3);border-radius:2px;overflow:hidden;'>",
                "<div style='height:100%;width:" + r.confidence + "%;background:" + col + ";border-radius:2px;'></div></div>",
                '<span class="mono" style="font-size:11px;color:' + col + ';">' + confPct + "</span></div></td>",
                '<td><span class="badge ' + r.status + '"><span class="badge-dot"></span>' +
                    r.status.charAt(0).toUpperCase() + r.status.slice(1) + "</span></td>",
                "</tr>"
            ].join("");
        }).join("");
    }

    setText("tableInfo", total ? (start+1) + "–" + Math.min(start+PAGE_SIZE, total) + " of " + total + " students" : "0 students");
    renderPagination(total);
}

function renderPagination(total) {
    var pages = Math.ceil(total / PAGE_SIZE);
    var pg    = document.getElementById("pagination");
    if (!pg) return;
    pg.innerHTML = "";
    for (var i = 1; i <= pages; i++) {
        var b = document.createElement("button");
        b.textContent = i;
        b.className   = "pg-btn" + (i === currentPage ? " active" : "");
        b.onclick     = (function(p) { return function() { currentPage = p; renderTable(); }; })(i);
        pg.appendChild(b);
    }
}

/* ─── Dept summary sidebar ───────────────────────────────────────── */

function renderDeptSummary() {
    var el = document.getElementById("deptSummary");
    if (!el) return;

    var depts = {};
    allRecords.forEach(function(r) { depts[r.dept] = depts[r.dept] || []; depts[r.dept].push(r); });

    if (!Object.keys(depts).length) {
        el.innerHTML = '<p style="font-size:12px;color:var(--text-3);">No data yet.</p>';
        return;
    }

    el.innerHTML = Object.keys(depts).map(function(d) {
        var sub     = depts[d];
        var present = sub.filter(function(r) { return r.status !== "absent"; }).length;
        var total   = sub.length;
        var pct     = total ? Math.round((present/total)*100) : 0;
        var col     = pct >= 80 ? "var(--green)" : pct >= 60 ? "var(--amber)" : "var(--red)";
        return [
            '<div style="margin-bottom:14px;">',
            '<div style="display:flex;justify-content:space-between;margin-bottom:5px;font-size:12px;">',
            '<span style="color:var(--text-2);font-weight:500;">' + d + '</span>',
            '<span class="mono" style="color:' + col + ';font-size:11.5px;">' + present + "/" + total + '</span>',
            '</div><div class="prog"><div class="prog-fill" style="width:' + pct + '%;background:' + col + ';"></div></div>',
            '</div>'
        ].join("");
    }).join("");
}

/* ─── Absent quick list ──────────────────────────────────────────── */

function renderAbsentList() {
    var absent = allRecords.filter(function(r) { return r.status === "absent"; });
    var el     = document.getElementById("absentList");
    var badge  = document.getElementById("absentCount");
    if (badge) badge.textContent = absent.length;
    if (!el)   return;

    if (!absent.length) {
        el.innerHTML = '<p style="font-size:12px;color:var(--green);padding:8px 0;">All students present 🎉</p>';
        return;
    }
    el.innerHTML = absent.map(function(r) {
        return [
            '<div style="display:flex;align-items:center;gap:9px;padding:7px 0;border-bottom:1px solid var(--border-1);">',
            r.face_thumb
                ? '<img src="' + r.face_thumb + '" style="width:26px;height:26px;border-radius:50%;object-fit:cover;border:1px solid var(--border-2);flex-shrink:0;" />'
                : '<div class="av av-sm" style="background:var(--red-bg);color:var(--red);border-color:rgba(239,68,68,.2);">' + window.initials(r.name) + '</div>',
            '<div style="flex:1;">',
            '<div style="font-size:12.5px;font-weight:500;color:var(--text-1);">' + r.name + '</div>',
            '<div class="mono" style="font-size:11px;color:var(--text-3);">' + r.student_id + '</div>',
            '</div></div>'
        ].join("");
    }).join("");
}

/* ─── Timeline mini chart ────────────────────────────────────────── */

function renderTimeline() {
    var c = document.getElementById("timelineChart");
    if (!c) return;
    var ctx = c.getContext("2d");
    var W   = c.offsetWidth || 220;
    c.width = W; c.height = 130;

    /* Count arrivals per hour from real data */
    var buckets = {};
    allRecords.forEach(function(r) {
        if (r.time === "—") return;
        var parts = r.time.split(":");
        var hr    = parseInt(parts[0]);
        if (r.time.toLowerCase().includes("pm") && hr !== 12) hr += 12;
        if (r.time.toLowerCase().includes("am") && hr === 12) hr = 0;
        buckets[hr] = (buckets[hr] || 0) + 1;
    });

    var hours  = [7, 8, 9, 10, 11, 12];
    var counts = hours.map(function(h) { return buckets[h] || 0; });
    var maxC   = Math.max.apply(null, counts.concat([1]));

    var padL = 28, padR = 8, padT = 10, padB = 24;
    var cW   = W - padL - padR;
    var cH   = 130 - padT - padB;
    var barW = cW / hours.length;

    ctx.clearRect(0, 0, W, 130);
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth   = 1;

    for (var g = 0; g <= 3; g++) {
        var gy = padT + cH * (1 - g/3);
        ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(W - padR, gy); ctx.stroke();
        ctx.fillStyle = "rgba(74,85,104,.85)";
        ctx.font      = "9.5px DM Mono, monospace";
        ctx.textAlign = "right";
        ctx.fillText(Math.round(maxC * g / 3), padL - 4, gy + 3.5);
    }

    hours.forEach(function(h, i) {
        var bx = padL + i * barW + barW * 0.15;
        var bw = barW * 0.7;
        var bh = (counts[i] / maxC) * cH;
        if (bh > 0) {
            ctx.fillStyle = "rgba(59,130,246,0.75)";
            ctx.beginPath();
            ctx.roundRect(bx, padT + cH - bh, bw, bh, [2,2,0,0]);
            ctx.fill();
        }
        ctx.fillStyle = "rgba(74,85,104,.85)";
        ctx.font      = "9.5px DM Sans, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(h < 12 ? h + "am" : h + "pm", padL + i * barW + barW / 2, 123);
    });
}

/* ─── CSV export ─────────────────────────────────────────────────── */

function exportCSV() {
    var rows = [["Name","ID","Department","Year","Time","Confidence","Status"]];
    allRecords.forEach(function(r) {
        rows.push([
            r.name, r.student_id, r.dept, r.year, r.time,
            r.confidence ? r.confidence.toFixed(1) + "%" : "—",
            r.status
        ]);
    });
    var csv = rows.map(function(r) {
        return r.map(function(v) { return '"' + v + '"'; }).join(",");
    }).join("\n");
    var a = document.createElement("a");
    a.href     = URL.createObjectURL(new Blob([csv], { type:"text/csv" }));
    a.download = "attendance_" + new Date().toISOString().slice(0,10) + ".csv";
    a.click();
}

/* ─── Helpers ────────────────────────────────────────────────────── */

function val(id) {
    var el = document.getElementById(id);
    return el ? el.value : "";
}

function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
}

/* ─── Init ───────────────────────────────────────────────────────── */

document.addEventListener("DOMContentLoaded", function() {
    var label = document.getElementById("todayLabel");
    if (label) label.textContent = new Date().toLocaleDateString("en-US", {
        weekday:"long", year:"numeric", month:"long", day:"numeric"
    });

    loadData();
    window.addEventListener("resize", renderTimeline);

    /* Auto-refresh every 30 s so new scans appear without reloading */
    setInterval(loadData, 30000);
});