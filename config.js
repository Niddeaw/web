// ==========================================
// config.js — ไฟล์ตั้งค่าส่วนกลางของระบบ WRK
// 🚀 v2.1 OPTIMIZED — ใช้ getSession() แทน getUser()
// ✅ v2.3 — RoleSync: ตรวจสอบ role จาก DB ทุกครั้ง (แก้ปัญหา Deputy → Admin)
// ==========================================

const SUPABASE_URL = 'https://scyyqsxbxokripljamzl.supabase.co';
const SUPABASE_KEY = 'sb_publishable_NvxGXPU6HqN6cIY9qWgrKA_gNzeAmf6';

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ==========================================
// ระบบสิทธิ์และบทบาท (Role & Permission) — มาตรฐานกลาง
// ==========================================
const WRK_ROLES = {
    ALLOWED: ['super_admin', 'admin', 'director', 'deputy', 'teacher', 'staff', 'office'],
    ADMIN: ['super_admin', 'admin', 'director', 'deputy'],
    TEACHER: ['teacher', 'staff'],
    OFFICE: ['office'],
    SETTINGS: ['super_admin', 'admin'],
};

// ==========================================
// ✅ Role catalog — ใช้ใน UI (Sidebar Editor)
// ==========================================
const WRK_ROLE_CATALOG = [
    { value: 'super_admin', label: 'Super Admin',      color: '#9333ea', icon: 'fa-crown' },
    { value: 'admin',       label: 'Admin',            color: '#2563eb', icon: 'fa-user-shield' },
    { value: 'director',    label: 'ผู้อำนวยการ',        color: '#0891b2', icon: 'fa-user-tie' },
    { value: 'deputy',      label: 'รองผู้อำนวยการ',    color: '#06b6d4', icon: 'fa-user-tie' },
    { value: 'teacher',     label: 'ครูผู้สอน',           color: '#e11d48', icon: 'fa-chalkboard-user' },
    { value: 'staff',       label: 'เจ้าหน้าที่',           color: '#f59e0b', icon: 'fa-user' },
    { value: 'office',      label: 'เจ้าหน้าที่สำนักงาน', color: '#10b981', icon: 'fa-briefcase' }
];

// ==========================================
// ฟังก์ชันตรวจสอบสิทธิ์
// ==========================================
function isAllowedRole(role) { return WRK_ROLES.ALLOWED.includes(role); }
function isAdminUser(role, isAdminMode) { return WRK_ROLES.ADMIN.includes(role) || isAdminMode === true; }
function isTeacherUser(role, hasClassrooms) { return WRK_ROLES.TEACHER.includes(role) || hasClassrooms === true; }
function isOfficeUser(role) { return WRK_ROLES.OFFICE.includes(role); }
function canManageSettings(role) { return WRK_ROLES.SETTINGS.includes(role); }
function requiresModulePermission(role) {
    return WRK_ROLES.TEACHER.includes(role) || WRK_ROLES.OFFICE.includes(role);
}

function requireAdmin(role, isAdminMode, customMessage = null) {
    if (!isAdminUser(role, isAdminMode)) {
        Swal.fire({
            icon: 'error',
            title: 'ไม่มีสิทธิ์',
            text: customMessage || 'เฉพาะผู้ดูแลระบบเท่านั้นที่สามารถดำเนินการนี้ได้',
            confirmButtonText: 'ตกลง'
        });
        return false;
    }
    return true;
}

// ==========================================
// 🔒 แจ้งเตือนเมื่อไม่มีสิทธิ์ แล้วกลับหน้าหลัก
// ==========================================
// หน้าที่ตั้ง body เป็น opacity-0 ไว้ ต้องให้มองเห็นตอนมี SweetAlert ไม่เช่นนั้นจะเป็นหน้าขาว
const _swalVisibleStyle = document.createElement('style');
_swalVisibleStyle.textContent = 'body.swal2-shown { opacity: 1 !important; }';
document.head.appendChild(_swalVisibleStyle);

