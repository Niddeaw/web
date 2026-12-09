/**
 * mbti_teacher.js — Dashboard ครู/แอดมิน
 * สิทธิ์:
 *   - ครู: ดูเฉพาะห้องของตัวเอง
 *   - Admin/Director/Deputy/Super_Admin: ดูได้ทุกห้อง
 *   - Admin/Super_Admin: รีเซ็ตผลได้
 *   - Super_Admin: ตั้งค่าได้
 */
const MODULE_ID = 'mbti';

let currentUser = null, currentProfile = null, currentUserId = null;
let currentUserRole = null;
let canViewAll = false, canReset = false, canSettings = false;

let schoolInfo = null;
let mbtiTable = null;
let allResults = [];                // [{ enrollment, mbti }]
let allClassrooms = [];
let selectedClassroomIds = null;    // null = ทุกห้อง (admin) หรือห้องของครู

let mbtiBarChart = null;
let doughnutCharts = { EI: null, SN: null, TF: null, JP: null };

// ============================================================
// INIT
// ============================================================
window.addEventListener('load', async () => {
    let revealed = false;
    const reveal = () => {
        if (revealed) return;
        revealed = true;
        if (typeof restoreSidebarCollapse === 'function') restoreSidebarCollapse();
        document.getElementById('mainBody')?.classList.replace('opacity-0', 'opacity-100');
    };
    try {
        const allowedRoles = ['super_admin','admin','director','deputy','teacher'];
        const result = await checkSessionAndRole(MODULE_ID, allowedRoles);
        if (!result) return;

        currentUser     = result.user;
        currentProfile  = result.personnel;
        currentUserId   = currentUser.id;
        currentUserRole = result.role;

        window.currentUser = currentUser;
        window.currentProfile = currentProfile;
        window.currentUserRole = currentUserRole;

        canViewAll  = ['super_admin','admin','director','deputy'].includes(currentUserRole);
        canReset    = ['super_admin','admin'].includes(currentUserRole);
        canSettings = currentUserRole === 'super_admin';

        if (typeof setUserDisplayName === 'function') setUserDisplayName(currentProfile);
        if (typeof updateUserRoleLabel === 'function') updateUserRoleLabel(currentUserRole);
        if (typeof renderUserAvatar === 'function') renderUserAvatar(currentProfile);

        // Toggle settings button
        const btnSettings = document.getElementById('btn-settings');
        if (btnSettings) {
            btnSettings.classList.toggle('hidden', !canSettings);
            btnSettings.classList.toggle('flex', canSettings);
        }

        // แสดงหน้าเพจทันที (โครงหน้า + skeleton) ไม่รอข้อมูลทั้งหมด
        showSkeleton();
        reveal();

        const { data: si, error: siErr } = await db.from('core_school_info').select('*').single();
        if (siErr) throw siErr;
        schoolInfo = si;

        // โหลดค่าตั้งค่า (ไม่บล็อกหน้า) ขนานกับรายการห้องเรียน
        const settingsP = loadSettingsIntoModal();
        await Promise.all([loadClassrooms(), settingsP]);
        await loadData();

        // บันทึก log แบบไม่รอผล
        Promise.resolve(logUserAction('เข้าสู่ระบบบริหาร MBTI', MODULE_ID)).catch(() => {});
    } catch (err) {
        console.error(err);
        Swal.fire('เกิดข้อผิดพลาด', err.message, 'error');
    } finally {
        reveal();
    }
});

async function loadSettingsIntoModal() {
    try {
        if (!schoolInfo) return;
        const { data: s } = await db.from('mbti_settings')
            .select('delay_seconds, is_active')
            .eq('academic_year', Number(schoolInfo.current_academic_year))
            .maybeSingle();
        if (s) {
            const dEl = document.getElementById('set-delay');
            const aEl = document.getElementById('set-active');
            if (dEl) dEl.value = s.delay_seconds || 8;
            if (aEl) aEl.checked = s.is_active !== false;
        }
    } catch (e) { console.warn('โหลด mbti_settings ไม่สำเร็จ', e); }
}

function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}

