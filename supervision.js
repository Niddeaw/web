// =======================================================
// supervision.js — ระบบนิเทศการสอน (WRK Module)
// ✅ v2.3 — แยกสิทธิ์ settings/manage + hide submit button for supervisors
// =======================================================

// ---------- Constants ----------
const LEARNING_AREAS = [
    'ภาษาไทย', 'คณิตศาสตร์', 'วิทยาศาสตร์และเทคโนโลยี (วิทยาศาสตร์)', 'วิทยาศาสตร์และเทคโนโลยี (เทคโนโลยี)',
    'สังคมศึกษา ศาสนา และวัฒนธรรม', 'สุขศึกษาและพลศึกษา', 'ศิลปะ', 'การงานอาชีพ',
    'ภาษาต่างประเทศ (ภาษาอังกฤษ)', 'ภาษาต่างประเทศ (ภาษาจีน)', 'แนะแนว'
];

const SLOTS = [
    { key: 'director', label: 'ผู้อำนวยการ', field: 'director_name' },
    { key: 'academic', label: 'รอง ผอ. กลุ่มบริหารวิชาการ', field: 'deputy_academic' },
    { key: 'budget', label: 'รอง ผอ. กลุ่มบริหารงบประมาณ', field: 'deputy_budget' },
    { key: 'hr', label: 'รอง ผอ. กลุ่มบริหารงานบุคคล', field: 'deputy_hr' },
    { key: 'general', label: 'รอง ผอ. กลุ่มบริหารทั่วไป', field: 'deputy_general' }
];

const FORM_TYPES = {
    assistant: 'ครูผู้ช่วย',
    teacher: 'ครู (ยังไม่มีวิทยฐานะ)',
    specialist: 'ครู วิทยฐานะชำนาญการ',
    senior: 'ครู วิทยฐานะชำนาญการพิเศษ'
};

const DEFAULT_PERIODS = [['08:30','09:20'],['09:20','10:10'],['10:10','11:00'],['11:00','11:50'],['11:50','12:40'],['12:40','13:30'],['13:30','14:20'],['14:20','15:10'],['15:10','16:00']]
    .map(([start, end], i) => ({ no: i + 1, start, end }));
const getPeriods = () => (Array.isArray(S.settings.periods) && S.settings.periods.length ? S.settings.periods : DEFAULT_PERIODS);
function periodRange(nums) {
    const ps = getPeriods().filter(p => (nums || []).includes(p.no)).sort((a, b) => a.no - b.no);
    return ps.length ? { start: String(ps[0].start).slice(0, 5), end: String(ps[ps.length - 1].end).slice(0, 5) } : null;
}
const periodText = nums => { const r = periodRange(nums); return r ? `คาบ ${[...nums].sort((a, b) => a - b).join(',')} (${r.start}–${r.end})` : 'ยังไม่ระบุคาบ'; };

const ITEMS = [
    { title: 'ผู้เรียนสามารถเข้าถึงสิ่งที่เรียนและเข้าใจบทเรียน', focus: 'เพื่อให้ผู้เรียนรับรู้และเข้าใจบทเรียน',
      basics: ['เนื้อหา (content) หรือมโนทัศน์ที่จัดให้ผู้เรียนเรียนรู้หรือฝึกฝน มีความถูกต้อง และตรงตามหลักสูตร กระบวนการจัดการเรียนรู้แต่ละขั้นตอนระบุเวลาชัดเจน',
               'ออกแบบและจัดโครงสร้างบทเรียนเป็นระบบและใช้เวลาเหมาะสม',
               'ใช้สื่อประกอบบทเรียนได้เหมาะสมและช่วยในการเรียนรู้บรรลุวัตถุประสงค์ของบทเรียน'] },
    { title: 'ผู้เรียนสามารถเชื่อมโยงความรู้หรือประสบการณ์เดิมกับการเรียนรู้ใหม่', focus: 'เพื่อให้ผู้เรียนเชื่อมโยงความรู้หรือประสบการณ์เดิมกับการเรียนรู้ใหม่',
      basics: ['มีการทบทวนความรู้ ทักษะ หรือประสบการณ์เดิม เช่น การใช้คำถาม แบบฝึก หรือกิจกรรม',
               'มีการเข้าถึงผู้เรียนที่ยังไม่พร้อมที่จะเรียนรู้ใหม่',
               'มีการช่วยเหลือผู้เรียนที่ยังมีความรู้ ทักษะ หรือประสบการณ์เดิมไม่เพียงพอที่จะเชื่อมโยงกับการเรียนรู้ใหม่ เช่น การอธิบาย ยกตัวอย่าง การใช้คำถาม เกม หรือกิจกรรม'] },
    { title: 'ผู้เรียนได้สร้างความรู้เอง หรือได้สร้างประสบการณ์ใหม่จากการเรียนรู้', focus: 'เพื่อให้ผู้เรียนสร้างความรู้หรือสร้างประสบการณ์ใหม่',
      basics: ['ออกแบบงานหรือกิจกรรมให้ผู้เรียนสร้างความรู้หรือประสบการณ์ใหม่อย่างเหมาะสมกับวัย สภาพ และบริบทของผู้เรียนและชั้นเรียน',
               'ผู้เรียนได้ลงมือปฏิบัติกิจกรรมที่ต้องใช้ความรู้หรือทักษะหลากหลาย',
               'ใช้เทคนิคให้ผู้เรียนสรุปความรู้หรือประสบการณ์ใหม่ด้วยตนเอง เช่น แผนที่ความคิด ตารางวิเคราะห์ การทดลองปฏิบัติ การนำเสนอ'] },
    { title: 'ผู้เรียนได้รับการกระตุ้นและเกิดแรงจูงใจในการเรียนรู้', focus: 'ในการกระตุ้นหรือสร้างแรงจูงใจในการเรียนรู้ของผู้เรียน',
      basics: ['กิจกรรมการเรียนรู้เชื่อมโยงสอดคล้องกับชีวิตประจำวัน บริบทชุมชน หรือสภาพจริงของผู้เรียน',
               'วิธีการหรือกิจกรรมการเรียนรู้มีความท้าทายและมีระดับความยากง่ายเหมาะสมกับวัย สภาพ และพัฒนาการของผู้เรียน',
               'ผู้เรียนมีโอกาสสะท้อนการเรียนรู้ นำเสนอความสำเร็จ หรืออธิบายข้อผิดพลาดหรือความล้มเหลวที่เกิดขึ้น'] },
    { title: 'ผู้เรียนได้รับการพัฒนาทักษะความเชี่ยวชาญจากการเรียนรู้', focus: 'ในการพัฒนาทักษะความเชี่ยวชาญของผู้เรียน',
      basics: ['ผู้เรียนได้ฝึกทักษะต่าง ๆ ครบถ้วนตามวัตถุประสงค์การเรียนรู้',
               'ผู้เรียนได้บูรณาการทักษะต่าง ๆ ลงสู่การปฏิบัติกิจกรรมการเรียนรู้',
               'ผู้เรียนได้ประยุกต์ใช้ทักษะที่ได้รับการพัฒนาในสถานการณ์หรือการแก้ปัญหาใหม่ ๆ'] },
    { title: 'ผู้เรียนได้รับข้อมูลสะท้อนกลับเพื่อปรับปรุงการเรียนรู้', focus: 'เพื่อให้ผู้เรียนปรับปรุงการเรียนรู้จากข้อมูลสะท้อนกลับของครู',
      basics: ['มีการสังเกตหรือค้นหาข้อผิดพลาดในการปฏิบัติหรือมโนทัศน์ที่คลาดเคลื่อนของผู้เรียนระหว่างการเรียนรู้',
               'มีการประเมินผลระหว่างการเรียนรู้โดยใช้วิธีการที่เหมาะสม เช่น การใช้คำถาม แบบทดสอบ การปฏิบัติ',
               'มีการนำผลการสังเกต ผลการค้นหา หรือผลการประเมินระหว่างเรียนรู้สะท้อนกลับให้ผู้เรียน'] },
    { title: 'ผู้เรียนได้รับการพัฒนาการเรียนรู้ในบรรยากาศชั้นเรียนที่เหมาะสม', focus: 'ในการสร้างบรรยากาศชั้นเรียนที่ช่วยพัฒนาการเรียนรู้ของผู้เรียน',
      basics: ['ผู้เรียนได้รับแบบอย่างที่ดีในการใช้ภาษา พฤติกรรมแสดงออก และเจตคติจากครูผู้สอน',
               'กระตุ้นให้ผู้เรียนมั่นใจ มีอิสระในการคิดหรือทดลอง และรับรู้ความสามารถของตนเอง',
               'ใช้สื่อการเรียนหรือตัวอย่างประกอบที่หลากหลาย และกระตุ้นให้ผู้เรียนคิดวิเคราะห์ เปรียบเทียบจากสื่อหรือตัวอย่างเหล่านั้น'] },
    { title: 'ผู้เรียนสามารถกำกับการเรียนรู้และมีการเรียนรู้แบบนำตนเอง', focus: 'ในการกำกับการเรียนรู้และการเรียนรู้แบบนำตนเองของผู้เรียน',
      basics: ['ผู้เรียนได้รับโอกาสในการกำหนดเป้าหมายการเรียนรู้หรือการลงมือปฏิบัติ',
               'ผู้เรียนได้ประเมินตนเองหรือถูกเพื่อนประเมินระหว่างเรียนหรือเมื่อจบบทเรียน',
               'ผู้เรียนได้รับการกระตุ้นหรือการมอบหมายงานให้ศึกษา ค้นคว้า ฝึกฝน หรือเรียนรู้ต่อเนื่องเพิ่มเติมภายหลังจบบทเรียน'] }
];