async function denyPageAccess(message) {
    await Swal.fire({
        icon: 'error',
        title: 'ไม่มีสิทธิ์เข้าใช้งาน',
        text: message,
        confirmButtonText: 'กลับหน้าหลัก',
        backdrop: '#f1f5f9',          // ทึบ เพื่อบังเนื้อหาด้านหลัง
        allowOutsideClick: false,
        allowEscapeKey: false
    });
    window.location.replace('index.html');
}

async function hasModuleAccess(role, moduleId, userId) {
    if (WRK_ROLES.ADMIN.includes(role)) return true;
    if (WRK_ROLES.TEACHER.includes(role) || WRK_ROLES.OFFICE.includes(role)) {
        const { data, error } = await db
            .from('core_module_admins')
            .select('id')
            .eq('user_id', userId)
            .eq('module_id', moduleId)
            .maybeSingle();
        if (error) { console.error('Error checking module access:', error); return false; }
        return !!data;
    }
    return false;
}

// ==========================================
// ฟังก์ชันอัปเดต UI ตามสิทธิ์
// ==========================================
function applyVisibilityByRole(role, isAdminMode, elements = {}) {
    const isAdmin = isAdminUser(role, isAdminMode);
    const hasSettings = canManageSettings(role);

    const btnSettings = document.getElementById(elements.settingsBtn || 'btn-settings');
    if (btnSettings) btnSettings.classList.toggle('hidden', !hasSettings);

    const btnToggle = document.getElementById(elements.toggleBtn || 'btnToggleMode');
    if (btnToggle) {
        if (isAdmin) { btnToggle.classList.remove('hidden'); btnToggle.classList.add('flex'); }
        else { btnToggle.classList.add('hidden'); btnToggle.classList.remove('flex'); }
    }

    const btnAdminManager = document.getElementById(elements.adminManagerBtn || 'adminManagerBtn');
    if (btnAdminManager) btnAdminManager.classList.toggle('hidden', !isAdmin);
}

function updateToggleModeUI(role, isAdminMode, btnId = 'btnToggleMode') {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    if (btn.classList.contains('hidden')) return;

    if (isAdminMode) {
        btn.innerHTML = '<i class="fa-solid fa-chalkboard-user mr-1"></i> โหมดครู';
        btn.className = 'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100 transition-all';
    } else {
        btn.innerHTML = '<i class="fa-solid fa-user-shield mr-1"></i> โหมดแอดมิน';
        btn.className = 'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border bg-purple-50 text-purple-600 border-purple-200 hover:bg-purple-100 transition-all';
    }
}

// ==========================================
// 🚀 Auth Cache (5 นาที) — เพื่อลดการ query ซ้ำ
// ==========================================
const _AUTH_PERSONNEL_CACHE_KEY = 'wrk_auth_personnel_cache';
const _AUTH_PERSONNEL_TTL = 5 * 60 * 1000;

function _readPersonnelCache(userId) {
    try {
        const raw = sessionStorage.getItem(_AUTH_PERSONNEL_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed.userId !== userId) return null;
        if (!parsed.ts || Date.now() - parsed.ts > _AUTH_PERSONNEL_TTL) return null;
        return parsed.data;
    } catch (e) { return null; }
}

function _writePersonnelCache(userId, data) {
    try {
        sessionStorage.setItem(_AUTH_PERSONNEL_CACHE_KEY, JSON.stringify({
            userId, ts: Date.now(), data
        }));
    } catch (e) { }
}

// ==========================================
// ✅ ตรวจสอบสถานะบุคลากรสดๆ (ไม่ผ่าน cache)
// ==========================================
async function _checkPersonnelStatus(userId) {
    try {
        const { data, error } = await db
            .from('core_personnel')
            .select('personnel_status')
            .eq('id', userId)
            .maybeSingle();

        if (error) {
            console.warn('checkPersonnelStatus error:', error);
            return null;
        }
        if (!data) return null;
        return data.personnel_status || 'ปกติ';
    } catch (e) {
        console.error('checkPersonnelStatus exception:', e);
        return null;
    }
}