function showSkeleton() {
    const c = document.getElementById('stat-cards');
    if (!c) return;
    c.innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-3 gap-4">${
        [1,2,3].map(() => `<div class="glass rounded-2xl p-6 shadow-sm animate-pulse">
            <div class="h-3 w-28 bg-slate-200 rounded mb-4"></div>
            <div class="h-9 w-16 bg-slate-200 rounded"></div></div>`).join('')
    }</div>`;
}

// ============================================================
// CLASSROOMS
// ============================================================
let roomSelect = null;        // อินสแตนซ์ Tom Select
let classroomMap = {};         // id -> classroom
let masterResults = [];        // ข้อมูลทั้งหมดที่โหลดมา (ก่อนกรองห้อง)

async function loadClassrooms() {
    const ay = String(schoolInfo?.current_academic_year);

    let q = db.from('core_classrooms')
        .select('id, grade_level, room_number, adviser_id_1, adviser_id_2, core_personnel_1:core_personnel!adviser_id_1(prefix, first_name, last_name), core_personnel_2:core_personnel!adviser_id_2(prefix, first_name, last_name)')
        .eq('academic_year', ay)
        .order('grade_level').order('room_number');

    if (!canViewAll) {
        q = q.or(`adviser_id_1.eq.${currentUserId},adviser_id_2.eq.${currentUserId}`);
    }

    const { data, error } = await q;
    if (error) throw error;
    allClassrooms = data || [];
    classroomMap = Object.fromEntries(allClassrooms.map(c => [c.id, c]));

    if (!canViewAll) {
        // teacher mode
        document.getElementById('adminFilterSection').classList.add('hidden');
        document.getElementById('teacherActionBar').classList.remove('hidden');
        selectedClassroomIds = allClassrooms.map(c => c.id);
        return;
    }

    // admin mode
    document.getElementById('adminFilterSection').classList.remove('hidden');
    document.getElementById('teacherActionBar').classList.add('hidden');

    // Group classrooms by grade/room (รวมซ้ำ)
    const grouped = new Map();
    for (const c of allClassrooms) {
        const key = `${c.grade_level}/${c.room_number}`;
        if (!grouped.has(key)) {
            grouped.set(key, { key, label: `ม.${c.grade_level}/${c.room_number}`, ids: [], adviser: null });
        }
        const g = grouped.get(key);
        g.ids.push(c.id);
        if (!g.adviser) {
            const names = [];
            if (c.core_personnel_1) names.push(`${c.core_personnel_1.prefix||''}${c.core_personnel_1.first_name} ${c.core_personnel_1.last_name}`);
            if (c.core_personnel_2) names.push(`${c.core_personnel_2.prefix||''}${c.core_personnel_2.first_name} ${c.core_personnel_2.last_name}`);
            if (names.length) g.adviser = names.join(' / ');
        }
    }

    const rooms = Array.from(grouped.values());
    window._classroomGroups = Object.fromEntries(rooms.map(r => [r.key, r]));
    selectedClassroomIds = null; // ทั้งหมด

    const sel = document.getElementById('sel-classroom');
    // ตัวเลือก: พิมพ์ "2/10", "2-10" หรือ "210" ก็ค้นเจอ
    const options = [{ value: '', text: '-- ทั้งหมด --', search: 'ทั้งหมด all' }].concat(
        rooms.map(r => ({
            value: r.key,
            text: r.label,
            search: `${r.key} ${r.key.replace('/', '-')} ${r.key.replace('/', '')}`
        }))
    );

    if (typeof TomSelect !== 'undefined') {
        if (roomSelect) roomSelect.destroy();
        roomSelect = new TomSelect(sel, {
            options,
            items: [''],
            valueField: 'value',
            labelField: 'text',
            searchField: ['text', 'search'],
            sortField: [{ field: '$order' }],     // คงลำดับห้องเดิมตอนกรอง
            allowEmptyOption: true,
            create: false,
            maxOptions: null,                     // แสดงครบทุกห้อง
            selectOnTab: true,
            dropdownParent: 'body',
            placeholder: 'พิมพ์เลขห้อง เช่น 2/10',
            render: { no_results: () => '<div class="no-results">ไม่พบห้องที่ค้นหา</div>' },
            onChange: onRoomChange
        });
    } else {
        // สำรอง: ถ้าโหลด Tom Select ไม่ได้ ใช้ select ปกติ
        sel.innerHTML = options.map(o => `<option value="${esc(o.value)}">${esc(o.text)}</option>`).join('');
        sel.onchange = () => onRoomChange(sel.value);
    }
}

function onRoomChange(value) {
    const grp = value ? window._classroomGroups?.[value] : null;
    selectedClassroomIds = grp ? grp.ids : null;

    const advDiv = document.getElementById('adviserDisplay');
    const advName = document.getElementById('adviserNames');
    if (grp?.adviser) {
        advName.textContent = grp.adviser;
        advDiv.classList.remove('hidden');
        advDiv.classList.add('flex');
    } else {
        advDiv.classList.add('hidden');
        advDiv.classList.remove('flex');
    }

    applyRoomFilter();   // กรองจากข้อมูลที่โหลดไว้แล้ว ไม่ต้องดึงฐานข้อมูลใหม่
}

// ============================================================
// DATA
// ============================================================
// ดึงข้อมูลแบบแบ่งหน้า: หน้าแรกขอจำนวนรวม แล้วดึงหน้าที่เหลือพร้อมกัน (Supabase จำกัด 1,000 แถว/คำขอ)
// build(withCount) ต้องคืน query builder ที่ยังไม่ await
async function fetchAllRows(build, pageSize = 1000) {
    const first = await build(true).range(0, pageSize - 1);
    if (first.error) throw first.error;
    const rows = first.data || [];
    const total = first.count ?? rows.length;
    if (total <= rows.length) return rows;

    const step = rows.length;               // เผื่อเซิร์ฟเวอร์จำกัดแถวต่ำกว่า pageSize
    const jobs = [];
    for (let from = step; from < total; from += step) {
        jobs.push(build(false).range(from, from + step - 1));
    }
    const rest = await Promise.all(jobs);
    for (const r of rest) {
        if (r.error) throw r.error;
        rows.push(...(r.data || []));
    }
    return rows;
}

const ASSESS_COLS = 'student_id, result_type, completed_at, score_e, score_i, score_s, score_n, score_t, score_f, score_j, score_p';

async function loadData() {
    showSkeleton();
    try {
        const ay  = String(schoolInfo?.current_academic_year);
        const sem = Number(schoolInfo?.current_semester || 1);
        const roomIds = allClassrooms.map(c => c.id);

        if (roomIds.length === 0) {
            masterResults = [];
            applyRoomFilter();
            return;
        }

        // 1) รายชื่อนักเรียน — ยึดห้องเรียนของปีการศึกษาปัจจุบัน (ข้อมูลห้องมีอยู่แล้ว จึงไม่ต้อง join ซ้ำ)
        const enrollsP = fetchAllRows(withCount => db.from('student_enrollments')
            .select('student_id, student_number, classroom_id, semester, core_students(prefix, first_name, last_name, student_id_card)',
                    withCount ? { count: 'exact' } : undefined)
            .in('classroom_id', roomIds)
            .order('classroom_id').order('student_number').order('student_id'));

        // 2) ผลประเมิน — เลือกเฉพาะคอลัมน์ที่ใช้
        const fetchAssess = (ids) => fetchAllRows(withCount => {
            let q = db.from('mbti_assessments')
                .select(ASSESS_COLS, withCount ? { count: 'exact' } : undefined)
                .eq('academic_year', ay);
            if (ids) q = q.in('student_id', ids);
            return q.order('student_id');
        });

        let enrolls, assessments;
        if (canViewAll) {
            // แอดมินดูทุกห้อง: ดึงสองส่วนพร้อมกัน
            [enrolls, assessments] = await Promise.all([enrollsP, fetchAssess(null)]);
        } else {
            // ครูที่ปรึกษา: ดึงผลเฉพาะนักเรียนในห้องตัวเอง
            enrolls = await enrollsP;
            const ids = [...new Set(enrolls.map(e => e.student_id))];
            const parts = [];
            for (let i = 0; i < ids.length; i += 150) parts.push(fetchAssess(ids.slice(i, i + 150)));
            assessments = (await Promise.all(parts)).flat();
        }

        // นักเรียน 1 คน เลือก 1 แถว: เทอมปัจจุบันก่อน, ถ้าไม่มีใช้เทอมล่าสุดที่ไม่เกินเทอมปัจจุบัน
        const rank = e => {
            const sm = Number(e.semester);
            if (sm === sem) return 1000;
            return sm < sem ? sm : -1;
        };
        const best = new Map();
        enrolls.forEach(e => {
            const cur = best.get(e.student_id);
            if (!cur || rank(e) > rank(cur)) best.set(e.student_id, e);
        });

        const asMap = {};
        assessments.forEach(a => { asMap[a.student_id] = a; });

        masterResults = [...best.values()].map(e => {
            e.core_classrooms = classroomMap[e.classroom_id] || null;
            return { enrollment: e, mbti: asMap[e.student_id] || null };
        }).sort((a, b) => {
            const ca = a.enrollment.core_classrooms;
            const cb = b.enrollment.core_classrooms;
            const va = ca ? Number(ca.grade_level) * 100 + Number(ca.room_number) : 0;
            const vb = cb ? Number(cb.grade_level) * 100 + Number(cb.room_number) : 0;
            if (va !== vb) return va - vb;
            return (Number(a.enrollment.student_number) || 0) - (Number(b.enrollment.student_number) || 0);
        });

        applyRoomFilter();
    } catch (err) {
        console.error(err);
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
}

// กรองตามห้องที่เลือกจากข้อมูลที่โหลดไว้ แล้ววาดสถิติ/ตารางใหม่
function applyRoomFilter() {
    if (selectedClassroomIds && selectedClassroomIds.length > 0) {
        const set = new Set(selectedClassroomIds);
        allResults = masterResults.filter(r => set.has(r.enrollment.classroom_id));
    } else {
        allResults = masterResults;
    }
    renderStats();
    renderTable();
}

// ============================================================
// STATS + CHARTS
// ============================================================
function renderStats() {
    const container = document.getElementById('stat-cards');
    if (!container) return;

    const total = allResults.length;
    const assessed = allResults.filter(r => r.mbti).length;
    const notAssessed = total - assessed;

    // Count types
    const typeCounts = {};
    Object.keys(MBTI_TYPES).forEach(k => { typeCounts[k] = 0; });
    // Count dimension dominance
    const dimCounts = { E:0, I:0, S:0, N:0, T:0, F:0, J:0, P:0 };

    allResults.forEach(r => {
        if (r.mbti?.result_type) {
            typeCounts[r.mbti.result_type] = (typeCounts[r.mbti.result_type] || 0) + 1;
            for (const ch of r.mbti.result_type) dimCounts[ch] = (dimCounts[ch] || 0) + 1;
        }
    });

    container.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="glass rounded-2xl p-6 shadow-sm relative overflow-hidden">
                <div class="absolute -right-4 -bottom-4 text-7xl opacity-10 text-blue-500"><i class="fas fa-users"></i></div>
                <div class="relative z-10">
                    <p class="text-slate-400 text-sm font-bold uppercase tracking-wider">นักเรียนทั้งหมด</p>
                    <p class="text-4xl font-black text-slate-800 mt-1">${total}</p>
                </div>
            </div>
            <div class="glass rounded-2xl p-6 shadow-sm relative overflow-hidden cursor-pointer hover:shadow-lg hover:-translate-y-0.5 transition-all ring-1 ring-transparent hover:ring-emerald-200"
                 onclick="openStudentListModal('assessed')">
                <div class="absolute -right-4 -bottom-4 text-7xl opacity-10 text-emerald-500"><i class="fas fa-check-circle"></i></div>
                <div class="relative z-10">
                    <p class="text-slate-400 text-sm font-bold uppercase tracking-wider">ประเมินแล้ว</p>
                    <p class="text-4xl font-black text-emerald-600 mt-1">${assessed}</p>
                    <p class="text-[10px] text-emerald-500 font-bold mt-2"><i class="fas fa-hand-pointer mr-1"></i> คลิกดูรายชื่อ</p>
                </div>
            </div>
            <div class="glass rounded-2xl p-6 shadow-sm relative overflow-hidden cursor-pointer hover:shadow-lg hover:-translate-y-0.5 transition-all ring-1 ring-transparent hover:ring-amber-200"
                 onclick="openStudentListModal('notAssessed')">
                <div class="absolute -right-4 -bottom-4 text-7xl opacity-10 text-amber-500"><i class="fas fa-clock"></i></div>
                <div class="relative z-10">
                    <p class="text-slate-400 text-sm font-bold uppercase tracking-wider">ยังไม่ประเมิน</p>
                    <p class="text-4xl font-black text-amber-600 mt-1">${notAssessed}</p>
                    <p class="text-[10px] text-amber-500 font-bold mt-2"><i class="fas fa-hand-pointer mr-1"></i> คลิกดูรายชื่อ</p>
                </div>
            </div>
        </div>

        <!-- 4 Doughnuts -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
            ${MBTI_DIMENSIONS.map(dim => `
                <div class="glass rounded-2xl shadow-sm p-4">
                    <h4 class="text-xs font-bold text-slate-600 mb-2 text-center">${dim.label}</h4>
                    <div style="height:160px"><canvas id="chart-${dim.key}"></canvas></div>
                </div>
            `).join('')}
        </div>

        <!-- 16 Types Bar -->
        <div class="glass rounded-2xl shadow-sm p-5 mt-6">
            <h3 class="font-bold text-slate-700 text-sm mb-4 flex items-center gap-2">
                <i class="fas fa-chart-bar text-indigo-500"></i> การกระจาย 16 บุคลิกภาพ
            </h3>
            <div style="height:280px"><canvas id="mi-bar-chart"></canvas></div>
        </div>
    `;

    requestAnimationFrame(() => {
        // Doughnuts
        MBTI_DIMENSIONS.forEach(dim => {
            if (doughnutCharts[dim.key]) { doughnutCharts[dim.key].destroy(); doughnutCharts[dim.key] = null; }
            const cvs = document.getElementById(`chart-${dim.key}`);
            if (!cvs) return;
            const L = dimCounts[dim.left] || 0;
            const R = dimCounts[dim.right] || 0;
            if (L + R === 0) {
                doughnutCharts[dim.key] = new Chart(cvs, {
                    type: 'doughnut',
                    data: { labels: ['ยังไม่มี'], datasets: [{ data: [1], backgroundColor: ['#e2e8f0'], borderWidth: 0 }] },
                    options: { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { display: false } } }
                });
                return;
            }
            doughnutCharts[dim.key] = new Chart(cvs, {
                type: 'doughnut',
                data: {
                    labels: [`${dim.left} (${L})`, `${dim.right} (${R})`],
                    datasets: [{
                        data: [L, R],
                        backgroundColor: [dim.color + 'DD', dim.color + '55'],
                        borderColor: [dim.color, dim.color],
                        borderWidth: 2
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false, cutout: '62%',
                    plugins: {
                        legend: { position: 'bottom', labels: { font: { size: 10 }, padding: 6, boxWidth: 10 } }
                    }
                }
            });
        });

        // Bar 16 types
        if (mbtiBarChart) { mbtiBarChart.destroy(); mbtiBarChart = null; }
        const barCvs = document.getElementById('mi-bar-chart');
        if (!barCvs) return;
        const labels = Object.keys(MBTI_TYPES);
        const data = labels.map(k => typeCounts[k] || 0);
        mbtiBarChart = new Chart(barCvs, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    label: 'จำนวนนักเรียน (คน)',
                    data,
                    backgroundColor: labels.map(k => MBTI_TYPES[k].color + 'CC'),
                    borderColor: labels.map(k => MBTI_TYPES[k].color),
                    borderWidth: 2,
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0, font: { size: 10 } }, grid: { color: '#f1f5f9' } },
                    x: { ticks: { font: { size: 10, weight: 'bold' } }, grid: { display: false } }
                }
            }
        });
    });
}