function extraCriteria(formType, i) {
    const f = ITEMS[i].focus;
    if (formType === 'specialist') return [`แสดงให้เห็นถึงการแก้ปัญหา${f}`, 'แสดงให้เห็นถึงผลการแก้ปัญหาที่ส่งผลลัพธ์ที่ดีต่อผู้เรียน (มีบันทึกหลังการสอน)'];
    if (formType === 'senior') return [`แสดงให้เห็นถึงการริเริ่มใช้วิธีการใหม่ ๆ ${f}`, 'แสดงให้เห็นถึงการใช้วิธีการใหม่ ๆ ส่งผลลัพธ์ที่ดีต่อผู้เรียน (มีบันทึกหลังการสอน)'];
    return [`แสดงให้เห็นถึงการปรับประยุกต์การจัดการเรียนรู้${f}`, 'แสดงให้เห็นถึงผลการปรับประยุกต์การจัดการเรียนรู้ที่ส่งผลลัพธ์ที่ดีต่อผู้เรียน (มีบันทึกหลังการสอน)'];
}
const criteriaOf = (ft, i) => [...ITEMS[i].basics, ...extraCriteria(ft, i)];

function calcLevel(c) {
    const base = c.slice(0, 3).filter(Boolean).length;
    const extra = c.slice(3).filter(Boolean).length;
    return base === 3 ? 3 + extra : base;
}
function qualityOf(t) {
    if (t >= 36) return { text: 'ปฏิบัติได้ดีมาก', cls: 'bg-emerald-100 text-emerald-700' };
    if (t >= 31) return { text: 'ปฏิบัติได้ดี', cls: 'bg-sky-100 text-sky-700' };
    if (t >= 26) return { text: 'ปฏิบัติได้พอใช้', cls: 'bg-amber-100 text-amber-700' };
    return { text: 'ปรับปรุง', cls: 'bg-rose-100 text-rose-700' };
}
function detectFormType(p) {
    const pos = p?.position || '', ac = p?.academic_standing || '';
    if (/พิเศษ|เชี่ยวชาญ/.test(ac)) return 'senior';
    if (/ชำนาญการ/.test(ac)) return 'specialist';
    if (/ผู้ช่วย/.test(pos)) return 'assistant';
    return 'teacher';
}

// ---------- Utils ----------
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const fullName = p => p ? `${p.prefix || ''}${p.first_name || ''} ${p.last_name || ''}`.trim() : '-';
const THM = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const THM_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const fmtDate = d => { if (!d) return '-'; const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return `${dd} ${THM[m - 1]} ${y + 543}`; };
const hm = t => String(t || '').slice(0, 5);
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const slotLabel = k => (SLOTS.find(s => s.key === k) || {}).label || 'ผู้นิเทศ';
const openModal = id => { $(id).classList.remove('hidden'); $(id).classList.add('flex'); };
const closeModal = id => { $(id).classList.add('hidden'); $(id).classList.remove('flex'); };
const toast = (icon, title) => Swal.fire({ toast: true, position: 'top-end', icon, title, showConfirmButton: false, timer: 1800 });
const fileLink = p => p.file_url ? `<a href="${esc(p.file_url)}" target="_blank" rel="noopener" class="text-sky-600 hover:underline"><i class="fas fa-paperclip mr-1"></i>${esc(p.file_name || 'เปิดไฟล์')}</a>` : '<span class="text-slate-300">-</span>';
const empty = (cols, msg) => `<tr><td colspan="${cols}" class="text-center text-slate-400 py-8">${msg}</td></tr>`;

function tsInit(id, opts) {
    const el = $(id); if (el.tomselect) el.tomselect.destroy();
    return new TomSelect(el, Object.assign({ allowEmptyOption: true, maxOptions: 500 }, opts));
}

// ---------- State ----------
const S = { user: null, me: null, role: '', canManageSchedule: false, canManageSettings: false, isViewer: false, isSupervisor: false,
    school: {}, personnel: [], P: {}, classrooms: [], warnedKey: null, modAdmins: [], settings: { gas_url: '', folders: {} }, slots: [],
    year: '', term: '', plans: [], schedules: [], sups: [], evals: [], tab: 'plans', cal: new Date() };
S.cal.setDate(1);
let E = null;

// =======================================================
// Init
// =======================================================
window.addEventListener('load', async () => {
    try {
        const r = await checkSessionAndRole(MODULE_NAME, WRK_ROLES.ALLOWED);
        if (!r) return;
        S.user = r.user; S.me = r.personnel; S.role = r.role;

        // ✅ [v2.3] Defense: re-verify role from DB (fix stale cache)
        try {
            const { data: freshRole } = await db.from('core_personnel').select('role').eq('id', S.user.id).maybeSingle();
            if (freshRole?.role && freshRole.role !== S.role) {
                console.warn(`[Supervision] Role sync: "${S.role}" → "${freshRole.role}"`);
                S.role = freshRole.role;
                S.me.role = freshRole.role;
            }
        } catch (e) { console.warn('[Supervision] role verify error:', e); }

        setUserDisplayName(S.me); updateUserRoleLabel(S.role); renderUserAvatar(S.me);

        // ✅ [v2.3] Split permissions
        //    - canManageSchedule: super_admin + admin + module admin (ดูแลตารางนิเทศ)
        //    - canManageSettings: super_admin เท่านั้น (ตั้งค่าระบบ)
        S.canManageSchedule = ['super_admin', 'admin'].includes(S.role) ||
            (!WRK_ROLES.ADMIN.includes(S.role) && await hasModuleAccess(S.role, MODULE_KEY, S.user.id));
        S.canManageSettings = S.role === 'super_admin';
        S.isViewer = S.canManageSchedule || ['director', 'deputy'].includes(S.role);

        if (window.WRKModuleAdmin) WRKModuleAdmin.sync(MODULE_KEY, S.canManageSchedule && !['super_admin', 'admin'].includes(S.role), false);

        const { data: si } = await db.from('core_school_info').select('*').eq('id', 1).maybeSingle();
        S.school = si || {};
        $('fYear').value = si?.current_academic_year || (new Date().getFullYear() + 543);
        $('fTerm').value = si?.current_semester || '1';

        await Promise.all([loadPersonnel(), loadSettings()]);
        resolveSlots();
        await reloadAll(false);

        window.onSidebarRendered = applyNavVisibility;
        applyNavVisibility();
        switchTab(S.isViewer && !S.isSupervisor ? 'calendar' : (S.isSupervisor ? 'myevals' : 'plans'));
        const hint = S.canManageSchedule ? 'ผู้ดูแลระบบ' : ['director', 'deputy'].includes(S.role) ? 'ผู้นิเทศ/ผู้บริหาร' : 'ครู';
        $('roleHint').textContent = `สิทธิ์ในโมดูลนี้: ${hint}`;

        // ✅ [v2.3] Hide "ส่งแผนการสอน" button for supervisors (Deputy/Director)
        if (['deputy', 'director'].includes(S.role)) {
            const btnSubmit = document.getElementById('btnSubmitPlan');
            if (btnSubmit) btnSubmit.style.display = 'none';
        }

        if (typeof logUserAction === 'function') logUserAction(`เข้าสู่ระบบ ${MODULE_NAME}`, MODULE_KEY);
    } catch (err) {
        console.error('❌ Init error:', err);
        Swal.fire('เกิดข้อผิดพลาด', err.message, 'error');
    } finally {
        if (typeof restoreSidebarCollapse === 'function') restoreSidebarCollapse();
        $('mainBody')?.classList.replace('opacity-0', 'opacity-100');
    }
});

function tabAllowed(t) {
    if (t === 'myevals') return S.isSupervisor || S.isViewer;
    // ✅ [v2.3] แยก manage (schedule) vs settings
    if (t === 'manage') return S.canManageSchedule;
    if (t === 'settings') return S.canManageSettings;
    if (t === 'report' || t === 'plansview') return S.isViewer;
    return true;
}
function applyNavVisibility() {
    ['plans', 'calendar', 'myevals', 'plansview', 'report', 'manage', 'settings'].forEach(t => {
        const el = $('nav-' + t); if (el) el.classList.toggle('hidden', !tabAllowed(t));
    });
}

function switchTab(tab) {
    if (!tabAllowed(tab)) return;
    S.tab = tab;
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    $('tab-' + tab)?.classList.remove('hidden');
    if (typeof setActiveNavItem === 'function') setActiveNavItem('nav-' + tab);
    const titles = { plans: 'แผนการสอนของฉัน', calendar: 'ปฏิทินนิเทศ', myevals: 'งานนิเทศของฉัน', plansview: 'ตรวจสอบแผนการสอน', manage: 'จัดการตารางนิเทศ', report: 'สรุปผลการนิเทศ', settings: 'ตั้งค่าระบบ' };
    const t = $('pageTitle'); if (t) t.textContent = `${MODULE_NAME} — ${titles[tab]}`;
    renderTab();
    if (window.innerWidth < 761 && typeof toggleSidebar === 'function') toggleSidebar(false);
}

function renderTab() {
    ({ plans: renderPlans, calendar: renderCalendar, myevals: renderMyEvals, plansview: renderPlansView, manage: renderManage, report: renderReport, settings: renderSettings })[S.tab]?.();
}