// ==========================================
// ✅ [v2.3] ตรวจสอบ role สดๆ จาก DB (ไม่ผ่าน cache)
//    แก้ปัญหา: role เปลี่ยนใน DB แต่ sessionStorage ยังเก็บค่าเก่า
//    เช่น Deputy → แสดงเป็น Admin
// ==========================================
async function _checkPersonnelRoleFresh(userId) {
    try {
        const { data, error } = await db
            .from('core_personnel')
            .select('role')
            .eq('id', userId)
            .maybeSingle();

        if (error) {
            console.warn('[RoleSync] checkPersonnelRole error:', error);
            return null;
        }
        return data?.role || null;
    } catch (e) {
        console.error('[RoleSync] checkPersonnelRole exception:', e);
        return null;
    }
}

function clearAuthPersonnelCache() {
    try { sessionStorage.removeItem(_AUTH_PERSONNEL_CACHE_KEY); } catch (e) { }
}

// ==========================================
// 🔒 Module Guard — ตรวจว่าหน้าปัจจุบันเป็นของโมดูลที่ปิดอยู่หรือไม่
//    จับคู่จากชื่อไฟล์หน้าเว็บ กับ core_system_modules.url
//    คืนชื่อโมดูล (ถ้าปิดอยู่) หรือ null (ถ้าเปิด/ไม่ใช่หน้าโมดูล/โหลดไม่ได้)
// ==========================================
function _pageBasename(u) {
    if (!u) return '';
    try {
        let p = String(u).trim().split('#')[0].split('?')[0];
        p = p.replace(/^https?:\/\/[^/]+/i, '');
        const seg = p.split('/').filter(Boolean).pop() || '';
        return seg.toLowerCase();
    } catch (e) { return ''; }
}

async function _isCurrentPageModuleDisabled() {
    try {
        const page = _pageBasename(window.location.pathname);
        if (!page || page === 'index.html' || page === 'login.html') return null;

        const { data, error } = await db
            .from('core_system_modules')
            .select('module_name, url, is_active');
        if (error || !data) return null;                 // โหลดไม่ได้ → ปล่อยผ่าน (fail-open)

        const matches = data.filter(m => _pageBasename(m.url) === page);
        if (matches.length === 0) return null;           // ไม่ใช่หน้าโมดูล
        if (matches.some(m => m.is_active !== false)) return null;  // มีอย่างน้อย 1 โมดูลที่ยังเปิด
        return matches[0].module_name || page;
    } catch (e) {
        console.warn('module guard error:', e);
        return null;
    }
}

