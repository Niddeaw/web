// =======================================================
// ฟังก์ชันแสดงการลาทุกประเภท (วันนี้ / สัปดาห์นี้)
// ต้องมีตัวแปรสากล `db` (Supabase client) ประกาศก่อนเรียกใช้
// =======================================================

const LV_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const LV_WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

// ---------- Helpers ----------

// escape ข้อความก่อนใส่ innerHTML (รวมเครื่องหมายคำพูด)
function lvEscape(str) {
    return String(str ?? '').replace(/[&<>"']/g, ch => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
}

// แปลง 'YYYY-MM-DD' เป็น Date เวลาท้องถิ่น (กันวันเพี้ยนจาก UTC)
function lvParseYMD(ymd) {
    const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
}

// แปลง Date (เวลาท้องถิ่น) เป็น 'YYYY-MM-DD'
function lvToYMD(date) {
    return date.toLocaleDateString('sv-SE');
}

function lvFormatDate(ymd) {
    const d = lvParseYMD(ymd);
    return `${d.getDate()} ${LV_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`;
}

function lvFormatDateShort(ymd) {
    const d = lvParseYMD(ymd);
    return `${d.getDate()} ${LV_MONTHS[d.getMonth()]}`;
}

// ชื่อบุคลากร (รองรับกรณี core_personnel เป็น null)
function lvPersonName(item) {
    const p = item.core_personnel;
    if (!p) return 'ไม่ทราบชื่อ';
    const name = `${p.prefix || ''}${p.first_name || ''} ${p.last_name || ''}`.trim();
    return name || 'ไม่ทราบชื่อ';
}

function lvSortByName(list) {
    return [...list].sort((a, b) => lvPersonName(a).localeCompare(lvPersonName(b), 'th'));
}

function lvTypeBadgeClass(type) {
    const typeMap = {
        'ลาป่วย': 'bg-blue-100 text-blue-700',
        'ลากิจส่วนตัว': 'bg-orange-100 text-orange-700',
        'ลาคลอดบุตร': 'bg-rose-100 text-rose-700',
        'ลาไปช่วยเหลือภริยาที่คลอดบุตร': 'bg-purple-100 text-purple-700',
        'ลาพักผ่อน': 'bg-emerald-100 text-emerald-700',
        'ลาอุปสมบทหรือการไปประกอบพิธีฮัจย์': 'bg-amber-100 text-amber-700',
        'ลาเข้ารับการตรวจเลือกหรือเข้ารับการเตรียมพล': 'bg-indigo-100 text-indigo-700',
        'ลาไปศึกษา ฝึกอบรม ปฏิบัติการวิจัย หรือดูงาน': 'bg-cyan-100 text-cyan-700',
        'ลาไปปฏิบัติงานในองค์การระหว่างประเทศ': 'bg-teal-100 text-teal-700',
        'ลาติดตามคู่สมรส': 'bg-pink-100 text-pink-700',
        'ลาไปฟื้นฟูสมรรถภาพด้านอาชีพ': 'bg-violet-100 text-violet-700'
    };
    return typeMap[type] || 'bg-gray-100 text-gray-700';
}

function lvHalfDayBadge(item, sizeClass) {
    return item.is_half_day
        ? `<span class="px-1.5 py-0.5 ${sizeClass} font-bold rounded-full bg-yellow-100 text-yellow-700">ครึ่งวัน</span>`
        : '';
}

function lvSetBoth(html) {
    const t = document.getElementById('sick-leave-today');
    const w = document.getElementById('sick-leave-week');
    if (t) t.innerHTML = html;
    if (w) w.innerHTML = html;
}

// ---------- โหลดข้อมูล ----------
async function loadSickLeaveWidget() {
    try {
        if (typeof db === 'undefined') throw new Error('ไม่พบตัวแปร db (Supabase client)');

        // วันที่ปัจจุบันตามเวลาประเทศไทย (YYYY-MM-DD)
        const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
        const today = lvParseYMD(todayStr);

        // สัปดาห์ จันทร์ - อาทิตย์
        const diffToMonday = today.getDay() === 0 ? 6 : today.getDay() - 1;
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - diffToMonday);
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        const startWeekStr = lvToYMD(startOfWeek);
        const endWeekStr = lvToYMD(endOfWeek);

        // แสดงช่วงวันที่
        const todayLabel = document.getElementById('sick-today-date');
        const weekLabel = document.getElementById('sick-week-range');
        if (todayLabel) todayLabel.textContent = lvFormatDate(todayStr);
        if (weekLabel) weekLabel.textContent = `${lvFormatDate(startWeekStr)} - ${lvFormatDate(endWeekStr)}`;

        const SELECT = '*, core_personnel!personnel_id(prefix, first_name, last_name, department)';
        const STATUSES = ['อนุมัติ', 'รออนุมัติ'];

        // ดึงพร้อมกัน 2 query
        const [todayRes, weekRes] = await Promise.all([
            db.from('leave_requests').select(SELECT)
                .in('status', STATUSES)
                .lte('start_date', todayStr)
                .gte('end_date', todayStr),
            db.from('leave_requests').select(SELECT)
                .in('status', STATUSES)
                .lte('start_date', endWeekStr)
                .gte('end_date', startWeekStr)
        ]);

        if (todayRes.error) throw todayRes.error;
        if (weekRes.error) throw weekRes.error;

        renderSickLeaveWidget(todayRes.data || [], weekRes.data || [], {
            todayStr, startWeekStr, endWeekStr
        });

    } catch (error) {
        console.error('เกิดข้อผิดพลาดในการโหลดข้อมูลการลา:', error);
        lvSetBoth('<p class="text-red-500 text-sm"><i class="fa-solid fa-triangle-exclamation mr-1"></i> โหลดข้อมูลไม่สำเร็จ</p>');
    }
}

// ---------- แสดงผล ----------
function renderSickLeaveWidget(todayList, weekList, range) {
    const todayContainer = document.getElementById('sick-leave-today');
    const weekContainer = document.getElementById('sick-leave-week');

    // ถ้าไม่ได้ส่ง range มา ให้คำนวณจากวันนี้
    if (!range) {
        const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
        const t = lvParseYMD(todayStr);
        const s = new Date(t);
        s.setDate(t.getDate() - (t.getDay() === 0 ? 6 : t.getDay() - 1));
        const e = new Date(s);
        e.setDate(s.getDate() + 6);
        range = { todayStr, startWeekStr: lvToYMD(s), endWeekStr: lvToYMD(e) };
    }

    // ---- วันนี้ ----
    if (todayContainer) {
        if (todayList.length === 0) {
            todayContainer.innerHTML = `<p class="text-emerald-600 text-sm"><i class="fa-regular fa-circle-check mr-1"></i> ไม่มีการลาในวันนี้</p>`;
        } else {
            let html = '<ul class="space-y-1.5">';
            lvSortByName(todayList).forEach(item => {
                const name = lvEscape(lvPersonName(item));
                const dept = lvEscape(item.core_personnel?.department || '-');
                const typeLabel = lvEscape(item.type || '-');
                const typeClass = lvTypeBadgeClass(item.type);
                const approved = item.status === 'อนุมัติ';
                const statusIcon = approved ? '✅' : '⏳';
                const statusText = approved ? 'อนุมัติ' : 'รออนุมัติ';
                html += `<li class="text-sm flex flex-wrap justify-between items-center hover:bg-gray-50 px-2 py-1 rounded-lg gap-1">
                    <span class="font-medium text-gray-700">${name}</span>
                    <span class="flex items-center gap-1 flex-wrap">
                        <span class="px-2 py-0.5 text-[10px] font-bold rounded-full ${typeClass}">${typeLabel}</span>
                        ${lvHalfDayBadge(item, 'text-[10px]')}
                        <span class="text-xs text-gray-400 flex items-center gap-1">${statusIcon} ${statusText}</span>
                        <span class="text-xs text-gray-300">|</span>
                        <span class="text-xs text-gray-400">${dept}</span>
                    </span>
                </li>`;
            });
            html += '</ul>';
            todayContainer.innerHTML = html;
        }
    }

    // ---- สัปดาห์นี้ ----
    if (weekContainer) {
        if (weekList.length === 0) {
            weekContainer.innerHTML = `<p class="text-emerald-600 text-sm"><i class="fa-regular fa-circle-check mr-1"></i> ไม่มีการลาในสัปดาห์นี้</p>`;
        } else {
            // กระจายแต่ละรายการไปทุกวันที่ลา โดยตัดให้อยู่ในช่วงสัปดาห์นี้
            const grouped = {};
            weekList.forEach(item => {
                if (!item.start_date || !item.end_date) return;
                let from = String(item.start_date).slice(0, 10);
                let to = String(item.end_date).slice(0, 10);
                if (from < range.startWeekStr) from = range.startWeekStr;
                if (to > range.endWeekStr) to = range.endWeekStr;

                const cur = lvParseYMD(from);
                const last = lvParseYMD(to);
                while (cur <= last) {
                    const key = lvToYMD(cur);
                    (grouped[key] = grouped[key] || []).push(item);
                    cur.setDate(cur.getDate() + 1);
                }
            });

            const sortedKeys = Object.keys(grouped).sort();
            if (sortedKeys.length === 0) {
                weekContainer.innerHTML = `<p class="text-emerald-600 text-sm"><i class="fa-regular fa-circle-check mr-1"></i> ไม่มีการลาในสัปดาห์นี้</p>`;
                return;
            }

            let html = '<ul class="space-y-2">';
            sortedKeys.forEach(date => {
                const d = lvParseYMD(date);
                const isToday = date === range.todayStr;
                const dateLabel = `${LV_WEEKDAYS[d.getDay()]} ${lvFormatDateShort(date)}`;
                html += `<li class="text-xs font-bold ${isToday ? 'text-rose-500' : 'text-gray-400'} border-b border-gray-100 pb-1 pt-1">📅 ${dateLabel}${isToday ? ' (วันนี้)' : ''}</li>`;
                lvSortByName(grouped[date]).forEach(item => {
                    const name = lvEscape(lvPersonName(item));
                    const typeLabel = lvEscape(item.type || '-');
                    const typeClass = lvTypeBadgeClass(item.type);
                    const statusIcon = item.status === 'อนุมัติ' ? '✅' : '⏳';
                    html += `<li class="text-sm flex justify-between items-center pl-3 py-0.5 gap-1">
                        <span class="text-gray-700">${name}</span>
                        <span class="flex items-center gap-1">
                            <span class="px-1.5 py-0.5 text-[9px] font-bold rounded-full ${typeClass}">${typeLabel}</span>
                            ${lvHalfDayBadge(item, 'text-[9px]')}
                            <span class="text-xs text-gray-400">${statusIcon}</span>
                        </span>
                    </li>`;
                });
            });
            html += '</ul>';
            weekContainer.innerHTML = html;
        }
    }
}