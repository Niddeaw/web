// ==========================================
// super_admin_core.js (v3.0 — รวม terms + portal)
// ✅ FIX: ลบ column `title` ออกจาก select (ตารางใช้ module_name)
// ==========================================

var globalPersonnelList = [];
var currentEditClassId = null;
var currentModuleAdminUserId = null;
var currentEditServiceId = null;
var currentEditPersonnelId = null;
var tsGradeModal = null;
var tsDiscModal = null;
var _schoolInfoId = null;

function showToast(icon, title, timer = 2000) {
    Swal.mixin({ toast: true, position: 'bottom-end', showConfirmButton: false, timer }).fire({ icon, title });
}

async function checkAuth() {
    const result = await checkSessionAndRole('super_admin', ['super_admin']);
    if (!result) return false;
    const userInfo = result.personnel;
    if (userInfo) {
        setUserDisplayName(userInfo);
        updateUserRoleLabel(userInfo.role);
        renderUserAvatar(userInfo);
    }
    const todayChip = document.getElementById('todayChip');
    if (todayChip) {
        todayChip.textContent = new Date().toLocaleDateString('th-TH', {
            day: 'numeric', month: 'long', year: 'numeric'
        });
    }
    return true;
}

window.onload = async () => {
    try {
        const ok = await checkAuth();
        if (!ok) {
            document.getElementById('mainBody').classList.replace('opacity-0', 'opacity-100');
            return;
        }
        await updateUnassignedBadge();
        if (typeof applyVisibilityByRole === 'function') {
            applyVisibilityByRole('super_admin', true, { settingsBtn: 'admin-settings-btn' });
        }
        switchMenu('menu-school');
    } catch (err) {
        console.error('❌ super_admin init error:', err);
    } finally {
        document.getElementById('mainBody').classList.replace('opacity-0', 'opacity-100');
    }
};

function switchMenu(menuId) {
    if (window.innerWidth < 761) toggleSidebar(false);
    const allMenus = ['menu-school', 'menu-personnel', 'menu-students',
        'menu-student-portal', 'menu-calendar', 'menu-sidebar'];
    allMenus.forEach(id => document.getElementById(id)?.classList.add('hidden'));
    const allBtns = ['btn-menu-school', 'btn-menu-personnel', 'btn-menu-students',
        'btn-menu-student-portal', 'btn-menu-calendar', 'btn-menu-sidebar'];
    allBtns.forEach(id => document.getElementById(id)?.classList.remove('active'));
    document.getElementById(menuId)?.classList.remove('hidden');
    document.getElementById('btn-' + menuId)?.classList.add('active');

    const titles = {
        'menu-school': 'ภาพรวมระบบ (Dashboard)',
        'menu-personnel': 'จัดการบุคลากรและข้าราชการครู',
        'menu-students': 'จัดการห้องเรียนและรายชื่อนักเรียน',
        'menu-student-portal': 'ตั้งค่าระบบสำหรับนักเรียน (Student Portal)',
        'menu-calendar': 'จัดการปฏิทินกิจกรรม',
        'menu-sidebar': 'จัดการ Sidebar (เมนูนำทาง)'
    };
    const titleEl = document.getElementById('pageTitle');
    if (titleEl) titleEl.textContent = titles[menuId] || menuId;

    if (menuId === 'menu-school') {
        if (typeof loadSchoolInfo === 'function') loadSchoolInfo();
        if (typeof loadMicroServices === 'function') loadMicroServices();
        if (typeof loadAcademicTerms === 'function') loadAcademicTerms();
    }
    if (menuId === 'menu-personnel') { if (typeof loadPersonnel === 'function') loadPersonnel(); }
    if (menuId === 'menu-students') { if (typeof loadClassrooms === 'function') loadClassrooms(); }
    if (menuId === 'menu-student-portal') {
        if (typeof loadStudentModules === 'function') loadStudentModules();
        if (typeof loadGasAvatarSettings === 'function') loadGasAvatarSettings();
    }
    if (menuId === 'menu-calendar') { if (typeof loadCalendarAdminUI === 'function') loadCalendarAdminUI(); }
    if (menuId === 'menu-sidebar') {
        if (typeof loadSidebarProfiles === 'function') loadSidebarProfiles();
        else console.error('❌ loadSidebarProfiles not found — ตรวจสอบว่าโหลด super_admin_sidebar.js แล้ว');
    }
}