// ==========================================
// 🚀 checkSessionAndRole — ตรวจสอบ session และ role
//    ✅ v2.2: เพิ่มการ Set Global User/Profile (แก้ปัญหาแจ้งเตือนไม่ขึ้น)
//    ✅ v2.3: RoleSync — bypass cache, verify role from DB ทุกครั้ง
// ==========================================
async function checkSessionAndRole(moduleName = 'system', allowedRoles = null) {
    const t0 = performance.now();

    // ✅ 1) ใช้ getSession() อ่านจาก localStorage — ไม่ต้อง round-trip
    let user;
    try {
        const { data: { session } } = await db.auth.getSession();
        user = session?.user || null;
    } catch (e) {
        console.warn('getSession error:', e);
        user = null;
    }

    if (!user) {
        window.location.href = 'login.html';
        return null;
    }

    // ==========================================
    // ✅ [ใหม่] 2) ตรวจสอบสถานะบุคลากร "สด" ทุกครั้ง (ไม่ใช้ cache)
    //     เพื่อให้การเปลี่ยนสถานะมีผลทันที
    // ==========================================
    // query เดียว ได้ทั้งข้อมูล สถานะ และ role ล่าสุด (เดิม 3 รอบ)
    const { data: fresh, error: pErr } = await db
        .from('core_personnel')
        .select('id, prefix, first_name, last_name, role, email, avatar_url, position, academic_standing, department, personnel_status')
        .eq('id', user.id)
        .maybeSingle();
    const personnel = fresh || (pErr ? _readPersonnelCache(user.id) : null);
    if (fresh) _writePersonnelCache(user.id, fresh);
    const liveStatus = personnel?.personnel_status || 'ปกติ';
    const BLOCKED_LOGIN_STATUSES = ['เกษียณอายุ', 'ย้าย', 'ลาออก'];

    if (BLOCKED_LOGIN_STATUSES.includes(liveStatus)) {
        const statusLabels = {
            'เกษียณอายุ': 'เกษียณอายุ',
            'ย้าย': 'ย้ายสถานศึกษา',
            'ลาออก': 'ลาออก'
        };
        const statusColors = {
            'เกษียณอายุ': '#f97316',
            'ย้าย': '#3b82f6',
            'ลาออก': '#ef4444'
        };

        // ล้าง session + cache ทันที
        try { localStorage.removeItem('activeMode'); } catch (e) { }
        clearAuthPersonnelCache();
        await db.auth.signOut();

        await Swal.fire({
            icon: 'error',
            title: 'ไม่สามารถเข้าใช้งานได้',
            html: `
                <div style="text-align:center">
                    <div style="display:inline-flex;align-items:center;gap:6px;background:${statusColors[liveStatus]}20;color:${statusColors[liveStatus]};padding:6px 14px;border-radius:9999px;font-weight:700;font-size:13px;margin-bottom:12px;">
                        <span style="width:8px;height:8px;border-radius:50%;background:${statusColors[liveStatus]};"></span>
                        สถานะ: ${statusLabels[liveStatus]}
                    </div>
                    <p style="font-size:14px;color:#475569;margin:0 0 6px;">บัญชีของคุณไม่สามารถเข้าใช้งานระบบได้</p>
                    <p style="font-size:12px;color:#94a3b8;margin:0;">กรุณาติดต่อผู้ดูแลระบบหากมีข้อผิดพลาด</p>
                </div>
            `,
            confirmButtonText: 'กลับหน้า Login',
            confirmButtonColor: '#dc2626',
            allowOutsideClick: false,
            allowEscapeKey: false
        });

        window.location.replace('login.html');
        return null;
    }

    if (!personnel) {
        await Swal.fire('ไม่พบข้อมูล', 'กรุณาติดต่อผู้ดูแลระบบ', 'error');
        window.location.href = 'login.html';
        return null;
    }

    const role = personnel.role;
    const allowed = allowedRoles || WRK_ROLES.ALLOWED;

    if (!allowed.includes(role)) {
        await Swal.fire({
            icon: 'warning',
            title: 'ไม่มีสิทธิ์เข้าใช้งาน',
            text: `บทบาท "${role}" ไม่มีสิทธิ์ใช้งานระบบ ${moduleName}`,
            confirmButtonText: 'ตกลง',
            allowOutsideClick: false,
            allowEscapeKey: false
        });
        window.location.href = 'index.html';
        return null;
    }

    const isAdmin = WRK_ROLES.ADMIN.includes(role);
    const isTeacher = WRK_ROLES.TEACHER.includes(role);
    const isOffice = WRK_ROLES.OFFICE.includes(role);

    // ✅ บล็อกการเข้าหน้าโมดูลที่ถูกปิดใช้งาน
    if (role !== 'super_admin') {
        const blocked = await _isCurrentPageModuleDisabled();
        if (blocked) {
            await Swal.fire({
                icon: 'info',
                title: 'ระบบปิดใช้งานชั่วคราว',
                text: `ระบบ "${blocked}" ปิดปรับปรุงชั่วคราว`,
                confirmButtonText: 'กลับหน้าหลัก',
                allowOutsideClick: false,
                allowEscapeKey: false
            });
            window.location.href = 'index.html';
            return null;
        }
    }

    // ==========================================
    // ✅ เก็บข้อมูลไว้ใน Global Scope
    // ==========================================
    window.currentUserRole = role;
    window.currentProfile = personnel;
    window.currentUser = user;
    window.CURRENT_USER = { auth: user, personnel };   // backward-compat กับโค้ดที่เคยใช้ role_permissions_patch.js

    console.log(`⚡ [checkSessionAndRole] ${moduleName}: ${Math.round(performance.now() - t0)} ms (role=${role})`);

    return {
        user,
        personnel,
        role,
        isAdmin,
        isTeacher,
        isOffice,
        isAdminMode: isAdmin
    };
}

