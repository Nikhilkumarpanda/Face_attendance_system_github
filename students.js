/* ===========================
   students.js — Students Grid
   =========================== */

const colors = ['#00e5ff','#a855f7','#00ff88','#ffd600','#ff3d6b','#f97316'];

let students = [
  { name:'Arjun Sharma',  id:'CS2301', dept:'Computer Science', year:'2nd Year', att:92, color:'#00e5ff' },
  { name:'Priya Verma',   id:'CS2302', dept:'Computer Science', year:'2nd Year', att:88, color:'#a855f7' },
  { name:'Rahul Singh',   id:'CS2303', dept:'AI & ML',          year:'3rd Year', att:76, color:'#00ff88' },
  { name:'Sneha Patel',   id:'CS2304', dept:'Data Science',     year:'2nd Year', att:65, color:'#ffd600' },
  { name:'Amit Kumar',    id:'CS2305', dept:'Computer Science', year:'1st Year', att:95, color:'#ff3d6b' },
  { name:'Divya Gupta',   id:'CS2306', dept:'AI & ML',          year:'3rd Year', att:71, color:'#00e5ff' },
  { name:'Karan Mehta',   id:'CS2307', dept:'Data Science',     year:'2nd Year', att:83, color:'#f97316' },
  { name:'Neha Joshi',    id:'CS2308', dept:'Computer Science', year:'3rd Year', att:79, color:'#a855f7' },
  { name:'Vikas Yadav',   id:'CS2309', dept:'AI & ML',          year:'1st Year', att:91, color:'#00ff88' },
  { name:'Anjali Das',    id:'CS2310', dept:'Data Science',     year:'2nd Year', att:87, color:'#00e5ff' },
  { name:'Rohit Nair',    id:'CS2311', dept:'Computer Science', year:'4th Year', att:98, color:'#ffd600' },
  { name:'Meera Iyer',    id:'CS2312', dept:'AI & ML',          year:'3rd Year', att:60, color:'#ff3d6b' },
];

function filterStudents() {
  const q    = document.getElementById('studentSearch').value.toLowerCase();
  const dept = document.getElementById('deptFilter').value;
  const list = students.filter(s =>
    (!q    || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)) &&
    (!dept || s.dept === dept)
  );
  renderGrid(list);
}

function renderGrid(list) {
  const grid = document.getElementById('studentsGrid');
  grid.innerHTML = '';

  list.forEach((s, i) => {
    const initials = s.name.split(' ').map(n => n[0]).join('');
    const card = document.createElement('div');
    card.className = 'student-card';
    card.style.animationDelay = (i * 0.05) + 's';
    card.innerHTML = `
      <div class="student-avatar" style="background:linear-gradient(135deg,${s.color},#a855f7);">
        ${initials}
      </div>
      <div class="student-name">${s.name}</div>
      <div class="student-id">${s.id} · ${s.dept}</div>
      <div class="student-id" style="margin-bottom:0.8rem;">${s.year}</div>
      <div class="student-att">Attendance: <span style="color:${s.att>=80?'var(--green)':s.att>=60?'var(--amber)':'var(--red)'};">${s.att}%</span></div>
      <div style="margin-top:0.6rem;height:3px;background:rgba(255,255,255,0.07);border-radius:2px;">
        <div style="height:100%;width:${s.att}%;border-radius:2px;
          background:${s.att>=80?'var(--green)':s.att>=60?'var(--amber)':'var(--red)'};
          transition:width 1s ease;"></div>
      </div>
      <div style="display:flex;gap:0.5rem;margin-top:1rem;">
        <span style="font-family:'Syne';font-size:0.6rem;padding:2px 8px;border-radius:20px;
          background:rgba(0,229,255,0.1);color:var(--blue);border:1px solid rgba(0,229,255,0.2);">
          ✓ ENROLLED
        </span>
      </div>
    `;
    grid.appendChild(card);
  });

  // Add Student button card
  const addCard = document.createElement('div');
  addCard.className = 'student-card add-student-card';
  addCard.onclick = openModal;
  addCard.innerHTML = `
    <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5">
      <circle cx="12" cy="12" r="10"/>
      <line x1="12" y1="8" x2="12" y2="16"/>
      <line x1="8" y1="12" x2="16" y2="12"/>
    </svg>
    <span>REGISTER STUDENT</span>
  `;
  grid.appendChild(addCard);
}

// Modal
function openModal()  { document.getElementById('modal').style.display = 'flex'; }
function closeModal() { document.getElementById('modal').style.display = 'none'; resetModal(); }

let faceCaptured = false;

function simulateCapture() {
  const area  = document.getElementById('faceCapture');
  const label = document.getElementById('captureLabel');
  label.textContent = '⏳ CAPTURING...';
  area.style.borderColor = 'var(--amber)';

  setTimeout(() => {
    label.textContent = '✓ FACE CAPTURED';
    area.style.borderColor = 'var(--green)';
    area.style.background  = 'rgba(0,255,136,0.05)';
    faceCaptured = true;
  }, 1500);
}

function resetModal() {
  document.getElementById('regName').value = '';
  document.getElementById('regId').value   = '';
  faceCaptured = false;
  const area  = document.getElementById('faceCapture');
  const label = document.getElementById('captureLabel');
  area.style.borderColor = 'rgba(0,229,255,0.3)';
  area.style.background  = '';
  label.textContent = 'CLICK TO CAPTURE FACE';
}

function registerStudent() {
  const name = document.getElementById('regName').value.trim();
  const id   = document.getElementById('regId').value.trim();
  const dept = document.getElementById('regDept').value;
  const year = document.getElementById('regYear').value;

  if (!name || !id) { alert('Please fill in name and ID.'); return; }
  if (!faceCaptured) { alert('Please capture face data first.'); return; }

  students.unshift({
    name, id, dept, year,
    att: 100,
    color: colors[Math.floor(Math.random() * colors.length)]
  });

  closeModal();
  filterStudents();
}

// Init
filterStudents();