async function updateUnassignedBadge() {
    try {
        const { data: sInfo } = await db.from('core_school_info').select('current_academic_year').maybeSingle();
        if (!sInfo) return;
        const { data: allStudents, error: allErr } = await db.from('core_students').select('id');
        if (allErr) throw allErr;
        const { data: enrolledData, error: enrErr } = await db
            .from('student_enrollments')
            .select('student_id, core_classrooms!inner(academic_year)')
            .eq('core_classrooms.academic_year', sInfo.current_academic_year);
        if (enrErr) throw enrErr;
        const enrolledIds = new Set((enrolledData || []).map(e => e.student_id));
        const unassignedCount = (allStudents || []).filter(s => !enrolledIds.has(s.id)).length;
        const badge = document.getElementById('unassigned_badge');
        if (!badge) return;
        if (unassignedCount > 0) {
            badge.textContent = unassignedCount;
            badge.classList.remove('hidden');
            badge.classList.add('inline-block');
        } else {
            badge.classList.add('hidden');
            badge.classList.remove('inline-block');
        }
    } catch (e) { console.warn("Badge error:", e); }
}

// ==========================================
// ✅ [v2.5.1] Sync Sidebar order from core_system_modules
//    - FIX: ลบ `title` ออกจาก select
// ==========================================
async function syncSidebarOrderFromModules() {
    try {
        // ✅ FIX: select เฉพาะคอลัมน์ที่มีจริง (ไม่มี title)
        const { data: mods, error: modErr } = await db
            .from('core_system_modules')
            .select('module_id, url, display_order, module_name')
            .order('display_order', { ascending: true });
        if (modErr) throw modErr;
        if (!mods || !mods.length) return;

        const normKey = (s) => !s ? '' : String(s).toLowerCase()
            .replace(/\.html?$/i, '')
            .replace(/[\s\-_.()\/\[\]]/g, '');

        const orderByKey = {};
        const register = (k, ord) => {
            if (!k) return;
            const raw = String(k).toLowerCase().trim();
            if (raw) orderByKey[raw] = ord;
            const norm = normKey(k);
            if (norm) orderByKey['norm:' + norm] = ord;
        };

        mods.forEach((m, idx) => {
            const ord = (m.display_order !== null && m.display_order !== undefined)
                ? Number(m.display_order) : idx;
            register(m.module_id, ord);
            if (m.url) register(String(m.url).split('?')[0].split('#')[0].split('/').pop(), ord);
            register(m.module_name, ord);
            // m.title ไม่มีในตาราง — ใช้ m.module_name แทน
        });

        const lookupOrder = (item) => {
            if (!item) return null;
            const lbl = String(item.label || '');
            const iid = String(item.id || '');
            if (item._isOverview ||
                /ดูภาพรวมทั้งหมด/i.test(lbl) ||
                /overview/i.test(iid) ||
                /^sub-.*-all$/i.test(iid)) {
                return -9999;
            }
            const tryLookup = (k) => {
                if (!k) return null;
                const raw = String(k).toLowerCase().trim();
                if (Object.prototype.hasOwnProperty.call(orderByKey, raw)) return orderByKey[raw];
                const norm = normKey(k);
                if (norm && Object.prototype.hasOwnProperty.call(orderByKey, 'norm:' + norm)) return orderByKey['norm:' + norm];
                return null;
            };
            let o = tryLookup(item._sourceModule);
            if (o !== null) return o;
            if (item.id) {
                o = tryLookup(item.id);
                if (o !== null) return o;
                o = tryLookup(String(item.id).replace(/^(nav-|btn-|menu-)/i, '').replace(/_nav$/i, ''));
                if (o !== null) return o;
            }
            if (item.href) {
                o = tryLookup(String(item.href).split('?')[0].split('#')[0].split('/').pop());
                if (o !== null) return o;
            }
            if (item.onclick) {
                const oc = String(item.onclick);
                const htmlMatch = oc.match(/['"]([^'"]+\.html?)[^'"]*['"]/i);
                if (htmlMatch) {
                    o = tryLookup(htmlMatch[1].split('/').pop());
                    if (o !== null) return o;
                }
                const keyMatch = oc.match(/switchTab\(\s*['"]([^'"]+)['"]/i);
                if (keyMatch) {
                    o = tryLookup(keyMatch[1]);
                    if (o !== null) return o;
                }
            }
            o = tryLookup(item.label); if (o !== null) return o;
            o = tryLookup(item.title); if (o !== null) return o;
            return null;
        };

        const sortList = (list) => {
            if (!Array.isArray(list)) return false;
            let changed = false;
            if (list.length > 1) {
                const decorated = list.map((item, idx) => {
                    let ord = lookupOrder(item);
                    if (ord === null) ord = 10000 + idx;
                    return { item, ord, idx };
                });
                decorated.sort((a, b) => (a.ord - b.ord) || (a.idx - b.idx));
                const newList = decorated.map(x => x.item);
                const sig = (arr) => JSON.stringify(arr.map(x => x.id || x.label || x.href || x.onclick || ''));
                if (sig(newList) !== sig(list)) {
                    changed = true;
                    list.length = 0;
                    newList.forEach(x => list.push(x));
                }
            }
            list.forEach(it => {
                if (it && Array.isArray(it.children) && it.children.length > 1) {
                    if (sortList(it.children)) changed = true;
                }
            });
            return changed;
        };

        const { data: cfgs, error: cfgErr } = await db
            .from('core_sidebar_config')
            .select('config_key, config_data');
        if (cfgErr) throw cfgErr;
        if (!cfgs || !cfgs.length) return;

        for (const cfgRow of cfgs) {
            const config = typeof cfgRow.config_data === 'string'
                ? JSON.parse(cfgRow.config_data)
                : cfgRow.config_data;
            if (!config) continue;

            let changed = false;
            if (sortList(config.mainMenu)) changed = true;
            if (sortList(config.departments)) changed = true;
            if (sortList(config.footerMenu)) changed = true;
            if (Array.isArray(config.moduleMenus)) {
                config.moduleMenus.forEach(sec => { if (sec && sortList(sec.items)) changed = true; });
            }

            if (changed) {
                const { error: upErr } = await db
                    .from('core_sidebar_config')
                    .update({ config_data: config, updated_at: new Date().toISOString() })
                    .eq('config_key', cfgRow.config_key);
                if (upErr) console.warn('[Sync] update error:', upErr);
                else console.log(`✅ [Sync] updated sidebar config: ${cfgRow.config_key}`);
            }
        }

        try {
            Object.keys(localStorage).filter(k => /sidebar/i.test(k)).forEach(k => localStorage.removeItem(k));
            Object.keys(sessionStorage).filter(k => /sidebar/i.test(k) || k === 'index_module_data_cache').forEach(k => sessionStorage.removeItem(k));
            if (typeof window.broadcastSidebarUpdate === 'function') window.broadcastSidebarUpdate();
            if (typeof BroadcastChannel !== 'undefined') {
                const ch = new BroadcastChannel('wrk_auth_sync');
                ch.postMessage({ type: 'cache_clear', userId: window.currentUser?.id });
                ch.close();
            }
        } catch (e) { }
    } catch (err) {
        console.error('[SyncSidebarOrder] error:', err);
    }
}
window.syncSidebarOrderFromModules = syncSidebarOrderFromModules;

// ==========================================
// Hook SortableJS + wrap saveMicroService
// ==========================================
(function patchSortableAndSave() {
    if (window.Sortable && !window.Sortable.__orderPatched) {
        const origCreate = window.Sortable.create;
        window.Sortable.create = function (el, options) {
            const opts = Object.assign({}, options);
            const origOnEnd = opts.onEnd;
            opts.onEnd = function (evt) {
                if (typeof origOnEnd === 'function') {
                    try { origOnEnd.call(this, evt); } catch (e) { console.warn(e); }
                }
                setTimeout(() => {
                    if (el && (el.id === 'micro-modules-list' || el.closest?.('#micro-modules-list'))) {
                        syncSidebarOrderFromModules();
                    }
                }, 900);
            };
            return origCreate.call(this, el, opts);
        };
        window.Sortable.__orderPatched = true;
        console.log('✅ [Sortable] onEnd hooked for micro-modules-list');
    }

    const wrapSave = () => {
        const orig = window.saveMicroService;
        if (typeof orig !== 'function' || orig.__synced) return;
        window.saveMicroService = async function (e) {
            const res = await orig.apply(this, arguments);
            setTimeout(() => syncSidebarOrderFromModules(), 700);
            return res;
        };
        window.saveMicroService.__synced = true;
        console.log('✅ [SaveMicroService] wrapped');
    };

    if (document.readyState === 'complete') setTimeout(wrapSave, 600);
    else window.addEventListener('load', () => setTimeout(wrapSave, 600));
})();

// ==========================================
// 📅 ภาคเรียน (เดิม super_admin_terms.js)
// ==========================================
// ==========================================
// super_admin_terms.js
// จัดการภาคเรียน (ปีการศึกษา / วันเปิด-ปิด) ส่วนกลาง
// ==========================================

let _academicTermsCache = [];

// ---------- Load ----------
async function loadAcademicTerms() {
    const tbody = document.getElementById('tb-academic-terms');
    if (!tbody) return;

    try {
        const { data, error } = await db
            .from('core_academic_terms')
            .select('*')
            .order('academic_year', { ascending: false })
            .order('semester', { ascending: true });

        if (error) throw error;
        _academicTermsCache = data || [];

        if (!data || data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="text-center py-6 text-gray-400">
                <i class="fa-solid fa-inbox text-2xl mb-1 block text-slate-300"></i>
                ยังไม่มีข้อมูล กด "บันทึกภาคเรียน" เพื่อเริ่มต้น
            </td></tr>`;
            return;
        }

        const byYear = {};
        data.forEach(t => {
            if (!byYear[t.academic_year]) byYear[t.academic_year] = {};
            byYear[t.academic_year][t.semester] = t;
        });

        const years = Object.keys(byYear).sort((a, b) => b.localeCompare(a));

        tbody.innerHTML = years.map(year => {
            const t1 = byYear[year]['1'];
            const t2 = byYear[year]['2'];

            const fmt = (t) => t
                ? `<div class="text-xs leading-relaxed">
                     <div class="text-emerald-700 font-bold"><i class="fa-solid fa-play text-[8px] mr-1"></i>${formatTHDate(t.start_date)}</div>
                     <div class="text-rose-600 font-bold"><i class="fa-solid fa-stop text-[8px] mr-1"></i>${formatTHDate(t.end_date)}</div>
                   </div>`
                : '<span class="text-slate-300 italic text-xs">- ไม่มี -</span>';

            return `
            <tr class="hover:bg-indigo-50/50 transition-colors">
                <td class="py-3 px-4 text-center">
                    <div class="font-bold text-indigo-700 text-base">${year}</div>
                </td>
                <td class="py-3 px-4 text-center">${fmt(t1)}</td>
                <td class="py-3 px-4 text-center">${fmt(t2)}</td>
                <td class="py-3 px-4 text-center whitespace-nowrap">
                    <button onclick="editAcademicYear('${year}')"
                        class="text-blue-600 hover:bg-blue-100 p-2 rounded-lg transition" title="แก้ไข">
                        <i class="fa-solid fa-pen-to-square"></i>
                    </button>
                    <button onclick="deleteAcademicYear('${year}')"
                        class="text-rose-600 hover:bg-rose-100 p-2 rounded-lg transition" title="ลบ">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </td>
            </tr>`;
        }).join('');
    } catch (err) {
        console.error('loadAcademicTerms error:', err);
        tbody.innerHTML = `<tr><td colspan="4" class="text-center py-6 text-red-500">
            Error: ${err.message}</td></tr>`;
    }
}

function formatTHDate(dateStr) {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('th-TH', {
        day: 'numeric', month: 'short', year: 'numeric'
    });
}

// ---------- Save (upsert ทั้ง 2 ภาคเรียน) ----------
async function saveAcademicTerms(e) {
    e.preventDefault();

    const editYear = document.getElementById('at_edit_year').value.trim();
    const year = document.getElementById('at_year').value.trim();
    const t1Start = document.getElementById('at_t1_start').value;
    const t1End   = document.getElementById('at_t1_end').value;
    const t2Start = document.getElementById('at_t2_start').value;
    const t2End   = document.getElementById('at_t2_end').value;

    if (!year || !t1Start || !t1End || !t2Start || !t2End) {
        return Swal.fire('แจ้งเตือน', 'กรุณากรอกข้อมูลให้ครบทุกช่อง', 'warning');
    }
    if (t1Start >= t1End) {
        return Swal.fire('ผิดพลาด', 'วันเปิดเทอม 1 ต้องน้อยกว่าวันปิดเทอม 1', 'error');
    }
    if (t2Start >= t2End) {
        return Swal.fire('ผิดพลาด', 'วันเปิดเทอม 2 ต้องน้อยกว่าวันปิดเทอม 2', 'error');
    }
    if (t1End >= t2Start) {
        return Swal.fire('ผิดพลาด', 'วันปิดเทอม 1 ต้องน้อยกว่าวันเปิดเทอม 2', 'error');
    }

    if (editYear && editYear !== year) {
        const confirm = await Swal.fire({
            icon: 'question', title: 'เปลี่ยนปีการศึกษา?',
            text: `ระบบจะย้ายข้อมูลจากปี ${editYear} ไปเป็นปี ${year}`,
            showCancelButton: true, confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก'
        });
        if (!confirm.isConfirmed) return;
        await db.from('core_academic_terms').delete().eq('academic_year', editYear);
    }

    Swal.fire({ title: 'กำลังบันทึก...', didOpen: () => Swal.showLoading() });

    try {
        const now = new Date().toISOString();
        const payload = [
            { academic_year: year, semester: '1', start_date: t1Start, end_date: t1End,
              is_active: true, updated_at: now },
            { academic_year: year, semester: '2', start_date: t2Start, end_date: t2End,
              is_active: true, updated_at: now }
        ];

        const { error } = await db.from('core_academic_terms')
            .upsert(payload, { onConflict: 'academic_year,semester' });
        if (error) throw error;

        clearAcademicTermForm();
        await loadAcademicTerms();
        Swal.fire({ icon: 'success', title: 'บันทึกสำเร็จ', timer: 1500, showConfirmButton: false });
    } catch (err) {
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
}

// ---------- Edit ----------
function editAcademicYear(year) {
    const yearTerms = _academicTermsCache.filter(t => t.academic_year === year);
    const t1 = yearTerms.find(t => t.semester === '1');
    const t2 = yearTerms.find(t => t.semester === '2');

    document.getElementById('at_edit_year').value = year;
    document.getElementById('at_year').value = year;
    document.getElementById('at_t1_start').value = t1?.start_date || '';
    document.getElementById('at_t1_end').value   = t1?.end_date   || '';
    document.getElementById('at_t2_start').value = t2?.start_date || '';
    document.getElementById('at_t2_end').value   = t2?.end_date   || '';

    document.getElementById('academicTermForm')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('at_year')?.focus();
}

// ---------- Delete ----------
async function deleteAcademicYear(year) {
    const confirm = await Swal.fire({
        icon: 'warning', title: `ลบปีการศึกษา ${year}?`,
        html: `จะลบทั้ง <b>ภาคเรียนที่ 1</b> และ <b>ภาคเรียนที่ 2</b> ของปีนี้<br>
               <span class="text-xs text-rose-500">ระบบเช็คชื่อจะไม่สามารถดึงวันจากปีนี้ได้อีก</span>`,
        showCancelButton: true, confirmButtonColor: '#dc2626',
        confirmButtonText: 'ลบ', cancelButtonText: 'ยกเลิก'
    });
    if (!confirm.isConfirmed) return;

    Swal.fire({ title: 'กำลังลบ...', didOpen: () => Swal.showLoading() });
    const { error } = await db.from('core_academic_terms').delete().eq('academic_year', year);
    if (error) return Swal.fire('ผิดพลาด', error.message, 'error');

    await loadAcademicTerms();
    Swal.fire({ icon: 'success', title: 'ลบสำเร็จ', timer: 1200, showConfirmButton: false });
}

// ---------- Clear form ----------
function clearAcademicTermForm() {
    document.getElementById('academicTermForm').reset();
    document.getElementById('at_edit_year').value = '';
}

// ---------- Helper for other modules ----------
async function getCurrentAcademicTerm() {
    const { data, error } = await db
        .from('core_academic_terms')
        .select('*')
        .eq('is_active', true)
        .order('academic_year', { ascending: false })
        .order('semester', { ascending: false })
        .limit(1)
        .maybeSingle();
    if (error || !data) return null;
    return data;
}

window.loadAcademicTerms      = loadAcademicTerms;
window.saveAcademicTerms      = saveAcademicTerms;
window.editAcademicYear       = editAcademicYear;
window.deleteAcademicYear     = deleteAcademicYear;
window.clearAcademicTermForm  = clearAcademicTermForm;
window.getCurrentAcademicTerm = getCurrentAcademicTerm;

console.log('✅ super_admin_terms.js loaded');

// ==========================================
// 🎓 Student Portal + GAS Avatar (เดิม super_admin_portal.js)
// ==========================================
// ==========================================
// super_admin_portal.js
// จัดการ Student Portal Modules และ GAS Avatar Upload Settings
// ==========================================

let currentEditStudentModuleId = null;

// ==========================================
// Student Portal Modules
// ==========================================
async function loadStudentModules() {
    const tbody = document.getElementById('student-modules-list');
    if (!tbody) return;
    try {
        const { data, error } = await db.from('student_portal_modules')
            .select('*')
            .order('display_order', { ascending: true });
        if (error) throw error;

        if (data && data.length > 0) {
            tbody.innerHTML = data.map(mod => `
                <tr data-id="${mod.id}" class="hover:bg-gray-50 transition-colors">
                    <td class="py-3 px-2 text-center drag-handle text-gray-400 hover:text-gray-600 cursor-grab">
                        <i class="fa-solid fa-grip-vertical"></i>
                    </td>
                    <td class="py-3 px-4 text-lg text-gray-600"><i class="${mod.icon}"></i></td>
                    <td class="py-3 px-4 font-bold text-gray-700">${mod.title}</td>
                    <td class="py-3 px-4 text-blue-600 underline truncate max-w-[200px]">${mod.url}</td>
                    <td class="py-3 px-4 text-center">
                        <span class="px-2 py-1 text-xs font-bold rounded-full ${mod.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}">
                            ${mod.is_active ? 'เปิด' : 'ปิด'}
                        </span>
                    </td>
                    <td class="py-3 px-4 text-center whitespace-nowrap">
                        <button onclick="editStudentModule('${mod.id}')" class="text-blue-600 hover:text-blue-800 font-bold px-2"><i class="fa-solid fa-pen-to-square"></i></button>
                        <button onclick="deleteStudentModule('${mod.id}')" class="text-red-600 hover:text-red-800 font-bold px-2"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `).join('');

            new Sortable(tbody, {
                handle: '.drag-handle',
                animation: 150,
                onEnd: async function (evt) {
                    const rows = evt.from.querySelectorAll('tr');
                    const updates = [];
                    rows.forEach((row, index) => {
                        const id = row.getAttribute('data-id');
                        if (id) updates.push({ id: id, display_order: index + 1 });
                    });
                    for (let u of updates) {
                        await db.from('student_portal_modules').update({ display_order: u.display_order }).eq('id', u.id);
                    }
                    loadStudentModules();
                }
            });
        } else {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center py-8 text-gray-400">ยังไม่มีระบบสำหรับนักเรียน</td></tr>';
        }
    } catch (err) {
        console.error(err);
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-red-500">Error: ${err.message}</td></tr>`;
    }
}

function clearStudentModuleForm() {
    document.getElementById('studentModuleForm').reset();
    document.getElementById('sm_id').value = '';
    document.getElementById('sm_icon_bg').value = '#3b82f6';
    document.getElementById('sm_icon_bg_text').value = '#3b82f6';
    document.getElementById('sm_icon_text').value = '#ffffff';
    document.getElementById('sm_icon_text_text').value = '#ffffff';
    currentEditStudentModuleId = null;
}

async function editStudentModule(id) {
    try {
        const { data, error } = await db.from('student_portal_modules').select('*').eq('id', id).single();
        if (error) throw error;
        document.getElementById('sm_id').value = data.id;
        document.getElementById('sm_module_key').value = data.module_key;
        document.getElementById('sm_title').value = data.title;
        document.getElementById('sm_description').value = data.description || '';
        document.getElementById('sm_icon').value = data.icon;
        document.getElementById('sm_icon_bg').value = data.icon_bg_color || '#3b82f6';
        document.getElementById('sm_icon_bg_text').value = data.icon_bg_color || '#3b82f6';
        document.getElementById('sm_icon_text').value = data.icon_text_color || '#ffffff';
        document.getElementById('sm_icon_text_text').value = data.icon_text_color || '#ffffff';
        document.getElementById('sm_url').value = data.url;
        document.getElementById('sm_is_active').checked = data.is_active;
        document.getElementById('sm_target_blank').checked = data.target_blank || false;
        document.getElementById('sm_display_order').value = data.display_order || 0;
        currentEditStudentModuleId = id;
    } catch (err) { Swal.fire('ผิดพลาด', err.message, 'error'); }
}

async function saveStudentModule(e) {
    e.preventDefault();
    const formData = {
        module_key: document.getElementById('sm_module_key').value.trim(),
        title: document.getElementById('sm_title').value.trim(),
        description: document.getElementById('sm_description').value.trim(),
        icon: document.getElementById('sm_icon').value.trim(),
        icon_bg_color: document.getElementById('sm_icon_bg_text').value.trim() || '#3b82f6',
        icon_text_color: document.getElementById('sm_icon_text_text').value.trim() || '#ffffff',
        url: document.getElementById('sm_url').value.trim(),
        is_active: document.getElementById('sm_is_active').checked,
        target_blank: document.getElementById('sm_target_blank').checked,
        display_order: parseInt(document.getElementById('sm_display_order').value) || 0
    };
    Swal.fire({ title: 'กำลังบันทึก...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        if (currentEditStudentModuleId) {
            const { error } = await db.from('student_portal_modules').update(formData).eq('id', currentEditStudentModuleId);
            if (error) throw error;
        } else {
            const { error } = await db.from('student_portal_modules').insert([formData]);
            if (error) throw error;
        }
        clearStudentModuleForm();
        loadStudentModules();
        Swal.fire({ icon: 'success', title: 'บันทึกสำเร็จ', timer: 1500, showConfirmButton: false });
    } catch (err) { Swal.fire('ผิดพลาด', err.message, 'error'); }
}

async function deleteStudentModule(id) {
    const { isConfirmed } = await Swal.fire({
        title: 'ยืนยันการลบ?',
        text: 'ระบบนี้จะหายไปจากหน้าของนักเรียนทันที',
        icon: 'warning', showCancelButton: true, confirmButtonColor: '#dc2626', confirmButtonText: 'ลบ'
    });
    if (isConfirmed) {
        const { error } = await db.from('student_portal_modules').delete().eq('id', id);
        if (error) Swal.fire('ผิดพลาด', error.message, 'error');
        else { loadStudentModules(); Swal.fire('ลบสำเร็จ', '', 'success'); }
    }
}

// ==========================================
// GAS Avatar Upload Settings
// ==========================================
async function loadGasAvatarSettings() {
    const { data, error } = await db.from('core_school_info').select('id, gas_avatar_api_url, gas_avatar_folder_id').single();
    if (error || !data) return;
    _schoolInfoId = data.id;
    if (data.gas_avatar_api_url) document.getElementById('inp_gas_avatar_url').value = data.gas_avatar_api_url;
    if (data.gas_avatar_folder_id) document.getElementById('inp_gas_avatar_folder').value = data.gas_avatar_folder_id;
}

async function saveGasAvatarSettings() {
    const apiUrl = document.getElementById('inp_gas_avatar_url').value.trim();
    const folderId = document.getElementById('inp_gas_avatar_folder').value.trim();
    const status = document.getElementById('gas-save-status');
    if (!apiUrl) return Swal.fire('แจ้งเตือน', 'กรุณากรอก GAS URL', 'warning');
    if (!_schoolInfoId) await loadGasAvatarSettings();
    if (!_schoolInfoId) return Swal.fire('ข้อผิดพลาด', 'ไม่พบข้อมูลโรงเรียนใน core_school_info', 'error');

    const { error } = await db.from('core_school_info').update({ gas_avatar_api_url: apiUrl, gas_avatar_folder_id: folderId || null }).eq('id', _schoolInfoId);
    if (error) return Swal.fire('เกิดข้อผิดพลาด', error.message, 'error');
    status.textContent = '✅ บันทึกแล้ว';
    status.classList.remove('hidden', 'text-red-500');
    status.classList.add('text-green-600');
    setTimeout(() => status.classList.add('hidden'), 3000);
}

// Sync color inputs สำหรับ Student Module
document.addEventListener('DOMContentLoaded', () => {
    const smBgColor = document.getElementById('sm_icon_bg');
    const smBgText = document.getElementById('sm_icon_bg_text');
    const smTextColor = document.getElementById('sm_icon_text');
    const smTextText = document.getElementById('sm_icon_text_text');
    if (smBgColor && smBgText) {
        smBgColor.addEventListener('input', () => { smBgText.value = smBgColor.value; });
        smBgText.addEventListener('input', () => { if (/^#[0-9A-Fa-f]{6}$/.test(smBgText.value)) smBgColor.value = smBgText.value; });
    }
    if (smTextColor && smTextText) {
        smTextColor.addEventListener('input', () => { smTextText.value = smTextColor.value; });
        smTextText.addEventListener('input', () => { if (/^#[0-9A-Fa-f]{6}$/.test(smTextText.value)) smTextColor.value = smTextText.value; });
    }
});