// ============================================================
// TABLE
// ============================================================
const DT_TH = {
    search: 'ค้นหา:', lengthMenu: 'แสดง _MENU_ แถว',
    info: 'แสดง _START_ ถึง _END_ จาก _TOTAL_ แถว', infoEmpty: 'แสดง 0 ถึง 0 จาก 0 แถว',
    infoFiltered: '(กรองข้อมูลจากทั้งหมด _MAX_ แถว)', zeroRecords: 'ไม่พบข้อมูลที่ค้นหา',
    emptyTable: 'ไม่มีข้อมูล', loadingRecords: 'กำลังโหลด...', processing: 'กำลังประมวลผล...',
    paginate: { first: 'หน้าแรก', previous: 'ก่อนหน้า', next: 'ถัดไป', last: 'หน้าสุดท้าย' }
};

function buildRow(r) {
    const e = r.enrollment;
    const std = e.core_students;
    const cls = e.core_classrooms;
    const a = r.mbti;
    const name = `${std?.prefix || ''}${std?.first_name || ''} ${std?.last_name || ''}`.trim();

    const row = {
        room: cls ? `ม.${cls.grade_level}/${cls.room_number}` : '-',
        roomSort: cls ? Number(cls.grade_level) * 100 + Number(cls.room_number) : 0,
        num: Number(e.student_number) || 0,
        sid: std?.student_id_card || '-',
        name: esc(name),
        dims: ['-', '-', '-', '-'],
        type: '<span class="text-slate-400 text-xs">ยังไม่ประเมิน</span>',
        date: '-', dateSort: 0, actions: ''
    };

    if (a) {
        row.dims = MBTI_DIMENSIONS.map(d => {
            const L = a[`score_${d.left.toLowerCase()}`] || 0;
            const R = a[`score_${d.right.toLowerCase()}`] || 0;
            const total = L + R;
            const Lpct = total > 0 ? Math.round(L / total * 100) : 50;
            return `<span class="text-xs">${d.left}${Lpct}%</span>`;
        });
        const t = MBTI_TYPES[a.result_type];
        const color = t?.color || '#6366f1';
        row.type = `<span class="inline-block px-2 py-1 rounded-lg font-bold text-xs" style="background:${color}20; color:${color}">${esc(a.result_type)}</span>`;
        if (a.completed_at) {
            row.date = new Date(a.completed_at).toLocaleDateString('th-TH');
            row.dateSort = new Date(a.completed_at).getTime();
        }
        const sid = esc(e.student_id);
        const viewBtn = `<button onclick="viewResult('${sid}')" class="text-xs px-2 py-1 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-bold"><i class="fas fa-eye"></i> ดู</button>`;
        const resetBtn = canReset
            ? `<button onclick="resetAssessment('${sid}')" class="text-xs px-2 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 font-bold"><i class="fas fa-rotate-left"></i> รีเซ็ต</button>`
            : '';
        row.actions = `<div class="flex gap-1 justify-center">${viewBtn}${resetBtn}</div>`;
    }
    return row;
}