// =======================================================
// Data
// =======================================================
async function loadPersonnel() {
    const { data, error } = await db.from('core_personnel')
        .select('id,prefix,first_name,last_name,position,academic_standing,department,role,personnel_status').order('first_name');
    if (error) throw error;
    S.P = {}; (data || []).forEach(p => S.P[p.id] = p);
    S.personnel = (data || []).filter(p => !['เกษียณอายุ', 'ย้าย', 'ลาออก'].includes(p.personnel_status));
}
async function loadSettings() {
    const { data } = await db.from('supervision_settings').select('*').eq('id', 1).maybeSingle();
    S.settings = data || { gas_url: '', folders: {} };
    S.settings.folders = S.settings.folders || {};
}
function resolveSlots() {
    const norm = s => String(s || '').replace(/\s+/g, '');
    S.slots = SLOTS.map(sl => {
        const text = norm(S.school[sl.field]);
        const person = text ? S.personnel.find(p => p.first_name && p.last_name && text.includes(norm(p.first_name) + norm(p.last_name))) : null;
        return { ...sl, person, text: S.school[sl.field] || '' };
    });
}
async function reloadAll(notify) {
    S.year = $('fYear').value.trim(); S.term = $('fTerm').value;
    const q = t => db.from(t).select('*').eq('academic_year', S.year).eq('semester', S.term);
    const [pl, sc, ev] = await Promise.all([q('supervision_plans').order('created_at'),
        q('supervision_schedules').order('supervision_date').order('start_time'), q('supervision_evaluations')]);
    const err = pl.error || sc.error || ev.error;
    if (err) { Swal.fire('โหลดข้อมูลไม่สำเร็จ', err.message + ' (ตรวจสอบว่ารัน supervision_schema.sql แล้ว)', 'error'); return; }
    S.plans = pl.data || []; S.schedules = sc.data || []; S.evals = ev.data || [];
    const { data: cr } = await db.from('core_classrooms').select('grade_level,room_number').eq('academic_year', S.year).eq('semester', S.term).order('grade_level').order('room_number');
    S.classrooms = (cr || []).map(c => `ม.${c.grade_level}/${c.room_number}`);
    const ids = S.schedules.map(s => s.id);
    S.sups = [];
    if (ids.length) {
        const { data } = await db.from('supervision_supervisors').select('*').in('schedule_id', ids);
        S.sups = data || [];
    }
    S.isSupervisor = S.sups.some(x => x.supervisor_id === S.user.id);
    applyNavVisibility();
    renderTab();
    if (notify) toast('success', `โหลดข้อมูลปี ${S.year} เทอม ${S.term} แล้ว`);
}

// =======================================================
// แผนการสอน (ครู)
// =======================================================
const planOf = id => S.plans.find(p => p.id === id) || {};
function planMissing(p) {
    const m = [];
    if (!p.file_url) m.push('ไฟล์แผนการสอน');
    if (!p.classroom) m.push('ชั้น/ห้องที่รับการนิเทศ');
    if (!(p.periods || []).length) m.push('คาบที่สอน');
    if (!p.buddy_teacher_id) m.push('ครูคู่บัดดี้');
    if (!p.plan_name || !p.subject_name || !p.subject_code || !p.unit_name) m.push('ชื่อแผน/วิชา/รหัสวิชา/หน่วย');
    return m;
}
const completeBadge = p => { const m = planMissing(p); return m.length
    ? `<span class="lv-badge bg-rose-100 text-rose-700" title="ขาด: ${esc(m.join(', '))}">ไม่ครบ ${m.length} รายการ</span>`
    : '<span class="lv-badge bg-emerald-100 text-emerald-700">ครบถ้วน</span>'; };
function warnIncompletePlans() {
    const key = `${S.year}-${S.term}`;
    if (S.warnedKey === key) return false;
    const bad = S.plans.filter(p => p.teacher_id === S.user.id && S.schedules.some(s => s.plan_id === p.id && s.status !== 'cancelled') && planMissing(p).length);
    if (!bad.length) return false;
    S.warnedKey = key;
    Swal.fire({ icon: 'warning', title: 'แผนการสอนยังไม่ครบถ้วน', confirmButtonText: 'ไปแก้ไข',
        html: `<div class="text-left text-sm">คุณมีกำหนดรับการนิเทศแล้ว แต่ข้อมูลแผนยังไม่ครบ ผู้อำนวยการและรองผู้อำนวยการจะตรวจสอบแผนก่อนวันนิเทศ กรุณาแก้ไขให้ครบ:
        <ul class="list-disc ml-5 mt-2">${bad.map(p => `<li><b>${esc(p.plan_name)}</b> — ขาด: ${planMissing(p).map(esc).join(', ')}</li>`).join('')}</ul></div>` });
    return true;
}
const supsOf = sid => S.sups.filter(x => x.schedule_id === sid);
const evalsOf = sid => S.evals.filter(e => e.schedule_id === sid);
const evBadge = ev => !ev ? '<span class="text-slate-400 text-xs">ยังไม่บันทึก</span>' :
    ev.status === 'draft' ? '<span class="lv-badge bg-amber-100 text-amber-700">ฉบับร่าง</span>' :
    `<span class="lv-badge ${qualityOf(ev.total_score).cls}">${ev.total_score}/40 · ${esc(ev.quality_level)}</span>`;

function renderPlans() {
    // ✅ [v2.3] Defense: hide button again in case it got re-rendered
    if (['deputy', 'director'].includes(S.role)) {
        const btnSubmit = document.getElementById('btnSubmitPlan');
        if (btnSubmit) btnSubmit.style.display = 'none';
    }

    const mine = S.plans.filter(p => p.teacher_id === S.user.id);
    $('myPlansBody').innerHTML = mine.length ? mine.map(p => `<tr>
        <td class="font-bold">${esc(p.plan_name)}</td><td>${esc(p.subject_name)}<div class="text-[11px] text-slate-400">${esc(p.subject_code)}</div></td>
        <td>${esc(p.unit_name)}</td><td>${esc(p.classroom || '-')}<div class="text-[11px] text-slate-400">${esc(periodText(p.periods))}</div></td><td>${p.buddy_teacher_id ? esc(fullName(S.P[p.buddy_teacher_id])) : '-'}</td><td>${fileLink(p)}</td><td>${completeBadge(p)}</td>
        <td class="text-center whitespace-nowrap">
            <button onclick="openPlanModal('${p.id}')" class="btn-sm text-amber-600 hover:bg-amber-50"><i class="fas fa-pen-to-square"></i> แก้ไข</button>
            <button onclick="deletePlan('${p.id}')" class="btn-sm text-rose-600 hover:bg-rose-50"><i class="fas fa-trash-can"></i></button></td></tr>`).join('')
        : empty(8, 'ยังไม่มีแผนการสอนในภาคเรียนนี้' + (['deputy','director'].includes(S.role) ? '' : ' — กด "ส่งแผนการสอน"'));

    const mySch = S.schedules.filter(s => s.teacher_id === S.user.id);
    $('mySchedList').innerHTML = mySch.length ? mySch.map(s => {
        const sups = supsOf(s.id);
        const done = evalsOf(s.id).filter(e => e.status === 'submitted');
        return `<div class="border border-slate-200 rounded-xl p-3 bg-white flex flex-wrap items-center gap-3 ${s.status === 'cancelled' ? 'opacity-50' : ''}">
            <div class="w-14 text-center bg-indigo-50 rounded-lg py-1"><div class="text-lg font-black text-indigo-700">${Number(s.supervision_date.slice(8, 10))}</div><div class="text-[10px] text-indigo-500">${THM[Number(s.supervision_date.slice(5, 7)) - 1]}</div></div>
            <div class="flex-1 min-w-[200px]"><div class="font-bold text-sm">${esc(planOf(s.plan_id).subject_name)} · ${esc(s.classroom || '')}</div>
                <div class="text-xs text-slate-500">${hm(s.start_time)}–${hm(s.end_time)} น. ${s.status === 'cancelled' ? '(ยกเลิก)' : ''} · ผู้นิเทศ: ${sups.map(x => esc(fullName(S.P[x.supervisor_id]))).join(', ') || '-'}</div></div>
            <div class="text-xs">${done.length}/${sups.length} ผลนิเทศ</div>
            ${done.length ? `<button onclick="showTeacherResult('${s.id}')" class="btn-sm bg-emerald-600 text-white hover:bg-emerald-700"><i class="fas fa-eye mr-1"></i>ดูผล</button>` : ''}</div>`;
    }).join('') : '<div class="text-sm text-slate-400 text-center py-4">ยังไม่มีกำหนดการนิเทศ</div>';

    const buddies = S.plans.filter(p => p.buddy_teacher_id === S.user.id);
    $('buddyBox').classList.toggle('hidden', buddies.length === 0);
    $('buddyList').innerHTML = buddies.map(p => `<div class="flex flex-wrap gap-2 items-center border rounded-lg p-2 bg-white">
        <b>${esc(fullName(S.P[p.teacher_id]))}</b><span class="text-slate-500">${esc(p.subject_name)} · ${esc(p.plan_name)} · ${esc(p.classroom || '')} ${esc(periodText(p.periods))}</span><span class="ml-auto">${fileLink(p)}</span></div>`).join('');
    warnIncompletePlans();
}

function openPlanModal(id, asAdmin) {
    // ✅ [v2.3] Block deputy/director from creating new plan
    if (!id && !asAdmin && ['deputy', 'director'].includes(S.role)) {
        return Swal.fire('ไม่มีสิทธิ์', 'ผู้นิเทศการสอนไม่ต้องส่งแผนการสอน', 'info');
    }

    const p = id ? planOf(id) : {};
    $('planModalTitle').textContent = id ? 'แก้ไขแผนการสอน' : 'ส่งแผนการสอน';
    $('pl_id').value = id || '';
    const showT = S.canManageSchedule && (asAdmin || (id && p.teacher_id !== S.user.id));
    $('pl_teacher_wrap').classList.toggle('hidden', !showT);
    const opts = S.personnel.map(x => ({ value: x.id, text: `${fullName(x)} (${x.department || '-'})` }));
    if (showT) {
        const ts = tsInit('pl_teacher', { options: opts, placeholder: 'เลือกครู...', onChange: v => { const d = S.P[v]?.department; if (LEARNING_AREAS.includes(d)) $('pl_area').value = d; } });
        ts.setValue(p.teacher_id || '', true);
    }
    const bs = tsInit('pl_buddy', { options: opts, placeholder: 'เลือกครูคู่บัดดี้...' });
    bs.setValue(p.buddy_teacher_id || '', true);
    $('pl_area').innerHTML = '<option value="">-- เลือก --</option>' + LEARNING_AREAS.map(a => `<option>${esc(a)}</option>`).join('');
    const owner = S.P[p.teacher_id || S.user.id];
    $('pl_area').value = p.learning_area || (LEARNING_AREAS.includes(owner?.department) ? owner.department : '');
    $('pl_name').value = p.plan_name || ''; $('pl_subject').value = p.subject_name || '';
    $('pl_code').value = p.subject_code || ''; $('pl_unit').value = p.unit_name || '';
    $('pl_class_list').innerHTML = [...new Set([...S.classrooms, ...(p.classroom ? [p.classroom] : [])])].map(c => `<option value="${esc(c)}">`).join('');
    $('pl_class').value = p.classroom || '';
    $('pl_periods').innerHTML = getPeriods().map(pr => `<label class="flex items-center gap-1.5 text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white cursor-pointer">
        <input type="checkbox" class="pl-period" value="${pr.no}" ${(p.periods || []).includes(pr.no) ? 'checked' : ''}><span><b>คาบ ${pr.no}</b> ${esc(String(pr.start).slice(0, 5))}–${esc(String(pr.end).slice(0, 5))}</span></label>`).join('');
    $('pl_file').value = ''; $('pl_file_cur').innerHTML = p.file_url ? `ไฟล์เดิม: ${fileLink(p)} (เลือกไฟล์ใหม่เพื่อแทนที่)` : '';
    openModal('planModal');
}

