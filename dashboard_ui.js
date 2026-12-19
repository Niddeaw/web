/* =======================================================
   dashboard_ui.js — UI Core + Helpers + Charts + Dashboard Widgets (v3.0 รวม dashboard_charts.js + dashboard_widgets.js)
   เวอร์ชัน 2.1
   + Display Settings v2 (Font 5 ระดับ + Theme 8 สี + Auto Mode)
   + Settings Modal ฉบับเต็ม (auto-inject)
   + 🆕 initExtras() — โหลด Search/Notification/Skeleton/Confetti/Breadcrumb/Reminder
   + 🆕 Extras Exports
   ======================================================= */

/* =======================================================
🚀 AUTO-LOAD dashboard_extras.js
(ถ้าไฟล์นี้โหลดเสร็จแล้ว → ไม่โหลดซ้ำ)
======================================================= */
(function autoLoadExtras() {
    // ตรวจว่ามีใน DOM แล้วหรือยัง
    const exists = [...document.querySelectorAll('script[src]')]
        .some(s => s.src.includes('dashboard_extras.js'));
    if (exists) return;

    // สร้าง script tag แล้วโหลด
    const script = document.createElement('script');
    script.src = 'dashboard_extras.js';
    script.async = false;   // ให้โหลดตามลำดับ
    script.onload = () => console.log('✅ dashboard_extras.js auto-loaded');
    script.onerror = () => console.warn('❌ โหลด dashboard_extras.js ไม่สำเร็จ');
    document.head.appendChild(script);
})();

/* ---------- Utility: set ค่าใน stat card ---------- */
function setStat(id, v) {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
}

