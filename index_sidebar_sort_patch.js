// ============================================================
// index_sidebar_sort_patch.js
// ✅ Auto-sort Sidebar ของ index.html ตาม core_system_modules.display_order
//    ใช้ moduleOverrides ที่ index.html โหลดไว้แล้ว → ไม่ต้อง query DB ซ้ำ
// ============================================================
(function autoSortIndexSidebar() {
    'use strict';

    let _patched = false;

    function patchOnce() {
        if (_patched) return true;

        // รอทั้ง moduleOverrides และ helper functions พร้อม
        const overrides = window.moduleOverrides;
        if (!overrides || Object.keys(overrides).length === 0) return false;
        if (typeof window.buildModuleOrderMapFromModules !== 'function') return false;

        // สร้าง active + order map จาก moduleOverrides (มี display_order อยู่แล้ว)
        const mods = Object.values(overrides);
        window.buildModuleOrderMapFromModules(mods);
        console.log(`✅ [IndexSort] order map built from ${mods.length} modules`);

        // re-render sidebar เพื่อให้ sortConfigByModuleOrder ทำงาน
        if (typeof window.rerenderSidebar === 'function') {
            setTimeout(() => {
                try {
                    window.rerenderSidebar();
                    console.log('✅ [IndexSort] sidebar re-rendered with sorted order');
                } catch (e) { console.warn('[IndexSort] rerender error:', e); }
            }, 400);
        }

        _patched = true;
        return true;
    }

    // ลองทุก 300ms ภายใน 15 วินาที
    let tries = 0;
    const timer = setInterval(() => {
        tries++;
        if (patchOnce()) { clearInterval(timer); return; }
        if (tries >= 50) {
            clearInterval(timer);
            console.warn('[IndexSort] timeout — moduleOverrides หรือ dashboard_sidebar.js ไม่พร้อม');
        }
    }, 300);

    // ลองอีกครั้งหลัง load (เผื่อช้า)
    if (document.readyState === 'complete') {
        setTimeout(patchOnce, 1200);
    } else {
        window.addEventListener('load', () => setTimeout(patchOnce, 1200));
    }
})();