async function uploadToGas(file, area, label) {
    const { gas_url, folders } = S.settings, folderId = (folders || {})[area];
    if (!area) { Swal.fire('เลือกกลุ่มสาระฯ', 'ต้องระบุกลุ่มสาระการเรียนรู้เพื่ออัปโหลดไฟล์', 'warning'); return null; }
    if (!gas_url || !folderId) { Swal.fire('ยังไม่ได้ตั้งค่าอัปโหลด', `ผู้ดูแลระบบต้องกรอก GAS URL และ Folder ID ของกลุ่ม "${area}" ในหน้าตั้งค่า`, 'info'); return null; }
    if (file.size > 10 * 1024 * 1024) { Swal.fire('ไฟล์ใหญ่เกินไป', 'ขนาดไฟล์ต้องไม่เกิน 10 MB', 'warning'); return null; }
    Swal.fire({ title: 'กำลังอัปโหลดไฟล์...', allowOutsideClick: false, showConfirmButton: false, didOpen: () => Swal.showLoading() });
    try {
        const base64 = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(file); });
        const ext = file.name.includes('.') ? file.name.split('.').pop() : 'pdf';
        const fileName = `${S.year}-${S.term}_${label}.${ext}`.replace(/[\\/:*?"<>|]/g, '_');
        const resp = await fetch(gas_url, { method: 'POST', body: JSON.stringify({ action: 'upload', base64, fileName, folderId, mimeType: file.type }) });
        const d = await resp.json();
        if (d.status !== 'success') throw new Error(d.message || 'อัปโหลดไม่สำเร็จ');
        return { url: d.fileId ? `https://drive.google.com/file/d/${d.fileId}/view` : d.url };
    } catch (err) {
        Swal.fire('อัปโหลดไม่สำเร็จ', err.message + ' — ตรวจสอบ GAS URL และสิทธิ์ Folder', 'error');
        return null;
    }
}

async function savePlan() {
    const id = $('pl_id').value;
    const teacher_id = $('pl_teacher_wrap').classList.contains('hidden') ? (id ? planOf(id).teacher_id : S.user.id) : $('pl_teacher').value;
    const v = k => $(k).value.trim();
    if (!teacher_id) return Swal.fire('แจ้งเตือน', 'กรุณาเลือกครูเจ้าของแผน', 'warning');
    if (!v('pl_name') || !v('pl_subject') || !v('pl_code') || !v('pl_unit')) return Swal.fire('แจ้งเตือน', 'กรอกชื่อแผน วิชา รหัสวิชา และชื่อหน่วยให้ครบ', 'warning');
    const buddy = $('pl_buddy').value || null;
    if (buddy && buddy === teacher_id) return Swal.fire('แจ้งเตือน', 'ครูคู่บัดดี้ต้องไม่ใช่ตัวเอง', 'warning');

    const old = id ? planOf(id) : {};
    let file_url = old.file_url || null, file_name = old.file_name || null;
    const f = $('pl_file').files[0];
    if (f) {
        const up = await uploadToGas(f, $('pl_area').value, `${v('pl_code')}_${fullName(S.P[teacher_id])}_${v('pl_name')}`);
        if (!up) return;
        file_url = up.url; file_name = f.name;
    }
    const payload = { teacher_id, buddy_teacher_id: buddy, academic_year: S.year, semester: S.term, learning_area: $('pl_area').value || null,
        plan_name: v('pl_name'), subject_name: v('pl_subject'), subject_code: v('pl_code'), unit_name: v('pl_unit'),
        classroom: v('pl_class') || null, periods: [...document.querySelectorAll('.pl-period:checked')].map(c => +c.value),
        file_url, file_name, updated_at: new Date().toISOString() };
    const { error } = id ? await db.from('supervision_plans').update(payload).eq('id', id)
        : await db.from('supervision_plans').insert({ ...payload, created_by: S.user.id });
    if (error) return Swal.fire('บันทึกไม่สำเร็จ', error.message, 'error');
    closeModal('planModal'); S.warnedKey = null; await reloadAll(false);
    if (S.warnedKey !== `${S.year}-${S.term}`) Swal.fire({ icon: 'success', title: 'บันทึกแผนการสอนแล้ว', timer: 1400, showConfirmButton: false });
}

async function deletePlan(id) {
    const n = S.schedules.filter(s => s.plan_id === id).length;
    const r = await Swal.fire({ icon: 'warning', title: 'ลบแผนการสอน?', html: n ? `แผนนี้มีนัดนิเทศ <b>${n}</b> นัด ซึ่งจะถูกลบพร้อมผลการนิเทศทั้งหมด` : 'ต้องการลบแผนนี้ใช่หรือไม่',
        showCancelButton: true, confirmButtonColor: '#dc2626', confirmButtonText: 'ลบ', cancelButtonText: 'ยกเลิก' });
    if (!r.isConfirmed) return;
    const { error } = await db.from('supervision_plans').delete().eq('id', id);
    if (error) return Swal.fire('ลบไม่สำเร็จ', error.message, 'error');
    await reloadAll(false); toast('success', 'ลบแล้ว');
}

// =======================================================
// ปฏิทิน
// =======================================================
function calMove(d) {
    if (d === 0) { S.cal = new Date(); S.cal.setDate(1); } else S.cal.setMonth(S.cal.getMonth() + d);
    renderCalendar();
}
function renderCalendar() {
    const y = S.cal.getFullYear(), m = S.cal.getMonth(), today = ymd(new Date());
    $('calLabel').textContent = `${THM_FULL[m]} ${y + 543}`;
    $('calHead').innerHTML = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map(d => `<div class="cal-head">${d}</div>`).join('');
    $('calAddHint').classList.toggle('hidden', !S.canManageSchedule);
    const mineOnly = $('calMine').checked;
    const start = new Date(y, m, 1 - new Date(y, m, 1).getDay());
    const byDate = {};
    S.schedules.forEach(s => {
        const isSup = supsOf(s.id).some(x => x.supervisor_id === S.user.id), isT = s.teacher_id === S.user.id;
        if (mineOnly && !isSup && !isT) return;
        (byDate[s.supervision_date] = byDate[s.supervision_date] || []).push({ s, isSup, isT });
    });
    let html = '';
    for (let i = 0; i < 42; i++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), key = ymd(d), inMonth = d.getMonth() === m;
        const chips = (byDate[key] || []).map(({ s, isSup, isT }) =>
            `<div class="cal-chip ${isSup ? 'mine' : isT ? 'me-teacher' : ''} ${s.status === 'cancelled' ? 'cancelled' : ''}"
                onclick="event.stopPropagation();showSchedule('${s.id}')" title="${esc(fullName(S.P[s.teacher_id]))}">${hm(s.start_time)} ${esc(S.P[s.teacher_id]?.first_name || '')}</div>`).join('');
        html += `<div class="cal-cell ${inMonth ? '' : 'out'} ${key === today ? 'today' : ''} ${S.canManageSchedule && inMonth ? 'can-add' : ''}"
            ${S.canManageSchedule && inMonth ? `onclick="openSchedModal(null,'${key}')"` : ''}><div class="cal-day">${d.getDate()}</div>${chips}</div>`;
    }
    $('calGrid').innerHTML = html;
}

function showSchedule(id) {
    const s = S.schedules.find(x => x.id === id); if (!s) return;
    const plan = planOf(s.plan_id), t = S.P[s.teacher_id];
    const rows = supsOf(id).map(x => {
        const ev = S.evals.find(e => e.schedule_id === id && e.supervisor_id === x.supervisor_id);
        const can = x.supervisor_id === S.user.id || S.canManageSchedule;
        return `<div class="flex flex-wrap items-center gap-2 py-1.5 border-b border-slate-100 text-sm">
            <div class="flex-1 min-w-[150px]"><b>${esc(fullName(S.P[x.supervisor_id]))}</b><div class="text-[11px] text-slate-400">${esc(slotLabel(x.supervisor_slot))}</div></div>
            ${can ? evBadge(ev) : ''}
            ${can ? `<button onclick="Swal.close();openEval('${id}','${x.supervisor_id}')" class="btn-sm bg-indigo-600 text-white hover:bg-indigo-700">${ev ? 'เปิดแบบ' : 'บันทึกแบบนิเทศ'}</button>` : ''}</div>`;
    }).join('');
    const admin = S.canManageSchedule ? `<div class="flex gap-2 justify-end mt-3">
        <button onclick="Swal.close();openSchedModal('${id}')" class="btn-sm bg-amber-100 text-amber-700 hover:bg-amber-200"><i class="fas fa-pen mr-1"></i>แก้ไขนัด</button>
        <button onclick="Swal.close();deleteSched('${id}')" class="btn-sm bg-rose-100 text-rose-700 hover:bg-rose-200"><i class="fas fa-trash mr-1"></i>ลบ</button></div>` : '';
    Swal.fire({ title: fmtDate(s.supervision_date) + ` · ${hm(s.start_time)}–${hm(s.end_time)} น.`, width: 560, showConfirmButton: false, showCloseButton: true,
        html: `<div class="text-left text-sm space-y-1">
            <div><b>ครู:</b> ${esc(fullName(t))} <span class="text-slate-400">${esc(t?.position || '')} ${esc(t?.academic_standing || '')}</span></div>
            <div><b>กลุ่มสาระฯ:</b> ${esc(plan.learning_area || t?.department || '-')}</div>
            <div><b>วิชา:</b> ${esc(plan.subject_name)} (${esc(plan.subject_code)}) · <b>หน่วย:</b> ${esc(plan.unit_name)}</div>
            <div><b>เรื่อง:</b> ${esc(s.topic || '-')} · <b>ชั้น:</b> ${esc(s.classroom || '-')} · ${esc(periodText(s.periods))}</div>
            <div><b>แผน:</b> ${plan.id ? esc(plan.plan_name) + ' ' + fileLink(plan) : '<span class="text-slate-400">ไม่มีสิทธิ์ดูแผนนี้</span>'}</div>
            <div><b>ครูคู่บัดดี้:</b> ${plan.buddy_teacher_id ? esc(fullName(S.P[plan.buddy_teacher_id])) : '-'}</div>
            ${s.note ? `<div><b>หมายเหตุ:</b> ${esc(s.note)}</div>` : ''}${s.status === 'cancelled' ? '<div class="text-rose-600 font-bold">นัดนี้ถูกยกเลิก</div>' : ''}
            <div class="mt-2 font-bold">ผู้นิเทศ</div>${rows || '<div class="text-slate-400">ยังไม่ได้กำหนด</div>'}${admin}</div>` });
}

