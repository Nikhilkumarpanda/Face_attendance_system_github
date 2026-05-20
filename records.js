/* ===========================
   records.js — Records Table
   =========================== */

const allRecords = [
  { name:'Arjun Sharma',  id:'CS2301', dept:'Computer Science', date:'2025-05-16', time:'08:52 AM', conf:96, status:'present' },
  { name:'Priya Verma',   id:'CS2302', dept:'Computer Science', date:'2025-05-16', time:'08:55 AM', conf:94, status:'present' },
  { name:'Rahul Singh',   id:'CS2303', dept:'AI & ML',          date:'2025-05-16', time:'09:01 AM', conf:91, status:'late'    },
  { name:'Sneha Patel',   id:'CS2304', dept:'Data Science',     date:'2025-05-16', time:'—',        conf:0,  status:'absent'  },
  { name:'Amit Kumar',    id:'CS2305', dept:'Computer Science', date:'2025-05-16', time:'08:59 AM', conf:97, status:'present' },
  { name:'Divya Gupta',   id:'CS2306', dept:'AI & ML',          date:'2025-05-16', time:'—',        conf:0,  status:'absent'  },
  { name:'Karan Mehta',   id:'CS2307', dept:'Data Science',     date:'2025-05-16', time:'08:50 AM', conf:99, status:'present' },
  { name:'Neha Joshi',    id:'CS2308', dept:'Computer Science', date:'2025-05-16', time:'09:10 AM', conf:88, status:'late'    },
  { name:'Vikas Yadav',   id:'CS2309', dept:'AI & ML',          date:'2025-05-16', time:'08:48 AM', conf:95, status:'present' },
  { name:'Anjali Das',    id:'CS2310', dept:'Data Science',     date:'2025-05-16', time:'08:53 AM', conf:93, status:'present' },
  { name:'Rohit Nair',    id:'CS2311', dept:'Computer Science', date:'2025-05-15', time:'09:00 AM', conf:96, status:'present' },
  { name:'Meera Iyer',    id:'CS2312', dept:'AI & ML',          date:'2025-05-15', time:'—',        conf:0,  status:'absent'  },
  { name:'Suresh Babu',   id:'CS2313', dept:'Data Science',     date:'2025-05-15', time:'08:47 AM', conf:98, status:'present' },
  { name:'Pooja Sharma',  id:'CS2314', dept:'Computer Science', date:'2025-05-15', time:'09:05 AM', conf:90, status:'late'    },
  { name:'Deepak Tiwari', id:'CS2315', dept:'AI & ML',          date:'2025-05-15', time:'08:55 AM', conf:92, status:'present' },
];

const PAGE_SIZE = 10;
let currentPage = 1;
let filtered = [...allRecords];

function filterRecords() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const status = document.getElementById('statusFilter').value;
  const date   = document.getElementById('dateFilter').value;
  const today  = '2025-05-16';

  filtered = allRecords.filter(r => {
    const matchSearch = r.name.toLowerCase().includes(search) || r.id.toLowerCase().includes(search);
    const matchStatus = !status || r.status === status;
    const matchDate   = !date || (date === 'today' ? r.date === today : true);
    return matchSearch && matchStatus && matchDate;
  });

  currentPage = 1;
  renderTable();
  renderPagination();
}

function renderTable() {
  const tbody = document.getElementById('recordsBody');
  const start = (currentPage - 1) * PAGE_SIZE;
  const page  = filtered.slice(start, start + PAGE_SIZE);

  tbody.innerHTML = page.map((r, i) => `
    <tr>
      <td style="color:var(--text-3);font-size:0.82rem;">${start + i + 1}</td>
      <td>
        <div style="display:flex;align-items:center;gap:0.7rem;">
          <div style="width:32px;height:32px;border-radius:50%;
            background:linear-gradient(135deg,var(--cyan),#a855f7);
            display:flex;align-items:center;justify-content:center;
            font-family:'Syne';font-size:0.6rem;font-weight:700;color:#050a12;flex-shrink:0;">
            ${r.name.split(' ').map(n=>n[0]).join('')}
          </div>
          <span style="font-weight:600;">${r.name}</span>
        </div>
      </td>
      <td style="color:var(--text-3);font-family:'Syne';font-size:0.78rem;">${r.id}</td>
      <td style="color:var(--text-3);">${r.dept}</td>
      <td style="font-family:'Syne';font-size:0.78rem;color:var(--text-3);">${r.date}</td>
      <td style="color:var(--text);">${r.time}</td>
      <td>
        <div style="display:flex;align-items:center;gap:6px;">
          <div style="flex:1;height:4px;background:rgba(255,255,255,0.07);border-radius:2px;min-width:50px;">
            <div style="height:100%;width:${r.conf}%;background:${r.conf>90?"var(--green)":r.conf>70?'var(--amber)':'transparent'};border-radius:2px;"></div>
          </div>
          <span style="font-family:'Syne';font-size:0.7rem;color:${r.conf>90?"var(--green)":'var(--text-3)'};">${r.conf||'—'}${r.conf?'%':''}</span>
        </div>
      </td>
      <td><span class="chip ${r.status}">${r.status.toUpperCase()}</span></td>
    </tr>
  `).join('');

  document.getElementById('pageInfo').textContent =
    `Showing ${start + 1}–${Math.min(start + PAGE_SIZE, filtered.length)} of ${filtered.length} records`;
}

function renderPagination() {
  const total = Math.ceil(filtered.length / PAGE_SIZE);
  const container = document.getElementById('pagination');
  container.innerHTML = '';

  for (let i = 1; i <= total; i++) {
    const btn = document.createElement('button');
    btn.textContent = i;
    btn.style.cssText = `
      padding:4px 12px;border-radius:6px;border:1px solid var(--border);
      background:${i===currentPage?'var(--cyan)':'var(--card-bg)'};
      color:${i===currentPage?'var(--bg)':'var(--text-3)'};
      font-family:'Syne';font-size:0.72rem;cursor:pointer;
      font-weight:700;transition:all 0.2s;
    `;
    btn.onclick = () => { currentPage = i; renderTable(); renderPagination(); };
    container.appendChild(btn);
  }
}

function exportCSV() {
  const headers = ['Name','ID','Department','Date','Time','Confidence','Status'];
  const rows = filtered.map(r =>
    [r.name, r.id, r.dept, r.date, r.time, r.conf+'%', r.status].join(',')
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type:'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'attendance_records.csv';
  a.click();
}

// Init
filterRecords();
