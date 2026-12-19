// ==========================================
// dashboard_sidebar.js — v4.0 (รวม dashboard_sidebar_actions.js; ต้องโหลดหลัง dashboard_ui.js)
// Renderer + Auto-Seed สำหรับ Sidebar และ Topbar ของทุกโมดูล
// ✅ FIX: ลบ column `title` ออกจาก select (ตารางใช้ module_name)
// ==========================================

let _currentSidebarConfig = null;
let _lastRenderedConfig = null;
let _currentModuleKey = null;
let _currentActiveId = null;

function isMobile() { return window.innerWidth < 761; }

// ==========================================
// Cache
// ==========================================
function _readSidebarCache(moduleKey) {
    try {
        const raw = sessionStorage.getItem(`wrk_sidebar_cfg_${moduleKey}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed.ts && Date.now() - parsed.ts < 30 * 1000) return parsed.data;
        return null;
    } catch (e) { return null; }
}
function _writeSidebarCache(moduleKey, data) {
    try { sessionStorage.setItem(`wrk_sidebar_cfg_${moduleKey}`, JSON.stringify({ ts: Date.now(), data })); } catch (e) { }
}
window.clearSidebarConfigCache = function () {
    try {
        Object.keys(sessionStorage).forEach(k => {
            if (k.startsWith('wrk_sidebar_cfg_')) sessionStorage.removeItem(k);
        });
    } catch (e) { }
};

// ==========================================
// Auto-Seed
// ==========================================
async function ensureSidebarConfig(moduleKey, fallbackConfig) {
    if (!moduleKey || !fallbackConfig) return false;
    try {
        const { data: existing, error } = await db.from('core_sidebar_config')
            .select('config_key').eq('config_key', moduleKey).maybeSingle();
        if (error && error.code !== 'PGRST116') throw error;
        if (existing) { console.log(`📌 Sidebar config "${moduleKey}" มีอยู่แล้ว`); return false; }
        console.log(`🌱 Auto-seeding sidebar: "${moduleKey}"`);
        const cleanConfig = JSON.parse(JSON.stringify(fallbackConfig));
        delete cleanConfig.autoActivate;
        const { data: result, error: saveErr } = await db.rpc('save_sidebar_config', { p_key: moduleKey, p_data: cleanConfig });
        if (saveErr) throw saveErr;
        if (result && result.success === false) throw new Error(result.error);
        console.log(`✅ Auto-seed สำเร็จ: "${moduleKey}"`);
        return true;
    } catch (err) {
        console.warn('⚠️ ensureSidebarConfig error:', err);
        return false;
    }
}

async function loadModuleSidebarConfig(moduleKey, fallbackConfig) {
    if (!moduleKey) return { config: fallbackConfig, from: 'fallback-no-key' };
    const cached = _readSidebarCache(moduleKey);
    if (cached) return { config: cached, from: 'cache' };
    try {
        const { data, error } = await db.from('core_sidebar_config').select('config_data')
            .eq('config_key', moduleKey).maybeSingle();
        if (error && error.code !== 'PGRST116') throw error;
        if (data?.config_data) { _writeSidebarCache(moduleKey, data.config_data); return { config: data.config_data, from: 'db' }; }
        if (fallbackConfig) {
            await ensureSidebarConfig(moduleKey, fallbackConfig);
            _writeSidebarCache(moduleKey, fallbackConfig);
            return { config: fallbackConfig, from: 'fallback-seeded' };
        }
        return { config: null, from: 'not-found' };
    } catch (err) {
        console.warn('⚠️ loadModuleSidebarConfig error:', err);
        return { config: fallbackConfig, from: 'fallback-error' };
    }
}

// ==========================================
// Icon Builders
// ==========================================
function _buildIconStyle(item, styleMode) {
    const bg = item.icon_bg_color || '';
    const txt = item.icon_text_color || '';
    if (styleMode === 'outline') {
        let color = bg;
        if (!color || color === 'transparent' || _isLightColor(bg)) color = txt || 'inherit';
        return `background-color: transparent; color: ${color};`;
    }
    return `background-color: ${bg || 'transparent'}; color: ${txt || 'inherit'};`;
}
function _isLightColor(hex) {
    if (!hex || typeof hex !== 'string') return false;
    const m = hex.trim().match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
    if (!m) return false;
    const r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.82;
}
function _buildIconTag(iconValue, color = '') {
    const style = color ? `style="color: ${color};"` : '';
    if (!iconValue) return `<i class="fa-solid fa-cube" ${style}></i>`;
    if (iconValue.includes('fa-brands') || iconValue.includes('fa-regular')) return `<i class="${iconValue}" ${style}></i>`;
    const cleaned = iconValue.replace(/^fa-solid\s+/, '');
    return `<i class="fa-solid ${cleaned}" ${style}></i>`;
}

// ==========================================
// Role Filter
// ==========================================
function _isItemVisibleByRole(item) {
    const currentRole = window.currentUserRole || '';
    let moduleAdmin = item.moduleAdmin;
    if (!moduleAdmin && item.id) moduleAdmin = _lookupModuleAdminById(item.id);
    const hasRoles = item.roles && Array.isArray(item.roles) && item.roles.length > 0;
    const hasModuleAdmin = !!moduleAdmin;
    if (!hasRoles && !hasModuleAdmin) return true;
    if (hasRoles && item.roles.includes(currentRole)) return true;
    if (hasModuleAdmin) {
        const adminModules = window._userModuleAdmins || [];
        if (Array.isArray(adminModules) && adminModules.includes(moduleAdmin)) return true;
    }
    return false;
}

function _lookupModuleAdminById(itemId) {
    if (!itemId || !window.WRK_SIDEBAR_ACTIONS) return null;
    const lib = window.WRK_SIDEBAR_ACTIONS;
    for (const moduleKey of Object.keys(lib)) {
        const moduleLib = lib[moduleKey];
        if (!moduleLib || typeof moduleLib !== 'object') continue;
        for (const actionKey of Object.keys(moduleLib)) {
            const action = moduleLib[actionKey];
            if (action && action.id === itemId && action.moduleAdmin) return action.moduleAdmin;
        }
    }
    return null;
}

// ==========================================
// ✅ [v3.2.1] Module Map + Order Map
//    - FIX: ลบ `title` ออกจาก select (ตารางใช้ module_name)
// ==========================================
window._moduleActiveMap = window._moduleActiveMap || null;
window._moduleOrderMap = window._moduleOrderMap || null;
let _moduleActiveMapPromise = null;

function _normKey(s) {
    if (!s) return '';
    return String(s).toLowerCase()
        .replace(/\.html?$/i, '')
        .replace(/[\s\-_.()\/\[\]]/g, '');
}

window.buildModuleOrderMapFromModules = function (modules) {
    const activeMap = {};
    const orderMap = {};
    const register = (key, ord) => {
        if (!key) return;
        const raw = String(key).toLowerCase().trim();
        if (raw) orderMap[raw] = ord;
        const norm = _normKey(key);
        if (norm) orderMap['norm:' + norm] = ord;
    };

    (modules || []).forEach((m, idx) => {
        if (!m) return;
        const ord = (m.display_order !== null && m.display_order !== undefined)
            ? Number(m.display_order) : idx;
        if (m.module_id) {
            activeMap[m.module_id] = m.is_active !== false;
            register(m.module_id, ord);
        }
        if (m.url) {
            const base = String(m.url).split('?')[0].split('#')[0].split('/').pop();
            register(base, ord);
        }
        if (m.module_name) register(m.module_name, ord);
        if (m.title) register(m.title, ord); // รองรับ object ที่มี title (เช่น moduleOverrides)
    });

    window._moduleActiveMap = activeMap;
    window._moduleOrderMap = orderMap;
    return activeMap;
};

window.loadModuleActiveMap = function (force = false) {
    if (!force && _moduleActiveMapPromise) return _moduleActiveMapPromise;
    _moduleActiveMapPromise = (async () => {
        try {
            if (typeof db === 'undefined') return null;
            // ✅ FIX: ลบ `title` ออก (คอลัมน์จริงชื่อ module_name)
            const { data, error } = await db
                .from('core_system_modules')
                .select('module_id, url, display_order, module_name, is_active')
                .order('display_order', { ascending: true });
            if (error) throw error;
            return window.buildModuleOrderMapFromModules(data || []);
        } catch (e) {
            console.warn('⚠️ loadModuleActiveMap error:', e);
            return null;
        }
    })();
    return _moduleActiveMapPromise;
};

window.applyModuleActiveToConfig = function (cfg, map) {
    const m = map || window._moduleActiveMap;
    if (!cfg || !m) return cfg;
    const walk = (items) => {
        if (!Array.isArray(items)) return;
        items.forEach(it => {
            if (!it) return;
            const key = it._sourceModule ||
                (typeof it.id === 'string' && it.id.endsWith('_nav') ? it.id.slice(0, -4) : null);
            if (key && Object.prototype.hasOwnProperty.call(m, key)) {
                if (m[key] === false) it.hidden = true;
                else if (it._autoSynced) delete it.hidden;
            }
            if (Array.isArray(it.children)) walk(it.children);
        });
    };
    walk(cfg.mainMenu);
    walk(cfg.footerMenu);
    walk(cfg.departments);
    if (Array.isArray(cfg.moduleMenus)) cfg.moduleMenus.forEach(sec => walk(sec && sec.items));
    return cfg;
};

// ==========================================
// Runtime sort by display_order
// ==========================================
function _lookupModuleOrder(item) {
    if (!item) return null;

    const lbl = String(item.label || '');
    const iid = String(item.id || '');
    if (item._isOverview ||
        /ดูภาพรวมทั้งหมด/i.test(lbl) ||
        /overview/i.test(iid) ||
        /^sub-.*-all$/i.test(iid)) {
        return -9999;
    }

    const map = window._moduleOrderMap || {};
    const tryLookup = (k) => {
        if (!k) return null;
        const raw = String(k).toLowerCase().trim();
        if (Object.prototype.hasOwnProperty.call(map, raw)) return map[raw];
        const norm = _normKey(k);
        if (norm && Object.prototype.hasOwnProperty.call(map, 'norm:' + norm)) return map['norm:' + norm];
        return null;
    };

    let o = tryLookup(item._sourceModule);
    if (o !== null) return o;

    if (item.id) {
        o = tryLookup(item.id);
        if (o !== null) return o;
        const stripped = String(item.id).replace(/^(nav-|btn-|menu-)/i, '').replace(/_nav$/i, '');
        o = tryLookup(stripped);
        if (o !== null) return o;
    }

    if (item.href) {
        const base = String(item.href).split('?')[0].split('#')[0].split('/').pop();
        o = tryLookup(base);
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

    o = tryLookup(item.label);
    if (o !== null) return o;
    o = tryLookup(item.title);
    if (o !== null) return o;

    return null;
}

window.sortConfigByModuleOrder = function (cfg) {
    if (!cfg || !window._moduleOrderMap) return cfg;

    const sortList = (list) => {
        if (!Array.isArray(list)) return;
        if (list.length > 1) {
            const decorated = list.map((item, idx) => {
                let ord = _lookupModuleOrder(item);
                if (ord === null) ord = 10000 + idx;
                return { item, ord, idx };
            });
            decorated.sort((a, b) => (a.ord - b.ord) || (a.idx - b.idx));
            list.length = 0;
            decorated.forEach(x => list.push(x.item));
        }
        list.forEach(it => {
            if (it && Array.isArray(it.children)) sortList(it.children);
        });
    };

    sortList(cfg.mainMenu);
    sortList(cfg.departments);
    sortList(cfg.footerMenu);
    if (Array.isArray(cfg.moduleMenus)) {
        cfg.moduleMenus.forEach(sec => sortList(sec && sec.items));
    }
    return cfg;
};

// ==========================================
// Render Sidebar
// ==========================================
window.renderSidebar = function (config) {
    if (!config) { console.warn('⚠️ renderSidebar: ไม่มี config'); return; }

    _currentSidebarConfig = config;

    if (window._moduleActiveMap && window._moduleOrderMap) {
        window.applyModuleActiveToConfig(config);
        window.sortConfigByModuleOrder(config);
    } else {
        window.loadModuleActiveMap().then(() => {
            if (_currentSidebarConfig === config) {
                window.applyModuleActiveToConfig(config);
                window.sortConfigByModuleOrder(config);
                window.renderSidebar(config);
                if (_currentActiveId) setTimeout(() => setActiveNavItem(_currentActiveId), 50);
            }
        });
    }

    const sidebar = document.getElementById('dSidebar');
    if (!sidebar) return;

    const styleMode = config.iconStyle || 'filled';
    const brand = config.brand || {};

    window._setGlobalIconStyle = function (mode) { window._wrkIconStyle = mode; };
    window._setGlobalIconStyle(styleMode);

    let html = '';

    html += `
        <div class="d-brand">
            <div class="d-logo">
                <img src="${_escapeAttr(brand.logo || '')}" alt="logo" onerror="this.style.display='none'">
            </div>
            <div>
                <b>${_escapeHtml(brand.name || 'WRK System')}</b>
                <span>${_escapeHtml(brand.subtitle || '')}</span>
            </div>
        </div>
    `;

    html += `<nav class="d-nav">`;

    if (config.mainMenu && config.mainMenu.length > 0) {
        html += `<div class="d-nav-title">${_escapeHtml(config.mainMenuTitle || 'เมนูหลัก')}</div>`;
        html += _renderSidebarItems(config.mainMenu, styleMode);
    }

    if (config.showAllDepartments && config.departments && config.departments.length > 0) {
        const collapsible = config.departmentsCollapsible !== false;
        const defaultOpen = config.departmentsDefaultOpen !== false;
        if (collapsible) {
            html += `
                <div class="d-nav-title collapsible ${defaultOpen ? '' : 'collapsed'}"
                     onclick="this.classList.toggle('collapsed'); this.nextElementSibling.classList.toggle('collapsed');">
                    <i class="fa-solid fa-folder section-icon"></i>
                    <span>${_escapeHtml(config.departmentsTitle || 'กลุ่มบริหารงาน')}</span>
                    <i class="fa-solid fa-chevron-down section-arrow"></i>
                </div>
                <div class="d-nav-section-items ${defaultOpen ? '' : 'collapsed'}">
                    ${_renderSidebarItems(config.departments, styleMode)}
                </div>
            `;
        } else {
            html += `<div class="d-nav-title">${_escapeHtml(config.departmentsTitle || 'กลุ่มบริหารงาน')}</div>`;
            html += _renderSidebarItems(config.departments, styleMode);
        }
    }

    if (config.moduleMenus && config.moduleMenus.length > 0) {
        config.moduleMenus.forEach(mod => {
            const collapsible = mod.collapsible === true;
            const defaultOpen = mod.defaultOpen !== false;
            const items = _renderSidebarItems(mod.items || [], styleMode);
            if (!items) return;
            if (collapsible) {
                html += `
                    <div class="d-nav-title collapsible ${defaultOpen ? '' : 'collapsed'}"
                         onclick="this.classList.toggle('collapsed'); this.nextElementSibling.classList.toggle('collapsed');">
                        <i class="fa-solid fa-folder section-icon"></i>
                        <span>${_escapeHtml(mod.title || '')}</span>
                        <i class="fa-solid fa-chevron-down section-arrow"></i>
                    </div>
                    <div class="d-nav-section-items ${defaultOpen ? '' : 'collapsed'}">${items}</div>
                `;
            } else {
                html += `<div class="d-nav-title">${_escapeHtml(mod.title || '')}</div>`;
                html += items;
            }
        });
    }

    if (config.footerMenu && config.footerMenu.length > 0) {
        const collapsible = config.footerCollapsible === true;
        const items = _renderSidebarItems(config.footerMenu, styleMode);
        if (items) {
            if (collapsible) {
                html += `
                    <div class="d-nav-title collapsible"
                         onclick="this.classList.toggle('collapsed'); this.nextElementSibling.classList.toggle('collapsed');">
                        <i class="fa-solid fa-folder section-icon"></i>
                        <span>${_escapeHtml(config.footerMenuTitle || 'การตั้งค่า')}</span>
                        <i class="fa-solid fa-chevron-down section-arrow"></i>
                    </div>
                    <div class="d-nav-section-items">${items}</div>
                `;
            } else {
                html += `<div class="d-nav-title">${_escapeHtml(config.footerMenuTitle || 'การตั้งค่า')}</div>`;
                html += items;
            }
        }
    }

    if (config.logoutItem) {
        html += _renderSingleItem(config.logoutItem, styleMode, 0);
    }

    html += `</nav>`;

    const fb = config.facebook;
    if (fb && fb.href) {
        html += `
            <div class="d-sidebar-bottom">
                <a href="${_escapeAttr(fb.href)}" target="_blank" rel="noopener"
                   class="d-fb-btn" title="${_escapeAttr(fb.label || 'ติดตามเพจ')}">
                    <i class="${fb.icon || 'fa-brands fa-facebook'}"></i>
                    <span>${_escapeHtml(fb.label || 'ติดตามเพจโรงเรียน')}</span>
                </a>
            </div>
        `;
    }

    sidebar.innerHTML = html;

    if (typeof window.onSidebarRendered === 'function') {
        try { window.onSidebarRendered(); } catch (e) { }
    }
    if (_currentActiveId) setActiveNavItem(_currentActiveId);
    if (window.currentProfile) { setUserDisplayName(window.currentProfile); renderUserAvatar(window.currentProfile); }
    if (window.currentUserRole) updateUserRoleLabel(window.currentUserRole);
};

// ==========================================
// Render Items
// ==========================================
function _renderSidebarItems(items, styleMode, depth = 0) {
    if (!Array.isArray(items)) return '';
    const visible = items.filter(item => {
        if (!item) return false;
        if (item.hidden) return false;
        return _isItemVisibleByRole(item);
    });
    if (visible.length === 0) return '';
    return visible.map(item => _renderSingleItem(item, styleMode, depth)).join('');
}

function _renderSingleItem(item, styleMode, depth) {
    if (!item) return '';
    const label = _escapeHtml(item.label || '');
    const iconStyle = _buildIconStyle(item, styleMode);
    const hasChildren = item.children && item.children.length > 0;
    const itemClass = item.class || '';
    const activeClass = itemClass.includes('active') || item.id === _currentActiveId ? 'active' : '';
    const logoutClass = itemClass.includes('logout') ? 'logout' : '';
    const href = item.href ? `href="${_escapeAttr(item.href)}"` : '';
    const target = item.target_blank ? 'target="_blank" rel="noopener"' : '';
    const onclick = item.onclick ? `onclick="${_escapeAttr(item.onclick)}"` : '';

    if (hasChildren) {
        const visibleChildren = item.children.filter(c => !c.hidden && _isItemVisibleByRole(c));
        if (visibleChildren.length === 0) return '';
        if (item.children.some(c => c._isOverview) && visibleChildren.every(c => c._isOverview)) return '';
        return `
            <div class="d-nav-group">
                <a class="group-header" style="cursor:pointer"
                   onclick="this.parentElement.classList.toggle('expanded')">
                    <span class="d-ico" style="${iconStyle}">${_buildIconTag(item.icon)}</span>
                    <span class="d-label">${label}</span>
                    <i class="fa-solid fa-chevron-right d-arrow"></i>
                </a>
                <div class="d-submenu">
                    ${visibleChildren.map(c => _renderSingleItem(c, styleMode, depth + 1)).join('')}
                </div>
            </div>
        `;
    }

    return `
        <a id="${_escapeAttr(item.id || '')}"
           ${href} ${target} ${onclick}
           class="${activeClass} ${logoutClass}"
           title="${_escapeAttr(item.label || '')}">
            <span class="d-ico" style="${iconStyle}">${_buildIconTag(item.icon)}</span>
            <span class="d-label">${label}</span>
        </a>
    `;
}

window.setActiveNavItem = function (id) {
    if (!id) return;
    _currentActiveId = id;
    document.querySelectorAll('.d-nav a').forEach(a => a.classList.remove('active'));
    const el = document.getElementById(id);
    if (el) el.classList.add('active');
};

// ==========================================
// Render Topbar
// ==========================================
window.renderTopbar = function (options = {}) {
    const topbar = document.getElementById('dTopbar');
    if (!topbar) return;
    const { pageTitle = '', buttons = [], breadcrumb = [], search = null, showGlobalSearch = true, showNotification = true } = options;
    const currentRole = window.currentUserRole || '';
    const canManageSettings = (typeof window.canManageSettings === 'function')
        ? window.canManageSettings(currentRole)
        : ['super_admin', 'admin'].includes(currentRole);

    let breadcrumbHtml = '';
    if (breadcrumb.length > 0) {
        breadcrumbHtml = breadcrumb.map((b, i) => {
            const isLast = i === breadcrumb.length - 1;
            if (isLast) return `<span class="text-slate-400">${_escapeHtml(b.label)}</span>`;
            return `<a href="${_escapeAttr(b.href || '#')}" class="text-blue-600 hover:text-blue-800 hover:underline">${_escapeHtml(b.label)}</a><i class="fa-solid fa-chevron-right text-[8px] text-slate-300 mx-1"></i>`;
        }).join('');
    }

    let searchHtml = '';
    if (search && search.id) {
        searchHtml = `
            <div class="d-search">
                <i class="fa-solid fa-magnifying-glass"></i>
                <input id="${_escapeAttr(search.id)}" type="text"
                       placeholder="${_escapeAttr(search.placeholder || 'ค้นหา...')}"
                       ${search.oninput ? `oninput="${_escapeAttr(search.oninput)}"` : ''}
                       ${search.onkeyup ? `onkeyup="${_escapeAttr(search.onkeyup)}"` : ''}
                       ${search.value ? `value="${_escapeAttr(search.value)}"` : ''}
                       autocomplete="off">
            </div>
        `;
    }

    let iconButtonsHtml = '';
    if (showGlobalSearch) {
        iconButtonsHtml += `<button class="d-icon-btn" onclick="if(window.GlobalSearch)GlobalSearch.open()" title="ค้นหา (Ctrl+K)"><i class="fa-solid fa-magnifying-glass"></i></button>`;
    }
    if (showNotification) {
        iconButtonsHtml += `<button class="d-icon-btn" onclick="if(window.NotificationCenter)NotificationCenter.open()" title="การแจ้งเตือน"><i class="fa-solid fa-bell"></i><span id="wrkNotifBadge" class="d-notif-badge hidden">0</span></button>`;
    }

    let buttonsHtml = '';
    if (buttons.length > 0) {
        buttonsHtml = buttons.map(btn => {
            const btnClass = btn.class || 'd-btn-mode settings';
            const btnHtml = btn.html || `<i class="${btn.icon || 'fa-solid fa-circle'}"></i><span class="hidden sm:inline">${_escapeHtml(btn.label || '')}</span>`;
            const btnTitle = btn.title ? `title="${_escapeAttr(btn.title)}"` : '';
            return `<button id="${_escapeAttr(btn.id || '')}" ${btn.onclick ? `onclick="${_escapeAttr(btn.onclick)}"` : ''} class="${_escapeAttr(btnClass)}" ${btnTitle}>${btnHtml}</button>`;
        }).join('');
    }

    topbar.innerHTML = `
        <button class="d-menu" onclick="toggleSidebar()" title="เมนู"><i class="fa-solid fa-bars"></i></button>
        <button class="d-collapse" id="collapseBtn" onclick="toggleSidebarCollapse()" title="ย่อ/ขยายเมนู"><i class="fa-solid fa-angles-left"></i></button>
        <h2 id="pageTitle" class="page-title">${_escapeHtml(pageTitle)}</h2>
        ${breadcrumbHtml ? `<div class="hidden md:flex items-center text-xs ml-2">${breadcrumbHtml}</div>` : ''}
        ${searchHtml}
        <div class="d-spacer"></div>
        ${iconButtonsHtml}
        ${buttonsHtml}
        <div class="d-settings-wrap">
            <button class="d-settings-btn ${canManageSettings ? '' : 'hidden'}" id="admin-settings-btn"
                    onclick="if(typeof openSettingsModal==='function')openSettingsModal();else if(typeof openDisplaySettingsModal==='function')openDisplaySettingsModal()"
                    title="ตั้งค่าการแสดงผล">
                <i class="fa-solid fa-sliders"></i><span class="hidden sm:inline">แสดงผล</span>
            </button>
            <div class="d-settings-menu" id="settingsMenu">
                <div class="d-settings-title">ขนาดตัวอักษร</div>
                <div class="d-settings-options">
                    <button type="button" data-font="small" onclick="setFontSize('small')">เล็ก</button>
                    <button type="button" data-font="normal" onclick="setFontSize('normal')">ปกติ</button>
                    <button type="button" data-font="large" onclick="setFontSize('large')">ใหญ่</button>
                </div>
                <div class="d-settings-title">ความหนาแน่น</div>
                <div class="d-settings-options cols-2">
                    <button type="button" data-density="normal" onclick="setDensity('normal')">ปกติ</button>
                    <button type="button" data-density="compact" onclick="setDensity('compact')">กระชับ</button>
                </div>
            </div>
        </div>
        <div class="d-chip"><i class="fa-regular fa-calendar mr-1"></i><span id="todayChip">-</span></div>
        <div class="d-profile">
            <div class="d-avatar-wrap">
                <div class="d-avatar" id="userAvatar">
                    <span id="userAvatarInitial">?</span>
                    <img id="userAvatarImg" src="" alt="" style="display:none;">
                </div>
                <img id="userAvatarPreview" class="d-avatar-preview" src="" alt="" style="display:none;">
            </div>
            <div>
                <b id="userName" class="text-sm">กำลังโหลด...</b>
                <small id="userRole">...</small>
            </div>
        </div>
    `;

    const collapsed = document.body.classList.contains('sidebar-collapsed');
    const collapseBtn = document.getElementById('collapseBtn');
    if (collapseBtn && collapsed) {
        const icon = collapseBtn.querySelector('i');
        if (icon) { icon.classList.remove('fa-angles-left'); icon.classList.add('fa-angles-right'); }
    }

    if (window.currentProfile) { setUserDisplayName(window.currentProfile); renderUserAvatar(window.currentProfile); }
    if (window.currentUserRole) updateUserRoleLabel(window.currentUserRole);
    setTodayChip();

    setTimeout(() => {
        if (window.NotificationCenter && typeof NotificationCenter._updateBadge === 'function') {
            try { NotificationCenter._updateBadge(); } catch (e) { }
        }
    }, 300);

    if (typeof window.onTopbarRendered === 'function') {
        try { window.onTopbarRendered(); } catch (e) { }
    }
};

// ==========================================
// INIT MODULE SIDEBAR
// ==========================================
window.initModuleSidebar = async function (options) {
    const { moduleKey = null, pageTitle = 'หน้าหลัก', activeId = null, topbarButtons = [],
        fallbackConfig = null, onReady = null, skipAutoRender = false, breadcrumb = null } = options;

    _currentModuleKey = moduleKey;
    _currentActiveId = activeId;
    console.log(`🎯 initModuleSidebar: moduleKey="${moduleKey}", skipAutoRender=${skipAutoRender}`);

    const [{ config: finalConfig, from }] = await Promise.all([
        loadModuleSidebarConfig(moduleKey, fallbackConfig),
        window.loadModuleActiveMap()
    ]);
    console.log(`📚 Sidebar config [${from}]`);

    if (!skipAutoRender && finalConfig) renderSidebar(finalConfig);

    renderTopbar({
        pageTitle,
        buttons: topbarButtons,
        breadcrumb: breadcrumb || (moduleKey ? [
            { label: 'หน้าหลัก', href: 'index.html' },
            { label: pageTitle }
        ] : [])
    });

    if (activeId) setTimeout(() => setActiveNavItem(activeId), 100);

    if (typeof onReady === 'function') {
        try { await onReady(finalConfig); } catch (err) { console.warn('⚠️ onReady error:', err); }
    }
    return finalConfig;
};

window.loadSidebarConfigFromDB = async function (configKey) {
    if (!configKey) return null;
    try {
        const cacheKey = `wrk_sidebar_cfg_${configKey}`;
        try {
            const raw = sessionStorage.getItem(cacheKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed.ts && Date.now() - parsed.ts < 5 * 60 * 1000) return parsed.data;
            }
        } catch (e) { }

        const { data, error } = await db.from('core_sidebar_config')
            .select('config_data')
            .eq('config_key', configKey)
            .eq('is_active', true)
            .maybeSingle();
        if (error && error.code !== 'PGRST116') throw error;
        if (!data?.config_data) return null;

        const cfg = data.config_data;
        const hasContent = (cfg.mainMenu?.length > 0) || (cfg.moduleMenus?.length > 0) || (cfg.departments?.length > 0);
        if (!hasContent) return null;

        try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: cfg })); } catch (e) { }
        return cfg;
    } catch (err) {
        console.warn(`loadSidebarConfigFromDB("${configKey}") error:`, err);
        return null;
    }
};
console.log('✅ loadSidebarConfigFromDB alias loaded');

// ==========================================
// Utils
// ==========================================
function _escapeHtml(s) { return escapeHtml(s); }   // มาจาก dashboard_ui.js
function _escapeAttr(s) { return escapeHtml(s); }

// ==========================================
// BroadcastChannel
// ==========================================
(function initSidebarSyncChannel() {
    try {
        const bc = new BroadcastChannel('wrk_sidebar_sync');
        bc.onmessage = (event) => {
            const { action, moduleKey } = event.data || {};
            if (action === 'clear_cache') {
                if (moduleKey) {
                    sessionStorage.removeItem(`wrk_sidebar_cfg_${moduleKey}`);
                    sessionStorage.removeItem('index_module_data_cache');
                    console.log(`🔄 Sync: ล้าง cache ของ "${moduleKey}"`);
                } else {
                    sessionStorage.removeItem('index_module_data_cache');
                    Object.keys(sessionStorage).forEach(k => {
                        if (k.startsWith('wrk_sidebar_cfg_')) sessionStorage.removeItem(k);
                    });
                    console.log('🔄 Sync: ล้าง cache ทั้งหมด');
                }
                if (!window.location.pathname.includes('sidebar_admin')) {
                    setTimeout(() => window.location.reload(), 300);
                }
            }
        };
        window._wrkSidebarSyncChannel = bc;
        console.log('✅ Sidebar sync channel ready');
    } catch (e) { console.warn('⚠️ BroadcastChannel ไม่รองรับ:', e); }
})();

window.broadcastSidebarUpdate = function (moduleKey = null) {
    try {
        if (window._wrkSidebarSyncChannel) {
            window._wrkSidebarSyncChannel.postMessage({ action: 'clear_cache', moduleKey });
            console.log(`📡 Broadcasted: clear_cache (${moduleKey || 'all'})`);
        }
    } catch (e) { console.warn('⚠️ Broadcast error:', e); }
    try { sessionStorage.removeItem('index_module_data_cache'); } catch (e) { }
    if (moduleKey) sessionStorage.removeItem(`wrk_sidebar_cfg_${moduleKey}`);
    else {
        Object.keys(sessionStorage).forEach(k => {
            if (k.startsWith('wrk_sidebar_cfg_')) sessionStorage.removeItem(k);
        });
    }
};

// ==========================================
// Auto-rerender on role set
// ==========================================
(function autoRerenderOnRoleSet() {
    let _lastAppliedRole = null;
    let _attempts = 0;
    let _hasRenderedOnce = false;
    const MAX_ATTEMPTS = 50;

    const _watch = setInterval(() => {
        _attempts++;
        const currentRole = window.currentUserRole;
        if (_currentSidebarConfig && currentRole && _lastAppliedRole !== currentRole) {
            _lastAppliedRole = currentRole;
            if (_hasRenderedOnce && _currentSidebarConfig === _lastRenderedConfig) {
                console.log(`🔄 Auto-rerender SKIP (already rendered with role: ${currentRole})`);
                clearInterval(_watch);
                return;
            }
            console.log(`🔄 Auto-rerender sidebar (role: ${currentRole})`);
            try {
                _lastRenderedConfig = _currentSidebarConfig;
                renderSidebar(_currentSidebarConfig);
                _hasRenderedOnce = true;
                if (_currentActiveId) setTimeout(() => setActiveNavItem(_currentActiveId), 50);
                console.log('✅ Sidebar re-rendered successfully');
                clearInterval(_watch);
            } catch (err) { console.warn('⚠️ Re-render failed:', err); }
        }
        if (_lastAppliedRole && _attempts >= MAX_ATTEMPTS) clearInterval(_watch);
        if (!_lastAppliedRole && _attempts >= MAX_ATTEMPTS) {
            clearInterval(_watch);
            console.warn('⚠️ Auto-rerender timeout: role หรือ config ไม่พร้อมใน 10 วินาที');
        }
    }, 200);

    window.rerenderSidebar = function () {
        if (_currentSidebarConfig) {
            console.log('🔄 Manual rerender (role:', window.currentUserRole, ')');
            _lastRenderedConfig = _currentSidebarConfig;
            _hasRenderedOnce = true;
            renderSidebar(_currentSidebarConfig);
            if (_currentActiveId) setTimeout(() => setActiveNavItem(_currentActiveId), 50);
        } else { console.warn('⚠️ rerenderSidebar: ไม่มี config'); }
    };

    window.getSidebarState = function () {
        return {
            hasConfig: !!_currentSidebarConfig,
            configKey: _currentSidebarConfig?.brand?.name || 'n/a',
            currentRole: window.currentUserRole,
            lastAppliedRole: _lastAppliedRole,
            attempts: _attempts,
            hasRenderedOnce: _hasRenderedOnce
        };
    };
})();

window.ensureSidebarConfig = ensureSidebarConfig;
window.loadModuleSidebarConfig = loadModuleSidebarConfig;

console.log('✅ dashboard_sidebar.js loaded (v3.2.1 — FIX title column removed)');

// ==========================================
// 📚 Sidebar Actions Library (เดิม dashboard_sidebar_actions.js)
// ==========================================
// ==========================================
// dashboard_sidebar_actions.js
// Central Action Library — ใช้ร่วมทุกโมดูลในหน้า Dashboard
// ----------------------------------------------------
// Version: 2.0 — เพิ่ม moduleAdmin field
// ใช้คู่กับ: dashboard_sidebar.js (initModuleSidebar)
// โหลดหลัง: config.js
// โหลดก่อน: dashboard_sidebar.js
// ==========================================

window.WRK_SIDEBAR_ACTIONS = {

    // ==========================================
    // Common actions — ใช้ซ้ำได้ทุกโมดูล
    // ==========================================
    common: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'btn-settings',
            icon: 'fa-gear',
            label: 'ตั้งค่าระบบ',
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff',
            roles: ['super_admin', 'admin'],
            order: 90
        },
        stats: {
            id: 'btn-stats',
            icon: 'fa-chart-pie',
            label: 'รายงานสถิติ',
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff',
            order: 10
        },
        report: {
            id: 'btn-report',
            icon: 'fa-file-lines',
            label: 'รายงาน',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff',
            order: 11
        },
        history: {
            id: 'btn-history',
            icon: 'fa-clock-rotate-left',
            label: 'ประวัติ',
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff',
            order: 12
        },
        export: {
            id: 'btn-export',
            icon: 'fa-file-excel',
            label: 'ส่งออก Excel',
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff',
            order: 20
        },
        refresh: {
            id: 'btn-refresh',
            icon: 'fa-rotate',
            label: 'รีเฟรช',
            icon_bg_color: '#64748b',
            icon_text_color: '#ffffff',
            order: 99
        }
    },

    // ==========================================
    // Module-specific actions
    // ==========================================

    // ---------- ระบบงานปกครอง (behavior) ----------
    behavior: {
        dashboard: {
            id: 'navDashboard',
            icon: 'fa-chart-pie',
            label: 'ภาพรวม',
            href: 'behavior_dashboard.html',
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        admin: {
            id: 'navAdmin',
            icon: 'fa-users-cog',
            label: 'จัดการนักเรียน',
            href: 'behavior_admin.html',
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        teacher: {
            id: 'navTeacher',
            icon: 'fa-user-tie',
            label: 'ครูที่ปรึกษา',
            href: 'behavior_teacher.html',
            icon_bg_color: '#14b8a6',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'navSettings',
            icon: 'fa-gear',
            label: 'ตั้งค่าระบบ',
            href: 'behavior_settings.html',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'behavior',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        }
    },

    // ---------- ระบบเช็คชื่อ (attendance) ----------
    attendance: {
        check: {
            id: 'nav-attendance',
            icon: 'fa-calendar-check',
            label: 'เช็คชื่อ',
            href: 'attendance_teacher.html',
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        stats: {
            id: 'btn-stats-report',
            icon: 'fa-chart-pie',
            label: 'รายงานสถิติ',
            onclick: 'openStatsModal()',
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        grade: {
            id: 'btn-grade-overview',
            icon: 'fa-chart-bar',
            label: 'ภาพรวมระดับชั้น',
            onclick: 'openGradeOverview()',
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        history: {
            id: 'btn-history',
            icon: 'fa-history',
            label: 'ประวัติการเช็คชื่อ',
            onclick: 'openHistoryModal()',
            icon_bg_color: '#14b8a6',
            icon_text_color: '#ffffff'
        },
        admin: {
            id: 'admin-settings-btn',
            icon: 'fa-cog',
            label: 'ตั้งค่าระบบ',
            onclick: 'openAdminModal()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'attendance',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        }
    },

    // ---------- ระบบปฏิทิน (calendar) ----------
    calendar: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        manage: {
            id: 'nav-calendar',
            icon: 'fa-calendar-alt',
            label: 'จัดการปฏิทิน',
            href: 'calendar_admin.html',
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'calendar_system',   // ✅ เพิ่ม
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'btn-settings',
            icon: 'fa-gear',
            label: 'ตั้งค่าระบบ',
            onclick: 'openSettings()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'calendar_system',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบชุมนุม (club_system) ----------
    club_system: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        myClub: {
            id: 'nav-my-club',
            icon: 'fa-users-rectangle',
            label: 'ชุมนุมของฉัน',
            onclick: "switchSidebarView('teacher')",
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        manageClubs: {
            id: 'nav-manage-clubs',
            icon: 'fa-layer-group',
            label: 'จัดการชุมนุม',
            onclick: "switchSidebarView('admin', 'admin-tab-clubs')",
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'club_system',   // ✅ เพิ่ม
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        checkStudents: {
            id: 'nav-check-students',
            icon: 'fa-users-viewfinder',
            label: 'ตรวจสอบนักเรียน',
            onclick: "switchSidebarView('admin', 'admin-tab-students')",
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'club_system',   // ✅ เพิ่ม
            icon_bg_color: '#14b8a6',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'btn-settings',
            icon: 'fa-users-gear',
            label: 'ตั้งค่าระบบ',
            onclick: 'openAdminSettings()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'club_system',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบสารบรรณ (sarabun) ----------
    sarabun: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        teacherView: {
            id: 'nav-teacher-view',
            icon: 'fa-book-open',
            label: 'ทะเบียนหนังสือรับ',
            onclick: "switchSidebarView('teacherView')",
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        adminView: {
            id: 'nav-admin-view',
            icon: 'fa-pen-to-square',
            label: 'จัดการหนังสือ',
            onclick: "switchSidebarView('adminView')",
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'sarabun',   // ✅ เพิ่ม
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        newDoc: {
            id: 'nav-new-doc',
            icon: 'fa-plus-circle',
            label: 'ลงรับหนังสือใหม่',
            onclick: "switchSidebarView('adminView', 'form')",
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'sarabun',   // ✅ เพิ่ม
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'btn-settings',
            icon: 'fa-cog',
            label: 'ตั้งค่าระบบ',
            onclick: 'openSettingsModal()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'sarabun',   // ✅ เพิ่ม
            icon_bg_color: '#475569',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบประเมิน EQ (eq) ----------
    eq: {
        dashboard: {
            id: 'nav-eq-dashboard',
            icon: 'fa-brain',
            label: 'แดชบอร์ด EQ',
            onclick: "window.scrollTo({top:0,behavior:'smooth'})",
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff',
            class: 'active'
        },
        settings: {
            id: 'btn-settings',
            icon: 'fa-gear',
            label: 'ตั้งค่า',
            onclick: 'openSettings()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'eq',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        }
    },

    // ---------- ระบบประเมินผล (evaluation) ----------
    evaluation: {
        dashboard: {
            id: 'nav-dashboard',
            icon: 'fa-user-check',
            label: 'ประเมินผล',
            href: 'evaluation.html',
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },
        admin: {
            id: 'nav-admin',
            icon: 'fa-user-shield',
            label: 'ตั้งค่ากรรมการ',
            href: 'evaluation_admin.html',
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'evaluation',   // ✅ เพิ่ม
            icon_bg_color: '#4f46e5',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'nav-settings',
            icon: 'fa-gear',
            label: 'ตั้งค่าระบบ',
            href: 'evaluation_settings.html',
            roles: ['super_admin'],
            icon_bg_color: '#7c3aed',
            icon_text_color: '#ffffff'
        }
    },

    // ---------- ระบบแนะแนว ปพ.5 (guidance) ----------
    guidance: {
        teacher: {
            id: 'nav-teacher',
            icon: 'fa-chalkboard-user',
            label: 'ครูผู้สอน',
            href: 'guidance_teacher.html',
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },
        admin: {
            id: 'nav-admin',
            icon: 'fa-user-shield',
            label: 'ผู้ดูแลระบบ',
            href: 'guidance_admin.html',
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'guidance',   // ✅ เพิ่ม
            icon_bg_color: '#4f46e5',
            icon_text_color: '#ffffff'
        }
    },

    // ---------- ระบบเยี่ยมบ้าน (homevisit) ----------
    homevisit: {
        form: {
            id: 'btn-tab-form',
            icon: 'fa-pen-to-square',
            label: 'กรอกฟอร์ม',
            onclick: "switchTab('form')",
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        data: {
            id: 'btn-tab-data',
            icon: 'fa-chart-bar',
            label: 'ดูภาพรวม',
            onclick: "switchTab('data')",
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        report: {
            id: 'btn-tab-report',
            icon: 'fa-chart-pie',
            label: 'รายงาน',
            onclick: "switchTab('report')",
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        overview: {
            id: 'btn-open-overview',
            icon: 'fa-table-list',
            label: 'ภาพรวม Modal',
            onclick: "openOverviewModal('overview')",
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'admin-settings-btn',
            icon: 'fa-gear',
            label: 'ตั้งค่าระบบ',
            onclick: 'openAdminModal()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'homevisit',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        importExcel: {
            id: 'btn-import-excel',
            icon: 'fa-file-excel',
            label: 'นำเข้าข้อมูล',
            onclick: 'importFromExcel()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'homevisit',   // ✅ เพิ่ม
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        }
    },
    // ---------- ข้อมูลนักเรียน (info_student) ----------
    info_student: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'student_index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        myInfo: {
            id: 'nav-my-info',
            icon: 'fa-id-card',
            label: 'ข้อมูลของฉัน',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        homevisit: {
            id: 'nav-shortcut-homevisit',
            icon: 'fa-house-chimney-user',
            label: 'เยี่ยมบ้านนักเรียน',
            href: 'homevisit_student.html',
            icon_bg_color: '#14b8a6',
            icon_text_color: '#ffffff'
        },
        attendance: {
            id: 'nav-shortcut-attend',
            icon: 'fa-calendar-check',
            label: 'สถิติการมาเรียน',
            onclick: "scrollToTab('tab2')",
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        sdq: {
            id: 'nav-shortcut-sdq',
            icon: 'fa-brain',
            label: 'ผลประเมิน SDQ/EQ',
            onclick: "scrollToTab('tab3')",
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        club: {
            id: 'nav-shortcut-club',
            icon: 'fa-people-group',
            label: 'ชุมนุมที่เรียน',
            onclick: "scrollToTab('tab4')",
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ข้อมูลนักเรียน 360° (info_teacher) ----------
    info_teacher: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        studentInfo: {
            id: 'nav-info-student',
            icon: 'fa-user-graduate',
            label: 'ข้อมูลนักเรียน',
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'btnSettingsSidebar',
            icon: 'fa-gear',
            label: 'ตั้งค่าระบบ',
            onclick: 'openSettingsModal()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'info_teacher',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff',
            hidden: true
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบการลา (leave_admin) ----------
    leave_admin: {
        dashboard: {
            id: 'btn-dashboard',
            icon: 'fa-chart-pie',
            label: 'ภาพรวมสถิติ',
            onclick: "switchTab('dashboard')",
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        manageLeave: {
            id: 'btn-manage-leave',
            icon: 'fa-list-check',
            label: 'ตรวจสอบใบลา',
            onclick: "switchTab('manage-leave')",
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        attendance: {
            id: 'btn-attendance',
            icon: 'fa-user-clock',
            label: 'บันทึกขาด/มาสาย',
            onclick: "switchTab('attendance')",
            icon_bg_color: '#14b8a6',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'btn-settings',
            icon: 'fa-cog',
            label: 'ตั้งค่าระบบ',
            onclick: "switchTab('settings')",
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'leave',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        superAdmin: {
            id: 'btnSuperAdmin',
            icon: 'fa-crown',
            label: 'ผู้ดูแลระบบสูงสุด',
            href: 'super_admin.html',
            roles: ['super_admin'],
            icon_bg_color: '#dc2626',
            icon_text_color: '#ffffff'
        },
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'กลับหน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบการลา (leave_dept_head) ----------
    leave_dept_head: {
        pending: {
            id: 'btn-pending',
            icon: 'fa-clock',
            label: 'รอรับทราบ',
            onclick: "switchTab('pending')",
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        done: {
            id: 'btn-done',
            icon: 'fa-check-circle',
            label: 'รับทราบแล้ว',
            onclick: "switchTab('done')",
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'กลับหน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบการลา (leave_teacher) ----------
    leave_teacher: {
        history: {
            id: 'nav-history',
            icon: 'fa-list-ul',
            label: 'ประวัติการลา',
            onclick: "window.scrollTo({top:0,behavior:'smooth'})",
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        write: {
            id: 'nav-write',
            icon: 'fa-pen-nib',
            label: 'เขียนใบลา',
            onclick: "openLeaveModal()",
            icon_bg_color: '#dc2626',
            icon_text_color: '#ffffff'
        },
        signature: {
            id: 'nav-signature',
            icon: 'fa-signature',
            label: 'ดูลายเซ็น',
            onclick: "viewSignature()",
            icon_bg_color: '#7c3aed',
            icon_text_color: '#ffffff'
        },
        export: {
            id: 'nav-export',
            icon: 'fa-file-excel',
            label: 'ส่งออก Excel',
            onclick: "exportExcel()",
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'กลับหน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบจองห้องประชุม (meeting_room) ----------
    meeting_room: {
        calendar: {
            id: 'nav-calendar',
            icon: 'fa-calendar-days',
            label: 'ปฏิทินห้องประชุม',
            onclick: "switchTab('calendar-tab')",
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        myBooking: {
            id: 'nav-my-booking',
            icon: 'fa-list',
            label: 'การจองของฉัน',
            onclick: "switchTab('my-booking-tab')",
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'กลับหน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบประเมินพหุปัญญา (mit) ----------
    mit: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#64748b',
            icon_text_color: '#ffffff'
        },
        miDashboard: {
            id: 'nav-mi-dashboard',
            icon: 'fa-brain',
            label: 'แดชบอร์ด MI',
            onclick: "window.scrollTo({top:0,behavior:'smooth'})",
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบผู้ปกครองเครือข่าย (parent_network) ----------
    parent_network: {
        form: {
            id: 'nav-form',
            icon: 'fa-pen',
            label: 'กรอกฟอร์ม',
            onclick: "switchTab('form')",
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        data: {
            id: 'nav-data',
            icon: 'fa-chart-bar',
            label: 'ดูภาพรวม',
            onclick: "switchTab('data')",
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'กลับหน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบบริหารจัดการบุคลากร (personnel) ----------
    personnel: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#64748b',
            icon_text_color: '#ffffff'
        },
        personnelList: {
            id: 'nav-personnel',
            icon: 'fa-address-book',
            label: 'ทะเบียนบุคลากร',
            onclick: "window.scrollTo({top:0,behavior:'smooth'})",
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'btn-settings',
            icon: 'fa-gear',
            label: 'ตั้งค่าระบบ',
            onclick: 'openSettings()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'personnel',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบแฟ้มสะสมผลงาน (portfolio) ----------
    portfolio: {
        // ✅ NEW: ปุ่มกลับหน้าหลัก
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'กลับหน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        dashboard: {
            id: 'nav-dashboard',
            icon: 'fa-chart-pie',
            label: 'แดชบอร์ดภาพรวม',
            onclick: "switchTab('dashboard')",
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        work: {
            id: 'nav-work',
            icon: 'fa-trophy',
            label: 'ผลงาน/รางวัล',
            onclick: "switchTab('work')",
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        training: {
            id: 'nav-training',
            icon: 'fa-chalkboard-user',
            label: 'ประวัติการอบรม',
            onclick: "switchTab('training')",
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },
        export: {
            id: 'nav-export',
            icon: 'fa-file-excel',
            label: 'ส่งออก Excel',
            onclick: 'openExportModal()',
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },
        importExcel: {
            id: 'nav-import',
            icon: 'fa-file-import',
            label: 'นำเข้าจาก Excel',
            onclick: 'triggerImportExcel()',
            roles: ['super_admin'],
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        template: {
            id: 'nav-template',
            icon: 'fa-download',
            label: 'ดาวน์โหลด Template',
            onclick: 'downloadImportTemplate()',
            roles: ['super_admin'],
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        sheets: {
            id: 'nav-sheets',
            icon: 'fa-brands fa-google-drive',
            label: 'นำเข้าจาก Google Sheets',
            onclick: 'importFromGoogleSheets()',
            roles: ['super_admin'],
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'nav-settings',
            icon: 'fa-gear',
            label: 'ตั้งค่าระบบ',
            onclick: 'openSettingsModal()',
            roles: ['super_admin'],
            icon_bg_color: '#64748b',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบงานทะเบียน (regis) ----------
    regis: {
        dashboard: {
            id: 'nav-regis-dashboard',
            icon: 'fa-chart-pie',
            label: 'ภาพรวมงานทะเบียน',
            onclick: "window.scrollTo({top:0,behavior:'smooth'})",
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'nav-regis-settings',
            icon: 'fa-gear',
            label: 'ตั้งค่าระบบ',
            onclick: 'openSettingsModal()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'regis',   // ✅ เพิ่ม
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },
        admins: {
            id: 'nav-regis-admins',
            icon: 'fa-user-shield',
            label: 'ผู้ดูแลระบบโมดูล',
            onclick: 'openAdminModal()',
            roles: ['super_admin'],
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'กลับหน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบประเมินบุคลิกภาพ RIASEC (riasec) ----------
    riasec: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#64748b',
            icon_text_color: '#ffffff'
        },
        riasecDashboard: {
            id: 'nav-riasec-dashboard',
            icon: 'fa-user-tie',
            label: 'แดชบอร์ด RIASEC',
            onclick: "window.scrollTo({top:0,behavior:'smooth'})",
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบทุนการศึกษา (scholarship) ----------
    scholarship: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#64748b',
            icon_text_color: '#ffffff'
        },
        recordScholarship: {
            id: 'nav-record-scholarship',
            icon: 'fa-save',
            label: 'บันทึกทุน',
            onclick: 'openRecordScholarshipModal()',
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'scholarship',   // ✅ NEW
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        applicantList: {
            id: 'nav-applicant-list',
            icon: 'fa-file-signature',
            label: 'รายชื่อผู้ขอทุน',
            onclick: 'openApplicantListModal()',
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'scholarship',   // ✅ NEW
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },
        settings: {
            id: 'admin-settings-btn',
            icon: 'fa-cog',
            label: 'ตั้งค่าระบบ',
            onclick: 'openAdminModal()',
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'scholarship',   // ✅ NEW
            icon_bg_color: '#475569',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบ SDQ (sdq) ----------
    sdq: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#64748b',
            icon_text_color: '#ffffff'
        },
        teacher: {
            id: 'nav-sdq-teacher',
            icon: 'fa-clipboard-question',
            label: 'ข้อมูล SDQ',
            href: 'sdq_teacher.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        admin: {
            id: 'nav-sdq-admin',
            icon: 'fa-chart-line',
            label: 'แดชบอร์ด SDQ (Admin)',
            href: 'sdq_admin.html',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'sdq',   // ✅ เพิ่ม
            icon_bg_color: '#0ea5e9',
            icon_text_color: '#ffffff'
        },
        adminManager: {
            id: 'nav-sdq-admin-manager',
            icon: 'fa-user-shield',
            label: 'จัดการแอดมิน',
            onclick: 'openAdminManager()',
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'sdq',   // ✅ เพิ่ม
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ---------- ระบบขอไปราชการ (government_trip) ----------
    government_trip: {
        home: {
            id: 'nav-home',
            icon: 'fa-house',
            label: 'หน้าหลัก',
            href: 'index.html',
            icon_bg_color: '#6366f1',
            icon_text_color: '#ffffff'
        },
        teacher: {
            id: 'nav-trip-teacher',
            icon: 'fa-plane-departure',
            label: 'ขอไปราชการ',
            href: 'government_trip_teacher.html',
            icon_bg_color: '#0ea5e9',
            icon_text_color: '#ffffff'
        },
        deptHead: {
            id: 'nav-trip-depthead',
            icon: 'fa-users',
            label: 'หัวหน้ากลุ่มฯ',
            href: 'government_trip_dept_head.html',
            icon_bg_color: '#a855f7',
            icon_text_color: '#ffffff'
        },
        admin: {
            id: 'nav-trip-admin',
            icon: 'fa-user-shield',
            label: 'จัดการระบบ (Admin)',
            href: 'government_trip_admin.html',
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'government_trip',
            icon_bg_color: '#ef4444',
            icon_text_color: '#ffffff'
        },

        // ✅ NEW — Teacher mode: ประวัติการขอไปราชการ
        history: {
            id: 'nav-history',
            icon: 'fa-list-ul',
            label: 'ประวัติการขอไปราชการ',
            onclick: "window.scrollTo({top:0,behavior:'smooth'})",
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },

        // ✅ NEW — Teacher mode: เขียนใบขอ
        write: {
            id: 'nav-write',
            icon: 'fa-pen-nib',
            label: 'เขียนใบขอ',
            onclick: "openTripModal()",
            icon_bg_color: '#dc2626',
            icon_text_color: '#ffffff'
        },

        // ✅ NEW — Teacher mode: ส่งออก Excel
        export: {
            id: 'nav-export',
            icon: 'fa-file-excel',
            label: 'ส่งออก Excel',
            onclick: "exportTripExcel()",
            icon_bg_color: '#10b981',
            icon_text_color: '#ffffff'
        },

        // ✅ Admin mode: ภาพรวมสถิติ
        dashboard: {
            id: 'trip-btn-dashboard',
            icon: 'fa-chart-pie',
            label: 'ภาพรวมสถิติ',
            onclick: "switchTripAdminTab('dashboard')",
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'government_trip',
            icon_bg_color: '#3b82f6',
            icon_text_color: '#ffffff'
        },

        // ✅ Admin mode: ตรวจสอบการขอไปราชการ
        manage: {
            id: 'trip-btn-manage',
            icon: 'fa-list-check',
            label: 'ตรวจสอบการขอไปราชการ',
            onclick: "switchTripAdminTab('manage')",
            roles: ['super_admin', 'admin', 'director', 'deputy'],
            moduleAdmin: 'government_trip',
            icon_bg_color: '#8b5cf6',
            icon_text_color: '#ffffff'
        },

        // ✅ Admin mode: ตั้งค่าระบบ
        settings: {
            id: 'trip-btn-settings',
            icon: 'fa-cog',
            label: 'ตั้งค่าระบบ',
            onclick: "switchTripAdminTab('settings')",
            roles: ['super_admin', 'admin'],
            moduleAdmin: 'government_trip',
            icon_bg_color: '#f59e0b',
            icon_text_color: '#ffffff'
        },

        // ✅ Footer: Super Admin
        superAdmin: {
            id: 'btnSuperAdmin',
            icon: 'fa-crown',
            label: 'ผู้ดูแลระบบสูงสุด',
            href: 'super_admin.html',
            roles: ['super_admin'],
            icon_bg_color: '#dc2626',
            icon_text_color: '#ffffff'
        },

        // ✅ Logout
        logout: {
            icon: 'fa-power-off',
            label: 'ออกจากระบบ',
            onclick: 'logout()',
            class: 'logout'
        }
    },

    // ==========================================
    // ➕ เพิ่มโมดูลใหม่ที่นี่ (ที่เดียว ไม่ต้องแก้ HTML)
    // ==========================================
};

// ==========================================
// Helper: ดึง action item
// ==========================================
window.getSidebarAction = function (moduleKey, actionKey, overrides = {}) {
    const commonLib = WRK_SIDEBAR_ACTIONS.common || {};
    const moduleLib = WRK_SIDEBAR_ACTIONS[moduleKey] || {};

    const base = moduleLib[actionKey] || commonLib[actionKey];
    if (!base) {
        console.warn(`⚠️ ไม่พบ sidebar action: ${moduleKey}.${actionKey}`);
        return null;
    }
    return { ...base, ...overrides };
};

// ==========================================
// Helper: สร้าง items array จาก list ของ action keys
// ==========================================
window.buildSidebarItems = function (moduleKey, actionKeys = [], overrides = {}) {
    return actionKeys
        .map(k => getSidebarAction(moduleKey, k, overrides[k] || {}))
        .filter(Boolean);
};

console.log('✅ dashboard_sidebar_actions.js loaded (v2.0 + moduleAdmin support)');