// =======================================================
// นัดนิเทศ (admin)
// =======================================================
function fillFromPlan(v) {
    const p = planOf(v); if (!p.id) return;
    $('sc_topic').value = $('sc_topic').value || p.unit_name || '';
    if (p.classroom) $('sc_class').value = p.classroom;
    const r = periodRange(p.periods); if (r) { $('sc_start').value = r.start; $('sc_end').value = r.end; }
    showPlanHint(v);
}
function showPlanHint(v) {
    const p = planOf(v), el = $('sc_plan_hint'); if (!el) return;
    if (!p.id) { el.innerHTML = ''; return; }
    const miss = planMissing(p);
    el.innerHTML = `<span class="text-slate-500">ชั้น ${esc(p.classroom || '-')} · ${esc(periodText(p.periods))}</span>` +
        (miss.length ? ` <span class="text-rose-600 font-bold"><i class="fas fa-triangle-exclamation"></i> แผนยังไม่ครบ: ${miss.map(esc).join(', ')}</span>` : '');
}

function openSchedModal(id, date) {
    if (!S.canManageSchedule) return;
    if (!S.plans.length) return Swal.fire('ยังไม่มีแผนการสอน', 'ต้องมีครูส่งแผนการสอน (หรือเพิ่มแผนแทนครู) ก่อนจึงจะกำหนดวันนิเทศได้', 'info');
    const s = id ? S.schedules.find(x => x.id === id) : {};
    $('schedModalTitle').textContent = id ? 'แก้ไขนัดนิเทศ' : 'เพิ่มนัดนิเทศ';
    $('sc_id').value = id || '';
    const ts = tsInit('sc_plan', { placeholder: 'ค้นหาครู/วิชา...',
        options: S.plans.map(p => ({ value: p.id, text: `${fullName(S.P[p.teacher_id])} — ${p.subject_name} (${p.subject_code}) — ${p.plan_name}` })),
        onChange: v => { if (!$('sc_id').value && v) fillFromPlan(v); else showPlanHint(v); } });
    ts.setValue(s.plan_id || '', true); showPlanHint(s.plan_id);
    $('sc_date').value = s.supervision_date || date || ymd(new Date());
    $('sc_start').value = hm(s.start_time) || '08:30'; $('sc_end').value = hm(s.end_time) || '09:20';
    $('sc_class').value = s.classroom || ''; $('sc_topic').value = s.topic || ''; $('sc_note').value = s.note || '';
    const chosen = id ? supsOf(id).map(x => x.supervisor_id) : [];
    $('sc_sups').innerHTML = S.slots.map(sl => sl.person
        ? `<label class="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" class="sc-sup" value="${sl.person.id}" data-slot="${sl.key}" ${chosen.includes(sl.person.id) ? 'checked' : ''}>
            <span><b>${esc(fullName(sl.person))}</b> <span class="text-[11px] text-slate-400">${esc(sl.label)}</span></span></label>`
        : `<div class="text-xs text-slate-400"><i class="fas fa-triangle-exclamation text-amber-500"></i> ${esc(sl.label)}: ${sl.text ? `ไม่พบ "${esc(sl.text)}" ในข้อมูลบุคลากร` : 'ยังไม่ได้ตั้งค่าในข้อมูลโรงเรียน'}</div>`).join('');
    openModal('schedModal');
}

async function saveSched() {
    const id = $('sc_id').value, plan_id = $('sc_plan').value;
    const date = $('sc_date').value, st = $('sc_start').value, en = $('sc_end').value;
    const picked = [...document.querySelectorAll('.sc-sup:checked')].map(c => ({ id: c.value, slot: c.dataset.slot }));
    if (!plan_id || !date || !st || !en) return Swal.fire('แจ้งเตือน', 'เลือกแผน วันที่ และเวลาให้ครบ', 'warning');
    if (st >= en) return Swal.fire('แจ้งเตือน', 'เวลาเริ่มต้องน้อยกว่าเวลาสิ้นสุด', 'warning');
    if (!picked.length) return Swal.fire('แจ้งเตือน', 'เลือกผู้นิเทศอย่างน้อย 1 ท่าน', 'warning');
    const teacher_id = planOf(plan_id).teacher_id;

    const miss = planMissing(planOf(plan_id));
    if (miss.length) {
        const r = await Swal.fire({ icon: 'warning', title: 'แผนการสอนของครูยังไม่ครบ', html: `ขาด: <b>${miss.map(esc).join(', ')}</b><br><span class="text-sm text-slate-500">ครูจะได้รับการแจ้งเตือนให้แก้ไขเมื่อเข้าระบบ</span>`,
            showCancelButton: true, confirmButtonText: 'จัดนัดต่อ', cancelButtonText: 'ยกเลิก' });
        if (!r.isConfirmed) return;
    }
    const clash = S.schedules.filter(o => o.id !== id && o.status !== 'cancelled' && o.supervision_date === date && hm(o.start_time) < en && hm(o.end_time) > st)
        .map(o => {
            const who = [];
            if (o.teacher_id === teacher_id) who.push(`ครู ${fullName(S.P[teacher_id])}`);
            supsOf(o.id).filter(x => picked.some(p => p.id === x.supervisor_id)).forEach(x => who.push(fullName(S.P[x.supervisor_id])));
            return who.length ? `${hm(o.start_time)}–${hm(o.end_time)}: ${who.join(', ')}` : null;
        }).filter(Boolean);
    if (clash.length) {
        const r = await Swal.fire({ icon: 'warning', title: 'พบเวลาซ้อนทับ', html: `<div class="text-left text-sm">${clash.map(esc).join('<br>')}</div>`,
            showCancelButton: true, confirmButtonText: 'บันทึกต่อ', cancelButtonText: 'กลับไปแก้ไข' });
        if (!r.isConfirmed) return;
    }
    const payload = { plan_id, teacher_id, academic_year: S.year, semester: S.term, supervision_date: date, start_time: st, end_time: en,
        periods: planOf(plan_id).periods || [], classroom: $('sc_class').value.trim() || planOf(plan_id).classroom || null, topic: $('sc_topic').value.trim() || null, note: $('sc_note').value.trim() || null, updated_at: new Date().toISOString() };
    let sid = id, error;
    if (id) ({ error } = await db.from('supervision_schedules').update(payload).eq('id', id));
    else { const r = await db.from('supervision_schedules').insert({ ...payload, created_by: S.user.id }).select('id').single(); error = r.error; sid = r.data?.id; }
    if (error) return Swal.fire('บันทึกไม่สำเร็จ', error.message, 'error');
    await db.from('supervision_supervisors').delete().eq('schedule_id', sid);
    const { error: e2 } = await db.from('supervision_supervisors').insert(picked.map(p => ({ schedule_id: sid, supervisor_id: p.id, supervisor_slot: p.slot })));
    if (e2) return Swal.fire('บันทึกผู้นิเทศไม่สำเร็จ', e2.message, 'error');
    closeModal('schedModal'); await reloadAll(false);
    Swal.fire({ icon: 'success', title: 'บันทึกนัดนิเทศแล้ว', timer: 1400, showConfirmButton: false });
}

async function deleteSched(id) {
    const n = evalsOf(id).length;
    const r = await Swal.fire({ icon: 'warning', title: 'ลบนัดนิเทศ?', html: n ? `มีแบบนิเทศ <b>${n}</b> ฉบับที่จะถูกลบด้วย` : '', showCancelButton: true, confirmButtonColor: '#dc2626', confirmButtonText: 'ลบ', cancelButtonText: 'ยกเลิก' });
    if (!r.isConfirmed) return;
    const { error } = await db.from('supervision_schedules').delete().eq('id', id);
    if (error) return Swal.fire('ลบไม่สำเร็จ', error.message, 'error');
    await reloadAll(false); toast('success', 'ลบนัดแล้ว');
}
async function toggleCancelSched(id) {
    const s = S.schedules.find(x => x.id === id);
    const { error } = await db.from('supervision_schedules').update({ status: s.status === 'cancelled' ? 'scheduled' : 'cancelled' }).eq('id', id);
    if (error) return Swal.fire('ไม่สำเร็จ', error.message, 'error');
    await reloadAll(false);
}