/* ---------- Utility: escape HTML / attribute / JS-arg (ใช้ร่วมทุกไฟล์) ---------- */
const _HTML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escapeHtml(s) { return s == null ? '' : String(s).replace(/[&<>"']/g, c => _HTML_ESC[c]); }
function escapeAttr(s) { return escapeHtml(s); }
// ใช้ใน onclick="fn(${jsArg(x)})" แทนการต่อ string ตรงๆ (กันชื่อที่มี ' หรือ ")
function jsArg(v) { return escapeHtml(JSON.stringify(v ?? '')); }

/* ---------- Sidebar: mobile toggle ---------- */
function toggleSidebar(force) {
    const sb = document.getElementById('dSidebar');
    const ov = document.getElementById('dOverlay');
    if (!sb || !ov) return;
    const open = typeof force === 'boolean' ? force : !sb.classList.contains('open');
    sb.classList.toggle('open', open);
    ov.classList.toggle('open', open);
}

/* ---------- Sidebar: collapse (desktop) ---------- */
function applySidebarCollapsed(collapsed) {
    const sb = document.getElementById('dSidebar');
    const main = document.getElementById('dMain');
    const btn = document.getElementById('collapseBtn');
    if (!sb || !main) return;
    sb.classList.toggle('collapsed', collapsed);
    main.classList.toggle('collapsed', collapsed);
    document.body.classList.toggle('sb-collapsed', collapsed);
    if (btn) {
        const i = btn.querySelector('i');
        if (i) i.className = collapsed ? 'fa-solid fa-angles-right' : 'fa-solid fa-angles-left';
        btn.title = collapsed ? 'ขยายเมนู' : 'ย่อเมนู';
    }
}

function toggleSidebarCollapse() {
    const sb = document.getElementById('dSidebar');
    if (!sb) return;
    const next = !sb.classList.contains('collapsed');
    applySidebarCollapsed(next);
    try { localStorage.setItem('cp_sidebar_collapsed', next ? '1' : '0'); } catch (e) { }
}

function restoreSidebarCollapse() {
    let saved = '0';
    try { saved = localStorage.getItem('cp_sidebar_collapsed') || '0'; } catch (e) { }
    if (window.innerWidth > 760 && saved === '1') {
        applySidebarCollapsed(true);
    }
}

/* ---------- User: display name / role / avatar (ที่เดียว) ---------- */
const _ROLE_TEXT = {
    super_admin: 'ผู้ดูแลระบบสูงสุด', admin: 'ผู้ดูแลระบบ', director: 'ผู้อำนวยการ',
    deputy: 'รองผู้อำนวยการ', teacher: 'ครูผู้สอน', staff: 'เจ้าหน้าที่', office: 'เจ้าหน้าที่สำนักงาน'
};
function getRoleText(role) { return _ROLE_TEXT[role] || role || 'ผู้ใช้งาน'; }

function setUserDisplayName(user) {
    const el = document.getElementById('userName');
    if (!el || !user) return;
    el.textContent = `${user.prefix || ''}${user.first_name || ''} ${user.last_name || ''}`.trim() || 'ผู้ใช้งาน';
}

function updateUserRoleLabel(role) {
    const el = document.getElementById('userRole');
    if (el) el.textContent = getRoleText(role);
}

function renderUserAvatar(user) {
    if (!user) return;
    const $ = id => document.getElementById(id);
    const img = $('userAvatarImg'), ini = $('userAvatarInitial'), prev = $('userAvatarPreview');
    const raw = user.avatar_students_url || user.avatar_staff_url || user.avatar_url
        || user.profile_image || user.photo_url || user.image_url || user.picture || user.avatar || '';
    const url = raw && (normalizeGoogleDriveUrl(raw, 200) || raw);

    if (!url) {
        if (ini) { ini.textContent = (user.first_name || '?').charAt(0).toUpperCase(); ini.style.display = 'block'; }
        if (img) img.style.display = 'none';
        if (prev) prev.style.display = 'none';
        return;
    }
    if (img) {
        img.src = url;
        img.alt = `${user.first_name || ''} ${user.last_name || ''}`.trim();
        img.referrerPolicy = 'no-referrer';
        Object.assign(img.style, { display: 'block', width: '100%', height: '100%', objectFit: 'cover' });
        img.onerror = () => { img.onerror = null; img.style.display = 'none'; if (ini) ini.style.display = 'block'; };
    }
    if (ini) ini.style.display = 'none';
    if (prev) { prev.src = url; prev.style.display = 'block'; }
}

/* ---------- Auth: logout ---------- */
function handleLogout() {
    Swal.fire({
        title: 'ออกจากระบบ?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        confirmButtonText: 'ออกจากระบบ',
        cancelButtonText: 'ยกเลิก'
    }).then(async (result) => {
        if (result.isConfirmed) {
            try { localStorage.removeItem('activeMode'); } catch (e) { }
            await db.auth.signOut();
            window.location.replace('login.html');
        }
    });
}

// ✅ Alias — รองรับ onclick="logout()" ที่ใช้ใน Sidebar config
window.logout = handleLogout;

/* ---------- Auto-close mobile sidebar on resize ---------- */
window.addEventListener('resize', () => {
    if (window.innerWidth > 760) {
        document.getElementById('dOverlay')?.classList.remove('open');
        document.getElementById('dSidebar')?.classList.remove('open');
    }
});

/* =======================================================
   ✅ Display Settings v2.0 — Font 5 ระดับ + Theme + Color Mode
   ======================================================= */

const DISPLAY_KEYS = {
    font: 'wrk_font_size',
    theme: 'wrk_theme',
    colorMode: 'wrk_color_mode',
    density: 'wrk_density'
};

/* ---------- Font Scale (5 ระดับ) ---------- */
const FONT_PRESETS = {
    xs: { scale: 0.85, label: 'เล็กพิเศษ', icon: 'fa-text-height', preview: 'A' },
    small: { scale: 0.92, label: 'เล็ก', icon: 'fa-text-height', preview: 'A' },
    normal: { scale: 1.00, label: 'ปกติ', icon: 'fa-text-height', preview: 'A' },
    large: { scale: 1.12, label: 'ใหญ่', icon: 'fa-text-height', preview: 'A' },
    xl: { scale: 1.25, label: 'ใหญ่พิเศษ', icon: 'fa-text-height', preview: 'A' }
};

/* ---------- Theme Presets (8 สี) ---------- */
const THEME_PRESETS = {
    blue: { name: 'น้ำเงิน', primary: '#2588e8', hover: '#1a75d1', light: '#eef7ff', icon: 'fa-droplet', dept: 'กลาง' },
    academic: { name: 'วิชาการ', primary: '#6366f1', hover: '#4f46e5', light: '#eef2ff', icon: 'fa-book-open', dept: 'วิชาการ' },
    budget: { name: 'งบประมาณ', primary: '#10b981', hover: '#059669', light: '#ecfdf5', icon: 'fa-coins', dept: 'งบประมาณ' },
    personnel: { name: 'บุคคล', primary: '#a855f7', hover: '#9333ea', light: '#faf5ff', icon: 'fa-users', dept: 'บุคคล' },
    general: { name: 'ทั่วไป', primary: '#f97316', hover: '#ea580c', light: '#fff7ed', icon: 'fa-building', dept: 'ทั่วไป' },
    rose: { name: 'ชมพู', primary: '#f43f5e', hover: '#e11d48', light: '#fff1f2', icon: 'fa-heart', dept: '' },
    teal: { name: 'เขียวน้ำทะเล', primary: '#14b8a6', hover: '#0d9488', light: '#f0fdfa', icon: 'fa-water', dept: '' },
    slate: { name: 'เทาโมโน', primary: '#475569', hover: '#334155', light: '#f1f5f9', icon: 'fa-circle-half-stroke', dept: '' }
};

/* ---------- Density ---------- */
const DENSITY_PRESETS = {
    comfortable: { label: 'สบายตา', icon: 'fa-expand', desc: 'ช่องว่างเยอะ' },
    normal: { label: 'ปกติ', icon: 'fa-equals', desc: 'มาตรฐาน' },
    compact: { label: 'กระชับ', icon: 'fa-compress', desc: 'เห็นข้อมูลเยอะ' }
};

/* ---------- State ---------- */
let _displayState = {
    font: 'normal',
    theme: 'blue',
    colorMode: 'light',
    density: 'normal'
};

let _autoModeMediaQuery = null;
let _autoModeListener = null;

/* =======================================================
   📌 Apply Font Size
   ======================================================= */
function applyFontSize(size) {
    const preset = FONT_PRESETS[size] || FONT_PRESETS.normal;
    document.documentElement.style.setProperty('--d-font-scale', preset.scale);
    _displayState.font = size;
    _syncDisplayModalButtons('font', size);
    _saveDisplayState();
    _updateDisplayPreview();
}

/* =======================================================
   🎨 Apply Theme
   ======================================================= */
function applyTheme(theme) {
    const t = THEME_PRESETS[theme] || THEME_PRESETS.blue;
    const root = document.documentElement;
    root.style.setProperty('--d-primary', t.primary);
    root.style.setProperty('--d-primary-hover', t.hover);
    root.style.setProperty('--d-primary-light', t.light);

    const rgb = _hexToRgb(t.primary);
    if (rgb) {
        root.style.setProperty('--d-primary-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme && !document.body.classList.contains('d-dark')) {
        metaTheme.setAttribute('content', t.primary);
    }

    _displayState.theme = theme;
    _syncDisplayModalButtons('theme', theme);
    _saveDisplayState();
    _updateDisplayPreview();
}

/* =======================================================
   🌙 Apply Color Mode (light | dark | auto)
   ======================================================= */
function applyColorMode(mode) {
    if (_autoModeListener && _autoModeMediaQuery) {
        try { _autoModeMediaQuery.removeEventListener('change', _autoModeListener); } catch (e) { }
        _autoModeListener = null;
    }

    let effectiveMode = mode;

    if (mode === 'auto') {
        _autoModeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        effectiveMode = _autoModeMediaQuery.matches ? 'dark' : 'light';

        _autoModeListener = (e) => {
            const newMode = e.matches ? 'dark' : 'light';
            _applyModeClass(newMode);
        };
        _autoModeMediaQuery.addEventListener('change', _autoModeListener);
    }

    _applyModeClass(effectiveMode);

    _displayState.colorMode = mode;
    _syncDisplayModalButtons('colorMode', mode);
    _saveDisplayState();
    _updateDisplayPreview();
}

function _applyModeClass(effectiveMode) {
    document.documentElement.classList.toggle('dark', effectiveMode === 'dark');
    document.body.classList.toggle('d-dark', effectiveMode === 'dark');

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
        const t = THEME_PRESETS[_displayState.theme] || THEME_PRESETS.blue;
        metaTheme.setAttribute('content', effectiveMode === 'dark' ? '#0f172a' : t.primary);
    }
}

/* =======================================================
   📐 Apply Density
   ======================================================= */
function applyDensity(density) {
    document.body.classList.toggle('d-compact', density === 'compact');
    document.body.classList.toggle('d-comfortable', density === 'comfortable');
    _displayState.density = density;
    _syncDisplayModalButtons('density', density);
    _saveDisplayState();
    _updateDisplayPreview();
}

/* =======================================================
   💾 Save / Load State
   ======================================================= */
function _saveDisplayState() {
    try {
        localStorage.setItem(DISPLAY_KEYS.font, _displayState.font);
        localStorage.setItem(DISPLAY_KEYS.theme, _displayState.theme);
        localStorage.setItem(DISPLAY_KEYS.colorMode, _displayState.colorMode);
        localStorage.setItem(DISPLAY_KEYS.density, _displayState.density);
    } catch (e) { }
}

function _loadDisplayState() {
    try {
        _displayState.font = localStorage.getItem(DISPLAY_KEYS.font) || 'normal';
        _displayState.theme = localStorage.getItem(DISPLAY_KEYS.theme) || 'blue';
        _displayState.colorMode = localStorage.getItem(DISPLAY_KEYS.colorMode) || 'light';
        _displayState.density = localStorage.getItem(DISPLAY_KEYS.density) || 'normal';
    } catch (e) { }
}

/* =======================================================
   🔄 Init
   ======================================================= */
function initDisplaySettings() {
    _loadDisplayState();
    applyFontSize(_displayState.font);
    applyTheme(_displayState.theme);
    applyColorMode(_displayState.colorMode);
    applyDensity(_displayState.density);
}

/* =======================================================
   🖼️ Settings Modal (ฉบับเต็ม)
   ======================================================= */
function openDisplaySettingsModal() {
    let modal = document.getElementById('wrkDisplayModal');
    if (!modal) {
        modal = _buildDisplayModal();
        document.body.appendChild(modal);
        _bindDisplayModalEvents(modal);
    }
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    _syncDisplayModalButtons('font', _displayState.font);
    _syncDisplayModalButtons('theme', _displayState.theme);
    _syncDisplayModalButtons('colorMode', _displayState.colorMode);
    _syncDisplayModalButtons('density', _displayState.density);
    _updateDisplayPreview();
}

function closeDisplaySettingsModal() {
    const modal = document.getElementById('wrkDisplayModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function _buildDisplayModal() {
    const modal = document.createElement('div');
    modal.id = 'wrkDisplayModal';
    modal.className = 'fixed inset-0 z-[100] hidden items-center justify-center p-4';

    const fontBtns = Object.entries(FONT_PRESETS).map(([key, p]) => `
        <button type="button" data-font="${key}"
            class="font-option flex flex-col items-center justify-center gap-1 py-3 rounded-xl border-2 border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 transition-all">
            <span style="font-size: ${0.8 + (p.scale - 0.85) * 2.5}em; font-weight: 700; line-height: 1;">Aa</span>
            <span class="text-[10px] font-bold text-slate-600">${p.label}</span>
        </button>
    `).join('');

    const themeBtns = Object.entries(THEME_PRESETS).map(([key, t]) => `
        <button type="button" data-theme="${key}"
            class="theme-option flex flex-col items-center gap-1.5 p-2 rounded-xl border-2 border-slate-200 bg-white hover:border-slate-300 transition-all">
            <span class="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-sm"
                  style="background: ${t.primary};">
                <i class="fas ${t.icon} text-base"></i>
            </span>
            <span class="text-[10px] font-bold text-slate-600 leading-tight text-center">${t.name}</span>
            ${t.dept ? `<span class="text-[8px] text-slate-400">${t.dept}</span>` : ''}
        </button>
    `).join('');

    const modeBtns = `
        <button type="button" data-mode="light"
            class="mode-option flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 border-slate-200 bg-white hover:border-slate-300 transition-all">
            <i class="fas fa-sun text-yellow-500 text-xl"></i>
            <span class="text-[11px] font-bold text-slate-700">สว่าง</span>
        </button>
        <button type="button" data-mode="dark"
            class="mode-option flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 border-slate-200 bg-white hover:border-slate-300 transition-all">
            <i class="fas fa-moon text-indigo-500 text-xl"></i>
            <span class="text-[11px] font-bold text-slate-700">มืด</span>
        </button>
        <button type="button" data-mode="auto"
            class="mode-option flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 border-slate-200 bg-white hover:border-slate-300 transition-all">
            <i class="fas fa-circle-half-stroke text-teal-500 text-xl"></i>
            <span class="text-[11px] font-bold text-slate-700">อัตโนมัติ</span>
        </button>
    `;

    const densityBtns = Object.entries(DENSITY_PRESETS).map(([key, d]) => `
        <button type="button" data-density="${key}"
            class="density-option flex flex-col items-center gap-1 py-2.5 rounded-xl border-2 border-slate-200 bg-white hover:border-slate-300 transition-all">
            <i class="fas ${d.icon} text-slate-600 text-base"></i>
            <span class="text-[10px] font-bold text-slate-600">${d.label}</span>
        </button>
    `).join('');

    modal.innerHTML = `
        <div class="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onclick="closeDisplaySettingsModal()"></div>
        <div class="relative bg-white rounded-3xl shadow-2xl z-10 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div class="px-6 py-4 border-b border-slate-100 flex items-center gap-3 bg-gradient-to-r from-slate-50 to-white">
                <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md">
                    <i class="fas fa-sliders text-lg"></i>
                </div>
                <div class="flex-1">
                    <h3 class="font-black text-slate-800 text-lg">ตั้งค่าการแสดงผล</h3>
                    <p class="text-[11px] text-slate-400">ปรับมุมมองให้เหมาะกับคุณ — มีผลกับทุกหน้าระบบ</p>
                </div>
                <button onclick="closeDisplaySettingsModal()" class="h-9 w-9 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-500 text-slate-500 flex items-center justify-center transition-colors">
                    <i class="fas fa-times"></i>
                </button>
            </div>

            <div class="overflow-y-auto p-6 space-y-6 flex-1">
                <section>
                    <div class="flex items-center gap-2 mb-3">
                        <i class="fas fa-font text-indigo-500"></i>
                        <h4 class="font-bold text-slate-700 text-sm">ขนาดตัวอักษร</h4>
                        <span class="text-[10px] text-slate-400">(5 ระดับ)</span>
                    </div>
                    <div class="grid grid-cols-5 gap-2">${fontBtns}</div>
                </section>

                <section>
                    <div class="flex items-center gap-2 mb-3">
                        <i class="fas fa-palette text-purple-500"></i>
                        <h4 class="font-bold text-slate-700 text-sm">ธีมสี</h4>
                        <span class="text-[10px] text-slate-400">(8 ธีม — แยกตามกลุ่มงาน)</span>
                    </div>
                    <div class="grid grid-cols-4 gap-2">${themeBtns}</div>
                </section>

                <section>
                    <div class="flex items-center gap-2 mb-3">
                        <i class="fas fa-circle-half-stroke text-teal-500"></i>
                        <h4 class="font-bold text-slate-700 text-sm">โหมดสี</h4>
                        <span class="text-[10px] text-slate-400">(Auto = ตามระบบเครื่อง)</span>
                    </div>
                    <div class="grid grid-cols-3 gap-3">${modeBtns}</div>
                </section>

                <section>
                    <div class="flex items-center gap-2 mb-3">
                        <i class="fas fa-layer-group text-amber-500"></i>
                        <h4 class="font-bold text-slate-700 text-sm">ความหนาแน่น</h4>
                    </div>
                    <div class="grid grid-cols-3 gap-2">${densityBtns}</div>
                </section>

                <section>
                    <div class="flex items-center gap-2 mb-3">
                        <i class="fas fa-eye text-emerald-500"></i>
                        <h4 class="font-bold text-slate-700 text-sm">ตัวอย่าง</h4>
                    </div>
                    <div id="displayPreview" class="rounded-2xl border-2 border-dashed border-slate-200 p-4 bg-slate-50/50">
                        <!-- dynamic preview -->
                    </div>
                </section>
            </div>

            <div class="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
                <button onclick="resetDisplaySettings()" class="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-600 font-bold text-sm transition-colors">
                    <i class="fas fa-rotate-left mr-1.5"></i> คืนค่าเริ่มต้น
                </button>
                <button onclick="closeDisplaySettingsModal()" class="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md transition-colors">
                    <i class="fas fa-check mr-1.5"></i> เสร็จสิ้น
                </button>
            </div>
        </div>
    `;

    return modal;
}

function _bindDisplayModalEvents(modal) {
    modal.querySelectorAll('.font-option').forEach(btn => {
        btn.addEventListener('click', () => applyFontSize(btn.dataset.font));
    });
    modal.querySelectorAll('.theme-option').forEach(btn => {
        btn.addEventListener('click', () => applyTheme(btn.dataset.theme));
    });
    modal.querySelectorAll('.mode-option').forEach(btn => {
        btn.addEventListener('click', () => applyColorMode(btn.dataset.mode));
    });
    modal.querySelectorAll('.density-option').forEach(btn => {
        btn.addEventListener('click', () => applyDensity(btn.dataset.density));
    });

    modal.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeDisplaySettingsModal();
    });
}

function _syncDisplayModalButtons(group, value) {
    const modal = document.getElementById('wrkDisplayModal');
    if (!modal) return;

    const selectorMap = {
        font: '.font-option',
        theme: '.theme-option',
        colorMode: '.mode-option',
        density: '.density-option'
    };
    const dataAttrMap = {
        font: 'font',
        theme: 'theme',
        colorMode: 'mode',
        density: 'density'
    };

    const selector = selectorMap[group];
    const attr = dataAttrMap[group];
    if (!selector || !attr) return;

    modal.querySelectorAll(selector).forEach(btn => {
        const isActive = btn.dataset[attr] === value;
        btn.classList.toggle('border-indigo-500', isActive);
        btn.classList.toggle('bg-indigo-50', isActive);
        btn.classList.toggle('ring-2', isActive);
        btn.classList.toggle('ring-indigo-200', isActive);
        btn.classList.toggle('border-slate-200', !isActive);
        btn.classList.toggle('bg-white', !isActive);
    });
}

function _updateDisplayPreview() {
    const preview = document.getElementById('displayPreview');
    if (!preview) return;

    const t = THEME_PRESETS[_displayState.theme] || THEME_PRESETS.blue;
    const isDark = document.body.classList.contains('d-dark');

    preview.innerHTML = `
        <div class="rounded-xl p-4 space-y-3" style="background: ${isDark ? '#1e293b' : '#fff'}; color: ${isDark ? '#e2e8f0' : '#334155'};">
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-md"
                     style="background: ${t.primary};">
                    <i class="fas fa-graduation-cap"></i>
                </div>
                <div>
                    <h5 class="font-bold">โรงเรียนวัดไร่ขิงวิทยา</h5>
                    <p class="text-xs opacity-70">ตัวอย่างข้อความในระบบ</p>
                </div>
            </div>
            <p class="text-sm leading-relaxed opacity-90">
                นี่คือตัวอย่างการแสดงผล — ขนาดตัวอักษร ธีมสี และความหนาแน่นจะปรับตามที่เลือก
            </p>
            <div class="flex gap-2">
                <button class="px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow-sm" style="background: ${t.primary};">
                    <i class="fas fa-check mr-1"></i> ปุ่มหลัก
                </button>
                <button class="px-3 py-1.5 rounded-lg text-xs font-bold border" style="border-color: ${t.primary}; color: ${t.primary};">
                    ปุ่มรอง
                </button>
            </div>
        </div>
    `;
}

function resetDisplaySettings() {
    Swal.fire({
        title: 'คืนค่าเริ่มต้น?',
        text: 'การตั้งค่าทั้งหมดจะกลับเป็นค่าเริ่มต้น',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#6366f1',
        confirmButtonText: 'คืนค่า',
        cancelButtonText: 'ยกเลิก'
    }).then((result) => {
        if (result.isConfirmed) {
            applyFontSize('normal');
            applyTheme('blue');
            applyColorMode('light');
            applyDensity('normal');
            _updateDisplayPreview();
            Swal.fire({ icon: 'success', title: 'คืนค่าเรียบร้อย', timer: 1200, showConfirmButton: false });
        }
    });
}

/* ---------- Helpers ---------- */
function _hexToRgb(hex) {
    const m = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
    return m ? { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) } : null;
}

/* ---------- Legacy wrapper (รองรับของเดิม) ---------- */
function setFontSize(size) { applyFontSize(size); }
function setDensity(density) { applyDensity(density); }

/* ---------- toggleSettingsMenu (legacy — เปิด modal แทน) ---------- */
function toggleSettingsMenu() {
    openDisplaySettingsModal();
}

/* ---------- setTodayChip ---------- */
function setTodayChip() {
    const el = document.getElementById('todayChip');
    if (el) {
        el.textContent = new Date().toLocaleDateString('th-TH', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
    }
}

/* =======================================================
   🔧 Normalize Google Drive URL
   ======================================================= */
function normalizeGoogleDriveUrl(rawUrl, size = 400) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    const s = rawUrl.trim();
    if (!s) return null;

    let fileId = null;
    const patterns = [
        /\/file\/d\/([a-zA-Z0-9_-]{10,})/,
        /[?&]id=([a-zA-Z0-9_-]{10,})/,
        /\/d\/([a-zA-Z0-9_-]{10,})/,
        /\/uc\?export=\w+&id=([a-zA-Z0-9_-]{10,})/
    ];
    for (const p of patterns) {
        const m = s.match(p);
        if (m && m[1]) { fileId = m[1]; break; }
    }

    if (fileId) {
        return `https://lh3.googleusercontent.com/d/${fileId}=w${size}`;
    }
    return s;
}

/* =======================================================
   🖼️ Student Avatar Helper
   ======================================================= */
function getStudentAvatarUrl(student, size = 400) {
    if (!student) return null;
    const rawUrl =
        student.avatar_students_url ||
        student.avatar_url ||
        student.profile_image ||
        student.photo_url ||
        student.image_url ||
        student.picture ||
        student.avatar ||
        null;

    if (!rawUrl) return null;
    return normalizeGoogleDriveUrl(rawUrl, size) || rawUrl;
}

function renderStudentAvatar(student, opts = {}) {
    const size = opts.size || 32;
    const rounded = opts.rounded || 'full';
    const border = opts.border !== false;
    const pxSize = size * 2;

    const url = getStudentAvatarUrl(student, pxSize);

    const fullName = opts.name
        || (student && `${student.prefix || ''}${student.first_name || ''} ${student.last_name || ''}`.trim())
        || 'ไม่ระบุชื่อ';
    const initial = (fullName || '?').trim().charAt(0).toUpperCase();

    const roundClass = rounded === 'full' ? 'rounded-full' : 'rounded-xl';
    const borderClass = border ? 'border-2 border-slate-200 shadow-sm' : '';
    const baseStyle = `width:${size}px;height:${size}px;flex-shrink:0;display:inline-block;`;

    const fallbackUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=ebd9fc&color=7c3aed&font-size=0.45&bold=true&size=${pxSize}`;

    if (url) {
        return `<img src="${url}"
                     alt="${fullName}"
                     loading="lazy"
                     decoding="async"
                     referrerpolicy="no-referrer"
                     class="object-cover ${roundClass} ${borderClass} bg-slate-100"
                     style="${baseStyle}"
                     data-fallback="${fallbackUrl}"
                     onerror="if(!this.dataset.failed){this.dataset.failed='1';this.src=this.dataset.fallback;}">`;
    }

    return `<div class="${roundClass} bg-gradient-to-br from-purple-200 to-purple-300 text-purple-700 flex items-center justify-center font-bold ${borderClass}"
                 style="${baseStyle}font-size:${Math.round(size * 0.42)}px;"
                 title="${fullName}">${initial}</div>`;
}

/* =======================================================
   🖼️ Personnel Avatar Helper
   ======================================================= */
function getPersonnelAvatarUrl(p) {
    if (!p) return null;
    return p.avatar_url
        || p.profile_image
        || p.photo_url
        || p.image_url
        || p.picture
        || p.avatar
        || null;
}

// =======================================================
// ✅ Global Navigation Helpers
// =======================================================
if (typeof window.switchToHome !== 'function') {
    window.switchToHome = function () {
        window.location.href = 'index.html';
    };
}

if (typeof window.switchMainTab !== 'function') {
    window.switchMainTab = function (category, btnElement) {
        const hash = category ? '#' + category : '';
        window.location.href = 'index.html' + hash;
    };
}

if (typeof window.changeMyPassword !== 'function') {
    window.changeMyPassword = async function () {
        if (typeof Swal === 'undefined') return;

        const { value: formValues } = await Swal.fire({
            title: 'เปลี่ยนรหัสผ่าน',
            html: `
                <div class="text-sm text-gray-500 mb-3">กรุณาตั้งรหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)</div>
                <input id="swal-pwd1" type="password" placeholder="รหัสผ่านใหม่" class="w-full border border-gray-300 rounded-lg px-4 py-3 mb-3 outline-none focus:border-blue-500">
                <input id="swal-pwd2" type="password" placeholder="ยืนยันรหัสผ่านใหม่อีกครั้ง" class="w-full border border-gray-300 rounded-lg px-4 py-3 outline-none focus:border-blue-500">
            `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonColor: '#2563eb',
            confirmButtonText: 'อัปเดตรหัสผ่าน',
            cancelButtonText: 'ยกเลิก',
            preConfirm: () => {
                const p1 = document.getElementById('swal-pwd1').value;
                const p2 = document.getElementById('swal-pwd2').value;
                if (!p1 || p1.length < 6) { Swal.showValidationMessage('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'); return false; }
                if (p1 !== p2) { Swal.showValidationMessage('รหัสผ่านทั้งสองช่องไม่ตรงกัน'); return false; }
                return p1;
            }
        });

        if (!formValues) return;
        Swal.fire({ title: 'กำลังอัปเดต...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
        const { error } = await db.auth.updateUser({ password: formValues });
        if (error) Swal.fire('ผิดพลาด', error.message, 'error');
        else Swal.fire({ icon: 'success', title: 'เปลี่ยนรหัสผ่านสำเร็จ!', text: 'ครั้งต่อไปกรุณาใช้รหัสผ่านใหม่นี้ในการเข้าสู่ระบบ' });
    };
}

// =======================================================
// ✅ initModuleSidebar — ย้ายไปอยู่ที่ dashboard_sidebar.js แล้ว
// - ลบออกจากไฟล์นี้เพื่อลดความซ้ำซ้อน
// - dashboard_sidebar.js มีเวอร์ชันใหม่ที่มี Auto-Seed + Cache
// - โหลด dashboard_sidebar.js หลัง dashboard_ui.js → ทับให้อัตโนมัติ
// =======================================================

/* =======================================================
   🔗 Exports — Display Settings
   ======================================================= */
window.setFontSize = applyFontSize;
window.setDensity = applyDensity;
window.setTheme = applyTheme;
window.setColorMode = applyColorMode;
window.applyFontSize = applyFontSize;
window.applyDensity = applyDensity;
window.applyTheme = applyTheme;
window.applyColorMode = applyColorMode;
window.openDisplaySettingsModal = openDisplaySettingsModal;
window.closeDisplaySettingsModal = closeDisplaySettingsModal;
window.resetDisplaySettings = resetDisplaySettings;
window.initDisplaySettings = initDisplaySettings;
window.toggleSettingsMenu = toggleSettingsMenu;

/* ---------- Boot (ครั้งเดียว แทน listener เดิม 3 จุด) ---------- */
function _wrkBoot() {
    restoreSidebarCollapse();
    initDisplaySettings();
    setTodayChip();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _wrkBoot);
else _wrkBoot();

/* =======================================================
   🚀 INIT EXTRAS — โหลดลูกเล่นทั้งหมด
   (Search, Notification, Skeleton, Confetti, Breadcrumb, Reminder, IconAnim)
   ต้องโหลด dashboard_extras.js ก่อน dashboard_ui.js
   ======================================================= */
window.addEventListener('load', () => {
    if (typeof window.initExtras === 'function') {
        try {
            window.initExtras();
            console.log('✅ initExtras loaded successfully');
        } catch (e) {
            console.warn('⚠️ initExtras error:', e);
        }
    } else {
        console.warn('⚠️ dashboard_extras.js ไม่ได้ถูกโหลด — ลูกเล่นจะไม่ทำงาน');
    }
});

/* =======================================================
   🎁 Extras Exports — ปลอดภัย (ไม่ทับของเดิมถ้ามีอยู่)
   ใช้ pattern: window.X = window.X || undefined
   (dashboard_extras.js เป็นเจ้าของจริง)
   ======================================================= */
if (typeof window.Confetti === 'undefined') window.Confetti = undefined;
if (typeof window.Skeleton === 'undefined') window.Skeleton = undefined;
if (typeof window.GlobalSearch === 'undefined') window.GlobalSearch = undefined;
if (typeof window.NotificationCenter === 'undefined') window.NotificationCenter = undefined;
if (typeof window.Breadcrumb === 'undefined') window.Breadcrumb = undefined;
if (typeof window.AutoReminder === 'undefined') window.AutoReminder = undefined;
if (typeof window.IconAnim === 'undefined') window.IconAnim = undefined;

console.log('✅ dashboard_ui.js loaded (v2.1 + Display Settings v2 + initExtras)');

/* =======================================================
   📊 Charts (เดิม dashboard_charts.js) — ต้องโหลด Chart.js ก่อน (core_head.js โหลดให้แล้ว)
   ======================================================= */
(function () {
/* =======================================================
   dashboard_charts.js — Chart.js helpers (ทุกโมดูล)
   ต้องโหลด Chart.js ก่อนไฟล์นี้
   ======================================================= */

const chartInstances = {};

/* ---------- สีมาตรฐาน ---------- */
const CHART_COLORS = {
    blue:   '#2588e8',
    green:  '#24b47e',
    gold:   '#f3a51d',
    violet: '#8b5eea',
    rose:   '#f43f5e',
    cyan:   '#06b6d4',
    gray:   '#94a3b8',
    slate:  '#64748b'
};

/* ---------- ชุดสีสำเร็จรูป ---------- */
const CHART_PALETTES = {
    primary: ['#2588e8', '#24b47e', '#f3a51d', '#8b5eea', '#f43f5e', '#06b6d4'],
    warm:    ['#f97316', '#f59e0b', '#eab308', '#ef4444', '#dc2626', '#b91c1c'],
    cool:    ['#0ea5e9', '#06b6d4', '#14b8a6', '#10b981', '#6366f1', '#8b5cf6'],
    pastel:  ['#60a5fa', '#34d399', '#fbbf24', '#a78bfa', '#fb7185', '#22d3ee']
};

/* ---------- Helper: สร้าง array สี ---------- */
function buildColorArray(labels, palette) {
    const p = palette || CHART_PALETTES.primary;
    return labels.map((_, i) => p[i % p.length]);
}

/* ---------- Helper: ทำลาย chart เก่า ---------- */
function destroyChart(canvasId) {
    if (chartInstances[canvasId]) {
        chartInstances[canvasId].destroy();
        delete chartInstances[canvasId];
    }
}

/* ---------- Chart: Bar (แนวตั้ง) ---------- */
function renderBarChart(canvasId, labels, data, label, color) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart(canvasId);
    chartInstances[canvasId] = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                backgroundColor: color,
                borderRadius: 6,
                maxBarThickness: 46
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(30,50,80,.92)',
                    padding: 10,
                    cornerRadius: 8,
                    callbacks: { label: (c) => `${label}: ${c.parsed.y.toLocaleString()}` }
                }
            },
            scales: {
                y: { beginAtZero: true, ticks: { precision: 0, color: '#8492a6' }, grid: { color: '#eef2f7' } },
                x: { ticks: { color: '#607188' }, grid: { display: false } }
            }
        }
    });
}

/* ---------- Chart: Horizontal Bar (แนวนอน) ---------- */
function renderHorizontalBarChart(canvasId, labels, data, label, color) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart(canvasId);
    chartInstances[canvasId] = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                backgroundColor: color,
                borderRadius: 6,
                maxBarThickness: 26
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(30,50,80,.92)',
                    padding: 10,
                    cornerRadius: 8,
                    callbacks: { label: (c) => `${label}: ${c.parsed.x.toLocaleString()}` }
                }
            },
            scales: {
                x: { beginAtZero: true, ticks: { precision: 0, color: '#8492a6' }, grid: { color: '#eef2f7' } },
                y: { ticks: { color: '#607188', font: { size: 12 } }, grid: { display: false } }
            }
        }
    });
}

/* ---------- Chart: Pie / Doughnut ---------- */
function renderPieChart(canvasId, labels, data, label, options = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart(canvasId);
    const colors = options.colors || buildColorArray(labels);
    chartInstances[canvasId] = new Chart(canvas, {
        type: options.doughnut === false ? 'pie' : 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                backgroundColor: colors,
                borderWidth: 2,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { padding: 12, font: { size: 11 } } },
                tooltip: {
                    backgroundColor: 'rgba(30,50,80,.92)',
                    padding: 10,
                    cornerRadius: 8,
                    callbacks: { label: (c) => `${c.label}: ${c.parsed.toLocaleString()}` }
                }
            },
            cutout: options.doughnut === false ? 0 : '62%'
        }
    });
}

/* ---------- Chart: Line ---------- */
function renderLineChart(canvasId, labels, data, label, color) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return;
    destroyChart(canvasId);
    chartInstances[canvasId] = new Chart(canvas, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                borderColor: color || CHART_COLORS.blue,
                backgroundColor: (color || CHART_COLORS.blue) + '22',
                fill: true,
                tension: 0.35,
                pointRadius: 4,
                pointBackgroundColor: color || CHART_COLORS.blue,
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                borderWidth: 2.5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(30,50,80,.92)',
                    padding: 10,
                    cornerRadius: 8,
                    callbacks: { label: (c) => `${label}: ${c.parsed.y.toLocaleString()}` }
                }
            },
            scales: {
                y: { beginAtZero: true, ticks: { color: '#8492a6' }, grid: { color: '#eef2f7' } },
                x: { ticks: { color: '#607188' }, grid: { display: false } }
            }
        }
    });
}
Object.assign(window, { chartInstances, CHART_COLORS, CHART_PALETTES, buildColorArray, destroyChart, renderBarChart, renderHorizontalBarChart, renderPieChart, renderLineChart });
})();


/* =======================================================
   📅 Dashboard Widgets (เดิม dashboard_widgets.js) — export เฉพาะหน้าที่มีตารางกิจกรรม (index)
   ======================================================= */
(function () {
/* =======================================================
   dashboard_widgets.js — Calendar + Search
   ต้องโหลด calendar_manager.js ก่อน (getEventsByMonthYear)
   ======================================================= */

let dashCurrentYear = new Date().getFullYear() + 543;
let dashCurrentMonth = new Date().getMonth();

/* ---------- Populate year dropdown ---------- */
function populateYearSelect() {
    const yearSelect = document.getElementById('yearSelect');
    if (!yearSelect) return;
    const startYear = dashCurrentYear - 1;
    const endYear = dashCurrentYear + 3;
    yearSelect.innerHTML = '';
    for (let y = startYear; y <= endYear; y++) {
        const option = document.createElement('option');
        option.value = y;
        option.textContent = y;
        if (y === dashCurrentYear) option.selected = true;
        yearSelect.appendChild(option);
    }
}

/* ---------- Format วันที่แบบไทย ---------- */
function formatThaiDate(date) {
    if (!date || isNaN(date.getTime())) return '-';
    const day = date.getDate();
    const monthNames = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
                        'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear() + 543;
    return `${day} ${month} ${year}`;
}

/* ---------- สี badge ตามกลุ่ม ---------- */
function getDeptColorClass(dept) {
    const colors = {
        academic:  'bg-blue-100 text-blue-700',
        budget:    'bg-green-100 text-green-700',
        personnel: 'bg-purple-100 text-purple-700',
        general:   'bg-orange-100 text-orange-700'
    };
    return colors[dept] || 'bg-gray-100 text-gray-700';
}

/* ---------- ชื่อกลุ่ม (ไทย) ---------- */
const DEPT_NAMES = {
    academic:  'วิชาการ',
    budget:    'แผนงานและงบประมาณ',
    personnel: 'บริหารงานบุคคล',
    general:   'บริหารทั่วไป'
};

/* ---------- แปลง 'YYYY-MM-DD' เป็น Date เวลาท้องถิ่น (กันวันเพี้ยนจาก UTC) ---------- */
function parseLocalYMD(ymd) {
    const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
}

/* ---------- โหลดปฏิทิน (ตัวโหลดเดียว ใช้ร่วมกับ Mini Calendar) ----------
   แจ้ง Mini Calendar ผ่าน CustomEvent:
     'dashboard:events-loading' {yearBE, month}
     'dashboard:events-loaded'  {yearBE, month, events}
*/
let dashLoadToken = 0;

async function loadEventsByMonth() {
    const yearEl = document.getElementById('yearSelect');
    const monthEl = document.getElementById('monthSelect');
    const tbody = document.getElementById('calendarEventsTableBody');
    if (!yearEl || !monthEl || !tbody) return;

    const year = parseInt(yearEl.value);   // พ.ศ.
    const month = parseInt(monthEl.value);
    if (isNaN(year) || isNaN(month)) return;

    const token = ++dashLoadToken;         // กันผลของเดือนเก่ามาทับเดือนใหม่
    window.dispatchEvent(new CustomEvent('dashboard:events-loading', { detail: { yearBE: year, month } }));

    tbody.innerHTML = '<tr><td colspan="4" class="text-center py-8 text-gray-400"><i class="fa-solid fa-circle-notch fa-spin mr-2"></i>กำลังโหลด...</td></tr>';

    try {
        const events = await getEventsByMonthYear(year, month);
        if (token !== dashLoadToken) return;

        if (document.getElementById('statEvents')) {
            setStat('statEvents', events.length);
        }

        window.dispatchEvent(new CustomEvent('dashboard:events-loaded', { detail: { yearBE: year, month, events } }));

        if (!events.length) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center py-8 text-gray-500">ไม่มีกิจกรรมในเดือนนี้</td></tr>';
            return;
        }

        tbody.innerHTML = events.map(ev => {
            const startText = formatThaiDate(parseLocalYMD(ev.start_date));
            const dateText = ev.end_date
                ? `${startText} - ${formatThaiDate(parseLocalYMD(ev.end_date))}`
                : startText;
            const deptLabel = DEPT_NAMES[ev.dept_key] || ev.dept_key;
            return `
                <tr class="border-b border-gray-100 hover:bg-gray-50 transition">
                    <td class="py-3 px-4 whitespace-nowrap">${dateText}</td>
                    <td class="py-3 px-4"><span class="px-2 py-1 text-xs rounded-full whitespace-nowrap ${getDeptColorClass(ev.dept_key)}">${deptLabel}</span></td>
                    <td class="py-3 px-4 font-medium text-gray-800">${escapeHtml(ev.title)}</td>
                    <td class="py-3 px-4 text-gray-600">${typeof DOMPurify !== 'undefined' ? DOMPurify.sanitize(ev.description || '-') : (ev.description || '-')}</td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        if (token !== dashLoadToken) return;
        console.error(err);
        if (document.getElementById('statEvents')) setStat('statEvents', '-');
        tbody.innerHTML = '<tr><td colspan="4" class="text-center py-8 text-red-500">ไม่สามารถโหลดข้อมูลได้</td></tr>';
    }
}

/* ---------- เปิดใช้งาน widget ทั้งหมด ---------- */
function initDashboardWidgets(options = {}) {
    populateYearSelect();

    const todayChip = document.getElementById('todayChip');
    if (todayChip) {
        todayChip.textContent = new Date().toLocaleDateString('th-TH', {
            day: 'numeric', month: 'long', year: 'numeric'
        });
    }

    const monthEl = document.getElementById('monthSelect');
    if (monthEl) monthEl.value = dashCurrentMonth;

    const btn = document.getElementById('btnLoadCalendar');
    if (btn) btn.addEventListener('click', loadEventsByMonth);

    if (options.autoLoad !== false) {
        loadEventsByMonth();
    }
}
if (document.getElementById('calendarEventsTableBody')) {
    Object.assign(window, { DEPT_NAMES, populateYearSelect, formatThaiDate, getDeptColorClass, parseLocalYMD, loadEventsByMonth, initDashboardWidgets });
}
})();