// ==========================================
// Global Sticky Footer
// ==========================================
function injectGlobalFooter() {
    if (document.getElementById('wrk-global-footer')) return;
    const footer = document.createElement('footer');
    footer.id = 'wrk-global-footer';
    footer.className = 'fixed bottom-0 left-0 w-full bg-white/80 backdrop-blur-md border-t border-gray-200 py-2.5 z-40 text-center shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]';
    footer.innerHTML = `
        <p class="text-[11px] md:text-xs text-gray-500 font-medium leading-relaxed">
            &copy; 2026 ออกแบบและพัฒนาโดย : <span class="text-blue-600 font-bold">นายจิรศักดิ์ จิรสาโรช</span> <span class="hidden sm:inline">|</span><br class="sm:hidden"> <i class="fa-solid fa-phone text-gray-400 mx-1"></i> 080-6393969
        </p>
    `;
    document.body.appendChild(footer);

    const style = document.createElement('style');
    style.innerHTML = `
        body, main, #main-content { padding-bottom: 75px !important; }
        .overflow-y-auto { padding-bottom: 75px !important; }
        @media (min-width: 640px) {
            body, main, #main-content, .overflow-y-auto { padding-bottom: 50px !important; }
        }
    `;
    document.head.appendChild(style);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectGlobalFooter);
else injectGlobalFooter();

// ==========================================
// Global Helpdesk Button
// ==========================================
function injectHelpdeskButton() {
    if (document.getElementById('wrk-helpdesk-fab')) return;
    const fab = document.createElement('div');
    fab.id = 'wrk-helpdesk-fab';
    fab.className = 'fixed bottom-16 right-6 z-[100]';
    fab.innerHTML = `
        <button onclick="window.location.href='helpdesk_user.html'" title="แจ้งปัญหา / ติดต่อแอดมิน"
            class="bg-blue-600/90 backdrop-blur-sm hover:bg-blue-700 text-white rounded-full w-14 h-14 flex items-center justify-center shadow-[0_8px_16px_rgba(37,99,235,0.3)] hover:shadow-[0_12px_20px_rgba(37,99,235,0.4)] transition-all duration-300 hover:scale-105 group relative border border-blue-400/30">
            <i class="fa-solid fa-headset text-2xl"></i>
        </button>
    `;
    document.body.appendChild(fab);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectHelpdeskButton);
else injectHelpdeskButton();

// ==========================================
// Log การเข้าใช้งาน
// ==========================================
async function logUserAction(action, module) {
    try {
        const { data: { session } } = await db.auth.getSession();
        if (!session) return;
        await db.from('core_access_logs').insert([{
            user_id: session.user.id,
            action: action,
            module: module,
            user_agent: navigator.userAgent
        }]);
    } catch (error) { console.error("Failed to save log:", error); }
}

