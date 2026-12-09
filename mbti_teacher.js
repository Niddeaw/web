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

        const { data: si } = await db.from('core_school_info').select('*').single();
        schoolInfo = si;

        // โหลด setting เริ่มต้น
        if (si) {
            const { data: s } = await db.from('mbti_settings')
                .select('*')
                .eq('academic_year', Number(si.current_academic_year))
                .maybeSingle();
            if (s) {
                const dEl = document.getElementById('set-delay');
                const aEl = document.getElementById('set-active');
                if (dEl) dEl.value = s.delay_seconds || 8;
                if (aEl) aEl.checked = s.is_active !== false;
            }
        }

        await loadClassrooms();
        await loadData();

        await logUserAction('เข้าสู่ระบบบริหาร MBTI', MODULE_ID);
    } catch (err) {
        console.error(err);
        Swal.fire('เกิดข้อผิดพลาด', err.message, 'error');
    } finally {
        if (typeof restoreSidebarCollapse === 'function') restoreSidebarCollapse();
        document.getElementById('mainBody')?.classList.replace('opacity-0', 'opacity-100');
    }
});

// ============================================================
// CLASSROOMS
// ============================================================
async function loadClassrooms() {
    const ay = String(schoolInfo?.current_academic_year);

    let q = db.from('core_classrooms')
        .select('id, grade_level, room_number, adviser_id_1, adviser_id_2, core_personnel_1:core_personnel!adviser_id_1(prefix, first_name, last_name), core_personnel_2:core_personnel!adviser_id_2(prefix, first_name, last_name)')
        .eq('academic_year', ay)
        .order('grade_level').order('room_number');

    if (!canViewAll) {
        q = q.or(`adviser_id_1.eq.${currentUserId},adviser_id_2.eq.${currentUserId}`);
    }

    const { data } = await q;
    allClassrooms = data || [];

    if (!canViewAll) {
        // teacher mode
        document.getElementById('adminFilterSection').classList.add('hidden');
        document.getElementById('teacherActionBar').classList.remove('hidden');
        selectedClassroomIds = allClassrooms.map(c => c.id);
    } else {
        // admin mode
        document.getElementById('adminFilterSection').classList.remove('hidden');
        document.getElementById('teacherActionBar').classList.add('hidden');

        // Group classrooms by grade/room (รวมซ้ำ)
        const grouped = new Map();
        for (const c of allClassrooms) {
            const key = `${c.grade_level}/${c.room_number}`;
            if (!grouped.has(key)) {
                grouped.set(key, {
                    key,
                    label: `ม.${c.grade_level}/${c.room_number}`,
                    ids: [],
                    adviser: null
                });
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

        const sel = document.getElementById('sel-classroom');
        sel.innerHTML = '<option value="">-- ทั้งหมด --</option>' +
            rooms.map(r => `<option value="${r.key}">${r.label}</option>`).join('');

        sel.onchange = () => {
            const grp = sel.value ? window._classroomGroups[sel.value] : null;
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

            loadData();
        };

        selectedClassroomIds = null; // ทั้งหมด
    }
}

// ============================================================
// DATA
// ============================================================
// ดึงข้อมูลทีละหน้า (Supabase จำกัด 1,000 แถว/คำขอ)
async function fetchAllRows(buildQuery, pageSize = 1000) {
    const rows = [];
    for (let from = 0; ; from += pageSize) {
        const { data, error } = await buildQuery().range(from, from + pageSize - 1);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < pageSize) break;
    }
    return rows;
}

async function loadData() {
    Swal.fire({ title: 'กำลังโหลด...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        const ay = String(schoolInfo?.current_academic_year);
        let roomIds = selectedClassroomIds;
        if (!roomIds && !canViewAll) roomIds = allClassrooms.map(c => c.id);

        // ภาคเรียนปัจจุบันจากการตั้งค่าระบบ (core_school_info)
        const sem = Number(schoolInfo?.current_semester || 1);

        // 1) enrollments — ยึดห้องเรียนของปีการศึกษาปัจจุบัน (core_classrooms.academic_year)
        //    ไม่กรองด้วย student_enrollments.academic_year เพราะข้อมูลเก่าบางแถวเป็น NULL
        //    (แบ่งหน้าเพื่อเลี่ยงลิมิต 1,000 แถว)
        const scopeRoomIds = (roomIds && roomIds.length > 0) ? roomIds : allClassrooms.map(c => c.id);
        const enrolls = scopeRoomIds.length === 0 ? [] : await fetchAllRows(() =>
            db.from('student_enrollments')
                .select('student_id, student_number, classroom_id, academic_year, semester, core_students(id, prefix, first_name, last_name, student_id_card), core_classrooms(id, grade_level, room_number)')
                .in('classroom_id', scopeRoomIds)
                .order('classroom_id').order('student_number').order('student_id')
        );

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
        const uniqueEnrolls = [...best.values()].sort((a, b) =>
            (a.classroom_id || '').localeCompare(b.classroom_id || '') ||
            (Number(a.student_number) || 0) - (Number(b.student_number) || 0));

        // 2) assessments (ผลประเมินเป็นรายปีการศึกษา — ไม่กรองด้วยห้อง เพราะนักเรียนอาจย้ายห้องระหว่างเทอม)
        const studentIds = uniqueEnrolls.map(e => e.student_id);
        const assessments = [];
        for (let i = 0; i < studentIds.length; i += 200) {
            const chunk = studentIds.slice(i, i + 200);
            const { data, error } = await db.from('mbti_assessments')
                .select('*')
                .eq('academic_year', ay)
                .in('student_id', chunk);
            if (error) throw error;
            assessments.push(...(data || []));
        }

        const asMap = {};
        (assessments || []).forEach(a => { asMap[a.student_id] = a; });

        allResults = uniqueEnrolls.map(e => ({
            enrollment: e,
            mbti: asMap[e.student_id] || null
        })).sort((a, b) => {
            const ca = a.enrollment.core_classrooms;
            const cb = b.enrollment.core_classrooms;
            if (!ca || !cb) return 0;
            const va = ca.grade_level * 100 + ca.room_number;
            const vb = cb.grade_level * 100 + cb.room_number;
            if (va !== vb) return va - vb;
            return (a.enrollment.student_number || 0) - (b.enrollment.student_number || 0);
        });

        renderStats();
        renderTable();
        Swal.close();
    } catch (err) {
        Swal.close();
        console.error(err);
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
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
function renderTable() {
    if (mbtiTable) { mbtiTable.destroy(); mbtiTable = null; }
    const tbody = document.getElementById('mbti-tbody');
    if (!tbody) return;

    let html = '';
    allResults.forEach((r, idx) => {
        const e = r.enrollment;
        const std = e.core_students;
        const cls = e.core_classrooms;
        const name = `${std?.prefix || ''}${std?.first_name || ''} ${std?.last_name || ''}`.trim();
        const room = cls ? `ม.${cls.grade_level}/${cls.room_number}` : '-';
        const a = r.mbti;

        let dimCells = '-', typeCell = '<span class="text-slate-400 text-xs">ยังไม่ประเมิน</span>', dateCell = '-';
        if (a) {
            const dim = MBTI_DIMENSIONS.map(d => {
                const L = a[`score_${d.left.toLowerCase()}`] || 0;
                const R = a[`score_${d.right.toLowerCase()}`] || 0;
                const total = L + R;
                const Lpct = total > 0 ? Math.round(L/total*100) : 50;
                return `<span class="text-xs">${d.left}${Lpct}%</span>`;
            });
            dimCells = dim.map(c => `<td class="text-center">${c}</td>`).join('');

            const t = MBTI_TYPES[a.result_type];
            typeCell = `<span class="inline-block px-2 py-1 rounded-lg font-bold text-xs"
                style="background:${(t?.color||'#6366f1')}20; color:${t?.color||'#6366f1'}">${a.result_type}</span>`;
            dateCell = a.completed_at ? new Date(a.completed_at).toLocaleDateString('th-TH') : '-';
        } else {
            dimCells = ['E/I','S/N','T/F','J/P'].map(() => '<td class="text-center text-slate-300">-</td>').join('');
        }

        const resetBtn = canReset && a
            ? `<button onclick="resetAssessment('${e.student_id}','${std?.first_name || ''} ${std?.last_name || ''}')"
                    class="text-xs px-2 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 font-bold">
                    <i class="fas fa-rotate-left"></i> รีเซ็ต
               </button>`
            : '';

        const viewBtn = a
            ? `<button onclick="viewResult('${e.student_id}')" class="text-xs px-2 py-1 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-bold">
                    <i class="fas fa-eye"></i> ดู
               </button>`
            : '';

        html += `<tr>
            <td class="text-center text-xs">${room}</td>
            <td class="text-center text-xs">${e.student_number || '-'}</td>
            <td class="text-center text-xs">${std?.student_id_card || '-'}</td>
            <td class="text-left text-xs font-medium">${name}</td>
            ${dimCells}
            <td class="text-center">${typeCell}</td>
            <td class="text-center text-xs">${dateCell}</td>
            <td class="text-center"><div class="flex gap-1 justify-center">${viewBtn}${resetBtn}</div></td>
        </tr>`;
    });
    tbody.innerHTML = html;

    mbtiTable = $('#mbti-table').DataTable({
        pageLength: 25,
        lengthMenu: [10, 25, 50, 100],
        order: [[0, 'asc'], [1, 'asc']],
        language: { url: 'https://cdn.datatables.net/plug-ins/1.13.7/i18n/th.json' },
        scrollX: true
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
    const { isConfirmed } = await Swal.fire({
        title: 'รีเซ็ตผลการประเมิน?',
        html: `นักเรียน <b>${studentName}</b><br>จะต้องทำแบบประเมินใหม่ทั้งหมด`,
        icon: 'warning', showCancelButton: true,
        confirmButtonColor: '#dc2626', confirmButtonText: 'รีเซ็ต',
        cancelButtonText: 'ยกเลิก'
    });
    if (!isConfirmed) return;

    try {
        await db.from('mbti_assessments').delete().eq('student_id', studentId);
        await db.from('mbti_drafts').delete().eq('student_id', studentId);
        await logUserAction(`รีเซ็ตผล MBTI: ${studentName}`, MODULE_ID);
        Swal.fire({ toast: true, position: 'top-end', icon: 'success',
            title: 'รีเซ็ตสำเร็จ', timer: 1500, showConfirmButton: false });
        await loadData();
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