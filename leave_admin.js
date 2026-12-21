// ============================================================
// leave_admin.js — ระบบการลา (ฝ่ายบริหาร) ฉบับสมบูรณ์ [PATCHED]
// - รองรับ submitted_date และ approved_date
// - viewLeave แสดงข้อมูลการลาทั้งหมด + สถานะรับทราบ
// - การอัปโหลดหลักฐาน (evidence) สำหรับลา >= 3 วัน
// - ระบบจัดการวันหยุดของโรงเรียน (เฉพาะ Super Admin)
// - ✅ PATCH: loadSystemSettings() merge กับ default + auto-fix
// - ✅ PATCH: saveSystemSettings() ใช้ upsert แทน update
// - ✅ PATCH: loadDashboardStats() fallback แทน throw
// - ✅ NEW: WRKModuleAdmin bootstrap + sync + onSidebarRendered
// ============================================================

// ==========================================
// 🚀 Bootstrap Module Admin (ต้องอยู่ก่อน init)
// ==========================================
if (typeof WRKModuleAdmin !== 'undefined') {
    WRKModuleAdmin.bootstrap('leave', 'leave_auth_cache', 'isLeaveModuleAdmin');
}

let currentUser = null;
let currentProfile = null;
let currentUserId = null;
let currentUserRole = '';
let isAdminMode = false;
let isModuleAdmin = false;
let dataTable = null;
let systemSettings = null;
let allLeavesData = [];
let allPersonnelData = [];
let attendanceDataTable = null;
let allAttendanceData = [];
let academicPersonnelId = null;
window.academicPersonnelId = null;
let hrDeputyPersonnelId = null;          // รองผู้อำนวยการกลุ่มบริหารงานบุคลากร
window.hrDeputyPersonnelId = null;
let activeQuickFilter = null;            // null | 'deputy' | 'director'

// ==========================================
// ✅ [PHOTO v2] Avatar helpers + Hover Zoom + Click Lightbox
// ==========================================
function resolvePersonnelAvatar(p, size = 200) {
    if (!p) return '';
    const url = p.avatar_url || p.avatar_staff_url || p.avatar_students_url || '';
    if (url && typeof window.normalizeGoogleDriveUrl === 'function') {
        try { return window.normalizeGoogleDriveUrl(url, size) || url; } catch (e) { }
    }
    return url;
}