// ==========================================
// Exports
// ==========================================
window.WRK_ROLES             = WRK_ROLES;
window.WRK_ROLE_CATALOG      = WRK_ROLE_CATALOG;
window.isAllowedRole         = isAllowedRole;
window.isAdminUser           = isAdminUser;
window.isTeacherUser         = isTeacherUser;
window.isOfficeUser          = isOfficeUser;
window.canManageSettings     = canManageSettings;
window.requiresModulePermission = requiresModulePermission;
window.requireAdmin          = requireAdmin;
window.denyPageAccess        = denyPageAccess;
window.hasModuleAccess       = hasModuleAccess;
window.applyVisibilityByRole = applyVisibilityByRole;
window.updateToggleModeUI    = updateToggleModeUI;
window.checkSessionAndRole   = checkSessionAndRole;
window.logUserAction         = logUserAction;
window.db                    = db;
window.clearAuthPersonnelCache = clearAuthPersonnelCache;

// ✅ Global logout alias
window.logout = function () {
    if (typeof handleLogout === 'function') return handleLogout();
    Swal.fire({
        title: 'ออกจากระบบ?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        confirmButtonText: 'ออกจากระบบ',
        cancelButtonText: 'ยกเลิก'
    }).then(async (result) => {
        if (result.isConfirmed) {
            try { localStorage.removeItem('activeMode'); } catch (e) {}
            clearAuthPersonnelCache();
            await db.auth.signOut();
            window.location.replace('login.html');
        }
    });
};

// ==========================================
// ✅ Real-time cache invalidation ข้าม tab
// ==========================================
if (typeof BroadcastChannel !== 'undefined') {
    try {
        const _authSyncChannel = new BroadcastChannel('wrk_auth_sync');
        _authSyncChannel.addEventListener('message', (e) => {
            if (e.data?.type === 'cache_clear' && e.data.userId === window.currentUser?.id) {
                clearAuthPersonnelCache();
                // force reload เพื่อตรวจสถานะใหม่
                window.location.reload();
            }
        });
    } catch (e) { console.warn('BroadcastChannel not available:', e); }
}

// ✅ Export helper ให้หน้าอื่นเรียกใช้ได้
window.checkPersonnelStatus = _checkPersonnelStatus;
window.checkPersonnelRoleFresh = _checkPersonnelRoleFresh;

// ==========================================
// 🔐 Role guards (รวมจาก role_permissions_patch.js)
// ⚠️ เป็นแค่ UX ฝั่ง client — ต้องมี RLS/RPC บน Supabase ด้วยเสมอ
// ==========================================
window.isSuperAdmin = () => window.currentUserRole === 'super_admin';
window.roleLabelTH = (r) => WRK_ROLE_CATALOG.find(x => x.value === r)?.label || r || '-';

function _wrapOnce(name, guard) {
    const orig = window[name];
    if (typeof orig !== 'function' || orig.__wrapped) return;
    const wrapped = function (...args) {
        const blocked = guard.apply(this, args);
        return blocked !== undefined ? blocked : orig.apply(this, args);
    };
    wrapped.__wrapped = true;
    window[name] = wrapped;
}

function _supervisionSelector() {
    return ['#btnSubmitPlan', '#btn-submit-plan', '#btn-submit-teaching-plan', '#submitPlanBtn',
        'button[data-action="submit-plan"]', 'form#supervisionPlanForm', 'form[data-supervision-plan]',
        'form[data-teaching-plan]', '#plan-submit-section', '.btn-submit-plan',
        'button[type="submit"][name*="plan"]', 'button[type="submit"][id*="plan"]'].join(',');
}