function renderManage() {
    $('manageSchedBody').innerHTML = S.schedules.length ? S.schedules.map(s => {
        const sups = supsOf(s.id), sub = evalsOf(s.id).filter(e => e.status === 'submitted').length;
        return `<tr class="${s.status === 'cancelled' ? 'opacity-50' : ''}">
            <td class="whitespace-nowrap"><b>${fmtDate(s.supervision_date)}</b><div class="text-[11px] text-slate-400">${hm(s.start_time)}–${hm(s.end_time)} น.</div></td>
            <td>${esc(fullName(S.P[s.teacher_id]))}</td><td>${esc(planOf(s.plan_id).subject_name)}<div class="text-[11px] text-slate-400">${esc(s.topic || '')}</div></td><td>${esc(s.classroom || '-')}</td>
            <td class="text-xs">${sups.map(x => esc(fullName(S.P[x.supervisor_id]))).join('<br>') || '-'}</td>
            <td>${s.status === 'cancelled' ? '<span class="lv-badge bg-slate-200 text-slate-500">ยกเลิก</span>' : `<span class="lv-badge ${sub === sups.length && sups.length ? 'bg-emerald-100 text-emerald-700' : 'bg-sky-100 text-sky-700'}">${sub}/${sups.length} ฉบับ</span>`}</td>
            <td class="text-center whitespace-nowrap">
                <button onclick="showSchedule('${s.id}')" class="btn-sm text-indigo-600 hover:bg-indigo-50"><i class="fas fa-eye"></i></button>
                <button onclick="openSchedModal('${s.id}')" class="btn-sm text-amber-600 hover:bg-amber-50"><i class="fas fa-pen-to-square"></i></button>
                <button onclick="toggleCancelSched('${s.id}')" class="btn-sm text-slate-500 hover:bg-slate-100" title="ยกเลิก/คืนนัด"><i class="fas fa-ban"></i></button>
                <button onclick="deleteSched('${s.id}')" class="btn-sm text-rose-600 hover:bg-rose-50"><i class="fas fa-trash-can"></i></button></td></tr>`;
    }).join('') : empty(7, 'ยังไม่มีนัดนิเทศ — คลิกวันที่ในปฏิทิน หรือกด "เพิ่มนัดนิเทศ"');

    const pending = S.plans.filter(p => !S.schedules.some(s => s.plan_id === p.id)).length;
    $('planPendingBadge').textContent = pending ? `รอจัดนัด ${pending}` : '';
    $('manageIPlansBody').innerHTML = S.plans.length ? S.plans.map(p => {
        const n = S.schedules.filter(s => s.plan_id === p.id).length;
        return `<tr><td>${esc(fullName(S.P[p.teacher_id]))}</td><td class="text-xs">${esc(p.learning_area || S.P[p.teacher_id]?.department || '-')}</td>
            <td><b>${esc(p.plan_name)}</b><div class="text-[11px] text-slate-400">${esc(p.subject_name)} (${esc(p.subject_code)})</div></td><td>${esc(p.unit_name)}</td><td>${esc(p.classroom || '-')}<div class="text-[11px] text-slate-400">${esc(periodText(p.periods))}</div>${planMissing(p).length ? `<div class="text-[11px] text-rose-500">ขาด: ${planMissing(p).map(esc).join(', ')}</div>` : ''}</td><td>${fileLink(p)}</td>
            <td>${n ? `<span class="lv-badge bg-emerald-100 text-emerald-700">${n} นัด</span>` : '<span class="lv-badge bg-amber-100 text-amber-700">ยังไม่จัด</span>'}</td>
            <td class="text-center whitespace-nowrap"><button onclick="openPlanModal('${p.id}')" class="btn-sm text-amber-600 hover:bg-amber-50"><i class="fas fa-pen-to-square"></i></button>
                <button onclick="deletePlan('${p.id}')" class="btn-sm text-rose-600 hover:bg-rose-50"><i class="fas fa-trash-can"></i></button></td></tr>`;
    }).join('') : empty(8, 'ยังไม่มีแผนการสอน');
}

// =======================================================
// งานนิเทศของฉัน
// =======================================================
function renderMyEvals() {
    const mine = S.sups.filter(x => x.supervisor_id === S.user.id).map(x => ({ x, s: S.schedules.find(s => s.id === x.schedule_id) }))
        .filter(r => r.s).sort((a, b) => (a.s.supervision_date + a.s.start_time).localeCompare(b.s.supervision_date + b.s.start_time));
    $('myEvalsBody').innerHTML = mine.length ? mine.map(({ s }) => {
        const ev = S.evals.find(e => e.schedule_id === s.id && e.supervisor_id === S.user.id), p = planOf(s.plan_id);
        return `<tr class="${s.status === 'cancelled' ? 'opacity-50' : ''}"><td class="whitespace-nowrap"><b>${fmtDate(s.supervision_date)}</b><div class="text-[11px] text-slate-400">${hm(s.start_time)}–${hm(s.end_time)} น.</div></td>
            <td>${esc(fullName(S.P[s.teacher_id]))}<div class="text-[11px] text-slate-400">${esc(FORM_TYPES[detectFormType(S.P[s.teacher_id])])}</div></td>
            <td>${esc(p.subject_name)}<div class="text-[11px] text-slate-400">${esc(s.topic || p.unit_name || '')}</div></td><td>${esc(s.classroom || '-')}</td><td>${evBadge(ev)}</td>
            <td class="text-center whitespace-nowrap"><button onclick="openEval('${s.id}','${S.user.id}')" class="btn-sm bg-indigo-600 text-white hover:bg-indigo-700">${ev ? 'แก้ไขแบบ' : 'บันทึกแบบ'}</button>
                ${ev ? `<button onclick="exportEvalPdf('${ev.id}')" class="btn-sm text-emerald-600 hover:bg-emerald-50" title="PDF"><i class="fas fa-file-pdf"></i></button>
                <button onclick="deleteEval('${ev.id}')" class="btn-sm text-rose-600 hover:bg-rose-50"><i class="fas fa-trash-can"></i></button>` : ''}</td></tr>`;
    }).join('') : empty(6, 'ยังไม่มีงานนิเทศที่มอบหมายให้คุณในภาคเรียนนี้');
}