// ✅ Inject CSS + Lightbox Modal ครั้งเดียว (ไม่ต้องแก้ HTML)
function _ensureAvatarZoomAssets() {
    // ---- CSS ----
    if (!document.getElementById('wrk-avatar-zoom-style')) {
        const style = document.createElement('style');
        style.id = 'wrk-avatar-zoom-style';
        style.textContent = `
            .wrk-avatar-zoomable {
                cursor: zoom-in !important;
                transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
            }
            .wrk-avatar-zoomable:hover {
                transform: scale(1.07);
                box-shadow: 0 8px 22px rgba(37, 99, 235, .28);
                border-color: #6366f1 !important;
            }
            .wrk-avatar-zoomable::after {
                content: '\\f00e';
                font-family: "Font Awesome 6 Free";
                font-weight: 900;
                position: absolute;
                right: -2px;
                bottom: -2px;
                width: 20px;
                height: 20px;
                border-radius: 50%;
                background: #4f46e5;
                color: #fff;
                font-size: 9px;
                display: flex;
                align-items: center;
                justify-content: center;
                border: 2px solid #fff;
                box-shadow: 0 2px 6px rgba(0,0,0,.2);
                opacity: .9;
            }
            #wrkAvatarHoverPreview {
                position: fixed;
                z-index: 9998;
                pointer-events: none;
                opacity: 0;
                transform: scale(.92);
                transition: opacity .16s ease, transform .16s ease;
            }
            #wrkAvatarHoverPreview.show {
                opacity: 1;
                transform: scale(1);
            }
            #wrkAvatarHoverPreview img {
                width: 210px;
                height: 210px;
                object-fit: cover;
                border-radius: 18px;
                border: 4px solid #fff;
                box-shadow: 0 16px 40px rgba(15,23,42,.35);
                background: #f1f5f9;
            }
            #wrkAvatarHoverPreview .wrk-hover-cap {
                margin-top: 6px;
                background: rgba(15,23,42,.85);
                color: #fff;
                font-size: 11px;
                font-weight: 700;
                padding: 4px 10px;
                border-radius: 999px;
                text-align: center;
                max-width: 210px;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
        `;
        document.head.appendChild(style);
    }

    // ---- Hover Preview Element ----
    if (!document.getElementById('wrkAvatarHoverPreview')) {
        const hover = document.createElement('div');
        hover.id = 'wrkAvatarHoverPreview';
        hover.innerHTML = `<img id="wrkAvatarHoverImg" src="" alt=""><div class="wrk-hover-cap" id="wrkAvatarHoverCap"></div>`;
        document.body.appendChild(hover);
    }

    // ---- Lightbox Modal ----
    if (!document.getElementById('wrkAvatarLightboxModal')) {
        const modal = document.createElement('div');
        modal.id = 'wrkAvatarLightboxModal';
        modal.className = 'fixed inset-0 z-[9999] hidden items-center justify-center p-4';
        modal.innerHTML = `
            <div class="absolute inset-0 bg-slate-900/75 backdrop-blur-sm" onclick="window.closeAvatarLightbox()"></div>
            <div class="relative bg-white rounded-3xl shadow-2xl z-10 w-full max-w-sm overflow-hidden flex flex-col">
                <div class="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-indigo-600 to-purple-600 text-white">
                    <h3 class="font-bold text-base flex items-center gap-2"><i class="fas fa-user-circle"></i> รูปประจำตัวบุคลากร</h3>
                    <button onclick="window.closeAvatarLightbox()" class="w-8 h-8 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center transition">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="p-6 flex flex-col items-center bg-slate-50">
                    <img id="wrkAvatarLightboxImg" src="" alt="" class="w-64 h-64 object-cover rounded-full border-4 border-white shadow-xl bg-white">
                    <div id="wrkAvatarLightboxName" class="mt-4 font-bold text-slate-800 text-lg text-center"></div>
                    <div id="wrkAvatarLightboxPos" class="text-sm text-slate-500 text-center mt-0.5"></div>
                </div>
                <div class="px-5 py-3 border-t border-slate-100 bg-white flex justify-end">
                    <button onclick="window.closeAvatarLightbox()" class="px-6 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-sm transition">ปิด</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
}

// ✅ Data store for each bar
window._wrkAvatarData = window._wrkAvatarData || {};

window.openAvatarLightbox = function (prefix) {
    const data = (window._wrkAvatarData || {})[prefix];
    if (!data || !data.url) return;
    _ensureAvatarZoomAssets();
    const modal = document.getElementById('wrkAvatarLightboxModal');
    const img = document.getElementById('wrkAvatarLightboxImg');
    const nameEl = document.getElementById('wrkAvatarLightboxName');
    const posEl = document.getElementById('wrkAvatarLightboxPos');

    img.src = data.url;
    img.onerror = function () {
        this.onerror = null;
        this.src = data.fallbackUrl || data.url;
    };
    nameEl.textContent = data.fullName || '-';
    posEl.textContent = data.position || '-';

    modal.classList.remove('hidden');
    modal.classList.add('flex');
};

window.closeAvatarLightbox = function () {
    const modal = document.getElementById('wrkAvatarLightboxModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
};

// ปิด Lightbox ด้วย ESC
document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
        window.closeAvatarLightbox();
        const hover = document.getElementById('wrkAvatarHoverPreview');
        if (hover) hover.classList.remove('show');
    }
});

function setPersonnelPhotoBar(prefix, personnel) {
    const avatarEl = document.getElementById(`${prefix}PersonnelAvatar`);
    const nameEl = document.getElementById(`${prefix}PersonnelName`);
    const positionEl = document.getElementById(`${prefix}PersonnelPosition`);
    if (!avatarEl) return;

    _ensureAvatarZoomAssets();

    const p = personnel || {};
    const fullName = `${p.prefix || ''}${p.first_name || ''} ${p.last_name || ''}`.trim();
    const position = [p.position, p.department].filter(Boolean).join(' · ') || '-';
    const initial = (p.first_name || '?').charAt(0).toUpperCase();

    const thumbUrl = resolvePersonnelAvatar(p, 200);
    const largeUrl = resolvePersonnelAvatar(p, 800);

    // เก็บข้อมูลสำหรับ Lightbox/Hover
    window._wrkAvatarData[prefix] = {
        url: largeUrl || thumbUrl,
        fallbackUrl: thumbUrl,
        fullName: fullName || 'ไม่ระบุชื่อ',
        position
    };

    if (nameEl) nameEl.textContent = fullName || 'ไม่ระบุชื่อ';
    if (positionEl) positionEl.textContent = position;

    // เคลียร์ class/event เก่า
    avatarEl.classList.remove('wrk-avatar-zoomable');
    avatarEl.style.position = 'relative';
    avatarEl.onclick = null;
    avatarEl.onmouseenter = null;
    avatarEl.onmouseleave = null;
    avatarEl.title = '';

    if (thumbUrl) {
        const safeName = fullName.replace(/"/g, '&quot;');
        const safeInit = initial.replace(/'/g, "\\'");
        avatarEl.innerHTML = `<img src="${thumbUrl}" alt="${safeName}" class="w-full h-full object-cover" referrerpolicy="no-referrer" onerror="this.onerror=null; this.parentElement.textContent='${safeInit}'; this.parentElement.classList.remove('wrk-avatar-zoomable');">`;

        // ✅ เปิด zoom effect
        avatarEl.classList.add('wrk-avatar-zoomable');
        avatarEl.title = 'คลิกเพื่อดูรูปขนาดใหญ่';

        // ✅ Hover Preview
        avatarEl.onmouseenter = function () {
            const data = window._wrkAvatarData[prefix];
            if (!data || !data.url) return;
            const hover = document.getElementById('wrkAvatarHoverPreview');
            const hImg = document.getElementById('wrkAvatarHoverImg');
            const hCap = document.getElementById('wrkAvatarHoverCap');
            if (!hover || !hImg) return;

            hImg.src = data.url;
            hCap.textContent = data.fullName || '';
            hover.classList.add('show');

            const rect = avatarEl.getBoundingClientRect();
            const prevW = 210;
            const prevH = 256; // 210 img + caption
            let left = rect.right + 12;
            let top = rect.top + (rect.height / 2) - (prevH / 2);

            if (left + prevW > window.innerWidth - 10) {
                left = Math.max(10, rect.left - prevW - 12);
            }
            if (top < 10) top = 10;
            if (top + prevH > window.innerHeight - 10) {
                top = Math.max(10, window.innerHeight - prevH - 10);
            }

            hover.style.left = left + 'px';
            hover.style.top = top + 'px';
        };

        avatarEl.onmouseleave = function () {
            const hover = document.getElementById('wrkAvatarHoverPreview');
            if (hover) hover.classList.remove('show');
        };

        // ✅ Click → Lightbox
        avatarEl.onclick = function (e) {
            e.stopPropagation();
            const hover = document.getElementById('wrkAvatarHoverPreview');
            if (hover) hover.classList.remove('show');
            window.openAvatarLightbox(prefix);
        };
    } else {
        avatarEl.textContent = initial;
        delete window._wrkAvatarData[prefix];
    }
}

// ==========================================
// ✅ NEW: Default Leave Settings
// ==========================================
function getDefaultLeaveSettings() {
    return {
        fiscal_year: (new Date().getFullYear() + 543).toString(),
        eval_round: '1',
        sign_leave_admin: '',
        gas_url: '',
        slide_template_id: '',
        pdf_folder_id: '',
        signature_folder_id: '',
        evidence_folder_id: ''
    };
}

// ==========================================
// ✅ ปุ่มนำทาง — leave_admin
// ==========================================
window.refreshNavButtons = function () {
    const role = window.currentUserRole || sessionStorage.getItem('wrk_leave_role') || '';
    const isModuleAdminCached = isModuleAdmin
        || (typeof WRKModuleAdmin !== 'undefined' && WRKModuleAdmin.has('leave'))
        || sessionStorage.getItem('wrk_leave_is_module_admin') === '1';
    const allowedRoles = ['super_admin', 'admin', 'director', 'deputy'];
    const canSee = allowedRoles.includes(role) || isModuleAdminCached;

    if (canSee) {
        document.getElementById('btnNavTeacher')?.classList.remove('hidden');
        document.getElementById('btnNavDeptHead')?.classList.remove('hidden');
    }

    // ✅ ผู้อำนวยการ: ซ่อนปุ่มหัวหน้ากลุ่มสาระฯ
    if (role === 'director') {
        const btn = document.getElementById('btnNavDeptHead');
        if (btn) { btn.classList.add('hidden'); btn.style.display = 'none'; }
    }
};

// ==========================================
// Helper: ตรวจสอบการรับทราบของหัวหน้ากลุ่มสาระฯ
// ==========================================
function needsHeadAck(l) {
    if (typeof window.needsHeadAckByDept === 'function') {
        return window.needsHeadAckByDept(l, window.allDeptHeads);
    }
    const dept = l.core_personnel?.department;
    if (!dept) return false;
    const head = (window.allDeptHeads || []).find(h => h.department_name === dept);
    if (!head) return false;
    if (head.personnel_id === l.personnel_id) return false;
    return true;
}

function needsAcademicAck(l) {
    if (typeof window.needsAcademicAckByLeave === 'function') {
        return window.needsAcademicAckByLeave(l, window.allDeptHeads);
    }
    return false;
}

function getHeadAckStatus(l) {
    if (needsAcademicAck(l)) {
        return { icon: '—', color: 'slate', label: 'ไม่ต้องรับทราบ (หัวหน้ากลุ่มฯ)' };
    }
    if (l.ack_head) return { icon: '✅', color: 'emerald', label: 'รับทราบแล้ว' };
    if (!needsHeadAck(l)) return { icon: '—', color: 'slate', label: 'ไม่ต้องรับทราบ' };
    return { icon: '⏳', color: 'amber', label: 'รอรับทราบ' };
}

function getAcademicAckStatus(l) {
    if (!needsAcademicAck(l)) return null;
    if (l.ack_academic) return { icon: '✅', color: 'emerald', label: 'รับทราบแล้ว' };
    return { icon: '⏳', color: 'amber', label: 'รอรับทราบ' };
}

// ==========================================
// INIT
// ==========================================
$(document).ready(async function () {
    Swal.fire({ title: 'กำลังตรวจสอบสิทธิ์...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });

    try {
        const session = await checkSessionAndRole('leave_admin');
        if (!session) { Swal.close(); return; }

        const { user, personnel, role, isAdmin } = session;
        currentUser = user;
        currentProfile = personnel;
        currentUserId = user.id;
        currentUserRole = role;
        isAdminMode = isAdmin;

        window.currentUser = user;
        window.currentProfile = personnel;
        window.currentUserId = user.id;
        window.currentUserRole = role;

        isModuleAdmin = await hasModuleAccess(role, 'leave', user.id);

        // ✅ Sync WRKModuleAdmin → sidebar รู้จัก leave (rerender=true เพื่อให้เมนู settings แสดงทันที)
        if (typeof WRKModuleAdmin !== 'undefined') {
            WRKModuleAdmin.sync('leave', isModuleAdmin, true);
        }
        window.isModuleAdmin = isModuleAdmin;

        sessionStorage.setItem('wrk_leave_role', role);
        sessionStorage.setItem('wrk_leave_is_module_admin', isModuleAdmin ? '1' : '0');

        if (!isAdmin && !isModuleAdmin && role !== 'director') {
            // ✅ แสดงหน้าก่อน (กันหน้าขาวจาก opacity-0) และปิด Swal "กำลังตรวจสอบสิทธิ์"
            document.getElementById('mainBody')?.classList.replace('opacity-0', 'opacity-100');
            Swal.close();
            await Swal.fire({
                icon: 'warning',
                title: 'ไม่มีสิทธิ์เข้าใช้งาน',
                text: 'หน้านี้สำหรับผู้ดูแลระบบการลาเท่านั้น',
                confirmButtonText: 'ตกลง',
                allowOutsideClick: false,
                allowEscapeKey: false
            });
            // กลับไปหน้า router (leave.html) เพื่อส่งไปหน้าที่ตรงกับสิทธิ์
            window.location.replace('leave.html');
            return;
        }

        await logUserAction('เข้าสู่ระบบจัดการการลา (Admin)', 'leave');

        const [_, deptHeads] = await Promise.all([
            loadPersonnelSearch(),
            db.from('core_department_heads').select('personnel_id, department_id, department_name')
                .then(({ data }) => data || [])
                .catch(err => { console.warn('loadDeptHeads error:', err); return []; }),
            loadSystemSettings()
        ]);
        window.allDeptHeads = deptHeads;

        try {
            const { data: school } = await db.from('core_school_info').select('deputy_academic, deputy_hr').single();

            // ✅ หา personnel_id ของรองผู้อำนวยการกลุ่มบริหารงานบุคลากร
            if (school?.deputy_hr) {
                try {
                    const hrClean = school.deputy_hr.replace(
                        /^(นาย|นาง|นางสาว|ด.ต.|ร.ต.|ว่าที่ ร\.ต\.|พระ|สามเณร|หม่อมหลวง|หม่อมหลวงหญิง)\s*/, ''
                    ).trim();
                    const hrParts = hrClean.split(/\s+/);
                    if (hrParts.length >= 2) {
                        const { data: hrPerson } = await db.from('core_personnel')
                            .select('id')
                            .ilike('first_name', `%${hrParts[0]}%`)
                            .ilike('last_name', `%${hrParts[1]}%`)
                            .maybeSingle();
                        if (hrPerson) {
                            hrDeputyPersonnelId = hrPerson.id;
                            window.hrDeputyPersonnelId = hrPerson.id;
                        }
                    }
                } catch (hrErr) { console.warn('loadHrDeputy error:', hrErr); }
            }

            if (school?.deputy_academic) {
                const cleanName = school.deputy_academic.replace(
                    /^(นาย|นาง|นางสาว|ด.ต.|ร.ต.|ว่าที่ ร\.ต\.|พระ|สามเณร|หม่อมหลวง|หม่อมหลวงหญิง)\s*/, ''
                ).trim();
                const parts = cleanName.split(/\s+/);
                if (parts.length >= 2) {
                    const { data: person } = await db.from('core_personnel')
                        .select('id')
                        .ilike('first_name', `%${parts[0]}%`)
                        .ilike('last_name', `%${parts[1]}%`)
                        .maybeSingle();
                    if (person) {
                        academicPersonnelId = person.id;
                        window.academicPersonnelId = person.id;
                    }
                }
            }
        } catch (err) { console.warn('loadAcademic error:', err); }

        await loadDashboardStats();
        updateUI();
        initAttendanceFlatpickr();
        initEditFlatpickr();
        initAdminFlatpickr();

        window.refreshNavButtons();

        Swal.close();
        document.getElementById('mainBody').classList.replace('opacity-0', 'opacity-100');

        setTimeout(() => {
            if (typeof loadAttendanceTable === 'function') loadAttendanceTable();
        }, 100);

    } catch (err) {
        console.error('Initialization error:', err);
        document.getElementById('mainBody')?.classList.replace('opacity-0', 'opacity-100');
        Swal.fire('เกิดข้อผิดพลาด', err.message, 'error');
    }
});

// ==========================================
// อัปเดต UI ตามสิทธิ์
// ==========================================
function updateUI() {
    setUserDisplayName(currentProfile);
    updateUserRoleLabel(currentUserRole);
    renderUserAvatar(currentProfile);

    const isSuperAdmin = canManageSettings(currentUserRole);

    if (isSuperAdmin) {
        $('#fiscal_year, #evaluation_round, #btn-save-settings, #select-new-admin, #btn-add-admin, #sign_leave_admin').prop('disabled', false);
        $('#superadmin-only-section table').removeClass('opacity-50 pointer-events-none');
    } else {
        $('#fiscal_year, #evaluation_round, #btn-save-settings, #select-new-admin, #btn-add-admin, #sign_leave_admin').prop('disabled', true);
        $('#superadmin-only-section table').addClass('opacity-50 pointer-events-none');
    }

    if (typeof window.refreshNavButtons === 'function') window.refreshNavButtons();

    // ✅ Sync WRKModuleAdmin → trigger sidebar rerender (ให้เมนู settings แสดง/ซ่อนถูกต้อง)
    if (typeof WRKModuleAdmin !== 'undefined') {
        WRKModuleAdmin.sync('leave', isModuleAdmin, true);
    }
}

// ==========================================
// สลับแท็บ
// ==========================================
function switchTab(tabId) {
    $('.tab-content').addClass('hidden');
    $(`#tab-${tabId}`).removeClass('hidden');

    const navMap = {
        'dashboard': 'btn-dashboard',
        'manage-leave': 'btn-manage-leave',
        'attendance': 'btn-attendance',
        'settings': 'btn-settings'
    };
    if (navMap[tabId] && typeof setActiveNavItem === 'function') {
        setActiveNavItem(navMap[tabId]);
    }

    const titles = {
        'dashboard': 'แดชบอร์ดสรุปผล',
        'manage-leave': 'จัดการรายการลา',
        'attendance': 'บันทึกขาด/มาสาย',
        'settings': 'ตั้งค่าระบบ & แอดมิน'
    };
    const titleEl = document.getElementById('pageTitle');
    if (titleEl) titleEl.textContent = titles[tabId] || 'แดชบอร์ดสรุปผล';

    if (window.innerWidth < 761 && typeof toggleSidebar === 'function') toggleSidebar(false);
    if (tabId === 'manage-leave' && dataTable) dataTable.columns.adjust().draw();
    if (tabId === 'attendance' && attendanceDataTable) attendanceDataTable.columns.adjust().draw();
    if (tabId === 'settings') showHolidaySettingsAdmin();
}

// ============================================================
// ✅ PATCH 1: loadSystemSettings — Merge + Auto-fix
// ============================================================
async function loadSystemSettings() {
    const DEFAULT = getDefaultLeaveSettings();

    try {
        const { data: leaveData, error } = await db
            .from('core_system_modules')
            .select('settings')
            .eq('module_id', 'leave')
            .maybeSingle();

        if (error) {
            console.warn('⚠️ loadSystemSettings query error:', error);
        }

        const dbSettings = leaveData?.settings || {};

        // ✅ Merge กับ default เพื่อให้ได้ค่าครบทุก field
        systemSettings = { ...DEFAULT, ...dbSettings };

        // ✅ ถ้าค่าว่าง/ผิดปกติ → ใช้ default
        if (!systemSettings.fiscal_year || String(systemSettings.fiscal_year).trim() === '') {
            systemSettings.fiscal_year = DEFAULT.fiscal_year;
        }
        if (!systemSettings.eval_round) {
            systemSettings.eval_round = DEFAULT.eval_round;
        }

        // ✅ Auto-fix: ถ้า DB ไม่ครบ → save กลับเข้าไป
        const dbFiscalMissing = !dbSettings.fiscal_year || String(dbSettings.fiscal_year).trim() === '';
        const dbRoundMissing = !dbSettings.eval_round;
        const noRow = !leaveData;

        if (noRow) {
            console.log('🔧 Creating leave module row in core_system_modules...');
            await db.from('core_system_modules').insert({
                module_id: 'leave',
                module_name: 'ระบบการลา',
                description: 'ระบบลาสำหรับครูและบุคลากร',
                icon: 'fa-solid fa-envelope-open-text',
                url: 'leave.html',
                category: 'personnel',
                is_active: true,
                settings: systemSettings,
                updated_at: new Date().toISOString()
            });
        } else if (dbFiscalMissing || dbRoundMissing) {
            console.log('🔧 Auto-fixing leave settings in DB...');
            await db.from('core_system_modules')
                .update({
                    settings: systemSettings,
                    updated_at: new Date().toISOString()
                })
                .eq('module_id', 'leave');
        }

        // ---------- อัปเดต UI ----------
        const fiscalEl = document.getElementById('fiscal_year');
        if (fiscalEl) fiscalEl.value = systemSettings.fiscal_year;

        const roundEl = document.getElementById('evaluation_round');
        if (roundEl) roundEl.value = systemSettings.eval_round;

        const badge = document.getElementById('dash-fiscal-badge');
        if (badge) badge.textContent = `ปีงบประมาณ ${systemSettings.fiscal_year} (รอบที่ ${systemSettings.eval_round})`;

        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
        setVal('set_gas_url', systemSettings.gas_url);
        setVal('set_slide_template_id', systemSettings.slide_template_id);
        setVal('set_pdf_folder_id', systemSettings.pdf_folder_id);
        setVal('set_signature_folder_id', systemSettings.signature_folder_id);
        setVal('set_evidence_folder_id', systemSettings.evidence_folder_id);

        const sigDisplay = document.getElementById('sig-folder-id-display');
        if (sigDisplay) {
            sigDisplay.textContent = systemSettings.signature_folder_id || 'ยังไม่ได้ตั้งค่า';
        }

        const signAdminEl = document.getElementById('sign_leave_admin');
        if (signAdminEl) {
            if (signAdminEl.tomselect) {
                try { signAdminEl.tomselect.setValue(systemSettings.sign_leave_admin || ''); } catch (e) { }
            } else {
                signAdminEl.value = systemSettings.sign_leave_admin || '';
            }
        }

        const { data: schoolData } = await db.from('core_school_info').select('*').single();
        if (schoolData) {
            const dirEl = document.getElementById('display_director');
            if (dirEl) dirEl.textContent = schoolData.director_name || 'ไม่ได้ตั้งค่าในส่วนกลาง';
            const hrEl = document.getElementById('display_hr_deputy');
            if (hrEl) hrEl.textContent = schoolData.deputy_hr || 'ไม่ได้ตั้งค่าในส่วนกลาง';
        }

        console.log('✅ loadSystemSettings OK:', systemSettings.fiscal_year, 'รอบ', systemSettings.eval_round);
        return systemSettings;

    } catch (err) {
        console.error('❌ loadSystemSettings fatal error:', err);
        systemSettings = { ...DEFAULT };
        return systemSettings;
    }
}

// ============================================================
// ✅ PATCH 2: saveSystemSettings — ใช้ upsert
// ============================================================
async function saveSystemSettings(e) {
    e.preventDefault();
    if (!requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น')) return;

    Swal.fire({ title: 'กำลังบันทึก...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const newSettings = {
        fiscal_year: $('#fiscal_year').val().trim(),
        eval_round: $('#evaluation_round').val(),
        sign_leave_admin: $('#sign_leave_admin').val() || '',
        gas_url: $('#set_gas_url').val().trim(),
        slide_template_id: $('#set_slide_template_id').val().trim(),
        pdf_folder_id: $('#set_pdf_folder_id').val().trim(),
        signature_folder_id: $('#set_signature_folder_id').val().trim(),
        evidence_folder_id: $('#set_evidence_folder_id').val().trim()
    };

    try {
        // ✅ ใช้ upsert → ถ้าไม่มี row จะ insert, ถ้ามีจะ update
        const { error } = await db.from('core_system_modules').upsert(
            {
                module_id: 'leave',
                module_name: 'ระบบการลา',
                description: 'ระบบลาสำหรับครูและบุคลากร',
                icon: 'fa-solid fa-envelope-open-text',
                url: 'leave.html',
                category: 'personnel',
                is_active: true,
                settings: newSettings,
                updated_at: new Date().toISOString()
            },
            { onConflict: 'module_id' }
        );

        if (error) throw error;

        systemSettings = newSettings;

        const badge = document.getElementById('dash-fiscal-badge');
        if (badge) badge.textContent = `ปีงบประมาณ ${systemSettings.fiscal_year} (รอบที่ ${systemSettings.eval_round})`;

        const sigDisplay = document.getElementById('sig-folder-id-display');
        if (sigDisplay) {
            sigDisplay.textContent = systemSettings.signature_folder_id || 'ยังไม่ได้ตั้งค่า';
        }

        await logUserAction(`บันทึกการตั้งค่าระบบลา (ปี ${systemSettings.fiscal_year})`, 'leave');
        Swal.fire({ icon: 'success', title: 'บันทึกการตั้งค่าสำเร็จ', timer: 1500, showConfirmButton: false });
        loadDashboardStats();
    } catch (err) {
        console.error('saveSystemSettings error:', err);
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
}

// ==========================================
// จัดการบุคลากรและผู้ดูแลระบบ
// ==========================================
async function loadPersonnelSearch() {
    const { data } = await db.from('core_personnel')
        .select('id, prefix, first_name, last_name, department, position, academic_standing')
        .order('first_name');
    allPersonnelData = data || [];
    if (data) {
        let htmlSearch = '<option value="">-- พิมพ์เพื่อค้นหา --</option>';
        data.forEach(p => {
            const name = `${p.prefix || ''}${p.first_name} ${p.last_name}`;
            htmlSearch += `<option value="${p.id}">${name}</option>`;
        });
        const initTomSelect = (selector, options) => {
            const el = document.querySelector(selector);
            if (!el) return;
            if (el.tomselect) el.tomselect.destroy();
            el.innerHTML = htmlSearch;
            new TomSelect(el, { create: false, dropdownParent: 'body', ...options });
        };
        initTomSelect('#select-new-admin', { placeholder: '-- พิมพ์ค้นหาชื่อบุคลากร --' });
        initTomSelect('#filter-personnel', { placeholder: '-- ดูข้อมูลทุกคน --', allowEmptyOption: true });
        initTomSelect('#sign_leave_admin', { placeholder: '-- เลือกผู้รับผิดชอบ --' });
        initTomSelect('#admin_personnel_id', { placeholder: '-- เลือกบุคลากร --' });
        initTomSelect('#att_personnel_id', { placeholder: '-- เลือกบุคลากร --' });
    }
    if (currentUserRole === 'super_admin' || isModuleAdmin) loadAdminList();
}

// ==========================================
// จัดการ Module Admin
// ==========================================
async function loadAdminList() {
    const tbody = document.getElementById('admin-list');
    tbody.innerHTML = '<tr><td colspan="2" class="p-4 text-center text-slate-400">กำลังโหลด...</td></tr>';

    const { data: admins, error } = await db.from('core_module_admins')
        .select('id, user_id')
        .eq('module_id', 'leave');

    if (error) {
        console.error('loadAdminList error:', error);
        tbody.innerHTML = '<tr><td colspan="2" class="p-4 text-center text-red-400">เกิดข้อผิดพลาดในการโหลด</td></tr>';
        return;
    }

    if (!admins || admins.length === 0) {
        tbody.innerHTML = '<tr><td colspan="2" class="p-4 text-center text-slate-400">ยังไม่มีผู้ดูแลระบบ</td></tr>';
        return;
    }

    const userIds = admins.map(a => a.user_id);
    const { data: personnel } = await db.from('core_personnel')
        .select('id, prefix, first_name, last_name')
        .in('id', userIds);

    const personnelMap = {};
    (personnel || []).forEach(p => { personnelMap[p.id] = p; });

    tbody.innerHTML = admins.map(admin => {
        const p = personnelMap[admin.user_id]
            || allPersonnelData.find(x => x.id === admin.user_id)
            || null;
        const name = p
            ? `${p.prefix || ''}${p.first_name || ''} ${p.last_name || ''}`.trim()
            : `(ID: ${admin.user_id})`;
        return `
        <tr class="hover:bg-slate-50 border-b border-slate-100">
            <td class="p-3 font-bold text-slate-700">${name}</td>
            <td class="p-3 text-center">
                <button onclick="removeModuleAdmin('${admin.id}')" class="text-rose-500 hover:text-white hover:bg-rose-500 bg-rose-50 px-3 py-1.5 rounded-lg transition-colors"><i class="fas fa-trash"></i></button>
            </td>
        </tr>`;
    }).join('');
}

async function addModuleAdmin() {
    if (!requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    const userId = $('#select-new-admin').val();
    if (!userId) return Swal.fire('แจ้งเตือน', 'กรุณาเลือกบุคลากรก่อนครับ', 'warning');
    Swal.fire({ title: 'กำลังบันทึก...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const { error } = await db.from('core_module_admins').insert({ user_id: userId, module_id: 'leave' });
    if (error) {
        if (error.code === '23505') Swal.fire('ซ้ำซ้อน', 'บุคลากรท่านนี้เป็นแอดมินอยู่แล้ว', 'warning');
        else Swal.fire('ผิดพลาด', error.message, 'error');
    } else {
        await logUserAction(`แต่งตั้ง Module Admin ลา (ID: ${userId})`, 'leave');
        Swal.fire({ icon: 'success', title: 'แต่งตั้งสำเร็จ', timer: 1500, showConfirmButton: false });
        const selAdmin = document.getElementById('select-new-admin');
        if (selAdmin && selAdmin.tomselect) selAdmin.tomselect.clear();
        loadAdminList();
    }
}

async function removeModuleAdmin(id) {
    if (!requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    Swal.fire({ title: 'กำลังลบสิทธิ์...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const { error } = await db.from('core_module_admins').delete().eq('id', id);
    if (!error) {
        await logUserAction(`ถอดถอน Module Admin ลา (ID: ${id})`, 'leave');
        Swal.fire({ icon: 'success', title: 'ถอดถอนสิทธิ์สำเร็จ', timer: 1500, showConfirmButton: false });
        loadAdminList();
    } else Swal.fire('ผิดพลาด', error.message, 'error');
}

// ============================================================
// ✅ PATCH 3: loadDashboardStats — Fallback แทน Throw
// ============================================================
async function loadDashboardStats() {
    try {
        // ✅ ถ้า settings ไม่ครบ → auto-init จาก default
        if (!systemSettings || !systemSettings.fiscal_year) {
            console.warn('⚠️ Settings ไม่ครบ — กำลัง initialize จาก default...');
            await loadSystemSettings();

            if (!systemSettings?.fiscal_year) {
                const DEFAULT = getDefaultLeaveSettings();
                systemSettings = { ...DEFAULT };
            }

            Swal.fire({
                icon: 'info',
                title: 'ใช้ค่าเริ่มต้น',
                html: `ระบบพบว่ายังไม่ได้ตั้งค่าปีงบประมาณ<br>
                       จึงใช้ค่าเริ่มต้น: <b>ปี ${systemSettings.fiscal_year}</b> (รอบที่ ${systemSettings.eval_round})<br>
                       <span class="text-xs text-slate-500">กรุณาตั้งค่าให้ถูกต้องที่เมนู "ตั้งค่าระบบ"</span>`,
                timer: 3500,
                showConfirmButton: false
            });
        }

        const [leavesRes, attRes] = await Promise.all([
            db.from('leave_requests')
    .select('*, core_personnel!personnel_id(prefix, first_name, last_name, department, position, role, avatar_url)')
                .eq('fiscal_year', systemSettings.fiscal_year)
                .eq('eval_round', systemSettings.eval_round),
            db.from('personnel_attendance')
                .select('personnel_id, record_type')
                .eq('fiscal_year', systemSettings.fiscal_year)
                .eq('eval_round', systemSettings.eval_round)
        ]);

        if (leavesRes.error) { console.error(leavesRes.error); return; }
        allLeavesData = leavesRes.data || [];
        const attendanceData = attRes.data || [];

        const approvedLeaves = allLeavesData.filter(l => l.status === 'อนุมัติ');
        const pendingLeaves = allLeavesData.filter(l => l.status === 'รออนุมัติ');

        const approvedSickDays = approvedLeaves.filter(l => l.type === 'ลาป่วย').reduce((sum, l) => sum + l.total_days, 0);
        const approvedPersonalDays = approvedLeaves.filter(l => l.type === 'ลากิจส่วนตัว').reduce((sum, l) => sum + l.total_days, 0);
        const approvedPeople = [...new Set(approvedLeaves.map(l => l.personnel_id))].length;

        const pendingSickDays = pendingLeaves.filter(l => l.type === 'ลาป่วย').reduce((sum, l) => sum + l.total_days, 0);
        const pendingPersonalDays = pendingLeaves.filter(l => l.type === 'ลากิจส่วนตัว').reduce((sum, l) => sum + l.total_days, 0);
        const pendingPeople = [...new Set(pendingLeaves.map(l => l.personnel_id))].length;
        const pendingCount = pendingLeaves.length;

        $('#total-sick').html(`
        ${approvedSickDays} <span class="text-sm font-medium text-slate-500">วัน</span>
        <div class="text-xs text-amber-500 font-medium mt-1">รออนุมัติ ${pendingSickDays} วัน</div>
    `);
        $('#total-personal').html(`
        ${approvedPersonalDays} <span class="text-sm font-medium text-slate-500">วัน</span>
        <div class="text-xs text-amber-500 font-medium mt-1">รออนุมัติ ${pendingPersonalDays} วัน</div>
    `);
        $('#total-pending').html(`
        ${pendingCount} <span class="text-sm font-medium text-slate-500">รายการ</span>
    `);
        $('#total-people').html(`
        ${approvedPeople} <span class="text-sm font-medium text-slate-500">คน</span>
        <div class="text-xs text-amber-500 font-medium mt-1">รออนุมัติ ${pendingPeople} คน</div>
    `);

        checkLeaveLimits(approvedLeaves);
        renderTable();
        loadPromotionWarnings(approvedLeaves, attendanceData);
    } catch (err) {
        console.error('loadDashboardStats error:', err);
        $('#alert-zone').html(`<div class="text-red-500 text-sm">${err.message}</div>`);
        $('#promotion-alert-zone').html(`<div class="text-red-500 text-sm">${err.message}</div>`);
    }
}

function checkLeaveLimits(approvedLeaves) {
    try {
        const personnelStats = {};
        approvedLeaves.forEach(l => {
            if (!personnelStats[l.personnel_id]) {
                const name = l.core_personnel
                    ? `${l.core_personnel.prefix || ''}${l.core_personnel.first_name} ${l.core_personnel.last_name}`
                    : 'ไม่พบชื่อ';
                personnelStats[l.personnel_id] = {
                    name: name,
                    sick: 0,
                    personal: 0,
                    totalCount: 0
                };
            }
            if (l.type === 'ลาป่วย') personnelStats[l.personnel_id].sick += l.total_days;
            if (l.type === 'ลากิจส่วนตัว') personnelStats[l.personnel_id].personal += l.total_days;
            personnelStats[l.personnel_id].totalCount++;
        });

        const alertZone = $('#alert-zone');
        alertZone.empty();

        const entries = Object.values(personnelStats);
        if (entries.length === 0) {
            alertZone.html('<div class="text-center text-emerald-500 py-4 text-sm font-bold"><i class="fas fa-check-circle mr-2"></i> ไม่มีบุคลากรที่ใช้วันลาในรอบนี้</div>');
            return;
        }

        let hasAlert = false;
        entries.forEach(p => {
            const warnings = [];
            if (p.sick >= 25) warnings.push(`<span class="text-red-600">ป่วย: ${p.sick}/30 วัน</span>`);
            if (p.personal >= 40) warnings.push(`<span class="text-orange-600">ลากิจ: ${p.personal}/45 วัน</span>`);
            if (p.totalCount >= 4) {
                let msg = '';
                if (p.totalCount > 6) msg = `<span class="text-red-600">ลาทั้งหมด: ${p.totalCount} ครั้ง (เกินเกณฑ์ 6 ครั้ง)</span>`;
                else if (p.totalCount === 6) msg = `<span class="text-orange-600">ลาทั้งหมด: ${p.totalCount} ครั้ง (ถึงเกณฑ์ 6 ครั้ง)</span>`;
                else msg = `<span class="text-amber-600">ลาทั้งหมด: ${p.totalCount} ครั้ง (ใกล้เกณฑ์ 6 ครั้ง)</span>`;
                warnings.push(msg);
            }
            if (warnings.length > 0) {
                hasAlert = true;
                alertZone.append(`
                    <div class="flex items-center justify-between p-3 bg-red-50 border border-red-200 rounded-xl shadow-sm">
                        <div class="text-sm">
                            <i class="fas fa-exclamation-triangle text-red-500 mr-2"></i>
                            <span class="font-bold text-slate-800">${p.name}</span>
                            <span class="mx-2 text-slate-400">|</span> 
                            ${warnings.join(', ')}
                        </div>
                    </div>
                `);
            }
        });

        if (!hasAlert) {
            alertZone.html('<div class="text-center text-emerald-500 py-4 text-sm font-bold"><i class="fas fa-check-circle mr-2"></i> บุคลากรทุกคนยังอยู่ในเกณฑ์ปกติครับ</div>');
        }
    } catch (err) {
        console.error('checkLeaveLimits error:', err);
        $('#alert-zone').html(`<div class="text-red-500 text-sm">เกิดข้อผิดพลาดในการตรวจสอบ: ${err.message}</div>`);
    }
}

// ==========================================
// โหลดข้อมูลแจ้งเตือน: บุคลากรที่ไม่ผ่านเกณฑ์การเลื่อนเงินเดือน
// ==========================================
async function loadPromotionWarnings(preloadedLeaves = null, preloadedAttendances = null) {
    try {
        let leaves, attendances;

        if (preloadedLeaves !== null && preloadedAttendances !== null) {
            leaves = preloadedLeaves;
            attendances = preloadedAttendances;
        } else {
            const [leavesRes, attRes] = await Promise.all([
                db.from('leave_requests')
                    .select('personnel_id, type, total_days, status')
                    .eq('fiscal_year', systemSettings.fiscal_year)
                    .eq('eval_round', systemSettings.eval_round)
                    .eq('status', 'อนุมัติ'),
                db.from('personnel_attendance')
                    .select('personnel_id, record_type')
                    .eq('fiscal_year', systemSettings.fiscal_year)
                    .eq('eval_round', systemSettings.eval_round)
            ]);

            if (leavesRes.error) throw leavesRes.error;
            if (attRes.error) throw attRes.error;

            leaves = leavesRes.data || [];
            attendances = attRes.data || [];
        }

        const statsMap = new Map();

        for (const l of leaves) {
            let stat = statsMap.get(l.personnel_id);
            if (!stat) {
                stat = { sickDays: 0, personalDays: 0, totalLeaveCount: 0, lateCount: 0 };
                statsMap.set(l.personnel_id, stat);
            }
            if (l.type === 'ลาป่วย') stat.sickDays += l.total_days;
            else if (l.type === 'ลากิจส่วนตัว') stat.personalDays += l.total_days;
            stat.totalLeaveCount++;
        }

        for (const a of attendances) {
            if (a.record_type === 'มาสาย') {
                let stat = statsMap.get(a.personnel_id);
                if (!stat) {
                    stat = { sickDays: 0, personalDays: 0, totalLeaveCount: 0, lateCount: 0 };
                    statsMap.set(a.personnel_id, stat);
                }
                stat.lateCount++;
            }
        }

        const evaluation = [];
        for (const [personnelId, stat] of statsMap.entries()) {
            const totalSickPersonal = stat.sickDays + stat.personalDays;
            let isEligible = true;
            const reasons = [];

            if (totalSickPersonal > 23) {
                isEligible = false;
                reasons.push(`ลาป่วย+ลากิจรวม ${totalSickPersonal} วัน (เกิน 23 วัน)`);
            }
            if (stat.totalLeaveCount > 6) {
                isEligible = false;
                reasons.push(`ลาทั้งหมด ${stat.totalLeaveCount} ครั้ง (เกิน 6 ครั้ง)`);
            }
            if (stat.lateCount > 23) {
                isEligible = false;
                reasons.push(`มาสาย ${stat.lateCount} ครั้ง (เกิน 23 ครั้ง)`);
            }

            if (!isEligible) {
                const personnel = allPersonnelData.find(p => p.id === personnelId);
                const name = personnel
                    ? `${personnel.prefix || ''}${personnel.first_name} ${personnel.last_name}`
                    : 'ไม่พบชื่อ';
                evaluation.push({
                    name,
                    reasons,
                    totalSickPersonal,
                    totalLeaveCount: stat.totalLeaveCount,
                    lateCount: stat.lateCount
                });
            }
        }

        const alertZone = $('#promotion-alert-zone');

        if (evaluation.length === 0) {
            alertZone.html(`
                <div class="text-center text-emerald-500 py-4 text-sm font-bold">
                    <i class="fas fa-check-circle mr-2"></i> บุคลากรทุกคนผ่านเกณฑ์การเลื่อนเงินเดือน
                </div>
            `);
            return;
        }

        alertZone.html(
            evaluation.map(p => `
                <div class="flex flex-col p-3 bg-yellow-50 border border-yellow-200 rounded-xl shadow-sm">
                    <div class="flex items-start gap-2">
                        <i class="fas fa-exclamation-triangle text-yellow-600 mt-1"></i>
                        <div class="flex-1">
                            <div class="font-bold text-slate-800">${p.name}</div>
                            <div class="text-sm text-slate-600">${p.reasons.join(', ')}</div>
                            <div class="text-xs text-slate-400 mt-1">
                                (ลาป่วย+กิจ ${p.totalSickPersonal} วัน | ลาทั้งหมด ${p.totalLeaveCount} ครั้ง | มาสาย ${p.lateCount} ครั้ง)
                            </div>
                        </div>
                    </div>
                </div>
            `).join('')
        );

    } catch (err) {
        console.error('loadPromotionWarnings error:', err);
        $('#promotion-alert-zone').html(
            `<div class="text-red-500 text-sm">เกิดข้อผิดพลาดในการโหลดข้อมูล: ${err.message}</div>`
        );
    }
}

function filterTableByPerson() {
    const personId = $('#filter-personnel').val();
    if (personId) {
        const personName = $('#filter-personnel option:selected').text();
        dataTable.search(personName).draw();
    } else dataTable.search('').draw();
}

// ==========================================
// ฟังก์ชันแปลงวันที่สำหรับแสดงผล
// ==========================================
function formatDateThai(isoString) {
    if (!isoString) return '-';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '-';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear() + 543;
    return `${day}/${month}/${year}`;
}

// ==========================================
// renderTable()
// ==========================================
function renderTable() {
    if ($.fn.DataTable.isDataTable('#adminLeaveTable')) {
        $('#adminLeaveTable').DataTable().destroy();
    }

    const tbody = document.getElementById('tb-admin-leave');
    tbody.innerHTML = '';
    let tableRows = [];
    const role = currentUserRole;
    const isSuperAdmin = role === 'super_admin';
    const isDirector = role === 'director';
    const isDeputy = role === 'deputy';
    const isAdmin = role === 'admin';

    const canApprove = isSuperAdmin || isDirector;

    let ackField = null;
    if (isAdmin) ackField = 'ack_admin';
    else if (isDeputy) ackField = 'ack_deputy';

    if (allLeavesData.length > 0) {
        tableRows = allLeavesData.map(l => {
            const fullName = `${l.core_personnel.prefix || ''}${l.core_personnel.first_name} ${l.core_personnel.last_name}`;
            const safeFullName = fullName.replace(/'/g, "\\'");
            const fmt = (iso) => {
                if (!iso) return '-';
                const p = iso.split('-');
                return `${p[2]}/${p[1]}/${parseInt(p[0]) + 543}`;
            };

            const isRejected = l.status === 'ไม่อนุมัติ';
            const displayDays = isRejected ? 0 : (l.is_half_day ? 0.5 : l.total_days);
            const displayTimes = isRejected ? 0 : 1;

            let statusHtml = '';
            if (l.status === 'รออนุมัติ') {
                statusHtml = '<span class="bg-amber-100 text-amber-700 px-3 py-1 rounded-full text-xs font-bold border border-amber-200">รออนุมัติ</span>';
            } else if (l.status === 'อนุมัติ') {
                statusHtml = '<span class="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold border border-emerald-200">อนุมัติ</span>';
            } else {
                const rawComment = l.reject_comment
                    ? String(l.reject_comment)
                        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                        .replace(/\r?\n/g, '<br>')
                    : 'ไม่มีการระบุเหตุผล';
                const attrComment = rawComment.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                statusHtml = `<button data-comment="${attrComment}" onclick="showRejectComment(this.dataset.comment)" class="bg-rose-100 text-rose-700 px-3 py-1 rounded-full text-xs font-bold border border-rose-300 cursor-pointer hover:bg-rose-200 transition shadow-sm"><i class="fas fa-times-circle mr-1"></i> ไม่อนุมัติ</button>`;
            }

            const ackAdmin = l.ack_admin ? '✅' : '⏳';
            const ackDeputy = l.ack_deputy ? '✅' : '⏳';
            const headStatus = getHeadAckStatus(l);
            const academicStatus = getAcademicAckStatus(l);

            const ackStatusHtml = `
                <div class="flex flex-col items-start text-xs space-y-0.5">
                    ${academicStatus
                    ? `<span class="font-medium text-${academicStatus.color}-600">รองวิชาการ: ${academicStatus.icon}</span>`
                    : `<span class="font-medium text-${headStatus.color}-600">หัวหน้ากลุ่มฯ: ${headStatus.icon}</span>`
                }
                    <span class="font-medium text-slate-600">แอดมิน: ${ackAdmin}</span>
                    <span class="font-medium text-slate-600">รองผู้อำนวยการ: ${ackDeputy}</span>
                </div>
            `;

            let typeClass = l.type === 'ลาป่วย' ? 'text-blue-600'
                : (l.type === 'ลากิจส่วนตัว' ? 'text-orange-600' : 'text-rose-600');
            if (isRejected) typeClass = 'text-slate-400 line-through';

            let pdfHtml = '';
            if (l.pdf_url) {
                pdfHtml = `
                <a href="${l.pdf_url}" target="_blank" class="btn-icon bg-green-50 text-green-600 hover:bg-green-500 hover:text-white" title="เปิด PDF"><i class="fas fa-file-pdf"></i></a>
                <button onclick="window.generateLeavePDF('${l.id}', systemSettings)" class="btn-icon bg-blue-50 text-blue-600 hover:bg-blue-500 hover:text-white" title="สร้างใหม่ (แทนที่ไฟล์เดิม)"><i class="fas fa-sync-alt"></i></button>
            `;
            } else {
                pdfHtml = `<button onclick="window.generateLeavePDF('${l.id}', systemSettings)" class="btn-icon bg-blue-50 text-blue-600 hover:bg-blue-500 hover:text-white" title="สร้าง PDF"><i class="fas fa-print"></i></button>`;
            }

            const viewBtn = `<button onclick="viewLeave('${l.id}')" class="btn-icon bg-indigo-50 text-indigo-600 hover:bg-indigo-500 hover:text-white" title="ดูรายละเอียด"><i class="fas fa-eye"></i></button>`;

            let ackBtn = '';

            if (isSuperAdmin && needsHeadAck(l) && !l.ack_head) {
                ackBtn += `<button onclick="acknowledgeLeaveHead('${l.id}')" class="btn-icon bg-purple-50 text-purple-600 hover:bg-purple-500 hover:text-white" title="รับทราบแทนหัวหน้ากลุ่มฯ"><i class="fas fa-user-check"></i></button>`;
            }

            if (needsAcademicAck(l) && !l.ack_academic) {
                const isAcademicUser = (currentUser?.id === window.academicPersonnelId);

                if (isSuperAdmin) {
                    ackBtn += `<button onclick="acknowledgeLeaveAcademic('${l.id}')" class="btn-icon bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white" title="รับทราบแทนรองวิชาการ"><i class="fas fa-user-graduate"></i></button>`;
                } else if (isAcademicUser) {
                    ackBtn += `<button onclick="acknowledgeLeaveAcademic('${l.id}')" class="btn-icon bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white" title="รับทราบ"><i class="fas fa-check"></i></button>`;
                }
            }

            if (isSuperAdmin) {
                const superAckDefs = [
                    { field: 'ack_admin', label: 'รับทราบแทนแอดมิน' },
                    { field: 'ack_deputy', label: 'รับทราบแทนรองผู้อำนวยการ' },
                ];
                superAckDefs.forEach(def => {
                    if (!l[def.field]) {
                        ackBtn += `<button onclick="acknowledgeLeave('${l.id}', '${def.field}')" class="btn-icon bg-teal-50 text-teal-600 hover:bg-teal-500 hover:text-white" title="${def.label}"><i class="fas fa-check"></i></button>`;
                    } else {
                        ackBtn += `<button class="btn-icon bg-teal-100 text-teal-600 cursor-default" title="${def.label.replace('รับทราบแทน', '')} รับทราบแล้ว" disabled><i class="fas fa-check-double"></i></button>`;
                    }
                });
            } else if (ackField) {
                const alreadyAck = !!l[ackField];
                ackBtn = alreadyAck
                    ? `<button class="btn-icon bg-teal-100 text-teal-600 cursor-default" title="รับทราบแล้ว" disabled><i class="fas fa-check-double"></i></button>`
                    : `<button onclick="acknowledgeLeave('${l.id}', '${ackField}')" class="btn-icon bg-teal-50 text-teal-600 hover:bg-teal-500 hover:text-white" title="รับทราบ"><i class="fas fa-check"></i></button>`;
            }

            const approveBtn = canApprove
                ? `<button onclick="updateStatus('${l.id}', 'อนุมัติ')" class="btn-icon bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white" title="อนุมัติ"><i class="fas fa-thumbs-up"></i></button>
                   <button onclick="rejectLeave('${l.id}')" class="btn-icon bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white" title="ไม่อนุมัติ"><i class="fas fa-thumbs-down"></i></button>`
                : '';

            const editBtn = `<button onclick="editLeave('${l.id}')" class="btn-icon bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white" title="แก้ไขข้อมูล"><i class="fas fa-edit"></i></button>`;

            const canDelete = isSuperAdmin || (l.status !== 'อนุมัติ' && (isModuleAdmin || !isSuperAdmin));
            const deleteBtn = canDelete
                ? `<button onclick="deleteLeave('${l.id}', '${safeFullName}')" class="btn-icon text-slate-300 hover:bg-rose-50 hover:text-rose-600" title="ลบ"><i class="fas fa-trash-alt"></i></button>`
                : '';

            const dateDisplay = l.submitted_date ? formatDateThai(l.submitted_date) : formatDateThai(l.created_at);
            const dateOrder = l.submitted_date || l.created_at || '';

            const resetAckBtn = isSuperAdmin
                ? `<button onclick="resetAllAcknowledge('${l.id}')" class="btn-icon text-amber-600 hover:bg-amber-100 hover:text-amber-700" title="ยกเลิกรับทราบทั้งหมด"><i class="fas fa-undo-alt"></i></button>`
                : '';

            const actionHtml = `<div class="inline-flex items-center gap-1">
                        ${pdfHtml}
                        ${viewBtn}
                        ${ackBtn}
                        ${approveBtn}
                        ${editBtn}
                        ${deleteBtn}
                        ${resetAckBtn}
                    </div>`;

            // ✅ ส่งข้อมูลเข้า DataTables เป็นอ็อบเจ็กต์ (ไม่พึ่ง HTML <tr> ที่อาจพัง)
            return {
                id: l.id,
                c: [dateDisplay, fullName, l.type, `${fmt(l.start_date)} - ${fmt(l.end_date)}`,
                    displayDays, displayTimes, statusHtml, ackStatusHtml, actionHtml],
                ord: [dateOrder, null, null, l.start_date || '', null, null, null, null, null],
                cls: ['text-center text-slate-600 text-sm font-medium', 'font-bold text-slate-700', `font-bold ${typeClass}`,
                    'text-slate-600', `text-center font-black ${typeClass}`, `text-center font-black ${typeClass}`,
                    'text-center', 'text-center', 'text-center whitespace-nowrap']
            };
        });
    }

    registerQuickFilter();
    dataTable = $('#adminLeaveTable').DataTable({
        data: tableRows,
        columns: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ({
            data: null,
            render: (row, type) => (type === 'sort' || type === 'type') && row.ord[i] !== null ? row.ord[i] : row.c[i]
        })),
        createdRow: function (tr, row) {
            tr.className = 'hover:bg-slate-50 transition-colors';
            tr.setAttribute('data-leave-id', row.id);
            Array.from(tr.children).forEach((td, i) => { td.className = row.cls[i] || ''; });
        },
        responsive: true,
        scrollX: false,
        language: { url: 'https://cdn.datatables.net/plug-ins/2.3.7/i18n/th.json' },
        order: [[3, 'desc']],
        columnDefs: [
            { orderable: false, targets: [8] },
            { responsivePriority: 1, targets: 1 },
            { responsivePriority: 2, targets: 8 },
            { responsivePriority: 3, targets: 6 },
            { responsivePriority: 4, targets: 2 },
            { responsivePriority: 5, targets: 3 },
            { responsivePriority: 6, targets: 0 },
            { responsivePriority: 7, targets: 7 },
            { responsivePriority: 8, targets: 4 },
            { responsivePriority: 9, targets: 5 }
        ],
        pageLength: 20,
        lengthMenu: [[10, 20, 50, -1], [10, 20, 50, "ทั้งหมด"]],
    });

    // ✅ กรองด่วนตามบทบาท (คงสถานะตัวกรองไว้หลังโหลดข้อมูลใหม่)
    updateQuickFilterUI();
    dataTable.draw();
}

// ==========================================
// ✅ ตัวกรองด่วน: รอรองผอ.ฝ่ายบุคคลรับทราบ / รอผอ.อนุมัติ
// ==========================================
function matchesQuickFilter(l, mode) {
    if (!l || l.status !== 'รออนุมัติ') return false;      // เฉพาะใบลาที่ยังรออนุมัติ
    if (mode === 'admin') return !l.ack_admin;             // ยังไม่ได้รับทราบโดยแอดมิน
    if (mode === 'deputy') return !l.ack_deputy;           // ยังไม่ได้รับทราบโดยรองผอ.
    if (mode === 'director') return true;                  // ยังไม่ได้อนุมัติ
    return true;
}

// ลงทะเบียนตัวกรองของ DataTables ครั้งเดียว
function registerQuickFilter() {
  if (window.jQuery && $.fn.dataTable && !window._leaveQuickFilterRegistered) {
    window._leaveQuickFilterRegistered = true;
    $.fn.dataTable.ext.search.push(function (settings, data, dataIndex, origData) {
        const tbl = settings.nTable || settings.table;            // รองรับชื่อ property ต่างเวอร์ชัน
        if (!tbl || tbl.id !== 'adminLeaveTable') return true;
        if (!activeQuickFilter) return true;
        const id = origData && origData.id;                       // อ็อบเจ็กต์ข้อมูลต้นฉบับของแถว
        const l = allLeavesData.find(x => String(x.id) === String(id));
        return matchesQuickFilter(l, activeQuickFilter);
    });
  }
}
registerQuickFilter();

function canUseAdminQuickFilter() {
    return currentUserRole === 'super_admin' || currentUserRole === 'admin';
}

function canUseDeputyQuickFilter() {
    if (currentUserRole === 'super_admin') return true;
    if (currentUserRole !== 'deputy') return false;
    // ถ้าระบุตัวรองผอ.ฝ่ายบุคคลได้ → ต้องเป็นคนเดียวกัน, ถ้าหาไม่เจอ → ยอมให้ role deputy ใช้
    return !hrDeputyPersonnelId || currentUser?.id === hrDeputyPersonnelId;
}

function canUseDirectorQuickFilter() {
    return currentUserRole === 'super_admin' || currentUserRole === 'director';
}

function updateQuickFilterUI() {
    const btnAdmin = document.getElementById('btnQfAdmin');
    const btnDeputy = document.getElementById('btnQfDeputy');
    const btnDirector = document.getElementById('btnQfDirector');
    const showAdmin = canUseAdminQuickFilter();
    const showDeputy = canUseDeputyQuickFilter();
    const showDirector = canUseDirectorQuickFilter();

    // ถ้าสิทธิ์ไม่ตรงกับตัวกรองที่เปิดอยู่ → ยกเลิก
    if ((activeQuickFilter === 'admin' && !showAdmin) || (activeQuickFilter === 'deputy' && !showDeputy) || (activeQuickFilter === 'director' && !showDirector)) {
        activeQuickFilter = null;
    }

    if (btnAdmin) {
        btnAdmin.style.display = showAdmin ? 'inline-flex' : 'none';
        const n = allLeavesData.filter(l => matchesQuickFilter(l, 'admin')).length;
        const c = document.getElementById('qfAdminCount'); if (c) c.textContent = n;
        btnAdmin.classList.toggle('ring-4', activeQuickFilter === 'admin');
        btnAdmin.classList.toggle('ring-teal-300', activeQuickFilter === 'admin');
    }
    if (btnDeputy) {
        btnDeputy.style.display = showDeputy ? 'inline-flex' : 'none';
        const n = allLeavesData.filter(l => matchesQuickFilter(l, 'deputy')).length;
        const c = document.getElementById('qfDeputyCount'); if (c) c.textContent = n;
        btnDeputy.classList.toggle('ring-4', activeQuickFilter === 'deputy');
        btnDeputy.classList.toggle('ring-amber-300', activeQuickFilter === 'deputy');
    }
    if (btnDirector) {
        btnDirector.style.display = showDirector ? 'inline-flex' : 'none';
        const n = allLeavesData.filter(l => matchesQuickFilter(l, 'director')).length;
        const c = document.getElementById('qfDirectorCount'); if (c) c.textContent = n;
        btnDirector.classList.toggle('ring-4', activeQuickFilter === 'director');
        btnDirector.classList.toggle('ring-sky-300', activeQuickFilter === 'director');
    }
}

function toggleQuickFilter(mode) {
    activeQuickFilter = (activeQuickFilter === mode) ? null : mode;   // กดซ้ำ = ยกเลิกตัวกรอง
    updateQuickFilterUI();
    if (dataTable) dataTable.draw();
}
window.toggleQuickFilter = toggleQuickFilter;

// ==========================================
// ฟังก์ชันจัดการใบลา
// ==========================================
function initEditFlatpickr() {
    flatpickr(".edit-datepicker", {
        locale: "th",
        dateFormat: "Y-m-d",
        altInput: true,
        altFormat: "j F Y",
        onChange: function () { calculateEditDays(); }
    });
    flatpickr("#edit_submitted_date", {
        locale: "th",
        dateFormat: "Y-m-d",
        altInput: true,
        altFormat: "j F Y"
    });
}

async function calculateEditDays() {
    const start = $('#edit_start_date').val();
    const end = $('#edit_end_date').val();
    const type = $('#edit_leave_type').val();
    const isHalfDay = $('#edit_is_half_day').is(':checked');
    let days;
    if (isHalfDay) {
        days = 0.5;
    } else {
        if (!start || !end) return;
        let startDate = new Date(start), endDate = new Date(end);
        if (endDate < startDate) {
            Swal.fire('วันที่ไม่ถูกต้อง', 'วันสิ้นสุดต้องไม่มาก่อนวันเริ่มลา', 'warning');
            $('#edit_end_date').val('');
            return;
        }
        days = await window.calculateDaysByTypeWithHoliday(start, end, type);
    }
    $('#edit_calc_days').text(days % 1 === 0 ? days : days.toFixed(1));

    const wrapper = document.getElementById('edit_evidence_upload_wrapper');
    const fileInput = document.getElementById('edit_evidence_file');
    if (days >= 3 && type === 'ลาป่วย') {
        wrapper.classList.remove('hidden');
        fileInput.setAttribute('required', 'required');
    } else {
        wrapper.classList.add('hidden');
        fileInput.removeAttribute('required');
        fileInput.value = '';
    }
}

function editLeave(id) {
    const leave = allLeavesData.find(l => l.id === id);
    if (!leave) return Swal.fire('ข้อผิดพลาด', 'ไม่พบข้อมูลการลานี้', 'error');

    // ✅ NEW: แสดงรูปบุคลากรใน edit modal
    setPersonnelPhotoBar('edit', leave.core_personnel);

    $('#edit_leave_id').val(leave.id);
    $('#edit_leave_type').val(leave.type);
    document.querySelector("#edit_start_date")._flatpickr.setDate(leave.start_date);
    document.querySelector("#edit_end_date")._flatpickr.setDate(leave.end_date);
    $('#edit_contact_address').val(leave.contact_address || '');
    $('#edit_phone_number').val(leave.phone_number || '');
    $('#edit_reason').val(leave.reason);
    $('#edit_is_half_day').prop('checked', leave.is_half_day || false);
    calculateEditDays();

    const submittedDateInput = document.querySelector("#edit_submitted_date");
    if (submittedDateInput && submittedDateInput._flatpickr) {
        if (leave.submitted_date) {
            submittedDateInput._flatpickr.setDate(leave.submitted_date);
        } else {
            submittedDateInput._flatpickr.clear();
        }
    }

    const wrapper = document.getElementById('edit_evidence_upload_wrapper');
    const fileInput = document.getElementById('edit_evidence_file');
    const existingDiv = document.getElementById('edit_existing_evidence');
    const existingName = document.getElementById('edit_existing_evidence_name');

    const days = parseFloat($('#edit_calc_days').text());

    if (days >= 3 && leave.type === 'ลาป่วย') {
        wrapper.classList.remove('hidden');
        fileInput.setAttribute('required', 'required');
        if (leave.attachment_file_id) {
            existingDiv.classList.remove('hidden');
            existingName.textContent = `ไฟล์หลักฐาน ID: ${leave.attachment_file_id}`;
            existingDiv.dataset.fileId = leave.attachment_file_id;
        }
    } else {
        wrapper.classList.add('hidden');
        fileInput.removeAttribute('required');
        fileInput.value = '';
        document.getElementById('edit_existing_evidence').classList.add('hidden');
    }

    $('#editLeaveModal').removeClass('hidden');
}

function closeEditModal() { $('#editLeaveModal').addClass('hidden'); $('#editLeaveForm')[0].reset(); }

$('#editLeaveForm').on('submit', async function (e) {
    e.preventDefault();

    if (!isModuleAdmin && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    const id = $('#edit_leave_id').val();
    const days = parseFloat($('#edit_calc_days').text());
    const type = $('#edit_leave_type').val();
    
    if (isNaN(days) || days <= 0) {
        Swal.fire('ข้อมูลไม่ถูกต้อง', 'จำนวนวันลาต้องมากกว่า 0', 'warning');
        return;
    }

    const leaveRecord = allLeavesData.find(l => l.id === id);
    if (!leaveRecord) {
        Swal.fire('ผิดพลาด', 'ไม่พบข้อมูลใบลา', 'error');
        return;
    }
    const personnelId = leaveRecord.personnel_id;
    const startDate = $('#edit_start_date').val();
    const endDate = $('#edit_end_date').val();

    // ✅ 1) ตรวจสอบการลาซ้ำ (ทำก่อนอัปโหลดไฟล์เพื่อประหยัด Bandwidth)
    let duplicate;
    try {
        duplicate = await window.checkDuplicateLeave(
            personnelId,
            type,
            startDate,
            endDate,
            id, // ยกเว้น id ตัวเอง
            { isHalfDay: $('#edit_is_half_day').is(':checked') }
        );
    } catch (err) {
        console.error('checkDuplicateLeave error:', err);
        Swal.fire('ตรวจสอบการลาซ้ำไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง', 'error');
        return; // ❌ ตรวจไม่สำเร็จ = ไม่บันทึก
    }

    if (duplicate?.exists) {
        const ex = duplicate.existingLeave || {};
        const exName = ex.core_personnel
            ? `${ex.core_personnel.prefix || ''}${ex.core_personnel.first_name || ''} ${ex.core_personnel.last_name || ''}`.trim()
            : 'บุคลากร';

        const fmt = (iso) => {
            if (!iso) return '-';
            const p = String(iso).split('-');
            if (p.length !== 3) return iso;
            return `${p[2]}/${p[1]}/${parseInt(p[0], 10) + 543}`;
        };

        const allConflicts = Array.isArray(duplicate.allConflicts) && duplicate.allConflicts.length > 1
            ? duplicate.allConflicts
            : [ex];

        const conflictListHtml = allConflicts.map((c, i) => `
            <div class="bg-amber-50 border border-amber-200 rounded-lg p-2.5 mb-1.5">
                <p class="text-xs text-slate-500">รายการที่ ${i + 1}</p>
                <p class="text-sm font-bold text-slate-700">${c.type || '-'}${c.sameType ? ' <span class="text-[10px] text-rose-600">(ประเภทเดียวกัน)</span>' : ''}</p>
                <p class="text-sm">📅 ${fmt(c.start_date)} - ${fmt(c.end_date)}</p>
                <p class="text-xs">📌 สถานะ: <b>${c.status || '-'}</b>${c.is_half_day ? ' • ⏰ ครึ่งวัน' : ''}</p>
            </div>
        `).join('');

        await Swal.fire({
            icon: 'warning',
            title: 'ไม่สามารถบันทึกได้: พบการลาซ้ำ',
            html: `
                <div class="text-left text-sm">
                    <p class="mb-2">
                        บุคลากร <b>${exName}</b> มีใบลาที่มีช่วงวันที่ทับซ้อนอยู่แล้ว
                        (ไม่ว่าจะเป็นประเภทใด ไม่สามารถลาซ้อนวันกันได้):
                    </p>
                    ${conflictListHtml}
                    <p class="mt-3 text-xs text-slate-500">
                        กรุณาตรวจสอบ/แก้ไขใบลาเดิม หรือเลือกช่วงวันที่อื่น
                    </p>
                </div>
            `,
            confirmButtonText: 'รับทราบ',
            width: 520
        });
        return; // ❌ หยุดบันทึก
    }

    // ✅ 2) อัปโหลดไฟล์หลักฐาน (ถ้ามี)
    let attachmentFileId = null;
    const fileInput = document.getElementById('edit_evidence_file');
    const existingDiv = document.getElementById('edit_existing_evidence');
    const existingFileId = existingDiv.dataset.fileId || null;

    if (days >= 3 && type === 'ลาป่วย') {
        if (fileInput.files && fileInput.files.length > 0) {
            const file = fileInput.files[0];
            if (file.size > 5 * 1024 * 1024) {
                Swal.fire('ไฟล์ใหญ่เกินไป', 'กรุณาอัปโหลดไฟล์ขนาดไม่เกิน 5MB', 'warning');
                return;
            }
            try {
                attachmentFileId = await window.uploadEvidenceFile(file, systemSettings.evidence_folder_id, systemSettings.gas_url);
            } catch (err) {
                Swal.fire('อัปโหลดไม่สำเร็จ', err.message, 'error');
                return;
            }
        } else if (existingFileId) {
            attachmentFileId = existingFileId;
        } else {
            Swal.fire('แจ้งเตือน', 'กรุณาอัปโหลดไฟล์หลักฐาน (จำเป็นสำหรับการลา 3 วันขึ้นไป)', 'warning');
            return;
        }
    }

    // ✅ 3) บันทึกข้อมูลลงฐานข้อมูล
    const submittedDateIso = $('#edit_submitted_date').val() || null;
    const isHalfDay = $('#edit_is_half_day').is(':checked');

    const updateData = {
        type: type,
        start_date: startDate,
        end_date: endDate,
        total_days: days,
        reason: $('#edit_reason').val(),
        contact_address: $('#edit_contact_address').val(),
        phone_number: $('#edit_phone_number').val(),
        attachment_file_id: attachmentFileId,
        submitted_date: submittedDateIso,
        is_half_day: isHalfDay,
        pdf_url: null
    };

    Swal.fire({ title: 'กำลังบันทึก...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });
    
    try {
        const { error } = await db.from('leave_requests').update(updateData).eq('id', id);
        if (error) throw error;

        await logUserAction(`แก้ไขใบลา ID: ${id}`, 'leave');
        closeEditModal();
        Swal.fire({ title: 'บันทึกสำเร็จ', text: 'แก้ไขข้อมูลเรียบร้อย', icon: 'success', timer: 1500, showConfirmButton: false });
        await loadDashboardStats();
    } catch (err) {
        // ✅ 4) ดักจับ Error จาก Database (Constraint no_overlap_leave)
        const msg = String(err?.message || '');
        if (msg.includes('uniq_leave') || msg.includes('no_overlap_leave') || err?.code === '23505' || err?.code === '23P01') {
            Swal.fire({
                icon: 'error',
                title: 'พบการลาซ้ำ',
                html: `<p class="text-sm">ฐานข้อมูลตรวจพบว่ามีใบลาที่ซ้ำหรือทับซ้อนอยู่แล้ว</p>
                       <p class="text-xs text-slate-500 mt-2">กรุณารีเฟรชรายการและตรวจสอบอีกครั้ง</p>`
            });
            try { await loadDashboardStats(); } catch (_) { }
        } else {
            Swal.fire('ข้อผิดพลาด', err.message, 'error');
        }
    }
});

// ----- อนุมัติ/ไม่อนุมัติ -----
async function updateStatus(id, newStatus) {
    if (currentUserRole !== 'director' && !isModuleAdmin && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    const { data: leave, error: fetchError } = await db.from('leave_requests')
        .select('ack_admin, ack_deputy, ack_head, ack_academic, status, personnel_id')
        .eq('id', id)
        .single();
    if (fetchError) {
        Swal.fire('ผิดพลาด', fetchError.message, 'error');
        return;
    }

    if (currentUserRole !== 'super_admin' && leave.status === 'รออนุมัติ') {
        const leaveFull = allLeavesData.find(x => x.id === id);
        if (leaveFull && needsHeadAck(leaveFull) && !leave.ack_head) {
            Swal.fire({
                icon: 'warning',
                title: 'ไม่สามารถอนุมัติได้',
                text: 'กรุณารอให้หัวหน้ากลุ่มสาระฯ รับทราบก่อน จึงจะสามารถอนุมัติได้'
            });
            return;
        }
        if (leaveFull && needsAcademicAck(leaveFull) && !leave.ack_academic) {
            Swal.fire({
                icon: 'warning',
                title: 'ไม่สามารถอนุมัติได้',
                text: 'กรุณารอให้รองผู้อำนวยการกลุ่มบริหารวิชาการรับทราบก่อน จึงจะสามารถอนุมัติได้'
            });
            return;
        }
        if (!leave.ack_admin) {
            Swal.fire({
                icon: 'warning',
                title: 'ไม่สามารถอนุมัติได้',
                text: 'กรุณารอให้แอดมินรับทราบก่อน จึงจะสามารถอนุมัติได้'
            });
            return;
        }
        if (!leave.ack_deputy) {
            Swal.fire({
                icon: 'warning',
                title: 'ไม่สามารถอนุมัติได้',
                text: 'กรุณารอให้รองผู้อำนวยการรับทราบก่อน จึงจะสามารถอนุมัติได้'
            });
            return;
        }
    }

    const now = new Date().toISOString();
    const today = new Date().toLocaleDateString('sv-SE');

    const { value: customApprovedDate } = await Swal.fire({
        title: 'วันที่อนุมัติ',
        text: 'ระบุวันที่อนุมัติ (ถ้าต้องการย้อนหลัง) หรือกดตกลงเพื่อใช้วันนี้',
        input: 'date',
        inputValue: today,
        showCancelButton: true,
        confirmButtonText: 'ตกลง',
        cancelButtonText: 'ยกเลิก'
    });
    if (customApprovedDate === undefined) return;

    const finalApprovedDate = customApprovedDate || today;
    const finalApprovedDateTime = new Date(finalApprovedDate + 'T12:00:00+07:00').toISOString();

    let updateData = {
        status: newStatus,
        reject_comment: null,
        updated_at: now,
        approved_at: now,
        approved_date: finalApprovedDate
    };

    if (currentUserRole === 'super_admin' && newStatus === 'อนุมัติ') {
        updateData.ack_admin = true;
        updateData.ack_admin_at = finalApprovedDateTime;
        updateData.ack_deputy = true;
        updateData.ack_deputy_at = finalApprovedDateTime;

        const leaveFull = allLeavesData.find(x => x.id === id);
        if (leaveFull && needsHeadAck(leaveFull) && !leaveFull.ack_head) {
            updateData.ack_head = true;
            updateData.ack_head_at = finalApprovedDateTime;
            const dept = leaveFull.core_personnel?.department;
            const head = (window.allDeptHeads || []).find(h => h.department_name === dept);
            if (head) {
                updateData.head_personnel_id = head.personnel_id;
                updateData.head_department = head.department_name;
            }
        }
        if (leaveFull && needsAcademicAck(leaveFull) && !leaveFull.ack_academic) {
            updateData.ack_academic = true;
            updateData.ack_academic_at = finalApprovedDateTime;
            updateData.academic_personnel_id = window.academicPersonnelId || null;
        }
    }

    Swal.fire({ title: 'กำลังอัปเดตสถานะ...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });
    const { error } = await db.from('leave_requests').update(updateData).eq('id', id);
    if (error) {
        Swal.fire('ผิดพลาด', error.message, 'error');
    } else {
        await logUserAction(`อนุมัติใบลา ID: ${id} (${newStatus})`, 'leave');
        const Toast = Swal.mixin({ toast: true, position: 'bottom-end', showConfirmButton: false, timer: 1500 });
        Toast.fire({ icon: 'success', title: `ปรับสถานะเป็น "${newStatus}" เรียบร้อย` });
        await loadDashboardStats();
    }
}

// ==========================================
// ไม่อนุมัติใบลา
// ==========================================
async function rejectLeave(id) {
    if (currentUserRole !== 'director' && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    const { data: leave, error: fetchError } = await db.from('leave_requests')
        .select('ack_admin, ack_deputy, ack_head, ack_academic, status, personnel_id')
        .eq('id', id)
        .single();
    if (fetchError) {
        Swal.fire('ผิดพลาด', fetchError.message, 'error');
        return;
    }

    if (currentUserRole !== 'super_admin' && leave.status === 'รออนุมัติ') {
        const leaveFull = allLeavesData.find(x => x.id === id);

        if (leaveFull && needsHeadAck(leaveFull) && !leave.ack_head) {
            Swal.fire({
                icon: 'warning',
                title: 'ไม่สามารถไม่อนุมัติได้',
                text: 'กรุณารอให้หัวหน้ากลุ่มสาระฯ รับทราบก่อน จึงจะสามารถไม่อนุมัติได้'
            });
            return;
        }
        if (leaveFull && needsAcademicAck(leaveFull) && !leave.ack_academic) {
            Swal.fire({
                icon: 'warning',
                title: 'ไม่สามารถไม่อนุมัติได้',
                text: 'กรุณารอให้รองผู้อำนวยการกลุ่มบริหารวิชาการรับทราบก่อน จึงจะสามารถไม่อนุมัติได้'
            });
            return;
        }
        if (!leave.ack_admin) {
            Swal.fire({
                icon: 'warning',
                title: 'ไม่สามารถไม่อนุมัติได้',
                text: 'กรุณารอให้แอดมินรับทราบก่อน จึงจะสามารถไม่อนุมัติได้'
            });
            return;
        }
        if (!leave.ack_deputy) {
            Swal.fire({
                icon: 'warning',
                title: 'ไม่สามารถไม่อนุมัติได้',
                text: 'กรุณารอให้รองผู้อำนวยการรับทราบก่อน จึงจะสามารถไม่อนุมัติได้'
            });
            return;
        }
    }

    const { value: comment } = await Swal.fire({
        title: 'ไม่อนุมัติการลา',
        html: '<p class="text-sm text-slate-500 mb-3">กรุณาระบุเหตุผลที่ไม่อนุมัติ เพื่อส่งกลับไปให้บุคลากรทราบ</p>',
        input: 'textarea',
        inputPlaceholder: 'พิมพ์เหตุผลที่นี่...',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        cancelButtonColor: '#64748b',
        confirmButtonText: '<i class="fas fa-paper-plane mr-2"></i> ยืนยันไม่อนุมัติ',
        cancelButtonText: 'ยกเลิก',
        inputValidator: (value) => { if (!value) return 'กรุณาระบุเหตุผลด้วยครับ!'; }
    });

    if (!comment) return;

    const today = new Date().toLocaleDateString('sv-SE');
    const { value: customRejectDate } = await Swal.fire({
        title: 'วันที่ไม่อนุมัติ',
        text: 'ระบุวันที่ไม่อนุมัติ (ถ้าต้องการย้อนหลัง) หรือกดตกลงเพื่อใช้วันนี้',
        input: 'date',
        inputValue: today,
        showCancelButton: true,
        confirmButtonText: 'ตกลง',
        cancelButtonText: 'ยกเลิก'
    });
    if (customRejectDate === undefined) return;

    const finalRejectDate = customRejectDate || today;

    Swal.fire({
        title: 'กำลังอัปเดตข้อมูล...',
        didOpen: () => Swal.showLoading(),
        allowOutsideClick: false
    });

    const now = new Date().toISOString();

    let updateData = {
        status: 'ไม่อนุมัติ',
        reject_comment: comment.trim(),
        updated_at: now,
        approved_at: now,
        approved_date: finalRejectDate
    };

    if (currentUserRole === 'super_admin') {
        const leaveFull = allLeavesData.find(x => x.id === id);

        updateData.ack_admin = true;
        updateData.ack_deputy = true;
        updateData.ack_admin_at = now;
        updateData.ack_deputy_at = now;

        if (leaveFull && needsHeadAck(leaveFull) && !leaveFull.ack_head) {
            updateData.ack_head = true;
            updateData.ack_head_at = now;
            const dept = leaveFull.core_personnel?.department;
            const head = (window.allDeptHeads || []).find(h => h.department_name === dept);
            if (head) {
                updateData.head_personnel_id = head.personnel_id;
                updateData.head_department = head.department_name;
            }
        }

        if (leaveFull && needsAcademicAck(leaveFull) && !leaveFull.ack_academic) {
            updateData.ack_academic = true;
            updateData.ack_academic_at = now;
            updateData.academic_personnel_id = window.academicPersonnelId || null;
        }
    }

    const { error } = await db.from('leave_requests').update(updateData).eq('id', id);

    if (error) {
        Swal.fire('ผิดพลาด', error.message, 'error');
    } else {
        await logUserAction(`ไม่อนุมัติใบลา ID: ${id} (เหตุผล: ${comment})`, 'leave');
        Swal.fire({
            icon: 'success',
            title: 'ไม่อนุมัติเรียบร้อย',
            timer: 1500,
            showConfirmButton: false
        });
        await loadDashboardStats();
    }
}

function showRejectComment(comment) {
    Swal.fire({ icon: 'info', title: 'เหตุผลที่ไม่อนุมัติ', html: `<div class="text-left bg-rose-50 p-4 rounded-xl border border-rose-100 text-rose-800 mt-2 font-medium">${comment}</div>`, confirmButtonColor: '#4f46e5', confirmButtonText: 'ปิดหน้าต่าง' });
}

// ----- ลบใบลา -----
async function deleteLeave(id, name) {
    if (!isModuleAdmin && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    const { data: leave, error: fetchError } = await db.from('leave_requests').select('status').eq('id', id).single();
    if (fetchError) { Swal.fire('ผิดพลาด', fetchError.message, 'error'); return; }
    if (leave.status === 'อนุมัติ' && !canManageSettings(currentUserRole)) {
        Swal.fire('ไม่สามารถลบได้', 'รายการลาที่อนุมัติแล้วไม่สามารถลบได้ เพื่อรักษาความถูกต้องของสถิติ หากจำเป็นต้องลบ โปรดติดต่อ Super Admin', 'warning');
        return;
    }
    const { isConfirmed } = await Swal.fire({ title: 'ลบรายการลานี้?', html: `ต้องการลบรายการลาของ <b>${name}</b> หรือไม่?`, icon: 'warning', showCancelButton: true, confirmButtonColor: '#dc2626', confirmButtonText: 'ลบข้อมูล' });
    if (isConfirmed) {
        Swal.fire({ title: 'กำลังลบ...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });
        const { error } = await db.from('leave_requests').delete().eq('id', id);
        if (!error) {
            await logUserAction(`ลบใบลา ID: ${id} (${name})`, 'leave');
            await loadDashboardStats();
            Swal.fire({ icon: 'success', title: 'ลบสำเร็จ', timer: 1500, showConfirmButton: false });
        }
        else Swal.fire('ผิดพลาด', error.message, 'error');
    }
}

// ==========================================
// ยกเลิกรับทราบทั้งหมด (เฉพาะ Super Admin)
// ==========================================
async function resetAllAcknowledge(id) {
    if (currentUserRole !== 'super_admin') {
        Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้นที่ดำเนินการนี้ได้', 'warning');
        return;
    }

    const { isConfirmed } = await Swal.fire({
        title: 'ยืนยันการยกเลิกรับทราบทั้งหมด',
        html: 'คุณต้องการยกเลิกรับทราบทั้งหมด (หัวหน้ากลุ่มสาระฯ, แอดมิน, รองผู้อำนวยการ) และเปลี่ยนสถานะเป็น "รออนุมัติ" ใช่หรือไม่?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'ใช่, ยกเลิกเลย',
        cancelButtonText: 'ยกเลิก'
    });

    if (!isConfirmed) return;

    Swal.fire({
        title: 'กำลังดำเนินการ...',
        didOpen: () => Swal.showLoading(),
        allowOutsideClick: false,
        showConfirmButton: false
    });

    try {
        const updateData = {
            ack_admin: false,
            ack_admin_at: null,
            ack_deputy: false,
            ack_deputy_at: null,
            ack_head: false,
            ack_head_at: null,
            head_personnel_id: null,
            head_department: null,
            ack_academic: false,
            ack_academic_at: null,
            academic_personnel_id: null,
            status: 'รออนุมัติ',
            reject_comment: null,
            approved_at: null,
            approved_date: null,
            updated_at: new Date().toISOString()
        };

        const { error } = await db.from('leave_requests')
            .update(updateData)
            .eq('id', id);

        if (error) throw error;

        await logUserAction(`ยกเลิกรับทราบทั้งหมด ID: ${id} (Super Admin)`, 'leave');
        Swal.fire({
            icon: 'success',
            title: 'ดำเนินการสำเร็จ',
            text: 'ยกเลิกรับทราบทั้งหมดเรียบร้อย สถานะกลับเป็นรออนุมัติ',
            timer: 1500,
            showConfirmButton: false
        });
        await loadDashboardStats();

    } catch (err) {
        console.error('resetAllAcknowledge error:', err);
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
}

// ==========================================
// ดูรายละเอียดใบลา
// ==========================================
function viewLeave(id) {
    const l = allLeavesData.find(x => x.id === id);
    if (!l) return;

    // ✅ NEW: แสดงรูปบุคลากรใน view modal
    setPersonnelPhotoBar('view', l.core_personnel);

    const effectiveRole = currentUserRole === 'teacher' && (isAdminMode || isModuleAdmin) ? 'admin' : currentUserRole;
    const isSuperAdminView = effectiveRole === 'super_admin';

    function fmt(iso) {
        if (!iso) return '-';
        const p = iso.split('-');
        return `${p[2]}/${p[1]}/${parseInt(p[0]) + 543}`;
    }

    function formatDateOnly(iso) {
        if (!iso) return '-';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '-';
        const months = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
            'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
        return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
    }

    const approvedDisplay = l.approved_date || l.approved_at;
    const leaveInfoHtml = `
        <div class="border border-slate-200 rounded-xl p-3 space-y-2 mb-4">
            <div class="flex justify-between items-center">
                <span class="text-sm font-bold text-slate-600">ประเภทการลา</span>
                <span class="font-bold text-slate-800">${l.type}</span>
            </div>
            <div class="flex justify-between items-center">
                <span class="text-sm font-bold text-slate-600">ช่วงวันที่</span>
                <span class="font-bold text-slate-800">${fmt(l.start_date)} - ${fmt(l.end_date)}</span>
            </div>
            <div class="flex justify-between items-center">
                <span class="text-sm font-bold text-slate-600">จำนวนวัน</span>
                <span class="font-bold text-slate-800">${l.is_half_day ? '0.5 (ครึ่งวัน)' : l.total_days + ' วัน'}</span>
            </div>
            <div class="flex justify-between items-center">
                <span class="text-sm font-bold text-slate-600">สาเหตุ</span>
                <span class="font-bold text-slate-800">${l.reason}</span>
            </div>
            <div class="flex justify-between items-center">
                <span class="text-sm font-bold text-slate-600">สถานะ</span>
                <span>${l.status === 'รออนุมัติ'
            ? '<span class="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full text-xs font-bold">รออนุมัติ</span>'
            : l.status === 'อนุมัติ'
                ? '<span class="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full text-xs font-bold">อนุมัติ</span>'
                : '<span class="bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full text-xs font-bold">ไม่อนุมัติ</span>'
        }</span>
            </div>
            ${l.reject_comment
            ? `<div class="flex justify-between items-start gap-2">
                       <span class="text-sm font-bold text-slate-600 flex-shrink-0">เหตุผลที่ไม่อนุมัติ</span>
                       <span class="text-rose-700 text-sm text-right">${l.reject_comment}</span>
                   </div>`
            : ''}
            ${approvedDisplay
            ? `<div class="flex justify-between items-center">
                       <span class="text-sm font-bold text-slate-600">อนุมัติเมื่อ</span>
                       <span class="text-slate-600 text-sm">${formatDateOnly(approvedDisplay)}</span>
                   </div>`
            : ''}
            ${l.submitted_date
            ? `<div class="flex justify-between items-center">
                       <span class="text-sm font-bold text-slate-600">วันที่ส่งใบลา</span>
                       <span class="text-slate-600 text-sm">${formatDateOnly(l.submitted_date)}</span>
                   </div>`
            : ''}
            ${l.attachment_file_id
            ? `<div class="flex justify-between items-center">
                       <span class="text-sm font-bold text-slate-600">ไฟล์หลักฐาน</span>
                       <a href="https://lh5.googleusercontent.com/d/${l.attachment_file_id}" target="_blank" class="text-blue-600 hover:underline text-sm">ดูไฟล์</a>
                   </div>`
            : ''}
        </div>
    `;

    function buildAckRow(label, field) {
        const done = !!l[field];
        const atField = field + '_at';
        const atValue = l[atField] ? formatDateOnly(l[atField]) : '';

        let buttonHtml = '';
        if (isSuperAdminView && !done) {
            buttonHtml = `<button onclick="acknowledgeLeave('${l.id}', '${field}'); closeViewModal()" class="ml-2 px-3 py-1 bg-teal-500 hover:bg-teal-600 text-white rounded-lg text-xs font-bold shadow-sm transition"><i class="fas fa-check-double mr-1"></i> รับทราบแทน</button>`;
        } else if (effectiveRole === 'admin' && field === 'ack_admin' && !done) {
            buttonHtml = `<button onclick="acknowledgeLeave('${l.id}', '${field}'); closeViewModal()" class="ml-2 px-3 py-1 bg-teal-500 hover:bg-teal-600 text-white rounded-lg text-xs font-bold shadow-sm transition"><i class="fas fa-check-double mr-1"></i> รับทราบ</button>`;
        } else if (effectiveRole === 'deputy' && field === 'ack_deputy' && !done) {
            buttonHtml = `<button onclick="acknowledgeLeave('${l.id}', '${field}'); closeViewModal()" class="ml-2 px-3 py-1 bg-teal-500 hover:bg-teal-600 text-white rounded-lg text-xs font-bold shadow-sm transition"><i class="fas fa-check-double mr-1"></i> รับทราบ</button>`;
        }

        let editBtn = '';
        if (done) {
            const canEdit = isSuperAdminView
                || (effectiveRole === 'admin' && field === 'ack_admin')
                || (effectiveRole === 'deputy' && field === 'ack_deputy');
            if (canEdit) {
                editBtn = `<button onclick="editAckDate('${l.id}', '${field}')" class="ml-2 px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold shadow-sm transition" title="แก้ไขวันที่รับทราบ"><i class="fas fa-edit mr-1"></i>แก้ไขวันที่</button>`;
            }
        }

        return `<div class="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
        <span class="text-sm text-slate-600">${label}</span>
        <div class="flex items-center gap-2 flex-wrap justify-end">
            ${done
                ? `<span class="text-xs font-bold text-teal-600 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full"><i class="fas fa-check-double mr-1"></i>รับทราบแล้ว${atValue ? ' (' + atValue + ')' : ''}</span>`
                : `<span class="text-xs font-bold text-slate-400 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full"><i class="fas fa-clock mr-1"></i>ยังไม่รับทราบ</span>`
            }
            ${buttonHtml}
            ${editBtn}
        </div>
    </div>`;
    }

    let headAckBtn = '';
    if (isSuperAdminView && needsHeadAck(l) && !l.ack_head) {
        headAckBtn = `<button onclick="acknowledgeLeaveHead('${l.id}'); closeViewModal()" class="ml-2 px-3 py-1 bg-purple-500 hover:bg-purple-600 text-white rounded-lg text-xs font-bold shadow-sm transition"><i class="fas fa-user-check mr-1"></i>รับทราบแทน</button>`;
    }

    let editAckHeadBtn = '';
    if (isSuperAdminView && l.ack_head) {
        editAckHeadBtn = `<button onclick="editAckHeadDate('${l.id}')" class="ml-2 px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold shadow-sm transition" title="แก้ไขวันที่รับทราบ"><i class="fas fa-edit mr-1"></i>แก้ไขวันที่</button>`;
    }

    let academicAckRow = '';
    if (needsAcademicAck(l)) {
        const academicStatus = getAcademicAckStatus(l);
        const isAcademicUser = (currentUser?.id === window.academicPersonnelId);

        let academicBtn = '';
        if (!l.ack_academic) {
            if (isSuperAdminView) {
                academicBtn = `<button onclick="acknowledgeLeaveAcademic('${l.id}'); closeViewModal()" class="ml-2 px-3 py-1 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-xs font-bold shadow-sm transition"><i class="fas fa-user-graduate mr-1"></i>รับทราบแทน</button>`;
            } else if (isAcademicUser) {
                academicBtn = `<button onclick="acknowledgeLeaveAcademic('${l.id}'); closeViewModal()" class="ml-2 px-3 py-1 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-xs font-bold shadow-sm transition"><i class="fas fa-check-double mr-1"></i>รับทราบ</button>`;
            }
        }

        let editAcademicBtn = '';
        if (l.ack_academic && (isSuperAdminView || isAcademicUser)) {
            editAcademicBtn = `<button onclick="editAckDate('${l.id}', 'ack_academic')" class="ml-2 px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold shadow-sm transition" title="แก้ไขวันที่"><i class="fas fa-edit mr-1"></i>แก้ไขวันที่</button>`;
        }
        academicAckRow = `
        <div class="flex items-center justify-between py-2 border-b border-slate-100">
            <span class="text-sm text-slate-600"><i class="fas fa-user-graduate text-slate-400 mr-1.5"></i>รองวิชาการ</span>
            <div class="flex items-center gap-2 flex-wrap justify-end">
                ${l.ack_academic
                ? `<span class="text-xs font-bold text-teal-600 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full"><i class="fas fa-check-double mr-1"></i>รับทราบแล้ว${l.ack_academic_at ? ' (' + formatDateOnly(l.ack_academic_at) + ')' : ''}</span>`
                : `<span class="text-xs font-bold text-slate-400 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full"><i class="fas fa-clock mr-1"></i>ยังไม่รับทราบ</span>`
            }
                ${academicBtn}
                ${editAcademicBtn}
            </div>
        </div>
    `;
    }

    const headAckRow = needsAcademicAck(l) ? '' : `
    <div class="flex items-center justify-between py-2 border-b border-slate-100">
        <span class="text-sm text-slate-600"><i class="fas fa-users text-slate-400 mr-1.5"></i>หัวหน้ากลุ่มสาระฯ</span>
        <div class="flex items-center gap-2 flex-wrap justify-end">
            ${l.ack_head
            ? `<span class="text-xs font-bold text-teal-600 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full"><i class="fas fa-check-double mr-1"></i>รับทราบแล้ว${l.ack_head_at ? ' (' + formatDateOnly(l.ack_head_at) + ')' : ''}</span>`
            : (needsHeadAck(l)
                ? `<span class="text-xs font-bold text-slate-400 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full"><i class="fas fa-clock mr-1"></i>ยังไม่รับทราบ</span>`
                : `<span class="text-xs font-bold text-slate-400 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full"><i class="fas fa-minus mr-1"></i>ไม่ต้องรับทราบ</span>`
            )
        }
            ${headAckBtn}
            ${editAckHeadBtn}
        </div>
    </div>
`;

    const ackHtml = `
    <div class="border border-slate-200 rounded-xl p-3">
        <p class="text-xs font-bold text-slate-500 mb-2">
            <i class="fas fa-signature mr-1 text-indigo-400"></i>สถานะการรับทราบ
        </p>
        ${academicAckRow}
        ${headAckRow}
        ${buildAckRow('<i class="fas fa-user-tie text-slate-400 mr-1.5"></i>แอดมิน', 'ack_admin')}
        ${buildAckRow('<i class="fas fa-user-shield text-slate-400 mr-1.5"></i>รองผู้อำนวยการ', 'ack_deputy')}
    </div>
`;

    let actionHtml = '';
    if ((effectiveRole === 'super_admin' || effectiveRole === 'director') && l.status === 'รออนุมัติ') {
        const headOk = !needsHeadAck(l) || l.ack_head;
        const academicOk = !needsAcademicAck(l) || l.ack_academic;

        if (headOk && academicOk && l.ack_admin && l.ack_deputy) {
            actionHtml = `
                <div class="flex flex-wrap gap-2 pt-2">
                    <button onclick="updateStatus('${l.id}', 'อนุมัติ'); closeViewModal()" class="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 transition shadow-sm">
                        <i class="fas fa-thumbs-up"></i> อนุมัติ
                    </button>
                    <button onclick="rejectLeave('${l.id}'); closeViewModal()" class="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 transition shadow-sm">
                        <i class="fas fa-thumbs-down"></i> ไม่อนุมัติ
                    </button>
                </div>
            `;
        } else {
            const waitFor = [];
            if (!academicOk) waitFor.push('รองวิชาการ');
            if (!headOk) waitFor.push('หัวหน้ากลุ่มสาระฯ');
            if (!l.ack_admin) waitFor.push('แอดมิน');
            if (!l.ack_deputy) waitFor.push('รองผู้อำนวยการ');

            actionHtml = `
                <div class="text-xs text-amber-600 bg-amber-50 border border-amber-200 p-2 rounded-lg">
                    <i class="fas fa-info-circle mr-1"></i> ต้องรอให้ <b>${waitFor.join('</b>, <b>')}</b> รับทราบก่อน จึงจะสามารถอนุมัติ/ไม่อนุมัติได้
                </div>
            `;
        }
    }

    const fullHtml = `
        <div class="space-y-4">
            ${leaveInfoHtml}
            ${ackHtml}
            ${actionHtml ? `<div class="pt-2">${actionHtml}</div>` : ''}
        </div>
    `;

    document.getElementById('viewLeaveContent').innerHTML = fullHtml;
    document.getElementById('viewLeaveModal').classList.remove('hidden');
    document.getElementById('viewLeaveModal').classList.add('flex');
}

function closeViewModal() {
    document.getElementById('viewLeaveModal').classList.add('hidden');
    document.getElementById('viewLeaveModal').classList.remove('flex');
}

// ==========================================
// รับทราบใบลา
// ==========================================
async function acknowledgeLeave(id, field) {
    const allowedFields = { admin: 'ack_admin', deputy: 'ack_deputy' };
    if (!Object.values(allowedFields).includes(field)) return;

    const { data: leave, error: fetchError } = await db.from('leave_requests')
        .select('ack_admin, ack_deputy, status')
        .eq('id', id)
        .single();
    if (fetchError) {
        Swal.fire('ผิดพลาด', fetchError.message, 'error');
        return;
    }

    const isSuperAdminAck = currentUserRole === 'super_admin';

    if (!isSuperAdminAck && field === 'ack_deputy' && !leave.ack_admin) {
        Swal.fire({
            icon: 'warning',
            title: 'ไม่สามารถรับทราบได้',
            text: 'กรุณารอให้แอดมินรับทราบก่อน แล้วจึงค่อยกดรับทราบ',
            confirmButtonText: 'ตกลง'
        });
        return;
    }

    const today = new Date().toLocaleDateString('sv-SE');
    const { value: customDate } = await Swal.fire({
        title: 'วันที่รับทราบ',
        text: 'ระบุวันที่รับทราบ (ถ้าต้องการย้อนหลัง) หรือกดตกลงเพื่อใช้วันนี้',
        input: 'date',
        inputValue: today,
        showCancelButton: true,
        confirmButtonText: 'ตกลง',
        cancelButtonText: 'ยกเลิก'
    });
    if (customDate === undefined) return;

    const finalDate = customDate || today;
    const finalDateTime = new Date(finalDate + 'T12:00:00+07:00').toISOString();

    const now = new Date().toISOString();
    let updateData = { updated_at: now };
    updateData[field] = true;
    updateData[field + '_at'] = finalDateTime;

    Swal.fire({ title: 'กำลังบันทึก...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });
    const { error } = await db.from('leave_requests')
        .update(updateData)
        .eq('id', id);

    if (error) {
        Swal.fire('ผิดพลาด', error.message, 'error');
    } else {
        const labelMap = { ack_admin: 'แอดมิน', ack_deputy: 'รองผู้อำนวยการ' };
        await logUserAction(`รับทราบใบลา ID: ${id} (${labelMap[field]})`, 'leave');
        Swal.mixin({ toast: true, position: 'bottom-end', showConfirmButton: false, timer: 1500 })
            .fire({ icon: 'success', title: `บันทึกการรับทราบเรียบร้อย` });
        await loadDashboardStats();
    }
}

// ==========================================
// ฟังก์ชันส่งออก Excel
// ==========================================
function exportLeaveReport() {
    if (allLeavesData.length === 0) return Swal.fire('แจ้งเตือน', 'ไม่มีข้อมูลให้ส่งออก', 'info');
    const fmt = (iso) => { if (!iso) return '-'; const p = iso.split('-'); return `${p[2]}/${p[1]}/${parseInt(p[0]) + 543}`; };
    const exportData = allLeavesData.map(l => ({
        'วันที่ส่งใบลา': new Date(l.created_at).toLocaleDateString('th-TH'),
        'ชื่อ-สกุล': `${l.core_personnel.prefix || ''}${l.core_personnel.first_name} ${l.core_personnel.last_name}`,
        'ปีงบประมาณ': l.fiscal_year, 'รอบประเมิน': l.eval_round, 'ประเภทการลา': l.type,
        'เริ่มวันที่': fmt(l.start_date), 'ถึงวันที่': fmt(l.end_date),
        'จำนวน (วัน)': l.status === 'ไม่อนุมัติ' ? 0 : l.total_days,
        'จำนวน (ครั้ง)': l.status === 'ไม่อนุมัติ' ? 0 : 1,
        'สาเหตุ': l.reason, 'สถานะ': l.status, 'หมายเหตุ (ถ้าไม่อนุมัติ)': l.reject_comment || ''
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    ws['!cols'] = [{ wch: 15 }, { wch: 25 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 35 }, { wch: 15 }, { wch: 30 }];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "สรุปการลา");
    XLSX.writeFile(wb, `สรุปการลา_ปีงบประมาณ_${systemSettings.fiscal_year}_รอบ${systemSettings.eval_round}.xlsx`);
    logUserAction(`ส่งออกสรุปการลา (Excel)`, 'leave');
}

async function exportLeaveSummaryReport() {
    try {
        Swal.fire({ title: 'กำลังสร้างรายงาน...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });

        let personnel = allPersonnelData.filter(p => {
            const pos = p.position || '';
            if (pos.includes('ครูอัตราจ้าง')) return false;
            if (pos.includes('ครูพี่เลี้ยงเด็กพิการ')) return false;
            if (pos.includes('เจ้าหน้าที่สำนักงาน')) return false;
            if (pos.includes('พนักงานขับรถยนต์')) return false;
            if (pos.includes('พนักงานบริการ')) return false;
            if (pos.includes('พนักงานรักษาความปลอดภัย')) return false;

            return pos.includes('ผู้อำนวยการ') ||
                pos.includes('รองผู้อำนวยการ') ||
                pos.includes('ครู') ||
                pos.includes('พนักงานราชการ');
        });

        const { data: leaves, error: leavesErr } = await db.from('leave_requests')
            .select('personnel_id, type, total_days')
            .eq('fiscal_year', systemSettings.fiscal_year)
            .eq('eval_round', systemSettings.eval_round)
            .eq('status', 'อนุมัติ');
        if (leavesErr) throw leavesErr;

        const { data: attendances, error: attErr } = await db.from('personnel_attendance')
            .select('personnel_id, record_type')
            .eq('fiscal_year', systemSettings.fiscal_year)
            .eq('eval_round', systemSettings.eval_round);
        if (attErr) throw attErr;

        const stats = new Map();
        personnel.forEach(p => {
            stats.set(p.id, {
                lateCount: 0,
                personalCount: 0, personalDays: 0,
                sickCount: 0, sickDays: 0
            });
        });

        for (const l of leaves) {
            const s = stats.get(l.personnel_id);
            if (s) {
                if (l.type === 'ลากิจส่วนตัว') {
                    s.personalCount++;
                    s.personalDays += l.total_days;
                } else if (l.type === 'ลาป่วย') {
                    s.sickCount++;
                    s.sickDays += l.total_days;
                }
            }
        }
        for (const a of attendances) {
            if (a.record_type === 'มาสาย') {
                const s = stats.get(a.personnel_id);
                if (s) s.lateCount++;
            }
        }

        const reportData = [];
        for (const p of personnel) {
            const s = stats.get(p.id) || { lateCount: 0, personalCount: 0, personalDays: 0, sickCount: 0, sickDays: 0 };
            reportData.push({
                fullName: `${p.prefix || ''}${p.first_name} ${p.last_name}`,
                position: p.position || '',
                rank: p.academic_standing || '',
                department: p.department || '',
                lateCount: s.lateCount,
                personalCount: s.personalCount,
                personalDays: s.personalDays,
                sickCount: s.sickCount,
                sickDays: s.sickDays
            });
        }

        const departmentOrder = [
            'ภาษาไทย', 'คณิตศาสตร์',
            'วิทยาศาสตร์และเทคโนโลยี (วิทยาศาสตร์)',
            'วิทยาศาสตร์และเทคโนโลยี (เทคโนโลยี)',
            'สังคมศึกษา ศาสนาและวัฒนธรรม',
            'สุขศึกษาและพลศึกษา', 'ศิลปะ', 'การงานอาชีพ',
            'ภาษาต่างประเทศ (ภาษาอังกฤษ)', 'ภาษาต่างประเทศ (ภาษาจีน)', 'แนะแนว'
        ];
        function getDeptOrder(dept) {
            const idx = departmentOrder.indexOf(dept);
            return idx === -1 ? 999 : idx;
        }

        reportData.sort((a, b) => {
            const aIsVice = a.position.includes('รองผู้อำนวยการ');
            const bIsVice = b.position.includes('รองผู้อำนวยการ');
            if (aIsVice && !bIsVice) return -1;
            if (!aIsVice && bIsVice) return 1;
            if (aIsVice && bIsVice) return a.fullName.localeCompare(b.fullName, 'th');
            const deptA = getDeptOrder(a.department);
            const deptB = getDeptOrder(b.department);
            if (deptA !== deptB) return deptA - deptB;
            return a.fullName.localeCompare(b.fullName, 'th');
        });

        const excelRows = reportData.map((item, index) => ({
            'ลำดับที่': index + 1,
            'ชื่อ - สกุล': item.fullName,
            'ตำแหน่ง': item.position,
            'วิทยฐานะ': item.rank,
            'มาสาย (ครั้ง)': item.lateCount,
            'ลากิจ (ครั้ง)': item.personalCount,
            'ลากิจ (วัน)': item.personalDays,
            'ลาป่วย (ครั้ง)': item.sickCount,
            'ลาป่วย (วัน)': item.sickDays,
            'รวม (ครั้ง)': item.personalCount + item.sickCount,
            'รวม (วัน)': item.personalDays + item.sickDays
        }));

        if (excelRows.length === 0) {
            Swal.fire('แจ้งเตือน', 'ไม่มีข้อมูลบุคลากรในช่วงนี้', 'info');
            return;
        }

        const ws = XLSX.utils.json_to_sheet(excelRows);
        ws['!cols'] = [
            { wch: 8 }, { wch: 30 }, { wch: 25 }, { wch: 20 },
            { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
            { wch: 12 }, { wch: 12 }
        ];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'สรุปการลา_ตามกลุ่มสาระฯ');
        XLSX.writeFile(wb, `สรุปการลา_${systemSettings.fiscal_year}_รอบ${systemSettings.eval_round}.xlsx`);

        await logUserAction(`ส่งออกรายงานสรุปการลา (Excel)`, 'leave');
        Swal.fire({ icon: 'success', title: 'ส่งออกรายงานสำเร็จ', timer: 1500, showConfirmButton: false });
    } catch (err) {
        console.error(err);
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
}

async function exportAttendanceReport() {
    if (!isModuleAdmin && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    try {
        const { data: attendanceStats, error } = await db.from('personnel_attendance')
            .select('personnel_id, record_type')
            .eq('fiscal_year', systemSettings.fiscal_year)
            .eq('eval_round', systemSettings.eval_round);
        if (error) throw error;

        const counts = {};
        attendanceStats.forEach(att => {
            if (!counts[att.personnel_id]) {
                counts[att.personnel_id] = { late: 0, absent: 0 };
            }
            if (att.record_type === 'มาสาย') {
                counts[att.personnel_id].late++;
            } else if (att.record_type === 'ขาดราชการ') {
                counts[att.personnel_id].absent++;
            }
        });

        const personnelList = allPersonnelData;
        const exportData = personnelList
            .map(p => {
                const c = counts[p.id] || { late: 0, absent: 0 };
                return {
                    'ชื่อ-สกุล': `${p.prefix || ''}${p.first_name} ${p.last_name}`,
                    'กลุ่มสาระฯ/กลุ่มงาน': p.department || '-',
                    'มาสาย (ครั้ง)': c.late,
                    'ขาดราชการ (ครั้ง)': c.absent,
                    'รวม': c.late + c.absent
                };
            })
            .filter(item => item['รวม'] > 0);

        if (exportData.length === 0) {
            Swal.fire('แจ้งเตือน', 'ไม่มีข้อมูลการขาด/มาสายในช่วงนี้', 'info');
            return;
        }

        const ws = XLSX.utils.json_to_sheet(exportData);
        ws['!cols'] = [
            { wch: 30 },
            { wch: 28 },
            { wch: 15 },
            { wch: 15 },
            { wch: 10 }
        ];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'สรุปการขาด-มาสาย');
        XLSX.writeFile(wb, `สรุปการขาด_มาสาย_${systemSettings.fiscal_year}_รอบ${systemSettings.eval_round}.xlsx`);

        await logUserAction(`ส่งออกสรุปการขาด/มาสาย (Excel)`, 'leave');
        Swal.fire({ icon: 'success', title: 'ส่งออกข้อมูลสำเร็จ', timer: 1500, showConfirmButton: false });
    } catch (err) {
        console.error(err);
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
}

// ==========================================
// นำเข้า Excel
// ==========================================
async function importLeaveExcel(event) {
    if (!requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    const file = event.target.files[0]; if (!file) return; event.target.value = '';
    Swal.fire({ title: 'กำลังนำเข้าข้อมูล...', html: 'กรุณารอสักครู่ ระบบกำลังอ่านไฟล์ Excel', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const workbook = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
            const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { raw: false });
            if (rows.length === 0) throw new Error('ไม่พบข้อมูลในไฟล์ Excel');
            let success = 0;
            const skipped = [];
            for (let row of rows) {
                const fullName = row['ชื่อ-สกุล'] ? row['ชื่อ-สกุล'].trim() : '';
                const person = allPersonnelData.find(p => `${p.prefix || ''}${p.first_name} ${p.last_name}` === fullName || `${p.first_name} ${p.last_name}` === fullName);
                if (person) {
                    const parseDate = (d) => { if (!d) return null; const p = d.split('/'); return `${parseInt(p[2]) - 543}-${String(p[1]).padStart(2, '0')}-${String(p[0]).padStart(2, '0')}`; };
                    const impType  = row['ประเภทการลา'] || 'ลาป่วย';
                    const impStart = parseDate(row['เริ่มวันที่']);
                    const impEnd   = parseDate(row['ถึงวันที่']);
                    const impStatus = row['สถานะ'] || 'อนุมัติ';
                    if (!impStart || !impEnd || impEnd < impStart) { skipped.push(`${fullName}: วันที่ไม่ถูกต้อง`); continue; }
                    // ✅ ตรวจซ้ำก่อนนำเข้า (รวมกับแถวที่เพิ่งนำเข้าไปในไฟล์เดียวกัน เพราะ insert ทีละแถว)
                    if (impStatus !== 'ไม่อนุมัติ') {
                        const dup = await window.checkDuplicateLeave(person.id, impType, impStart, impEnd, null);
                        if (dup.exists) { skipped.push(`${fullName} ${impStart} - ${impEnd}: ซ้ำกับ ${dup.existingLeave.type}`); continue; }
                    }
                    const { error: impErr } = await db.from('leave_requests').insert({
                        personnel_id: person.id, type: impType, start_date: impStart, end_date: impEnd,
                        total_days: parseInt(row['จำนวน (วัน)']) || 0, reason: row['สาเหตุ'] || 'นำเข้าจากระบบเก่า',
                        fiscal_year: row['ปีงบประมาณ'] || systemSettings.fiscal_year, eval_round: row['รอบประเมิน'] || systemSettings.eval_round,
                        status: impStatus, reject_comment: row['หมายเหตุ (ถ้าไม่อนุมัติ)'] || null
                    });
                    if (impErr) { skipped.push(`${fullName} ${impStart} - ${impEnd}: ${impErr.message}`); continue; }
                    success++;
                }
            }
            await logUserAction(`นำเข้า Excel: ${success} รายการ`, 'leave');
            await loadDashboardStats();
            Swal.fire({
                icon: skipped.length ? 'warning' : 'success',
                title: 'นำเข้าเสร็จสิ้น',
                html: `นำเข้าสำเร็จ <b>${success}</b> รายการ` + (skipped.length
                    ? `<br>ข้าม <b>${skipped.length}</b> รายการ (ซ้ำ/ไม่ถูกต้อง)<div class="text-left text-xs mt-2 max-h-40 overflow-y-auto">${skipped.map(s => '• ' + s).join('<br>')}</div>`
                    : '')
            });
        } catch (err) { Swal.fire('ผิดพลาด', err.message, 'error'); }
    };
    reader.readAsArrayBuffer(file);
}

// ==========================================
// ระบบบันทึกขาด/มาสาย
// ==========================================
function initAttendanceFlatpickr() {
    flatpickr(".att-datepicker", { locale: "th", dateFormat: "Y-m-d", altInput: true, altFormat: "j F Y" });
}

async function loadAttendanceTable() {
    try {
        const { data, error } = await db.from('personnel_attendance')
            .select('*, core_personnel!personnel_id(prefix, first_name, last_name, department)')
            .eq('fiscal_year', systemSettings.fiscal_year)
            .eq('eval_round', systemSettings.eval_round)
            .order('record_date', { ascending: false });
        if (error) throw error;
        allAttendanceData = data || [];
        renderAttendanceTable();
    } catch (err) {
        console.error('Error loading attendance:', err);
        Swal.fire('ข้อผิดพลาด', 'ไม่สามารถโหลดข้อมูลการขาด/มาสายได้', 'error');
    }
}
function renderAttendanceTable() {
    if ($.fn.DataTable.isDataTable('#attendanceTable')) $('#attendanceTable').DataTable().destroy();
    const tbody = document.getElementById('tb-attendance');
    const fmtDate = (iso) => { if (!iso) return '-'; const p = iso.split('-'); return `${p[2]}/${p[1]}/${parseInt(p[0]) + 543}`; };
    if (allAttendanceData.length > 0) {
        tbody.innerHTML = allAttendanceData.map(a => {
            const fullName = `${a.core_personnel?.prefix || ''}${a.core_personnel?.first_name} ${a.core_personnel?.last_name}`;
            const dept = a.core_personnel?.department || '-';
            const typeClass = a.record_type === 'มาสาย' ? 'bg-orange-100 text-orange-700 border-orange-200' : 'bg-red-100 text-red-700 border-red-200';
            const typeBadge = `<span class="px-3 py-1 rounded-full text-xs font-bold border ${typeClass}">${a.record_type}</span>`;
            return `<tr class="hover:bg-slate-50">
                <td class="text-center">${fmtDate(a.record_date)}</td>
                <td class="font-bold text-slate-700">${fullName}</td>
                <td class="text-slate-600 text-sm">${dept}</td>
                <td class="text-center">${typeBadge}</td>
                <td class="text-slate-500 text-sm truncate max-w-[200px]">${a.reason || '-'}</td>
                <td class="text-center whitespace-nowrap">
                    <button onclick="openAttendanceModal('edit', '${a.id}')" class="bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white px-2 py-1.5 rounded-lg transition shadow-sm mr-1" title="แก้ไข"><i class="fas fa-edit"></i></button>
                    <button onclick="deleteAttendance('${a.id}')" class="text-slate-300 hover:text-rose-600 transition p-1.5" title="ลบ"><i class="fas fa-trash-alt"></i></button>
                </td>
            </tr>`;
        }).join('');
    } else tbody.innerHTML = '';
    attendanceDataTable = $('#attendanceTable').DataTable({
        responsive: true, language: { url: 'https://cdn.datatables.net/plug-ins/2.3.7/i18n/th.json' },
        order: [[0, 'desc']], columnDefs: [{ orderable: false, targets: [5] }]
    });
}

function openAttendanceModal(mode, id = null) {
    if (!isModuleAdmin && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    $('#attendanceForm')[0].reset();
    $('#att_id').val('');
    $('#att_department').val('');

    const optionsHtml = $('#filter-personnel').html();
    const attEl = document.getElementById('att_personnel_id');
    if (attEl.tomselect) attEl.tomselect.destroy();
    attEl.innerHTML = optionsHtml;
    new TomSelect(attEl, {
        create: false,
        placeholder: '-- ค้นหาและเลือกรายชื่อ --',
        dropdownParent: 'body',
        onChange: function (value) {
            const person = allPersonnelData.find(p => p.id === value);
            $('#att_department').val(person?.department || 'ไม่ระบุ/ไม่มีกลุ่มสาระฯ');
        }
    });
    attEl.tomselect.clear(true);

    const recordDateInput = document.querySelector("#att_record_date");
    if (!recordDateInput._flatpickr) {
        flatpickr("#att_record_date", {
            locale: "th",
            dateFormat: "Y-m-d",
            altInput: true,
            altFormat: "j F Y"
        });
    }

    if (mode === 'add') {
        $('#att_modal_title').html('<i class="fas fa-plus-circle mr-2"></i>เพิ่มรายการ ขาด/มาสาย');
        if (recordDateInput._flatpickr) {
            recordDateInput._flatpickr.setDate(new Date());
        } else {
            document.querySelector("#att_record_date").value = new Date().toISOString().split('T')[0];
        }
    } else if (mode === 'edit') {
        $('#att_modal_title').html('<i class="fas fa-edit mr-2"></i>แก้ไขรายการ');
        const record = allAttendanceData.find(r => r.id === id);
        if (record) {
            $('#att_id').val(record.id);
            attEl.tomselect.setValue(record.personnel_id);
            if (recordDateInput._flatpickr) {
                recordDateInput._flatpickr.setDate(record.record_date);
            } else {
                document.querySelector("#att_record_date").value = record.record_date;
            }
            $('#att_record_type').val(record.record_type);
            $('#att_reason').val(record.reason);
        }
    }
    $('#attendanceModal').removeClass('hidden');
}

function closeAttendanceModal() { $('#attendanceModal').addClass('hidden'); }
$('#attendanceForm').on('submit', async function (e) {
    e.preventDefault();
    if (!isModuleAdmin && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    const id = $('#att_id').val();
    const payload = {
        personnel_id: $('#att_personnel_id').val(),
        record_date: $('#att_record_date').val(),
        record_type: $('#att_record_type').val(),
        reason: $('#att_reason').val(),
        fiscal_year: systemSettings.fiscal_year,
        eval_round: systemSettings.eval_round,
    };
    if (!payload.personnel_id) return Swal.fire('แจ้งเตือน', 'กรุณาเลือกบุคลากร', 'warning');
    Swal.fire({ title: 'กำลังบันทึก...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });
    let dbError;
    if (id) {
        payload.updated_at = new Date().toISOString();
        const { error } = await db.from('personnel_attendance').update(payload).eq('id', id);
        dbError = error;
    } else {
        const { error } = await db.from('personnel_attendance').insert([payload]);
        dbError = error;
    }
    if (dbError) Swal.fire('ข้อผิดพลาด', dbError.message, 'error');
    else {
        await logUserAction(`${id ? 'แก้ไข' : 'เพิ่ม'}รายการขาด/มาสาย (${payload.record_type})`, 'leave');
        closeAttendanceModal();
        Swal.fire({ title: 'บันทึกสำเร็จ', icon: 'success', timer: 1500, showConfirmButton: false });
        await loadAttendanceTable();
    }
});
async function deleteAttendance(id) {
    if (!isModuleAdmin && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    const { isConfirmed } = await Swal.fire({ title: 'ยืนยันการลบ?', text: 'คุณต้องการลบรายการนี้ใช่หรือไม่?', icon: 'warning', showCancelButton: true, confirmButtonColor: '#dc2626', confirmButtonText: 'ใช่, ลบเลย!' });
    if (isConfirmed) {
        Swal.fire({ title: 'กำลังลบ...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });
        const { error } = await db.from('personnel_attendance').delete().eq('id', id);
        if (error) Swal.fire('ผิดพลาด', error.message, 'error');
        else {
            await logUserAction(`ลบรายการขาด/มาสาย ID: ${id}`, 'leave');
            Swal.fire({ icon: 'success', title: 'ลบสำเร็จ', timer: 1500, showConfirmButton: false });
            await loadAttendanceTable();
        }
    }
}

// ==========================================
// สร้างใบลา (Admin)
// ==========================================
function initAdminFlatpickr() {
    const config = {
        locale: 'th',
        dateFormat: 'd/m/Y',
        onChange: function (selectedDates, dateStr, instance) {
            if (selectedDates[0]) {
                const id = instance.element.id;
                const d = selectedDates[0];
                $(`#${id}_iso`).val(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
                instance.element.value = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear() + 543}`;
            }
            adminCalculateDays();
        },
        onReady: (_, __, inst) => { const yearEl = inst.calendarContainer?.querySelector('.cur-year'); if (yearEl && parseInt(yearEl.value) < 2400) yearEl.value = parseInt(yearEl.value) + 543; },
        onMonthChange: (_, __, inst) => { const yearEl = inst.calendarContainer?.querySelector('.cur-year'); if (yearEl && parseInt(yearEl.value) < 2400) yearEl.value = parseInt(yearEl.value) + 543; },
        onYearChange: (_, __, inst) => { const yearEl = inst.calendarContainer?.querySelector('.cur-year'); if (yearEl && parseInt(yearEl.value) < 2400) yearEl.value = parseInt(yearEl.value) + 543; }
    };
    flatpickr("#admin_start_date", config);
    flatpickr("#admin_end_date", config);
    flatpickr("#admin_submitted_date", config);
}

window.adminCalculateDays = async function () {
    const startIso = $('#admin_start_date_iso').val();
    const endIso = $('#admin_end_date_iso').val();
    const type = $('#admin_leave_type').val();
    const isHalfDay = $('#admin_is_half_day').is(':checked');
    const days = await window.calculateDaysWithHalfDay(startIso, endIso, type, isHalfDay);
    $('#admin_calc_days').text(days);

    const wrapper = document.getElementById('admin_evidence_upload_wrapper');
    const fileInput = document.getElementById('admin_evidence_file');
    if (days >= 3 && type === 'ลาป่วย') {
        wrapper.classList.remove('hidden');
        fileInput.setAttribute('required', 'required');
    } else {
        wrapper.classList.add('hidden');
        fileInput.removeAttribute('required');
        fileInput.value = '';
    }
};

function adminUpdateLeaveGuide() {
    const type = $('#admin_leave_type').val();
    const guideBox = $('#admin_leave_guide');

    const personnelId = $('#admin_personnel_id').val();
    const personnel = allPersonnelData.find(p => p.id === personnelId);
    const prefix = personnel?.prefix || '';
    const gender = window.getGenderFromPrefix(prefix);

    const resetLeaveType = () => {
        $('#admin_leave_type').val('');
        guideBox.addClass('hidden');
        adminCalculateDays();
    };

    if (type === 'ลาคลอดบุตร' && gender !== 'หญิง') {
        Swal.fire({
            icon: 'error',
            title: 'ไม่สามารถเลือกลาคลอดบุตรได้',
            text: 'บุคลากรท่านนี้เป็นเพศชาย ไม่มีสิทธิ์ลาคลอดบุตร',
            confirmButtonText: 'ตกลง'
        }).then(() => resetLeaveType());
        return;
    }

    if (type === 'ลาไปช่วยเหลือภริยาที่คลอดบุตร' && gender !== 'ชาย') {
        Swal.fire({
            icon: 'error',
            title: 'ไม่สามารถเลือกลาไปช่วยเหลือภริยาได้',
            text: 'บุคลากรท่านนี้เป็นเพศหญิง ไม่มีสิทธิ์ลาไปช่วยเหลือภริยาที่คลอดบุตร',
            confirmButtonText: 'ตกลง'
        }).then(() => resetLeaveType());
        return;
    }

    if (type === 'ลาพักผ่อน') {
        Swal.fire({
            icon: 'warning',
            title: 'ไม่สามารถเลือกลาพักผ่อนได้',
            text: 'ผู้ปฏิบัติงานในสถานศึกษาและได้หยุดราชการตามวันหยุดภาคการศึกษาเกินกว่าวันลาพักผ่อน (ปิดเทอม) ไม่มีสิทธิ์ลาพักผ่อน',
            confirmButtonText: 'ตกลง'
        }).then(() => resetLeaveType());
        return;
    }

    const guides = {
        "ลาป่วย": "<i class='fas fa-info-circle'></i> ลาป่วยตั้งแต่ 3 วันทำการขึ้นไป ให้แนบใบรับรองแพทย์",
        "ลากิจส่วนตัว": "<i class='fas fa-info-circle'></i> ต้องส่งใบอนุญาตล่วงหน้าก่อนวันลาอย่างน้อย 3 วันทำการ",
        "ลาคลอดบุตร": "<i class='fas fa-info-circle'></i> ลาคลอดบุตรได้ 90 วัน (นับรวมวันหยุดราชการ)",
        "ลาไปช่วยเหลือภริยาที่คลอดบุตร": "<i class='fas fa-info-circle'></i> ลาได้ครั้งหนึ่งติดต่อกันไม่เกิน 15 วันทำการ"
    };
    if (guides[type]) guideBox.html(guides[type]).removeClass('hidden');
    else guideBox.addClass('hidden');
    adminCalculateDays();
}

async function openAdminLeaveModal() {
    if (!isModuleAdmin && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    const selectEl = document.getElementById('admin_personnel_id');
    if (selectEl.tomselect) selectEl.tomselect.destroy();
    let options = '<option value="">-- เลือกบุคลากร --</option>';
    allPersonnelData.forEach(p => {
        options += `<option value="${p.id}">${p.prefix || ''}${p.first_name} ${p.last_name}</option>`;
    });
    selectEl.innerHTML = options;
    new TomSelect(selectEl, { create: false, placeholder: 'ค้นหาชื่อบุคลากร', dropdownParent: 'body' });

    $('#adminLeaveForm')[0].reset();
    $('#admin_leave_id').val('');
    $('#admin_start_date_iso, #admin_end_date_iso, #admin_submitted_date_iso').val('');
    $('#admin_calc_days').text('0');
    $('#admin_leave_guide').addClass('hidden');
    document.getElementById('admin_evidence_upload_wrapper').classList.add('hidden');
    document.getElementById('admin_evidence_file').value = '';
    document.getElementById('admin_existing_evidence').classList.add('hidden');

    initAdminFlatpickr();
    $('#adminLeaveModal').removeClass('hidden').addClass('flex');
}

function closeAdminLeaveModal() {
    $('#adminLeaveModal').addClass('hidden').removeClass('flex');
}

// ============================================================
// ✅ saveLeaveForAdmin — ฉบับเต็ม (เพิ่มการป้องกันการบันทึกซ้ำ)
// ============================================================
window.saveLeaveForAdmin = async function (e) {
    e.preventDefault();

    // ---------- 0) ตรวจสิทธิ์ ----------
    if (!isModuleAdmin && !requireAdmin(currentUserRole, isAdminMode, 'เฉพาะผู้ดูแลระบบเท่านั้น')) return;

    // ---------- 1) เก็บค่าจากฟอร์ม ----------
    const personnelId    = $('#admin_personnel_id').val();
    const type           = $('#admin_leave_type').val();
    const reason         = $('#admin_reason').val().trim();
    const startDate      = $('#admin_start_date_iso').val();   // Y-m-d
    const endDate        = $('#admin_end_date_iso').val();     // Y-m-d
    const totalDays      = parseFloat($('#admin_calc_days').text());
    const contactAddress = $('#admin_contact_address').val().trim();
    const phoneNumber    = $('#admin_phone_number').val().trim();
    const isHalfDay      = $('#admin_is_half_day').is(':checked');
    const submittedDateIso = $('#admin_submitted_date_iso').val() || null;

    // ---------- 2) ตรวจข้อมูลเบื้องต้น ----------
    if (!personnelId) {
        return Swal.fire('แจ้งเตือน', 'กรุณาเลือกบุคลากร', 'warning');
    }
    if (!type) {
        return Swal.fire('แจ้งเตือน', 'กรุณาเลือกประเภทการลา', 'warning');
    }
    if (!startDate || !endDate) {
        return Swal.fire('ข้อมูลไม่ครบ', 'กรุณาระบุวันเริ่มต้นและวันสิ้นสุดการลา', 'warning');
    }
    if (new Date(endDate) < new Date(startDate)) {
        return Swal.fire('วันที่ไม่ถูกต้อง', 'วันสิ้นสุดต้องไม่มาก่อนวันเริ่มลา', 'warning');
    }
    if (isNaN(totalDays) || totalDays <= 0) {
        return Swal.fire('ข้อมูลไม่ถูกต้อง', 'จำนวนวันลาต้องมากกว่า 0 วัน', 'warning');
    }

    // ---------- 3) ✅ ตรวจการลาซ้ำ (ทำก่อนอัปโหลดไฟล์) ----------
    let duplicate;
    try {
        duplicate = await window.checkDuplicateLeave(
            personnelId,
            type,
            startDate,
            endDate,
            null,  // insert ใหม่ → ไม่มี excludeId
            { isHalfDay }
        );
    } catch (err) {
        console.error('checkDuplicateLeave error:', err);
        return Swal.fire('ตรวจสอบการลาซ้ำไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง', 'error'); // ❌ ไม่บันทึก
    }

    // กรณีวันที่ผิดจาก helper
    if (duplicate?.invalid) {
        return Swal.fire('วันที่ไม่ถูกต้อง', 'วันสิ้นสุดต้องไม่มาก่อนวันเริ่มลา', 'warning');
    }

    // ---------- 4) ✅ พบการลาซ้ำ → บล็อกทันที ----------
    if (duplicate?.exists) {
        const ex = duplicate.existingLeave || {};
        const exName = ex.core_personnel
            ? `${ex.core_personnel.prefix || ''}${ex.core_personnel.first_name || ''} ${ex.core_personnel.last_name || ''}`.trim()
            : 'บุคลากร';

        const fmt = (iso) => {
            if (!iso) return '-';
            const p = String(iso).split('-');
            if (p.length !== 3) return iso;
            return `${p[2]}/${p[1]}/${parseInt(p[0], 10) + 543}`;
        };

        const allConflicts = Array.isArray(duplicate.allConflicts) && duplicate.allConflicts.length > 1
            ? duplicate.allConflicts
            : [ex];

        const conflictListHtml = allConflicts.map((c, i) => `
            <div class="bg-amber-50 border border-amber-200 rounded-lg p-2.5 mb-1.5">
                <p class="text-xs text-slate-500">รายการที่ ${i + 1}</p>
                <p class="text-sm font-bold text-slate-700">${c.type || '-'}${c.sameType ? ' <span class="text-[10px] text-rose-600">(ประเภทเดียวกัน)</span>' : ''}</p>
                <p class="text-sm">📅 ${fmt(c.start_date)} - ${fmt(c.end_date)}</p>
                <p class="text-xs">📌 สถานะ: <b>${c.status || '-'}</b>${c.is_half_day ? ' • ⏰ ครึ่งวัน' : ''}</p>
            </div>
        `).join('');

        await Swal.fire({
            icon: 'warning',
            title: 'ไม่สามารถบันทึกได้: พบการลาซ้ำ',
            html: `
                <div class="text-left text-sm">
                    <p class="mb-2">
                        บุคลากร <b>${exName}</b> มีใบลาที่มีช่วงวันที่ทับซ้อนอยู่แล้ว
                        (ไม่ว่าจะเป็นประเภทใด ไม่สามารถลาซ้อนวันกันได้):
                    </p>
                    ${conflictListHtml}
                    <p class="mt-3 text-xs text-slate-500">
                        กรุณาตรวจสอบ/แก้ไขใบลาเดิม หรือเลือกช่วงวันที่อื่น
                    </p>
                </div>
            `,
            confirmButtonText: 'รับทราบ',
            width: 520
        });
        return;   // ❌ หยุด — ไม่บันทึก
    }

    // ---------- 5) อัปโหลดหลักฐาน (ถ้าจำเป็น) ----------
    let attachmentFileId = null;
    const fileInput = document.getElementById('admin_evidence_file');
    if (totalDays >= 3 && type === 'ลาป่วย') {
        if (fileInput && fileInput.files && fileInput.files.length > 0) {
            const file = fileInput.files[0];
            if (file.size > 5 * 1024 * 1024) {
                return Swal.fire('ไฟล์ใหญ่เกินไป', 'กรุณาอัปโหลดไฟล์ขนาดไม่เกิน 5MB', 'warning');
            }
            try {
                attachmentFileId = await window.uploadEvidenceFile(
                    file,
                    systemSettings.evidence_folder_id,
                    systemSettings.gas_url
                );
            } catch (err) {
                return Swal.fire('อัปโหลดไม่สำเร็จ', err.message, 'error');
            }
        } else {
            return Swal.fire(
                'แจ้งเตือน',
                'กรุณาอัปโหลดไฟล์หลักฐาน (จำเป็นสำหรับการลา 3 วันขึ้นไป)',
                'warning'
            );
        }
    }

    // ---------- 6) ยืนยันก่อนบันทึกจริง ----------
    const confirmSave = await Swal.fire({
        icon: 'question',
        title: 'ยืนยันการบันทึกใบลา',
        html: `
            <div class="text-left text-sm">
                <p><b>บุคลากร:</b> ${$('#admin_personnel_id option:selected').text() || '-'}</p>
                <p><b>ประเภท:</b> ${type}</p>
                <p><b>ช่วงวันที่:</b> ${window.formatDateThai ? window.formatDateThai(startDate) : startDate}
                   - ${window.formatDateThai ? window.formatDateThai(endDate) : endDate}</p>
                <p><b>จำนวนวัน:</b> ${totalDays} วัน${isHalfDay ? ' (ครึ่งวัน)' : ''}</p>
            </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'บันทึก',
        cancelButtonText: 'ยกเลิก'
    });
    if (!confirmSave.isConfirmed) return;

    // ---------- 7) บันทึก ----------
    Swal.fire({
        title: 'กำลังบันทึก...',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    const payload = {
        personnel_id: personnelId,
        type,
        reason,
        start_date: startDate,
        end_date: endDate,
        total_days: totalDays,
        contact_address: contactAddress,
        phone_number: phoneNumber,
        fiscal_year: systemSettings.fiscal_year,
        eval_round: systemSettings.eval_round,
        status: 'รออนุมัติ',
        reject_comment: null,
        attachment_file_id: attachmentFileId,
        pdf_url: null,
        is_half_day: isHalfDay,
        submitted_date: submittedDateIso
    };

    try {
        const { error } = await db.from('leave_requests').insert([payload]);
        if (error) throw error;

        await logUserAction(`บันทึกใบลาให้ ${personnelId} (${type})`, 'leave');
        closeAdminLeaveModal();
        Swal.fire({
            icon: 'success',
            title: 'บันทึกใบลาเรียบร้อย',
            text: 'ใบลาอยู่ในสถานะรออนุมัติ',
            timer: 1500,
            showConfirmButton: false
        });
        await loadDashboardStats();
    } catch (err) {
        // ✅ จับ error จาก unique constraint (ถ้ามีตั้ง index ไว้)
        const msg = String(err?.message || '');
        if (msg.includes('uniq_leave') || msg.includes('no_overlap_leave') ||
            err?.code === '23505' || err?.code === '23P01') {
            Swal.fire({
                icon: 'error',
                title: 'พบการลาซ้ำ',
                html: `
                    <p class="text-sm">ฐานข้อมูลตรวจพบว่ามีใบลาที่ซ้ำหรือทับซ้อนอยู่แล้ว</p>
                    <p class="text-xs text-slate-500 mt-2">กรุณารีเฟรชรายการและตรวจสอบอีกครั้ง</p>
                `
            });
            await loadDashboardStats();
        } else {
            Swal.fire('ผิดพลาด', err.message, 'error');
        }
    }
};

// ==========================================
// จัดการลายเซ็นบุคลากร
// ==========================================
async function openSignatureModal() {
    if (!requireAdmin(currentUserRole, isAdminMode, 'เฉพาะ Super Admin เท่านั้น')) return;
    if (!systemSettings.signature_folder_id) {
        Swal.fire('ยังไม่ได้ตั้งค่า', 'กรุณากำหนดโฟลเดอร์ลายเซ็นใน "ตั้งค่าระบบ" ก่อน', 'warning');
        return;
    }
    if (!systemSettings.gas_url) {
        Swal.fire('ยังไม่ได้ตั้งค่า', 'กรุณากำหนด GAS URL ใน "ตั้งค่าระบบ" ก่อน', 'warning');
        return;
    }
    $('#signatureModal').removeClass('hidden').addClass('flex');
    document.getElementById('sig-folder-id-display-modal').textContent = systemSettings.signature_folder_id;
    await loadSignatureList();
}

function closeSignatureModal() {
    $('#signatureModal').addClass('hidden').removeClass('flex');
}

async function loadSignatureList() {
    const { data: personnel, error } = await db.from('core_personnel')
        .select('id, prefix, first_name, last_name, position, department, signature_file_id')
        .order('first_name');
    if (error) { console.error(error); return; }

    const tbody = document.getElementById('signature-tbody');
    if (!tbody) return;

    if ($.fn.DataTable.isDataTable('#signatureTable')) {
        $('#signatureTable').DataTable().destroy();
    }

    tbody.innerHTML = personnel.map(p => {
        const name = `${p.prefix || ''}${p.first_name} ${p.last_name}`;
        const hasSig = !!p.signature_file_id;
        const fileId = p.signature_file_id || '';

        return `<tr class="border-b border-slate-100">
            <td class="p-2 font-medium">${name}</td>
            <td class="p-2 text-slate-600">${p.position || '-'}</td>
            <td class="p-2 text-slate-600">${p.department || '-'}</td>
            <td class="p-2 text-center">
                ${hasSig
                ? `<span class="text-emerald-600 font-bold"><i class="fas fa-check-circle"></i> มีลายเซ็น</span>`
                : `<span class="text-slate-400"><i class="fas fa-times-circle"></i> ไม่มี</span>`
            }
            </td>
            <td class="p-2 text-center">
                <div class="flex items-center justify-center gap-2 flex-wrap">
                    ${hasSig
                ? `<button onclick="viewSignatureImage('${fileId}', \`${name}\`)" class="btn-icon bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white" title="ดูลายเซ็น"><i class="fas fa-eye"></i></button>`
                : `<button class="btn-icon bg-slate-100 text-slate-300 cursor-not-allowed" title="ยังไม่มีลายเซ็น" disabled><i class="fas fa-eye"></i></button>`
            }
                    <label class="cursor-pointer bg-blue-500 hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow transition flex items-center gap-1">
                        <i class="fas fa-upload"></i> อัปโหลด
                        <input type="file" accept="image/*" class="hidden" onchange="uploadSignature('${p.id}', this)">
                    </label>
                    ${hasSig
                ? `<button onclick="removeSignature('${p.id}')" class="bg-rose-500 hover:bg-rose-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow transition flex items-center gap-1">
                            <i class="fas fa-trash"></i> ลบ
                        </button>`
                : ''
            }
                </div>
            </td>
        </tr>`;
    }).join('');

    $('#signatureTable').DataTable({
        responsive: true,
        scrollX: false,
        language: {
            url: 'https://cdn.datatables.net/plug-ins/2.3.7/i18n/th.json'
        },
        pageLength: 10,
        order: [[0, 'asc']],
        columnDefs: [
            { orderable: false, targets: [3, 4] }
        ]
    });
}

async function uploadSignature(personnelId, fileInput) {
    const file = fileInput.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
        Swal.fire('ไฟล์ใหญ่เกินไป', 'กรุณาอัปโหลดไฟล์ขนาดไม่เกิน 2MB', 'warning');
        fileInput.value = '';
        return;
    }

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
        Swal.fire('ไฟล์ไม่ถูกต้อง', 'กรุณาอัปโหลดไฟล์รูปภาพ .png, .jpg, .jpeg เท่านั้น', 'warning');
        fileInput.value = '';
        return;
    }

    Swal.fire({
        title: 'กำลังอัปโหลด...',
        text: 'กรุณารอสักครู่ ระบบกำลังอัปโหลดไฟล์',
        didOpen: () => Swal.showLoading(),
        allowOutsideClick: false,
        showConfirmButton: false
    });

    try {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = async function () {
            const base64 = reader.result.split(',')[1];

            const payload = {
                action: 'upload',
                folderId: systemSettings.signature_folder_id,
                fileName: `signature_${personnelId}_${Date.now()}.${file.name.split('.').pop()}`,
                base64: base64,
                mimeType: file.type
            };

            const response = await fetch(systemSettings.gas_url, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload)
            });

            const result = await response.json();

            if (result.status === 'success' && result.fileId) {
                const { error } = await db.from('core_personnel')
                    .update({ signature_file_id: result.fileId })
                    .eq('id', personnelId);

                if (error) throw error;

                Swal.fire({ icon: 'success', title: 'อัปโหลดสำเร็จ', timer: 1500, showConfirmButton: false });
                fileInput.value = '';
                await loadSignatureList();
            } else {
                throw new Error(result.message || 'อัปโหลดไม่สำเร็จ');
            }
        };
        reader.onerror = function () {
            throw new Error('ไม่สามารถอ่านไฟล์ได้');
        };
    } catch (err) {
        console.error('Upload error:', err);
        Swal.fire('ผิดพลาด', err.message || 'เกิดข้อผิดพลาดในการอัปโหลด', 'error');
        fileInput.value = '';
    }
}

async function removeSignature(personnelId) {
    const { data: personnel, error } = await db.from('core_personnel')
        .select('signature_file_id')
        .eq('id', personnelId)
        .single();
    if (error) {
        Swal.fire('ผิดพลาด', error.message, 'error');
        return;
    }

    const fileIdToDelete = personnel?.signature_file_id;
    if (!fileIdToDelete) {
        Swal.fire('ไม่พบไฟล์', 'บุคลากรนี้ไม่มีไฟล์ลายเซ็นในระบบ', 'info');
        return;
    }

    const { isConfirmed } = await Swal.fire({
        title: 'ลบลายเซ็น?',
        text: 'คุณต้องการลบไฟล์ลายเซ็นของบุคลากรนี้ใช่หรือไม่ (ไฟล์ใน Drive จะถูกลบ)',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        confirmButtonText: 'ลบ'
    });
    if (!isConfirmed) return;

    Swal.fire({
        title: 'กำลังลบ...',
        didOpen: () => Swal.showLoading(),
        allowOutsideClick: false,
        showConfirmButton: false
    });

    try {
        const payload = {
            action: 'delete_file',
            fileId: fileIdToDelete
        };

        const response = await fetch(systemSettings.gas_url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        });

        const result = await response.json();
        if (result.status !== 'success') {
            console.warn('ไม่สามารถลบไฟล์ใน Drive ได้:', result.message);
        }

        const { error: dbError } = await db.from('core_personnel')
            .update({ signature_file_id: null })
            .eq('id', personnelId);

        if (dbError) throw dbError;

        Swal.fire({ icon: 'success', title: 'ลบลายเซ็นแล้ว', timer: 1500, showConfirmButton: false });
        await loadSignatureList();
    } catch (err) {
        console.error('Delete error:', err);
        Swal.fire('ผิดพลาด', err.message || 'เกิดข้อผิดพลาดในการลบ', 'error');
    }
}

async function refreshSignatureList() {
    await loadSignatureList();
}

function viewSignatureImage(fileId, name) {
    if (!fileId) return;
    const imgUrl = `https://lh5.googleusercontent.com/d/${fileId}`;
    const modal = document.getElementById('viewSignatureImageModal');
    document.getElementById('sig-view-name').textContent = name;
    const img = document.getElementById('sig-view-img');
    const errEl = document.getElementById('sig-view-error');
    img.style.display = '';
    errEl.classList.add('hidden');
    img.src = imgUrl;
    img.onerror = () => {
        img.style.display = 'none';
        errEl.classList.remove('hidden');
    };
    document.getElementById('sig-view-link').href = imgUrl;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeViewSignatureImageModal() {
    const modal = document.getElementById('viewSignatureImageModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.getElementById('sig-view-img').src = '';
}

async function exportSignatureExcel() {
    const { data: personnel, error } = await db.from('core_personnel')
        .select('prefix, first_name, last_name, position, department, signature_file_id')
        .order('first_name');

    if (error || !personnel || !personnel.length) {
        Swal.fire('ไม่มีข้อมูล', 'ไม่สามารถดึงข้อมูลบุคลากรได้', 'warning');
        return;
    }

    if (typeof XLSX === 'undefined') {
        await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
        });
    }

    const rows = personnel.map(p => {
        const hasSig = !!p.signature_file_id;
        const sigUrl = p.signature_file_id
            ? `https://lh5.googleusercontent.com/d/${p.signature_file_id}`
            : '';
        return {
            'ชื่อ-สกุล': `${p.prefix || ''}${p.first_name} ${p.last_name}`,
            'ตำแหน่ง': p.position || '-',
            'กลุ่มงาน': p.department || '-',
            'ลายเซ็น': hasSig ? 'มีลายเซ็น' : 'ไม่มี',
            'URL รูปลายเซ็น': sigUrl
        };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
        { wch: 30 },
        { wch: 28 },
        { wch: 28 },
        { wch: 12 },
        { wch: 60 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ลายเซ็นบุคลากร');

    const today = new Date().toLocaleDateString('th-TH', {
        year: 'numeric', month: '2-digit', day: '2-digit'
    }).replace(/\//g, '-');
    XLSX.writeFile(wb, `ลายเซ็นบุคลากร_${today}.xlsx`);
}

// ============================================================
// ฟังก์ชันจัดการวันหยุดของโรงเรียน (เฉพาะ Super Admin)
// ============================================================
window.loadHolidaysAdmin = async function () {
    if (window.currentUserRole !== 'super_admin') {
        const container = document.getElementById('holidayListContainerAdmin');
        if (container) container.innerHTML = '<span class="text-rose-500 text-sm">เฉพาะ Super Admin เท่านั้น</span>';
        return;
    }

    try {
        const { data: holidays, error } = await window.db
            .from('school_holidays')
            .select('*')
            .order('start_date', { ascending: true });

        if (error) throw error;

        const container = document.getElementById('holidayListContainerAdmin');
        if (!container) return;

        if (!holidays || holidays.length === 0) {
            container.innerHTML = `<span class="text-slate-400 text-sm">ยังไม่มีวันหยุดที่กำหนด</span>`;
            return;
        }

        const isSuperAdmin = window.currentUserRole === 'super_admin';
        container.innerHTML = holidays.map(h => {
            const start = new Date(h.start_date).toLocaleDateString('th-TH');
            const end = new Date(h.end_date).toLocaleDateString('th-TH');
            const desc = h.description ? `: ${h.description}` : '';
            const deleteBtn = isSuperAdmin ?
                `<span class="remove-holiday" onclick="window.deleteHolidayAdmin('${h.id}')" title="ลบวันหยุดนี้"><i class="fas fa-times-circle"></i></span>` :
                '';
            return `<span class="holiday-tag">${start} - ${end} ${desc} ${deleteBtn}</span>`;
        }).join('');
    } catch (err) {
        console.error('loadHolidaysAdmin error:', err);
        const container = document.getElementById('holidayListContainerAdmin');
        if (container) container.innerHTML = '<span class="text-rose-500 text-sm">เกิดข้อผิดพลาดในการโหลด</span>';
    }
};

window.addHolidayAdmin = function () {
    if (window.currentUserRole !== 'super_admin') {
        Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้นที่เพิ่มวันหยุดได้', 'error');
        return;
    }
    const form = document.getElementById('addHolidayFormAdmin');
    if (!form) return;
    form.classList.toggle('hidden');
    if (!form.classList.contains('hidden')) {
        document.getElementById('holidayStartDateAdmin').value = new Date().toISOString().split('T')[0];
        document.getElementById('holidayEndDateAdmin').value = new Date().toISOString().split('T')[0];
        document.getElementById('holidayDescriptionAdmin').value = '';
    }
};

window.cancelAddHolidayAdmin = function () {
    const form = document.getElementById('addHolidayFormAdmin');
    if (form) form.classList.add('hidden');
};

window.saveHolidayAdmin = async function () {
    if (window.currentUserRole !== 'super_admin') {
        Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้นที่เพิ่มวันหยุดได้', 'error');
        return;
    }

    const startDate = document.getElementById('holidayStartDateAdmin').value;
    const endDate = document.getElementById('holidayEndDateAdmin').value;
    const description = document.getElementById('holidayDescriptionAdmin').value.trim();

    if (!startDate || !endDate) {
        Swal.fire('กรุณากรอกข้อมูล', 'ต้องระบุวันที่เริ่มต้นและสิ้นสุด', 'warning');
        return;
    }

    if (new Date(startDate) > new Date(endDate)) {
        Swal.fire('วันที่ไม่ถูกต้อง', 'วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด', 'warning');
        return;
    }

    Swal.fire({ title: 'กำลังบันทึก...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });

    try {
        const { error } = await window.db.from('school_holidays').insert({
            start_date: startDate,
            end_date: endDate,
            description: description || null,
            created_by: currentUser.id,
            created_at: new Date().toISOString()
        });

        if (error) throw error;

        await window.logUserAction(`เพิ่มวันหยุด (Admin): ${startDate} - ${endDate}`, 'leave');
        Swal.fire({ icon: 'success', title: 'เพิ่มวันหยุดเรียบร้อย', timer: 1500, showConfirmButton: false });
        document.getElementById('addHolidayFormAdmin').classList.add('hidden');
        await window.loadHolidaysAdmin();
    } catch (err) {
        console.error('saveHolidayAdmin error:', err);
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
};

window.deleteHolidayAdmin = async function (holidayId) {
    if (window.currentUserRole !== 'super_admin') {
        Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้นที่ลบวันหยุดได้', 'error');
        return;
    }

    const { isConfirmed } = await Swal.fire({
        title: 'ลบวันหยุดนี้?',
        text: 'คุณต้องการลบวันหยุดนี้ใช่หรือไม่',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        confirmButtonText: 'ลบ',
        cancelButtonText: 'ยกเลิก'
    });

    if (!isConfirmed) return;

    Swal.fire({ title: 'กำลังลบ...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });

    try {
        const { error } = await window.db.from('school_holidays').delete().eq('id', holidayId);
        if (error) throw error;

        await window.logUserAction(`ลบวันหยุด (Admin) ID: ${holidayId}`, 'leave');
        Swal.fire({ icon: 'success', title: 'ลบวันหยุดเรียบร้อย', timer: 1500, showConfirmButton: false });
        await window.loadHolidaysAdmin();
    } catch (err) {
        console.error('deleteHolidayAdmin error:', err);
        Swal.fire('ผิดพลาด', err.message, 'error');
    }
};

window.showHolidaySettingsAdmin = function () {
    const section = document.getElementById('holidaySettingsSectionAdmin');
    if (!section) return;
    if (window.currentUserRole === 'super_admin') {
        section.classList.remove('hidden');
        window.loadHolidaysAdmin();
    } else {
        section.classList.add('hidden');
    }
};

// ==========================================
// ประกาศฟังก์ชัน global
// ==========================================
window.switchTab = switchTab;
window.viewLeave = viewLeave;
window.closeViewModal = closeViewModal;
window.acknowledgeLeave = acknowledgeLeave;
window.loadDashboardStats = loadDashboardStats;
window.filterTableByPerson = filterTableByPerson;
window.editLeave = editLeave;
window.closeEditModal = closeEditModal;
window.updateStatus = updateStatus;
window.rejectLeave = rejectLeave;
window.deleteLeave = deleteLeave;
window.exportLeaveReport = exportLeaveReport;
window.exportLeaveSummaryReport = exportLeaveSummaryReport;
window.exportAttendanceReport = exportAttendanceReport;
window.importLeaveExcel = importLeaveExcel;
window.showRejectComment = showRejectComment;
window.openAttendanceModal = openAttendanceModal;
window.closeAttendanceModal = closeAttendanceModal;
window.deleteAttendance = deleteAttendance;
window.openAdminLeaveModal = openAdminLeaveModal;
window.closeAdminLeaveModal = closeAdminLeaveModal;
// ✅ กันกดส่งซ้ำ
(function () {
    const _orig = saveLeaveForAdmin;
    let _saving = false;
    window.saveLeaveForAdmin = async function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if (_saving) return;
        _saving = true;
        try { return await _orig(e); } finally { _saving = false; }
    };
})();
window.adminUpdateLeaveGuide = adminUpdateLeaveGuide;
window.adminCalculateDays = adminCalculateDays;
window.addModuleAdmin = addModuleAdmin;
window.removeModuleAdmin = removeModuleAdmin;
window.saveSystemSettings = saveSystemSettings;
window.loadSystemSettings = loadSystemSettings;
window.getDefaultLeaveSettings = getDefaultLeaveSettings;
window.logout = logout;
window.viewSignatureImage = viewSignatureImage;
window.closeViewSignatureImageModal = closeViewSignatureImageModal;
window.exportSignatureExcel = exportSignatureExcel;

// ==========================================
// ✅ Hook: re-apply UI หลัง sidebar render ใหม่
// ==========================================
window.onSidebarRendered = function () {
    if (typeof updateUI === 'function') updateUI();
    if (typeof window.refreshNavButtons === 'function') window.refreshNavButtons();
    console.log('🔄 onSidebarRendered: re-applied UI for leave_admin');
};

// ==========================================
// ✅ Logout — reset Module Admin cache
// ==========================================
window.logout = async function () {
    const { isConfirmed } = await Swal.fire({
        title: 'ออกจากระบบ?',
        text: "คุณต้องการออกจากระบบใช่หรือไม่",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'ออกจากระบบ',
        cancelButtonText: 'ยกเลิก'
    });
    if (isConfirmed) {
        if (typeof WRKModuleAdmin !== 'undefined') WRKModuleAdmin.reset();
        try {
            sessionStorage.removeItem('wrk_leave_role');
            sessionStorage.removeItem('wrk_leave_is_module_admin');
        } catch (e) { }
        await db.auth.signOut();
        window.location.replace("login.html");
    }
};

console.log('✅ leave_admin.js loaded [PATCHED] — loadSystemSettings + saveSystemSettings upsert + loadDashboardStats fallback + WRKModuleAdmin');