function _applyRoleGuards() {
    const role = window.currentUserRole;
    if (!isSuperAdmin()) {
        document.querySelectorAll('[data-super-admin-only]').forEach(el => { el.style.display = 'none'; });
    }
    // ซ่อนปุ่ม "ส่งแผนการสอน" สำหรับผู้นิเทศ (deputy / director)
    if (!['deputy', 'director'].includes(role)) return;
    const sel = _supervisionSelector();
    const isPage = /supervis|teaching|lesson|plan|inspect|นิเทศ|แผน/i.test(location.pathname)
        || document.body?.dataset?.supervisionPage === 'true' || document.querySelector(sel);
    if (!isPage) return;
    document.querySelectorAll(sel).forEach(el => { el.style.display = 'none'; });
    if (document.getElementById('supervisor-notice')) return;
    const n = document.createElement('div');
    n.id = 'supervisor-notice';
    n.className = 'bg-amber-50 border border-amber-300 text-amber-800 rounded-xl p-4 text-sm flex items-start gap-2 mb-4';
    n.innerHTML = `<i class="fa-solid fa-shield-halved mt-0.5"></i><div>คุณคือ <b>${role === 'deputy' ? 'รองผู้อำนวยการ' : 'ผู้อำนวยการ'}</b> (ผู้นิเทศการสอน) — ระบบซ่อนปุ่มส่งแผนการสอนไว้ เนื่องจากเป็นหน้าที่ของครูผู้สอน</div>`;
    (document.querySelector('main, .d-main, #app') || document.body).prepend(n);
}

function _initRoleGuards() {
    _wrapOnce('manageModuleAdmins', () => {
        if (!isSuperAdmin()) return Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้นที่กำหนดสิทธิ์ Module Admin ได้', 'warning');
    });
    _wrapOnce('savePersonnel', (e) => {
        const r = document.getElementById('p_role')?.value;
        if (!isSuperAdmin() && ['admin', 'super_admin'].includes(r)) {
            e?.preventDefault?.();
            return Swal.fire('ไม่มีสิทธิ์', 'คุณไม่สามารถกำหนดสิทธิ์เป็น Admin หรือ Super Admin ได้', 'warning');
        }
    });
    let tries = 0;
    const t = setInterval(() => {                       // รอ checkSessionAndRole ตั้ง role เสร็จ
        if (window.currentUserRole) { clearInterval(t); _applyRoleGuards(); }
        else if (++tries > 40) clearInterval(t);
    }, 300);
}
window.addEventListener('load', () => setTimeout(_initRoleGuards, 300));

console.log('✅ config.js loaded (v2.4 — getSession + cache + RoleSync + role guards merged)');

// ==========================================
// 👋 SweetAlert ต้อนรับหลังเข้าสู่ระบบ (แสดงครั้งเดียว ปิดอัตโนมัติ)
// ==========================================
window.showWelcome = function ({ name, lines = [], avatar }) {
    try {
        if (!sessionStorage.getItem('wrk_welcome')) return;
        sessionStorage.removeItem('wrk_welcome');
    } catch (e) { return; }

    const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    let url = avatar || '';
    const drive = url.match(/drive\.google\.com\/(?:file\/d\/|.*[?&]id=)([\w-]{10,})/);
    if (drive) url = `https://lh3.googleusercontent.com/d/${drive[1]}=w300`;
    const fallback = `https://ui-avatars.com/api/?size=240&background=dcecff&color=2679c9&name=${encodeURIComponent(name)}`;

    Swal.fire({
        html: `
            <img src="${esc(url || fallback)}" data-fallback="${esc(fallback)}" alt="รูปโปรไฟล์" referrerpolicy="no-referrer"
                 onerror="this.onerror=null;this.src=this.dataset.fallback"
                 style="width:120px;height:150px;border-radius:10%;object-fit:cover;margin:0 auto 16px;border:4px solid #dcecff">
            <div style="font-size:20px;font-weight:700;color:#1e3a8a">ยินดีต้อนรับ</div>
            <div style="font-size:18px;font-weight:600;margin:4px 0">${esc(name)}</div>
            ${lines.filter(Boolean).map(t => `<div style="font-size:14px;color:#64748b">${esc(t)}</div>`).join('')}`,
        timer: 5000,
        timerProgressBar: true,
        showConfirmButton: false
    });
};