function renderTable() {
    const rows = allResults.map(buildRow);

    // ตารางมีอยู่แล้ว: เปลี่ยนข้อมูลอย่างเดียว (เร็วกว่าสร้างใหม่)
    if (mbtiTable) {
        mbtiTable.clear().rows.add(rows).draw();
        return;
    }

    const sortOrText = (key) => (d, type, row) => (type === 'sort' || type === 'type') ? row[key] : d;
    mbtiTable = $('#mbti-table').DataTable({
        data: rows,
        deferRender: true,           // วาดเฉพาะแถวที่แสดงในหน้านั้น
        pageLength: 25,
        lengthMenu: [10, 25, 50, 100],
        order: [[0, 'asc'], [1, 'asc']],
        language: DT_TH,
        scrollX: true,
        columns: [
            { data: 'room', className: 'text-center text-xs', render: sortOrText('roomSort') },
            { data: 'num',  className: 'text-center text-xs', render: (d, type) => type === 'display' ? (d || '-') : d },
            { data: 'sid',  className: 'text-center text-xs' },
            { data: 'name', className: 'text-left text-xs font-medium' },
            { data: r => r.dims[0], className: 'text-center', orderable: false },
            { data: r => r.dims[1], className: 'text-center', orderable: false },
            { data: r => r.dims[2], className: 'text-center', orderable: false },
            { data: r => r.dims[3], className: 'text-center', orderable: false },
            { data: 'type', className: 'text-center' },
            { data: 'date', className: 'text-center text-xs', render: sortOrText('dateSort') },
            { data: 'actions', className: 'text-center', orderable: false }
        ]
    });
}

