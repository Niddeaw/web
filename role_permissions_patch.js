// ============================================================
// role_permissions_patch.js
// - โหลดอัตโนมัติจาก config.js ทุกหน้า
// - แก้ Role ใน Topbar ดึงจาก core_personnel.role
// - ซ่อน [data-super-admin-only] ถ้าไม่ใช่ super_admin
// - กันยกระดับสิทธิ์ manageModuleAdmins / savePersonnel
// - ซ่อนปุ่ม "ส่งแผนการสอน" สำหรับ Deputy / Director
// ============================================================
(function () {
    'use strict';

    const ROLE_DEFAULTS = [
        { value: 'teacher', label: 'Teacher (ครูผู้สอน)', color: '#3b82f6' },
        { value: 'staff', label: 'Staff (เจ้าหน้าที่)', color: '#10b981' },
        { value: 'office', label: 'Office (เจ้าหน้าที่สำนักงาน)', color: '#f59e0b' },
        { value: 'deputy', label: 'Deputy (รองผู้อำนวยการ)', color: '#8b5cf6' },
        { value: 'director', label: 'Director (ผู้อำนวยการ)', color: '#ec4899' },
        { value: 'admin', label: 'Admin (ผู้ดูแลระบบย่อย)', color: '#6366f1' },
        { value: 'super_admin', label: 'Super Admin (ผู้ดูแลสูงสุด)', color: '#dc2626' }
    ];
    window.WRK_ROLE_CATALOG = window.WRK_ROLE_CATALOG || [];
    ROLE_DEFAULTS.forEach(rd => {
        if (!window.WRK_ROLE_CATALOG.find(r => r.value === rd.value)) {
            window.WRK_ROLE_CATALOG.push(rd);
        }
    });

    window.roleLabelTH = function (role) {
        const rc = (window.WRK_ROLE_CATALOG || []).find(r => r.value === role);
        return rc ? rc.label : (role || '-');
    };

    window.isSuperAdmin = function () {
        return window.CURRENT_USER?.personnel?.role === 'super_admin';
    };

    window.fixCurrentUserFromPersonnel = async function () {
        try {
            const { data: { user } } = await db.auth.getUser();
            if (!user) return null;

            const { data: personnel } = await db
                .from('core_personnel')
                .select('id, prefix, first_name, last_name, role, email, position, department')
                .eq('email', user.email)
                .maybeSingle();

            if (!personnel) {
                console.warn('[RolePatch] ไม่พบ personnel ของ:', user.email);
                return null;
            }

            window.CURRENT_USER = { auth: user, personnel };

            const fullName = `${personnel.prefix || ''}${personnel.first_name || ''} ${personnel.last_name || ''}`.trim() || user.email;
            const nameEl = document.getElementById('userName');
            const roleEl = document.getElementById('userRole');
            const initEl = document.getElementById('userAvatarInitial');

            if (nameEl) nameEl.textContent = fullName;
            if (roleEl) roleEl.textContent = window.roleLabelTH(personnel.role);
            if (initEl) initEl.textContent = (personnel.first_name || '?').charAt(0);

            if (!window.__roleObserverInstalled && roleEl) {
                window.__roleObserverInstalled = true;
                new MutationObserver(() => {
                    const want = window.roleLabelTH(window.CURRENT_USER?.personnel?.role);
                    if (roleEl.textContent !== want) roleEl.textContent = want;
                }).observe(roleEl, { childList: true, characterData: true, subtree: true });
            }

            window.applyPermissionGuards();
            return personnel;
        } catch (err) {
            console.error('[RolePatch] fixCurrentUser error:', err);
            return null;
        }
    };

    window.applyPermissionGuards = function () {
        const role = window.CURRENT_USER?.personnel?.role;
        if (window.isSuperAdmin()) return;

        document.querySelectorAll('[data-super-admin-only]').forEach(el => {
            el.style.display = 'none';
        });

        const sidebarMenu = document.getElementById('menu-sidebar');
        if (sidebarMenu && !sidebarMenu.classList.contains('hidden')) {
            if (typeof window.switchMenu === 'function') window.switchMenu('menu-school');
        }

        const schoolMenu = document.getElementById('menu-school');
        if (schoolMenu && !schoolMenu.dataset.guardNotice) {
            schoolMenu.dataset.guardNotice = '1';
            const notice = document.createElement('div');
            notice.className = 'bg-amber-50 border border-amber-300 rounded-xl p-4 text-amber-800 text-sm flex items-start gap-2 mb-4';
            notice.innerHTML = `
                <i class="fa-solid fa-lock mt-0.5"></i>
                <div>
                    <b>จำกัดสิทธิ์:</b> เฉพาะ <b>Super Admin</b> เท่านั้นที่ตั้งค่าระบบได้<br>
                    <span class="text-xs">บทบาทของคุณ: <b>${window.roleLabelTH(role)}</b></span>
                </div>`;
            schoolMenu.prepend(notice);
        }
    };

    function wrapModuleAdminsGuard() {
        const orig = window.manageModuleAdmins;
        if (typeof orig !== 'function' || orig.__wrapped) return;
        window.manageModuleAdmins = async function () {
            if (!window.isSuperAdmin()) {
                return Swal.fire('ไม่มีสิทธิ์',
                    'เฉพาะ Super Admin เท่านั้นที่กำหนดสิทธิ์ Module Admin ได้', 'warning');
            }
            return orig.apply(this, arguments);
        };
        window.manageModuleAdmins.__wrapped = true;
        console.log('[RolePatch] wrapped: manageModuleAdmins');
    }

    function wrapSavePersonnelGuard() {
        const orig = window.savePersonnel;
        if (typeof orig !== 'function' || orig.__wrapped) return;
        window.savePersonnel = async function (e) {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            const newRole = document.getElementById('p_role')?.value;
            if (!window.isSuperAdmin() && ['admin', 'super_admin'].includes(newRole)) {
                return Swal.fire('ไม่มีสิทธิ์',
                    'คุณไม่สามารถกำหนดสิทธิ์เป็น Admin หรือ Super Admin ได้', 'warning');
            }
            return orig.apply(this, arguments);
        };
        window.savePersonnel.__wrapped = true;
        console.log('[RolePatch] wrapped: savePersonnel');
    }

    // ---------- 6) ซ่อนปุ่ม "ส่งแผนการสอน" สำหรับ Deputy/Director ----------
    window.guardSupervisionPlanSubmission = async function () {
        const isSupervisionPage =
            /supervis|teaching|lesson|plan|inspect|นิเทศ|แผน/i.test(location.pathname) ||
            document.body?.dataset?.supervisionPage === 'true' ||
            !!document.querySelector([
                '#btnSubmitPlan',
                '#btn-submit-plan',
                '#btn-submit-teaching-plan',
                '#submitPlanBtn',
                'button[data-action="submit-plan"]',
                'form#supervisionPlanForm',
                'form[data-supervision-plan]',
                'form[data-teaching-plan]',
                '#plan-submit-section',
                '.btn-submit-plan',
                'button[type="submit"][name*="plan"]',
                'button[type="submit"][id*="plan"]'
            ].join(','));

        if (!isSupervisionPage) return;

        const personnel = window.CURRENT_USER?.personnel
            || await window.fixCurrentUserFromPersonnel();
        if (!personnel) return;

        // ✅ ซ่อนปุ่มเฉพาะ deputy / director (ผู้นิเทศ)
        //    super_admin / admin ยังใช้ได้ปกติ (ไม่ซ่อน)
        if (!['deputy', 'director'].includes(personnel.role)) return;

        // ซ่อนปุ่ม/ฟอร์มส่งแผนการสอน
        const selectors = [
            '#btnSubmitPlan',
            '#btn-submit-plan',
            '#btn-submit-teaching-plan',
            '#submitPlanBtn',
            'button[data-action="submit-plan"]',
            'form#supervisionPlanForm',
            'form[data-supervision-plan]',
            'form[data-teaching-plan]',
            '#plan-submit-section',
            '.btn-submit-plan',
            'button[type="submit"][name*="plan"]',
            'button[type="submit"][id*="plan"]'
        ];
        selectors.forEach(sel => {
            document.querySelectorAll(sel).forEach(el => el.style.display = 'none');
        });

        // แสดง notice
        if (!document.getElementById('supervisor-notice')) {
            const notice = document.createElement('div');
            notice.id = 'supervisor-notice';
            notice.className = 'bg-amber-50 border border-amber-300 text-amber-800 rounded-xl p-4 text-sm flex items-start gap-2 mb-4';
            notice.innerHTML = `
            <i class="fa-solid fa-shield-halved mt-0.5"></i>
            <div>
                คุณคือ <b>${personnel.role === 'deputy' ? 'รองผู้อำนวยการ' : 'ผู้อำนวยการ'}</b>
                (ผู้นิเทศการสอน) — ระบบซ่อนปุ่มส่งแผนการสอนไว้ เนื่องจากเป็นหน้าที่ของครูผู้สอน
            </div>`;
            const anchor = document.querySelector('main, .d-main, #app') || document.body;
            anchor.prepend(notice);
        }
    };

    async function runRolePatch() {
        await window.fixCurrentUserFromPersonnel();
        wrapModuleAdminsGuard();
        wrapSavePersonnelGuard();
        window.guardSupervisionPlanSubmission();
    }

    if (document.readyState === 'complete') {
        setTimeout(runRolePatch, 200);
    } else {
        window.addEventListener('load', () => {
            setTimeout(runRolePatch, 500);
        });
    }

    console.log('✅ [RolePatch] loaded');
})();