// =======================================================
// แบบนิเทศ
// =======================================================
function openEval(schId, supId) {
    const s = S.schedules.find(x => x.id === schId), p = planOf(s.plan_id), t = S.P[s.teacher_id];
    const old = S.evals.find(e => e.schedule_id === schId && e.supervisor_id === supId);
    E = old ? JSON.parse(JSON.stringify(old)) : {
        id: null, schedule_id: schId, supervisor_id: supId, teacher_id: s.teacher_id, form_type: detectFormType(t), suggestions: '', status: 'draft',
        header: { teacher: fullName(t), area: p.learning_area || t?.department || '', subject: `${p.subject_name || ''} (${p.subject_code || ''})`, unit: p.unit_name || '',
            topic: s.topic || '', time: `${hm(s.start_time)}–${hm(s.end_time)} น.`, classroom: s.classroom || '', date: s.supervision_date },
        items: ITEMS.map(() => ({ checks: [false, false, false, false, false], note: '' }))
    };
    $('ev_sup_name').textContent = fullName(S.P[supId]);
    $('ev_form_type').innerHTML = Object.entries(FORM_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    $('ev_form_type').value = E.form_type;
    const fields = [['teacher', 'ผู้รับการนิเทศ'], ['area', 'กลุ่มสาระการเรียนรู้'], ['subject', 'รายวิชา'], ['unit', 'ชื่อหน่วยการเรียนรู้'], ['topic', 'เรื่อง'], ['time', 'เวลา'], ['classroom', 'ชั้น'], ['date', 'วันที่', 'date']];
    $('ev_header').innerHTML = fields.map(([k, l, ty]) => `<div><label class="text-xs font-bold text-slate-500">${l}</label>
        <input type="${ty || 'text'}" value="${esc(E.header[k])}" oninput="E.header['${k}']=this.value" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white"></div>`).join('');
    $('ev_sug').value = E.suggestions || '';
    renderEvalItems(); updateScore(); openModal('evalModal');
}
function evChangeForm(v) { E.form_type = v; renderEvalItems(); updateScore(); }

function renderEvalItems() {
    $('ev_items').innerHTML = ITEMS.map((it, i) => {
        const crit = criteriaOf(E.form_type, i), st = E.items[i];
        return `<div class="bg-white border border-slate-200 rounded-xl p-4">
            <div class="flex items-start justify-between gap-3 mb-2"><div class="font-bold text-sm text-slate-800">${i + 1}. ${esc(it.title)}</div>
                <span id="lv-${i}" class="lv-badge bg-slate-100 text-slate-500 shrink-0">ระดับ 0</span></div>
            ${crit.map((c, k) => `${k === 0 ? '<div class="text-[11px] font-bold text-slate-400 mt-1">เกณฑ์พื้นฐาน (ข้อ 1–3)</div>' : ''}${k === 3 ? '<div class="text-[11px] font-bold text-slate-400 mt-2">เกณฑ์เพิ่มเติม (ข้อ 4–5)</div>' : ''}
                <label class="flex gap-2 py-1 text-[13px] cursor-pointer leading-snug"><input type="checkbox" class="mt-0.5 shrink-0" ${st.checks[k] ? 'checked' : ''} onchange="evCheck(${i},${k},this.checked)"><span>${esc(c)}</span></label>`).join('')}
            <textarea rows="2" placeholder="รายละเอียดของพฤติกรรมที่ปรากฏ / สนับสนุนค่าระดับปฏิบัติ" oninput="E.items[${i}].note=this.value"
                class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm mt-2 bg-white">${esc(st.note)}</textarea></div>`;
    }).join('');
}
function evCheck(i, k, v) { E.items[i].checks[k] = v; updateScore(); }

function updateScore() {
    let total = 0;
    E.items.forEach((it, i) => {
        const lv = calcLevel(it.checks); total += lv;
        const el = $('lv-' + i);
        el.textContent = `ระดับ ${lv}`;
        el.className = 'lv-badge shrink-0 ' + (lv >= 4 ? 'bg-emerald-100 text-emerald-700' : lv === 3 ? 'bg-sky-100 text-sky-700' : lv > 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500');
    });
    const q = qualityOf(total);
    $('ev_total').textContent = total;
    $('ev_quality').textContent = q.text; $('ev_quality').className = 'lv-badge ml-1 ' + q.cls;
    return total;
}

async function saveEval(status) {
    const total = updateScore(), q = qualityOf(total);
    const payload = { schedule_id: E.schedule_id, supervisor_id: E.supervisor_id, teacher_id: E.teacher_id, academic_year: S.year, semester: S.term,
        form_type: E.form_type, header: E.header, items: E.items.map(it => ({ ...it, level: calcLevel(it.checks) })),
        total_score: total, quality_level: q.text, suggestions: E.suggestions || '', status, updated_at: new Date().toISOString() };
    const { data, error } = await db.from('supervision_evaluations').upsert(payload, { onConflict: 'schedule_id,supervisor_id' }).select().single();
    if (error) return Swal.fire('บันทึกไม่สำเร็จ', error.message, 'error');
    const i = S.evals.findIndex(e => e.id === data.id);
    if (i >= 0) S.evals[i] = data; else S.evals.push(data);
    closeModal('evalModal'); renderTab();
    Swal.fire({ icon: 'success', title: status === 'submitted' ? 'บันทึกและส่งผลแล้ว' : 'บันทึกฉบับร่างแล้ว', text: `คะแนนรวม ${total}/40 — ${q.text}`, timer: 1800, showConfirmButton: false });
}

async function deleteEval(id) {
    const r = await Swal.fire({ icon: 'warning', title: 'ลบแบบนิเทศฉบับนี้?', showCancelButton: true, confirmButtonColor: '#dc2626', confirmButtonText: 'ลบ', cancelButtonText: 'ยกเลิก' });
    if (!r.isConfirmed) return;
    const { error } = await db.from('supervision_evaluations').delete().eq('id', id);
    if (error) return Swal.fire('ลบไม่สำเร็จ', error.message, 'error');
    S.evals = S.evals.filter(e => e.id !== id); renderTab(); toast('success', 'ลบแล้ว');
}

function showTeacherResult(schId) {
    const list = evalsOf(schId).filter(e => e.status === 'submitted');
    Swal.fire({ title: 'ผลการนิเทศ', width: 640, showConfirmButton: false, showCloseButton: true,
        html: list.map(e => `<div class="text-left border rounded-xl p-3 mb-2 text-sm">
            <div class="flex flex-wrap items-center gap-2"><b class="mr-auto">${esc(fullName(S.P[e.supervisor_id]))}</b>${evBadge(e)}
                <button onclick="exportEvalPdf('${e.id}')" class="btn-sm bg-emerald-600 text-white"><i class="fas fa-file-pdf"></i> PDF</button></div>
            <div class="text-xs text-slate-500 mt-1">${e.items.map((it, i) => `ข้อ${i + 1}: ${it.level}`).join(' · ')}</div>
            ${e.suggestions ? `<div class="mt-2 bg-slate-50 rounded-lg p-2 whitespace-pre-line">${esc(e.suggestions)}</div>` : ''}</div>`).join('') });
}

function exportEvalPdf(evId) {
    const ev = S.evals.find(e => e.id === evId); if (!ev) return;
    const h = ev.header || {}, sup = S.P[ev.supervisor_id];
    const rows = ev.items.map((it, i) => {
        const crit = criteriaOf(ev.form_type, i);
        return `<tr style="page-break-inside:avoid"><td style="text-align:center;vertical-align:top">${i + 1}</td>
            <td style="vertical-align:top"><b>${esc(ITEMS[i].title)}</b>${crit.map((c, k) => `<div style="margin-top:2px">${it.checks[k] ? '☑' : '☐'} ${esc(c)}</div>`).join('')}</td>
            ${[5, 4, 3, 2, 1].map(l => `<td style="text-align:center;vertical-align:top">${it.level === l ? '✓' : ''}</td>`).join('')}
            <td style="vertical-align:top">${esc(it.note || '')}</td></tr>`;
    }).join('');
    const div = document.createElement('div');
    div.style.cssText = 'font-family:Anuphan,sans-serif;font-size:11px;color:#000;width:720px;padding:6px;background:#fff';
    div.innerHTML = `<div style="text-align:center;font-weight:700;font-size:14px">แบบนิเทศการสังเกตการจัดการเรียนรู้ในชั้นเรียน</div>
        <div style="text-align:center">เพื่อพัฒนาการจัดการเรียนรู้ตามแนวคิดการจัดการเรียนรู้เชิงรุก (Active Learning)</div>
        <div style="text-align:center;margin-bottom:8px">สำหรับข้าราชการครูและบุคลากรทางการศึกษา ตำแหน่ง ${esc(FORM_TYPES[ev.form_type])} · ปีการศึกษา ${esc(ev.academic_year)} ภาคเรียนที่ ${esc(ev.semester)}</div>
        <div>ผู้รับการนิเทศ <b>${esc(h.teacher)}</b> · กลุ่มสาระฯ <b>${esc(h.area)}</b> · รายวิชา <b>${esc(h.subject)}</b></div>
        <div>หน่วยการเรียนรู้ <b>${esc(h.unit)}</b> · เรื่อง <b>${esc(h.topic)}</b> · เวลา <b>${esc(h.time)}</b> · ชั้น <b>${esc(h.classroom)}</b> · วันที่ <b>${fmtDate(h.date)}</b></div>
        <table style="width:100%;border-collapse:collapse;margin-top:8px" border="1" cellpadding="4">
            <thead><tr style="background:#eee"><th>ข้อ</th><th>ประเด็นการนิเทศ / เกณฑ์</th><th>5</th><th>4</th><th>3</th><th>2</th><th>1</th><th>พฤติกรรมที่ปรากฏ</th></tr></thead><tbody>${rows}</tbody></table>
        <div style="margin-top:8px"><b>รวมคะแนนทั้งหมด ${ev.total_score}/40 — ${esc(ev.quality_level)}</b></div>
        <div style="margin-top:4px"><b>ข้อเสนอแนะเพิ่มเติม:</b> <span style="white-space:pre-line">${esc(ev.suggestions || '-')}</span></div>
        <div style="margin-top:18px;text-align:right">ลงชื่อ ................................................ ผู้นิเทศ<br>(${esc(fullName(sup))})<br>ตำแหน่ง ${esc(sup?.position || '')}</div>`;
    html2pdf().set({ margin: 8, filename: `แบบนิเทศ_${h.teacher || ''}_${fmtDate(h.date)}.pdf`, html2canvas: { scale: 2 }, jsPDF: { unit: 'mm', format: 'a4' }, pagebreak: { mode: ['css'] } }).from(div).save();
}

// =======================================================
// สรุปผล
// =======================================================
function reportRows() {
    const area = $('repArea').value, kw = $('repSearch').value.trim().toLowerCase();
    return S.schedules.filter(s => s.status !== 'cancelled').map(s => {
        const t = S.P[s.teacher_id], p = planOf(s.plan_id), sups = supsOf(s.id);
        const subs = evalsOf(s.id).filter(e => e.status === 'submitted');
        const avg = subs.length ? subs.reduce((a, e) => a + e.total_score, 0) / subs.length : null;
        return { s, t, p, sups, subs, avg, area: p.learning_area || t?.department || '' };
    }).filter(r => (!area || r.area === area) && (!kw || `${fullName(r.t)} ${r.p.subject_name} ${r.p.plan_name}`.toLowerCase().includes(kw)));
}
function renderReport() {
    const sel = $('repArea'); if (sel.options.length <= 1) sel.innerHTML += LEARNING_AREAS.map(a => `<option>${esc(a)}</option>`).join('');
    const rows = reportRows(), done = rows.filter(r => r.avg !== null), avgAll = done.length ? done.reduce((a, r) => a + r.avg, 0) / done.length : null;
    const stat = (l, v, c) => `<div class="glass-panel rounded-2xl p-4 shadow-sm"><div class="text-xs text-slate-500">${l}</div><div class="text-2xl font-black ${c}">${v}</div></div>`;
    $('reportStats').innerHTML = stat('แผนการสอนที่ส่ง', S.plans.length, 'text-sky-600') + stat('นัดนิเทศ', rows.length, 'text-indigo-600')
        + stat('นิเทศแล้ว (มีผลส่ง)', done.length, 'text-emerald-600') + stat('คะแนนเฉลี่ยรวม', avgAll === null ? '-' : avgAll.toFixed(1) + '/40', 'text-amber-600');
    $('reportBody').innerHTML = rows.length ? rows.map(r => {
        const q = r.avg === null ? null : qualityOf(r.avg);
        return `<tr><td><b>${esc(fullName(r.t))}</b><div class="text-[11px] text-slate-400">${esc(FORM_TYPES[detectFormType(r.t)])}</div></td><td class="text-xs">${esc(r.area || '-')}</td>
            <td>${fmtDate(r.s.supervision_date)}<div class="text-[11px] text-slate-400">${esc(r.p.subject_name)}</div></td>
            <td class="text-xs">${r.sups.map(x => { const e = r.subs.find(v => v.supervisor_id === x.supervisor_id);
                return `<div>${esc(S.P[x.supervisor_id]?.first_name || '')}: ${e ? `<b>${e.total_score}</b> <button onclick="exportEvalPdf('${e.id}')" class="text-emerald-600"><i class="fas fa-file-pdf"></i></button> <button onclick="openEval('${r.s.id}','${x.supervisor_id}')" class="text-indigo-600"><i class="fas fa-eye"></i></button>` : '<span class="text-slate-300">รอ</span>'}</div>`; }).join('')}</td>
            <td class="font-black">${r.avg === null ? '-' : r.avg.toFixed(1)}</td><td>${q ? `<span class="lv-badge ${q.cls}">${q.text}</span>` : '-'}</td></tr>`;
    }).join('') : empty(6, 'ไม่มีข้อมูล');
}
function exportReportXlsx() {
    const data = [['ครู', 'ตำแหน่ง/วิทยฐานะ', 'กลุ่มสาระฯ', 'วันที่นิเทศ', 'วิชา', 'รหัสวิชา', 'หน่วย', 'ผู้นิเทศ', 'คะแนนแต่ละท่าน', 'คะแนนเฉลี่ย (เต็ม 40)', 'ระดับคุณภาพ']];
    reportRows().forEach(r => data.push([fullName(r.t), `${r.t?.position || ''} ${r.t?.academic_standing || ''}`.trim(), r.area, fmtDate(r.s.supervision_date),
        r.p.subject_name, r.p.subject_code, r.p.unit_name, r.sups.map(x => fullName(S.P[x.supervisor_id])).join(', '),
        r.subs.map(e => `${S.P[e.supervisor_id]?.first_name}: ${e.total_score}`).join(', '), r.avg === null ? '' : +r.avg.toFixed(2), r.avg === null ? '' : qualityOf(r.avg).text]));
    const ws = XLSX.utils.aoa_to_sheet(data), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'สรุปผลนิเทศ'); XLSX.writeFile(wb, `สรุปผลนิเทศ_${S.term}-${S.year}.xlsx`);
}

// =======================================================
// ตรวจสอบแผนการสอน (viewer)
// =======================================================
function renderPlansView() {
    const kw = ($('pvSearch').value || '').trim().toLowerCase();
    $('pvScope').textContent = S.canManageSchedule ? 'ผู้ดูแลระบบดูแผนการสอนได้ทั้งหมด'
        : S.role === 'director' ? 'ผู้อำนวยการดูแผนการสอนได้ทุกคน'
        : 'รองผู้อำนวยการดูได้เฉพาะแผนของผู้รับการนิเทศที่จัดนัดแล้ว และแผนของครูคู่บัดดี้';
    const rows = S.plans.filter(p => !kw || `${fullName(S.P[p.teacher_id])} ${p.subject_name} ${p.plan_name}`.toLowerCase().includes(kw));
    $('pvBody').innerHTML = rows.length ? rows.map(p => {
        const sch = S.schedules.filter(s => s.plan_id === p.id && s.status !== 'cancelled');
        return `<tr><td><b>${esc(fullName(S.P[p.teacher_id]))}</b></td><td class="text-xs">${esc(p.learning_area || S.P[p.teacher_id]?.department || '-')}</td>
            <td><b>${esc(p.plan_name)}</b><div class="text-[11px] text-slate-400">${esc(p.subject_name)} (${esc(p.subject_code)}) · ${esc(p.unit_name)}</div></td>
            <td>${esc(p.classroom || '-')}<div class="text-[11px] text-slate-400">${esc(periodText(p.periods))}</div></td>
            <td>${p.buddy_teacher_id ? esc(fullName(S.P[p.buddy_teacher_id])) : '-'}</td><td>${fileLink(p)}</td>
            <td class="text-xs">${sch.map(s => fmtDate(s.supervision_date)).join('<br>') || '<span class="text-slate-300">ยังไม่จัด</span>'}</td><td>${completeBadge(p)}</td></tr>`;
    }).join('') : empty(8, 'ไม่พบแผนการสอนที่คุณมีสิทธิ์ดู');
}

// =======================================================
// ตั้งค่า (super_admin เท่านั้น)
// =======================================================
function renderSettings() {
    if (!S.canManageSettings) {
        return Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้นที่ตั้งค่าระบบได้', 'warning');
    }
    $('set_gas').value = S.settings.gas_url || '';
    $('set_folders').innerHTML = LEARNING_AREAS.map(a => `<div><label class="text-xs font-bold text-slate-600">${esc(a)}</label>
        <input data-area="${esc(a)}" value="${esc((S.settings.folders || {})[a] || '')}" placeholder="Folder ID"
        class="set-folder w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white font-mono"></div>`).join('');
    // ภายใน settings tab มีแค่ super_admin จึงไม่ต้องซ่อน set_super_box อีก
    $('set_super_box').classList.remove('hidden');
    renderPeriodsEditor();
    loadModAdminsUI();
}
async function saveSettings() {
    if (!S.canManageSettings) return Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้น', 'warning');
    const folders = {};
    document.querySelectorAll('.set-folder').forEach(i => { if (i.value.trim()) folders[i.dataset.area] = i.value.trim(); });
    const payload = { id: 1, gas_url: $('set_gas').value.trim(), folders, updated_at: new Date().toISOString() };
    const { error } = await db.from('supervision_settings').upsert(payload);
    if (error) return Swal.fire('บันทึกไม่สำเร็จ', error.message, 'error');
    S.settings = { ...S.settings, ...payload }; toast('success', 'บันทึกการตั้งค่าแล้ว');
}

// ---- คาบสอน ----
function renderPeriodsEditor() {
    $('set_periods').innerHTML = Array.from({ length: 9 }, (_, i) => {
        const pr = getPeriods().find(p => p.no === i + 1) || DEFAULT_PERIODS[i];
        return `<div class="flex items-center gap-2 text-sm"><b class="w-14">คาบ ${i + 1}</b>
            <input type="time" class="per-start border border-slate-300 rounded-lg px-2 py-1 bg-white" value="${esc(String(pr.start).slice(0, 5))}">
            <span class="text-slate-400">ถึง</span>
            <input type="time" class="per-end border border-slate-300 rounded-lg px-2 py-1 bg-white" value="${esc(String(pr.end).slice(0, 5))}"></div>`;
    }).join('');
}
async function savePeriods() {
    if (!S.canManageSettings) return Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้น', 'warning');
    const st = [...document.querySelectorAll('.per-start')].map(i => i.value), en = [...document.querySelectorAll('.per-end')].map(i => i.value);
    const periods = st.map((s, i) => ({ no: i + 1, start: s, end: en[i] }));
    for (let i = 0; i < periods.length; i++) {
        const p = periods[i];
        if (!p.start || !p.end || p.start >= p.end) return Swal.fire('เวลาไม่ถูกต้อง', `คาบ ${p.no}: เวลาเริ่มต้องน้อยกว่าเวลาสิ้นสุด`, 'warning');
        if (i && p.start < periods[i - 1].end) return Swal.fire('เวลาซ้อนกัน', `คาบ ${p.no} เริ่มก่อนคาบ ${p.no - 1} สิ้นสุด`, 'warning');
    }
    const { error } = await db.from('supervision_settings').upsert({ id: 1, periods, updated_at: new Date().toISOString() });
    if (error) return Swal.fire('บันทึกไม่สำเร็จ', error.message, 'error');
    S.settings.periods = periods; toast('success', 'บันทึกคาบสอนแล้ว');
}

// ---- แอดมินระบบนิเทศ (super_admin only) ----
async function loadModAdminsUI() {
    if (!S.canManageSettings) return;
    const { data } = await db.from('core_module_admins').select('user_id').eq('module_id', MODULE_KEY);
    S.modAdmins = (data || []).map(r => r.user_id);
    $('set_admin_list').innerHTML = S.modAdmins.length ? S.modAdmins.map(id => `<div class="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 bg-white">
        <i class="fas fa-user-shield text-emerald-600"></i><span class="flex-1 text-sm"><b>${esc(fullName(S.P[id]))}</b> <span class="text-[11px] text-slate-400">${esc(S.P[id]?.department || '')}</span></span>
        <button onclick="removeModAdmin('${id}')" class="btn-sm text-rose-600 hover:bg-rose-50"><i class="fas fa-user-minus mr-1"></i>ถอดสิทธิ์</button></div>`).join('')
        : '<div class="text-xs text-slate-400">ยังไม่มีแอดมินที่แต่งตั้งเพิ่ม (ผู้ใช้สิทธิ์ super_admin / admin ใช้งานได้อยู่แล้ว)</div>';
    tsInit('set_admin_pick', { placeholder: 'ค้นหาชื่อครู...',
        options: S.personnel.filter(p => !S.modAdmins.includes(p.id)).map(p => ({ value: p.id, text: `${fullName(p)} (${p.department || '-'})` })) });
}
async function addModAdmin() {
    if (!S.canManageSettings) return Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้น', 'warning');
    const id = $('set_admin_pick').value;
    if (!id) return Swal.fire('แจ้งเตือน', 'กรุณาเลือกครูที่จะแต่งตั้ง', 'warning');
    const { error } = await db.from('core_module_admins').insert({ user_id: id, module_id: MODULE_KEY });
    if (error) return Swal.fire('แต่งตั้งไม่สำเร็จ', error.message, 'error');
    toast('success', `แต่งตั้ง ${fullName(S.P[id])} เป็นแอดมินแล้ว`); loadModAdminsUI();
}
async function removeModAdmin(id) {
    if (!S.canManageSettings) return Swal.fire('ไม่มีสิทธิ์', 'เฉพาะ Super Admin เท่านั้น', 'warning');
    const r = await Swal.fire({ icon: 'question', title: 'ถอดสิทธิ์แอดมิน?', text: fullName(S.P[id]), showCancelButton: true, confirmButtonText: 'ถอดสิทธิ์', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#dc2626' });
    if (!r.isConfirmed) return;
    const { error } = await db.from('core_module_admins').delete().eq('user_id', id).eq('module_id', MODULE_KEY);
    if (error) return Swal.fire('ไม่สำเร็จ', error.message, 'error');
    toast('success', 'ถอดสิทธิ์แล้ว'); loadModAdminsUI();
}

// ---------- Expose ----------
Object.assign(window, { switchTab, reloadAll, calMove, renderCalendar, showSchedule, openPlanModal, savePlan, deletePlan, openSchedModal, saveSched,
    deleteSched, toggleCancelSched, openEval, evChangeForm, evCheck, saveEval, deleteEval, showTeacherResult, exportEvalPdf, renderReport,
    exportReportXlsx, saveSettings, closeModal, renderPlansView, savePeriods, addModAdmin, removeModAdmin });
console.log('✅ supervision.js loaded (v2.3)');