// ============================================================
// STUDENT LIST MODAL (Assessed / Not Assessed)
// ============================================================
function openStudentListModal(type) {
    const modal = document.getElementById('student-list-modal');
    const tbody = document.getElementById('slm-tbody');
    const header = document.getElementById('student-list-header');
    const title = document.getElementById('slm-title');
    const subtitle = document.getElementById('slm-subtitle');

    const list = type === 'assessed'
        ? allResults.filter(r => r.mbti)
        : allResults.filter(r => !r.mbti);

    const isAssessed = type === 'assessed';
    header.className = `text-white px-6 py-4 rounded-t-3xl flex justify-between flex-shrink-0 ${
        isAssessed ? 'bg-gradient-to-r from-emerald-500 to-teal-600' : 'bg-gradient-to-r from-amber-500 to-orange-600'
    }`;
    title.textContent = isAssessed ? 'รายชื่อนักเรียนที่ประเมินแล้ว' : 'รายชื่อนักเรียนที่ยังไม่ประเมิน';
    subtitle.textContent = `ทั้งหมด ${list.length} คน`;

    tbody.innerHTML = list.length === 0
        ? `<tr><td colspan="5" class="text-center py-12 text-slate-400">ไม่มีรายชื่อ</td></tr>`
        : list.map((r, i) => {
            const e = r.enrollment;
            const std = e.core_students;
            const cls = e.core_classrooms;
            const room = cls ? `ม.${cls.grade_level}/${cls.room_number}` : '-';
            const name = `${std?.prefix || ''}${std?.first_name || ''} ${std?.last_name || ''}`.trim();
            return `<tr class="border-b border-slate-50 hover:bg-slate-50">
                <td class="py-2 px-2 text-xs text-slate-400">${i + 1}</td>
                <td class="py-2 px-2 text-xs">${room}</td>
                <td class="py-2 px-2 text-xs text-center">${e.student_number || '-'}</td>
                <td class="py-2 px-2 text-xs font-mono">${std?.student_id_card || '-'}</td>
                <td class="py-2 px-2 text-sm font-medium">${name}</td>
            </tr>`;
        }).join('');

    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeStudentListModal() {
    const m = document.getElementById('student-list-modal');
    m.classList.add('hidden');
    m.classList.remove('flex');
}

// ============================================================
// VIEW RESULT
// ============================================================
function viewResult(studentId) {
    const r = allResults.find(x => x.enrollment.student_id === studentId);
    if (!r?.mbti) return;
    const a = r.mbti;
    const std = r.enrollment.core_students;
    const cls = r.enrollment.core_classrooms;
    const t = MBTI_TYPES[a.result_type] || { name: a.result_type, color: '#6366f1', desc: '', emoji: '' };

    document.getElementById('vr-name').textContent = `${std?.prefix || ''}${std?.first_name || ''} ${std?.last_name || ''}`;
    document.getElementById('vr-room').textContent = cls ? `ม.${cls.grade_level}/${cls.room_number} · เลขที่ ${r.enrollment.student_number}` : '-';
    document.getElementById('vr-header').style.background = `linear-gradient(135deg, ${t.color}, ${t.color}CC)`;

    let dimBars = '';
    MBTI_DIMENSIONS.forEach(dim => {
        const L = a[`score_${dim.left.toLowerCase()}`] || 0;
        const R = a[`score_${dim.right.toLowerCase()}`] || 0;
        const total = L + R;
        const Lpct = total > 0 ? Math.round((L/total)*100) : 50;
        const Rpct = 100 - Lpct;
        dimBars += `
            <div class="mb-4">
                <div class="flex justify-between text-xs font-bold mb-1">
                    <span class="text-slate-600">${dim.left} · ${Lpct}%</span>
                    <span class="text-slate-400 text-[10px]">${dim.label}</span>
                    <span class="text-slate-600">${dim.right} · ${Rpct}%</span>
                </div>
                <div class="flex h-3 rounded-full overflow-hidden bg-slate-200">
                    <div style="width:${Lpct}%; background:${dim.color}"></div>
                    <div style="width:${Rpct}%; background:${dim.color}80"></div>
                </div>
            </div>`;
    });

    document.getElementById('vr-body').innerHTML = `
        <div class="text-center mb-5">
            <div class="inline-flex items-center justify-center w-24 h-24 rounded-2xl mb-3"
                 style="background:linear-gradient(135deg, ${t.color}, ${t.color}CC); color:white;">
                <span class="text-2xl font-black tracking-wider">${a.result_type}</span>
            </div>
            <h3 class="font-black text-lg text-slate-800">${t.emoji || ''} ${t.name}</h3>
            <p class="text-xs text-slate-500 mt-2 leading-relaxed">${t.desc || ''}</p>
        </div>
        ${dimBars}
        <div class="text-center text-[10px] text-slate-400 mt-2">
            ประเมินเมื่อ ${new Date(a.completed_at).toLocaleDateString('th-TH', { year:'numeric', month:'long', day:'numeric' })}
        </div>
    `;

    const m = document.getElementById('view-result-modal');
    m.classList.remove('hidden');
    m.classList.add('flex');
}

function closeViewModal() {
    const m = document.getElementById('view-result-modal');
    m.classList.add('hidden');
    m.classList.remove('flex');
}

// ============================================================
// RESET
// ============================================================
async function resetAssessment(studentId, studentName) {
    if (!canReset) {
        return Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Admin/Super Admin เท่านั้น', 'warning');
    }
    if (!studentName) {
        const std = masterResults.find(x => x.enrollment.student_id === studentId)?.enrollment.core_students;
        studentName = `${std?.first_name || ''} ${std?.last_name || ''}`.trim();
    }
    const { isConfirmed } = await Swal.fire({
        title: 'รีเซ็ตผลการประเมิน?',
        html: `นักเรียน <b>${esc(studentName)}</b><br>จะต้องทำแบบประเมินใหม่ทั้งหมด`,
        icon: 'warning', showCancelButton: true,
        confirmButtonColor: '#dc2626', confirmButtonText: 'รีเซ็ต',
        cancelButtonText: 'ยกเลิก'
    });
    if (!isConfirmed) return;

    try {
        const r1 = await db.from('mbti_assessments').delete().eq('student_id', studentId);
        if (r1.error) throw r1.error;
        const r2 = await db.from('mbti_drafts').delete().eq('student_id', studentId);
        if (r2.error) throw r2.error;
        await logUserAction(`รีเซ็ตผล MBTI: ${studentName}`, MODULE_ID);

        // อัปเดตข้อมูลในหน้าทันที ไม่ต้องโหลดทั้งระบบใหม่
        masterResults.forEach(r => { if (r.enrollment.student_id === studentId) r.mbti = null; });
        applyRoomFilter();

        Swal.fire({ toast: true, position: 'top-end', icon: 'success',
            title: 'รีเซ็ตสำเร็จ', timer: 1500, showConfirmButton: false });
    } catch (err) {
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
}

// ============================================================
// EXPORT EXCEL
// ============================================================
function exportExcel() {
    if (typeof XLSX === 'undefined') {
        return Swal.fire('ผิดพลาด', 'ไม่พบไลบรารี XLSX', 'error');
    }

    const rows = allResults.map((r, i) => {
        const e = r.enrollment;
        const std = e.core_students;
        const cls = e.core_classrooms;
        const a = r.mbti;
        const dim = {};
        if (a) {
            for (const d of MBTI_DIMENSIONS) {
                const L = a[`score_${d.left.toLowerCase()}`] || 0;
                const R = a[`score_${d.right.toLowerCase()}`] || 0;
                const total = L + R;
                dim[`${d.left}%`] = total > 0 ? Math.round(L/total*100) : '';
                dim[`${d.right}%`] = total > 0 ? Math.round(R/total*100) : '';
            }
        }
        return {
            'ลำดับ': i + 1,
            'ห้อง': cls ? `ม.${cls.grade_level}/${cls.room_number}` : '-',
            'เลขที่': e.student_number || '',
            'เลขประจำตัว': std?.student_id_card || '',
            'คำนำหน้า': std?.prefix || '',
            'ชื่อ': std?.first_name || '',
            'นามสกุล': std?.last_name || '',
            'E%': dim['E%'] || '', 'I%': dim['I%'] || '',
            'S%': dim['S%'] || '', 'N%': dim['N%'] || '',
            'T%': dim['T%'] || '', 'F%': dim['F%'] || '',
            'J%': dim['J%'] || '', 'P%': dim['P%'] || '',
            'ประเภท MBTI': a?.result_type || 'ยังไม่ประเมิน',
            'ชื่อประเภท': a ? (MBTI_TYPES[a.result_type]?.name || '') : '',
            'วันที่ประเมิน': a?.completed_at ? new Date(a.completed_at).toLocaleDateString('th-TH') : ''
        };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
        {wch:6},{wch:10},{wch:8},{wch:12},{wch:8},{wch:14},{wch:14},
        {wch:6},{wch:6},{wch:6},{wch:6},{wch:6},{wch:6},{wch:6},{wch:6},
        {wch:14},{wch:22},{wch:14}
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'MBTI');
    XLSX.writeFile(wb, `MBTI_${new Date().toISOString().split('T')[0]}.xlsx`);
    if (typeof Confetti !== 'undefined') Confetti.success();
}

// ============================================================
// SETTINGS
// ============================================================
function openSettings() {
    if (!canSettings) return Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้น', 'warning');
    const m = document.getElementById('settings-modal');
    m.classList.remove('hidden');
    m.classList.add('flex');
}
function closeSettings() {
    const m = document.getElementById('settings-modal');
    m.classList.add('hidden');
    m.classList.remove('flex');
}
async function saveSettings() {
    if (!canSettings) return;
    try {
        const ay = Number(schoolInfo?.current_academic_year);
        const delay = Number(document.getElementById('set-delay').value) || 8;
        const active = document.getElementById('set-active').checked;
        await db.from('mbti_settings').upsert({
            academic_year: ay, delay_seconds: delay, is_active: active,
            updated_at: new Date().toISOString()
        }, { onConflict: 'academic_year' });
        Swal.fire({ toast: true, position: 'top-end', icon: 'success',
            title: 'บันทึกแล้ว', timer: 1500, showConfirmButton: false });
        closeSettings();
    } catch (err) {
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
}

// ============================================================
// MISC
// ============================================================
async function logout() {
    if (typeof window.handleLogout === 'function') return window.handleLogout();
    const r = await Swal.fire({ title: 'ออกจากระบบ?', icon: 'warning', showCancelButton: true,
        confirmButtonColor: '#dc2626', confirmButtonText: 'ออกจากระบบ', cancelButtonText: 'ยกเลิก' });
    if (r.isConfirmed) {
        await db.auth.signOut();
        window.location.replace('login.html');
    }
}

window.switchTab = () => {};
window.openSettings = openSettings;
window.closeSettings = closeSettings;
window.saveSettings = saveSettings;
window.openStudentListModal = openStudentListModal;
window.closeStudentListModal = closeStudentListModal;
window.viewResult = viewResult;
window.closeViewModal = closeViewModal;
window.resetAssessment = resetAssessment;
window.exportExcel = exportExcel;
window.logout = logout;