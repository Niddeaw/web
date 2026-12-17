// ==========================================
// super_admin_core.js (v2.5.1 — sync sidebar order)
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