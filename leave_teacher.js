// ============================================================
// leave_teacher.js — ระบบการลา (ฝ่ายผู้ใช้งาน/ครู) [ฉบับสมบูรณ์]
// ✅ initModuleSidebar + refreshNavButtons + onReady
// ✅ NEW: WRKModuleAdmin bootstrap + sync + onSidebarRendered
// ============================================================

// 🚀 Bootstrap Module Admin
if (typeof WRKModuleAdmin !== 'undefined') {
    WRKModuleAdmin.bootstrap('leave', 'leave_auth_cache', 'isLeaveModuleAdmin');
}

window.currentUser = null;
window.currentProfile = null;
window.currentUserId = null;
window.currentUserRole = '';
window.isAdminMode = false;
window.isModuleAdmin = false;
window.isDeptHead = false;
window.systemSettings = null;
window.allMyLeaves = [];
window.dataTable = null;
window.editingOriginalLeaveType = null;

// ==========================================
// ✅ ปุ่มนำทาง — leave_teacher แสดงทุกคน
// ==========================================
window.refreshNavButtons = function () {
    const role = window.currentUserRole;
    const adminRoles = ['super_admin', 'admin', 'director', 'deputy'];
    const isRealAdmin = adminRoles.includes(role) || window.isModuleAdmin === true;

    // ปุ่มหัวหน้ากลุ่มฯ: เฉพาะหัวหน้ากลุ่มสาระฯ จริง (หรือแอดมิน)
    const btnHead = document.getElementById('btnNavDeptHead');
    if (btnHead) btnHead.classList.toggle('hidden', !(window.isDeptHead || isRealAdmin));

    // ปุ่มโหมดแอดมิน: เฉพาะแอดมินจริงเท่านั้น
    const btnAdmin = document.getElementById('btnNavAdmin');
    if (btnAdmin) btnAdmin.classList.toggle('hidden', !isRealAdmin);
};

// ==========================================
// INIT
// ==========================================
$(document).ready(async function () {
    Swal.fire({ title: 'กำลังโหลดข้อมูล...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });
    try {
        await window.checkAuth();
        await window.loadSystemSettings();
        window.initFlatpickr();
        await window.loadLeaveData();

        // ✅ เรียก refreshNavButtons หลังโหลดข้อมูล
        window.refreshNavButtons();

        Swal.close();
        document.getElementById('mainBody').classList.replace('opacity-0', 'opacity-100');
    } catch (err) {
        console.error('Initialization error:', err);
        Swal.fire('เกิดข้อผิดพลาด', err.message, 'error');
    }
});

// ==========================================
// ตรวจสอบสิทธิ์
// ==========================================
window.checkAuth = async function () {
    const result = await window.checkSessionAndRole('leave_teacher');
    if (!result) return;
    const { user, personnel, role, isAdmin } = result;

    window.currentUser = user;
    window.currentProfile = personnel;
    window.currentUserId = user.id;
    window.currentUserRole = role;
    window.isAdminMode = isAdmin;
    window.isModuleAdmin = await window.hasModuleAccess(role, 'leave', user.id);

    // ✅ ตรวจว่าเป็นหัวหน้ากลุ่มสาระฯ หรือไม่ (ใช้แสดงปุ่มนำทาง)
    try {
        const headInfo = await window.getDepartmentHeadInfo(user.id);
        window.isDeptHead = !!headInfo;
    } catch (e) { window.isDeptHead = false; }

    // ✅ Sync WRKModuleAdmin → sidebar รู้จัก leave
    if (typeof WRKModuleAdmin !== 'undefined') {
        WRKModuleAdmin.sync('leave', window.isModuleAdmin, false);
    }

    // ✅ ตั้งค่า UI ผู้ใช้ด้วยฟังก์ชันกลาง
    setUserDisplayName(personnel);
    updateUserRoleLabel(role);
    renderUserAvatar(personnel);

    await window.logUserAction('เข้าสู่ระบบการลา (ครู)', 'leave');
};

// ==========================================
// ระบบตั้งค่า
// ==========================================
window.loadSystemSettings = async function () {
    const { data } = await db.from('core_system_modules').select('settings').eq('module_id', 'leave').single();
    window.systemSettings = data?.settings || {
        fiscal_year: (new Date().getFullYear() + 543).toString(),
        eval_round: '1',
        gas_url: '', slide_template_id: '', pdf_folder_id: '', evidence_folder_id: ''
    };
    const badge = document.getElementById('fiscal-badge');
    if (badge) badge.textContent = `ปีงบประมาณ ${window.systemSettings.fiscal_year} (รอบที่ ${window.systemSettings.eval_round})`;
};

// ==========================================
// Flatpickr
// ==========================================
window.initFlatpickr = function () {
    function updateYear(instance) {
        const yearEl = instance.calendarContainer?.querySelector('.cur-year');
        if (yearEl && parseInt(yearEl.value) < 2400) yearEl.value = parseInt(yearEl.value) + 543;
    }

    const handleDateChange = function (selectedDates, dateStr, instance) {
        if (selectedDates[0]) {
            const id = instance.element.id;
            const d = selectedDates[0];
            document.getElementById(id + '_iso').value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            instance.element.value = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear() + 543}`;
        }
        window.calculateDays();
    };

    const config = {
        locale: 'th', dateFormat: 'd/m/Y',
        onChange: handleDateChange,
        onReady: function (selectedDates, dateStr, instance) { updateYear(instance); },
        onMonthChange: function (selectedDates, dateStr, instance) { updateYear(instance); },
        onYearChange: function (selectedDates, dateStr, instance) { updateYear(instance); }
    };
    flatpickr("#start_date", config);
    flatpickr("#end_date", config);

    flatpickr("#submitted_date", {
        locale: 'th', dateFormat: 'd/m/Y',
        onChange: function (selectedDates, dateStr, instance) {
            if (selectedDates[0]) {
                const d = selectedDates[0];
                document.getElementById('submitted_date_iso').value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                instance.element.value = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear() + 543}`;
            }
        },
        onReady: function (selectedDates, dateStr, instance) { updateYear(instance); },
        onMonthChange: function (selectedDates, dateStr, instance) { updateYear(instance); },
        onYearChange: function (selectedDates, dateStr, instance) { updateYear(instance); }
    });
};

// ==========================================
// คำนวณวันลา
// ==========================================
window.calculateDays = async function () {
    const startIso = $('#start_date_iso').val();
    const endIso = $('#end_date_iso').val();
    const type = $('#leave_type').val();
    const isHalfDay = $('#is_half_day').is(':checked');
    const days = await window.calculateDaysWithHalfDay(startIso, endIso, type, isHalfDay);
    $('#calc_days').text(days % 1 === 0 ? days : days.toFixed(1));

    const wrapper = $('#evidence_upload_wrapper');
    if (wrapper.length) {
        const fileInput = $('#evidence_file');
        if (days >= 3 && type === 'ลาป่วย') {
            wrapper.removeClass('hidden');
            fileInput.prop('required', true);
        } else {
            wrapper.addClass('hidden');
            fileInput.prop('required', false);
            fileInput.val('');
        }
    }
};

// ==========================================
// อัปเดตคำแนะนำตามประเภทการลา
// ==========================================
window.updateLeaveGuide = function () {
    const type = $('#leave_type').val();
    const prefix = window.currentProfile?.prefix || '';
    const gender = window.getGenderFromPrefix(prefix);
    const isEditMode = $('#leave_id').val() !== '';

    const resetLeaveType = (originalType = '') => {
        if (isEditMode && originalType) $('#leave_type').val(originalType);
        else $('#leave_type').val('');
        $('#leave_guide').addClass('hidden');
        window.calculateDays();
    };

    if (type === 'ลาคลอดบุตร' && gender !== 'หญิง') {
        Swal.fire({ icon: 'error', title: 'ไม่สามารถเลือกลาคลอดบุตรได้', text: 'ท่านเป็นเพศชาย ไม่มีสิทธิ์ลาคลอดบุตร', confirmButtonText: 'ตกลง' }).then(() => resetLeaveType(window.editingOriginalLeaveType));
        return;
    }
    if (type === 'ลาไปช่วยเหลือภริยาที่คลอดบุตร' && gender !== 'ชาย') {
        Swal.fire({ icon: 'error', title: 'ไม่สามารถเลือกลาไปช่วยเหลือภริยาได้', text: 'ท่านเป็นเพศหญิง ไม่มีสิทธิ์ลาไปช่วยเหลือภริยาที่คลอดบุตร', confirmButtonText: 'ตกลง' }).then(() => resetLeaveType(window.editingOriginalLeaveType));
        return;
    }
    if (type === 'ลาพักผ่อน') {
        Swal.fire({ icon: 'warning', title: 'ไม่สามารถเลือกลาพักผ่อนได้', text: 'ผู้ปฏิบัติงานในสถานศึกษาและได้หยุดราชการตามวันหยุดภาคการศึกษาเกินกว่าวันลาพักผ่อน (ปิดเทอม) ไม่มีสิทธิ์ลาพักผ่อน', confirmButtonText: 'ตกลง' }).then(() => resetLeaveType(window.editingOriginalLeaveType));
        return;
    }

    const guides = {
        "ลาป่วย": "<i class='fas fa-info-circle text-lg mt-0.5'></i> <span>ลาป่วยตั้งแต่ 3 วันทำการขึ้นไป ให้แนบใบรับรองแพทย์ในวันแรกที่มาปฏิบัติราชการ</span>",
        "ลากิจส่วนตัว": "<i class='fas fa-info-circle text-lg mt-0.5'></i> <span>ต้องส่งใบอนุญาตล่วงหน้าก่อนวันลาอย่างน้อย 3 วันทำการ และรอรับการอนุมัติก่อนถึงจะหยุดได้</span>",
        "ลาคลอดบุตร": "<i class='fas fa-info-circle text-lg mt-0.5'></i> <span>ลาคลอดบุตรได้ 90 วัน (นับรวมวันหยุดราชการ) โดยได้รับเงินเดือน และลาเพิ่มได้อีกไม่เกิน 90 วัน (ไม่ได้รับเงินเดือน)</span>",
        "ลาไปช่วยเหลือภริยาที่คลอดบุตร": "<i class='fas fa-info-circle text-lg mt-0.5'></i> <span>ลาได้ครั้งหนึ่งติดต่อกันไม่เกิน 15 วันทำการ โดยต้องลาภายใน 30 วันนับแต่วันที่ภริยาคลอดบุตร</span>"
    };
    if (guides[type]) $('#leave_guide').html(guides[type]).removeClass('hidden');
    else $('#leave_guide').addClass('hidden');
    window.calculateDays();
};

// ==========================================
// โหลดข้อมูลการลา
// ==========================================
window.loadLeaveData = async function () {
    const { data, error } = await db.from('leave_requests')
        .select('*')
        .eq('personnel_id', window.currentUser.id)
        .order('created_at', { ascending: false });
    if (error) { console.error(error); return; }
    window.allMyLeaves = data || [];

    const approvedLeaves = window.allMyLeaves.filter(l =>
        l.fiscal_year === window.systemSettings.fiscal_year &&
        l.eval_round === window.systemSettings.eval_round &&
        l.status === 'อนุมัติ'
    );

    let sickCount = 0, sickDays = 0;
    let personalCount = 0, personalDays = 0;
    let maternityCount = 0, maternityDays = 0;
    approvedLeaves.forEach(l => {
        if (l.type === 'ลาป่วย') { sickCount++; sickDays += l.total_days; }
        else if (l.type === 'ลากิจส่วนตัว') { personalCount++; personalDays += l.total_days; }
        else if (l.type === 'ลาคลอดบุตร' || l.type === 'ลาไปช่วยเหลือภริยาที่คลอดบุตร') { maternityCount++; maternityDays += l.total_days; }
    });
    const totalCount = sickCount + personalCount + maternityCount;
    const totalDays = sickDays + personalDays + maternityDays;

    $('#stat-sick-count').text(sickCount);
    $('#stat-sick-days').text(sickDays);
    $('#stat-personal-count').text(personalCount);
    $('#stat-personal-days').text(personalDays);
    $('#stat-maternity-count').text(maternityCount);
    $('#stat-maternity-days').text(maternityDays);
    $('#stat-total-count').text(totalCount);
    $('#stat-total-days').text(totalDays);

    window.renderTable();
};

// ==========================================
// แสดงตาราง
// ==========================================
window.renderTable = function () {
    if ($.fn.DataTable.isDataTable('#leaveTable')) $('#leaveTable').DataTable().destroy();
    const tbody = document.getElementById('tb-leave');
    if (window.allMyLeaves.length > 0) {
        tbody.innerHTML = window.allMyLeaves.map(l => {
            const createDate = new Date(l.created_at).toLocaleDateString('th-TH', {
                year: '2-digit', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
            });
            const fmt = (iso) => { if (!iso) return '-'; const p = iso.split('-'); return `${p[2]}/${p[1]}/${parseInt(p[0]) + 543}`; };
            const isRejected = l.status === 'ไม่อนุมัติ';
            const displayDays = isRejected ? 0 : (l.is_half_day ? 0.5 : l.total_days);
            const displayTimes = isRejected ? 0 : 1;

            const headAckBadge = l.ack_head
                ? `<span class="text-[10px] text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-bold" title="หัวหน้ากลุ่มฯ รับทราบแล้ว"><i class="fas fa-user-check mr-0.5"></i>หัวหน้ากลุ่มฯรับทราบ</span>`
                : (l.ack_academic
                    ? `<span class="text-[10px] text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full font-bold" title="รองวิชาการรับทราบแล้ว"><i class="fas fa-user-graduate mr-0.5"></i>รองวิชาการรับทราบ</span>`
                    : '');

            let statusHtml = '';
            if (l.status === 'รออนุมัติ') {
                statusHtml = `<div class="flex flex-col items-center gap-1">
                    <span class="bg-amber-100 text-amber-700 px-3 py-1 rounded-full text-xs font-bold border border-amber-200"><i class="fas fa-clock mr-1"></i> รออนุมัติ</span>
                    ${headAckBadge}
                </div>`;
            } else if (l.status === 'อนุมัติ') {
                statusHtml = `<div class="flex flex-col items-center gap-1">
                    <span class="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold border border-emerald-200"><i class="fas fa-check-circle mr-1"></i> อนุมัติ</span>
                    ${headAckBadge}
                </div>`;
            } else {
                const safeComment = l.reject_comment
                    ? l.reject_comment.replace(/'/g, "\\'").replace(/"/g, '&quot;').replace(/\n/g, '<br>')
                    : 'ไม่มีการระบุเหตุผล';
                statusHtml = `<div class="flex flex-col items-center gap-1">
                <button onclick="window.showRejectComment('${safeComment}')" class="bg-rose-100 text-rose-700 px-3 py-1 rounded-full text-xs font-bold border border-rose-300 cursor-pointer hover:bg-rose-200 transition shadow-sm hover:scale-105"><i class="fas fa-times-circle mr-1"></i> ไม่อนุมัติ <i class="fas fa-hand-pointer ml-1 animate-pulse"></i></button>
                ${headAckBadge}
            </div>`;
            }

            let typeClass = l.type === 'ลาป่วย' ? 'text-blue-600' : (l.type === 'ลากิจส่วนตัว' ? 'text-orange-600' : 'text-rose-600');
            if (isRejected) typeClass = 'text-slate-400 line-through';

            let pdfHtml = '';
            if (l.pdf_url) {
                pdfHtml = `<a href="${l.pdf_url}" target="_blank" class="bg-green-50 text-green-600 hover:bg-green-500 hover:text-white px-2 py-1.5 rounded-lg transition shadow-sm mr-1" title="เปิดไฟล์ PDF"><i class="fas fa-file-pdf"></i></a>`;
            } else {
                pdfHtml = `<button onclick="window.generateLeavePDF('${l.id}', window.systemSettings)" class="bg-blue-50 text-blue-600 hover:bg-blue-500 hover:text-white px-2 py-1.5 rounded-lg transition shadow-sm mr-1" title="สร้างใบลา (PDF)"><i class="fas fa-print"></i></button>`;
            }

            let btnHtml = `<button type="button" onclick="window.trackLeaveStatus('${l.id}')" class="bg-indigo-50 text-indigo-600 hover:bg-indigo-500 hover:text-white px-2 py-1.5 rounded-lg transition shadow-sm mr-1" title="ติดตามสถานะ"><i class="fas fa-route text-xs"></i></button>` + pdfHtml;
            if (l.status === 'รออนุมัติ') {
                btnHtml += `<button onclick="window.editLeave('${l.id}')" class="text-yellow-600 hover:text-yellow-700 bg-yellow-50 px-2 py-1.5 rounded-lg transition shadow-sm mr-1" title="แก้ไขใบลา"><i class="fas fa-pen text-xs"></i></button>
                            <button onclick="window.deleteLeave('${l.id}')" class="text-rose-500 hover:text-rose-700 bg-rose-50 px-2 py-1.5 rounded-lg transition shadow-sm" title="ลบใบลา"><i class="fas fa-trash text-xs"></i></button>`;
            }

            return `<tr class="hover:bg-slate-50 transition-colors">
                <td class="py-3 px-4 text-center text-slate-500 text-xs" data-order="${new Date(l.created_at).getTime()}">${createDate} น.</td>
                <td class="py-3 px-4 font-bold ${typeClass}">${l.type}</td>
                <td class="py-3 px-4 text-slate-600">${fmt(l.start_date)} - ${fmt(l.end_date)}</td>
                <td class="py-3 px-4 text-center font-black ${typeClass}">${displayDays}</td>
                <td class="py-3 px-4 text-center font-black ${typeClass}">${displayTimes}</td>
                <td class="py-3 px-4 text-slate-600 text-xs max-w-[200px] truncate" title="${l.reason}">${l.reason}</td>
                <td class="py-3 px-4 text-center">${statusHtml}</td>
                <td class="py-3 px-4 text-center whitespace-nowrap">${btnHtml}</td>
            </tr>`;
        }).join('');
    } else {
        tbody.innerHTML = '';
    }
    window.dataTable = $('#leaveTable').DataTable({
        responsive: true, scrollX: false,
        language: { url: 'https://cdn.datatables.net/plug-ins/2.3.7/i18n/th.json' },
        order: [[0, 'desc']],
        columnDefs: [{ orderable: false, targets: [7] }],
        pageLength: 25
    });
};

// ==========================================
// Modal
// ==========================================
window.openLeaveModal = function () {
    document.getElementById('leaveForm').reset();
    $('#leave_id').val('');
    $('#start_date_iso, #end_date_iso, #submitted_date_iso').val('');
    $('#calc_days').text('0');
    $('#contact_address, #phone_number').val('');
    $('#is_half_day').prop('checked', false);
    window.editingOriginalLeaveType = null;

    $('#evidence_upload_wrapper').addClass('hidden');
    $('#evidence_file').val('');
    $('#existing_evidence').addClass('hidden');

    const fpSubmitted = $('#submitted_date')[0]?._flatpickr;
    if (fpSubmitted) fpSubmitted.clear();

    const fpStart = $('#start_date')[0]?._flatpickr;
    const fpEnd = $('#end_date')[0]?._flatpickr;
    if (fpStart) fpStart.clear();
    if (fpEnd) fpEnd.clear();

    $('#leaveModal').removeClass('hidden').addClass('flex');
};

window.closeLeaveModal = function () {
    $('#leaveModal').addClass('hidden').removeClass('flex');
};

// ==========================================
// แก้ไขใบลา
// ==========================================
window.editLeave = function (id) {
    const l = window.allMyLeaves.find(item => item.id === id);
    if (!l) return;

    $('#leave_id').val(l.id);
    $('#leave_type').val(l.type);
    $('#leave_reason').val(l.reason);
    $('#start_date_iso').val(l.start_date);
    $('#end_date_iso').val(l.end_date);
    $('#calc_days').text(l.total_days);
    $('#contact_address').val(l.contact_address || '');
    $('#phone_number').val(l.phone_number || '');
    $('#is_half_day').prop('checked', l.is_half_day || false);
    window.editingOriginalLeaveType = l.type;

    const setFp = (iso, idDisplay) => {
        if (!iso) return;
        const parts = iso.split('-');
        const y = parseInt(parts[0]), m = parseInt(parts[1]), d = parseInt(parts[2]);
        const fp = $(`#${idDisplay}`)[0]._flatpickr;
        if (fp) {
            fp.setDate(new Date(y, m - 1, d), false);
            $(`#${idDisplay}`).val(`${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y + 543}`);
        }
    };
    setFp(l.start_date, 'start_date');
    setFp(l.end_date, 'end_date');

    if (l.submitted_date) {
        setFp(l.submitted_date, 'submitted_date');
    } else {
        const fp = $('#submitted_date')[0]?._flatpickr;
        if (fp) fp.clear();
        $('#submitted_date_iso').val('');
    }

    const wrapper = $('#evidence_upload_wrapper');
    const fileInput = $('#evidence_file');
    const existingDiv = $('#existing_evidence');
    const existingName = $('#existing_evidence_name');

    if (wrapper.length) {
        if (l.total_days >= 3 && l.type === 'ลาป่วย') {
            wrapper.removeClass('hidden');
            fileInput.prop('required', true);
            if (l.attachment_file_id) {
                existingDiv.removeClass('hidden');
                existingName.text(`ไฟล์หลักฐาน ID: ${l.attachment_file_id}`);
                existingDiv.data('fileId', l.attachment_file_id);
            } else {
                existingDiv.addClass('hidden');
            }
        } else {
            wrapper.addClass('hidden');
            fileInput.prop('required', false);
            fileInput.val('');
            existingDiv.addClass('hidden');
        }
    }

    window.calculateDays();
    window.updateLeaveGuide();
    $('#leaveModal').removeClass('hidden').addClass('flex');
};

// ==========================================
// บันทึกใบลา (สำหรับครู/บุคลากร) — ฉบับเต็ม
// ==========================================
window.saveLeave = async function (e) {
    e.preventDefault();

    // ---------- 1) เก็บค่าจากฟอร์ม ----------
    const id               = $('#leave_id').val();
    const type             = $('#leave_type').val();
    const reason           = $('#leave_reason').val().trim();
    const startDate        = $('#start_date_iso').val();   // Y-m-d
    const endDate          = $('#end_date_iso').val();     // Y-m-d
    const totalDays        = parseFloat($('#calc_days').text());
    const contactAddress   = $('#contact_address').val().trim();
    const phoneNumber      = $('#phone_number').val().trim();
    const isHalfDay        = $('#is_half_day').is(':checked');
    const submittedDateIso = $('#submitted_date_iso').val() || null;
    const personnelId      = window.currentUser?.id;

    // ---------- 2) ตรวจข้อมูลเบื้องต้น ----------
    if (!personnelId) {
        return Swal.fire('เกิดข้อผิดพลาด', 'ไม่พบข้อมูลผู้ใช้ กรุณาเข้าสู่ระบบใหม่', 'error');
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
            id || null,   // ✅ ถ้าแก้ไข → ข้าม record ตัวเอง
            { isHalfDay }
        );
    } catch (err) {
        console.error('checkDuplicateLeave error:', err);
        // ❌ ตรวจไม่สำเร็จ = ไม่บันทึก (ป้องกันใบลาซ้ำหลุดเข้าระบบ)
        return Swal.fire('ตรวจสอบการลาซ้ำไม่สำเร็จ', 'กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง', 'error');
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
                        คุณมีใบลาที่มีช่วงวันที่ทับซ้อนอยู่แล้ว (ไม่ว่าจะเป็นประเภทใด ไม่สามารถลาซ้อนวันกันได้):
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
    const fileInput    = $('#evidence_file')[0];
    const existingDiv  = $('#existing_evidence');
    const existingFileId = existingDiv.data('fileId') || null;

    if (totalDays >= 3 && type === 'ลาป่วย') {
        if (fileInput && fileInput.files && fileInput.files.length > 0) {
            const file = fileInput.files[0];
            if (file.size > 5 * 1024 * 1024) {
                return Swal.fire('ไฟล์ใหญ่เกินไป', 'กรุณาอัปโหลดไฟล์ขนาดไม่เกิน 5MB', 'warning');
            }
            try {
                attachmentFileId = await window.uploadEvidenceFile(
                    file,
                    window.systemSettings.evidence_folder_id,
                    window.systemSettings.gas_url
                );
            } catch (err) {
                return Swal.fire('อัปโหลดไม่สำเร็จ', err.message, 'error');
            }
        } else if (existingFileId) {
            attachmentFileId = existingFileId;
        } else {
            return Swal.fire(
                'แจ้งเตือน',
                'กรุณาอัปโหลดไฟล์หลักฐาน (จำเป็นสำหรับการลา 3 วันขึ้นไป)',
                'warning'
            );
        }
    }

    // ---------- 6) เตรียม payload ----------
    const payload = {
        personnel_id: personnelId,
        type,
        reason,
        start_date: startDate,
        end_date: endDate,
        total_days: totalDays,
        contact_address: contactAddress,
        phone_number: phoneNumber,
        fiscal_year: window.systemSettings.fiscal_year,
        eval_round: window.systemSettings.eval_round,
        status: 'รออนุมัติ',
        reject_comment: null,
        attachment_file_id: attachmentFileId,
        pdf_url: null,
        is_half_day: isHalfDay,
        submitted_date: submittedDateIso
    };

    // ---------- 7) บันทึก ----------
    Swal.fire({
        title: 'กำลังบันทึกข้อมูล...',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        if (id) {
            const { error } = await db.from('leave_requests').update(payload).eq('id', id);
            if (error) throw error;
        } else {
            const { error } = await db.from('leave_requests').insert([payload]);
            if (error) throw error;
        }

        await window.logUserAction(`${id ? 'แก้ไข' : 'ส่ง'}ใบลา (${type})`, 'leave');
        window.closeLeaveModal();
        await window.loadLeaveData();

        Swal.fire({
            icon: 'success',
            title: id ? 'แก้ไขใบลาเรียบร้อยแล้ว' : 'ส่งใบลาเรียบร้อยแล้ว',
            timer: 1500,
            showConfirmButton: false
        });
    } catch (err) {
        // ✅ จับ error จาก unique constraint (ถ้ามีตั้ง index ไว้ที่ DB)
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
            try { await window.loadLeaveData(); } catch (_) { /* noop */ }
        } else {
            Swal.fire('เกิดข้อผิดพลาด', err.message, 'error');
        }
    }
};

// ✅ กันกดส่งซ้ำ / double-click (ป้องกัน insert 2 ครั้งก่อนที่ระบบตรวจซ้ำจะเห็นรายการแรก)
(function () {
    const _origSave = window.saveLeave;
    let _saving = false;
    window.saveLeave = async function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if (_saving) return;
        _saving = true;
        const btn = document.getElementById('btn-submit');
        if (btn) btn.disabled = true;
        try { return await _origSave(e); }
        finally { _saving = false; if (btn) btn.disabled = false; }
    };
})();

// ==========================================
// ลบใบลา
// ==========================================
window.deleteLeave = async function (id) {
    const { isConfirmed } = await Swal.fire({ title: 'ยกเลิกใบลา?', text: "ต้องการยกเลิกและลบรายการลานี้ใช่หรือไม่?", icon: 'warning', showCancelButton: true, confirmButtonColor: '#dc2626', confirmButtonText: 'ใช่, ลบเลย' });
    if (isConfirmed) {
        Swal.fire({ title: 'กำลังลบ...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
        const { error } = await db.from('leave_requests').delete().eq('id', id);
        if (!error) {
            await window.logUserAction(`ลบใบลา ID: ${id}`, 'leave');
            await window.loadLeaveData();
            Swal.fire({ icon: 'success', title: 'ลบสำเร็จ', timer: 1500, showConfirmButton: false });
        } else Swal.fire('ผิดพลาด', error.message, 'error');
    }
};

// ==========================================
// Export Excel
// ==========================================
window.exportExcel = function () {
    if (window.allMyLeaves.length === 0) {
        return Swal.fire('แจ้งเตือน', 'ไม่มีข้อมูลให้ส่งออก', 'info');
    }

    const fmt = (iso) => {
        if (!iso) return '-';
        const p = iso.split('-');
        return `${p[2]}/${p[1]}/${parseInt(p[0]) + 543}`;
    };

    const exportData = window.allMyLeaves.map(l => ({
        'วันที่ส่งใบลา': new Date(l.created_at).toLocaleDateString('th-TH'),
        'ปีงบประมาณ': l.fiscal_year,
        'รอบประเมิน': l.eval_round,
        'ประเภทการลา': l.type,
        'เริ่มวันที่': fmt(l.start_date),
        'ถึงวันที่': fmt(l.end_date),
        'จำนวน (วัน)': l.status === 'ไม่อนุมัติ' ? 0 : (l.is_half_day ? 0.5 : l.total_days),
        'จำนวน (ครั้ง)': l.status === 'ไม่อนุมัติ' ? 0 : 1,
        'สาเหตุ': l.reason,
        'ที่อยู่ติดต่อ': l.contact_address || '-',
        'เบอร์โทรศัพท์': l.phone_number || '-',
        'สถานะ': l.status,
        'เหตุผล (กรณีไม่อนุมัติ)': l.reject_comment || ''
    }));

    const approvedLeaves = window.allMyLeaves.filter(l => l.status === 'อนุมัติ');

    if (approvedLeaves.length > 0) {
        const summary = {};
        approvedLeaves.forEach(l => {
            const type = l.type;
            if (!summary[type]) {
                summary[type] = { count: 0, days: 0, minStart: l.start_date, maxEnd: l.end_date };
            }
            summary[type].count += 1;
            summary[type].days += l.is_half_day ? 0.5 : l.total_days;
            if (l.start_date < summary[type].minStart) summary[type].minStart = l.start_date;
            if (l.end_date > summary[type].maxEnd) summary[type].maxEnd = l.end_date;
        });

        exportData.push({
            'วันที่ส่งใบลา': '', 'ปีงบประมาณ': '', 'รอบประเมิน': '', 'ประเภทการลา': '',
            'เริ่มวันที่': '', 'ถึงวันที่': '', 'จำนวน (วัน)': '', 'จำนวน (ครั้ง)': '',
            'สาเหตุ': '', 'ที่อยู่ติดต่อ': '', 'เบอร์โทรศัพท์': '', 'สถานะ': '', 'เหตุผล (กรณีไม่อนุมัติ)': ''
        });
        exportData.push({
            'วันที่ส่งใบลา': '=== สรุปการลา (เฉพาะที่อนุมัติแล้ว) ===',
            'ปีงบประมาณ': '', 'รอบประเมิน': '', 'ประเภทการลา': '',
            'เริ่มวันที่': '', 'ถึงวันที่': '', 'จำนวน (วัน)': '', 'จำนวน (ครั้ง)': '',
            'สาเหตุ': '', 'ที่อยู่ติดต่อ': '', 'เบอร์โทรศัพท์': '', 'สถานะ': '', 'เหตุผล (กรณีไม่อนุมัติ)': ''
        });

        for (const [type, data] of Object.entries(summary)) {
            exportData.push({
                'วันที่ส่งใบลา': '', 'ปีงบประมาณ': '', 'รอบประเมิน': '', 'ประเภทการลา': type,
                'เริ่มวันที่': fmt(data.minStart), 'ถึงวันที่': fmt(data.maxEnd),
                'จำนวน (วัน)': data.days, 'จำนวน (ครั้ง)': data.count,
                'สาเหตุ': '', 'ที่อยู่ติดต่อ': '', 'เบอร์โทรศัพท์': '', 'สถานะ': '', 'เหตุผล (กรณีไม่อนุมัติ)': ''
            });
        }

        const totalCount = approvedLeaves.length;
        const totalDays = approvedLeaves.reduce((sum, l) => sum + (l.is_half_day ? 0.5 : l.total_days), 0);
        exportData.push({
            'วันที่ส่งใบลา': '', 'ปีงบประมาณ': '', 'รอบประเมิน': '', 'ประเภทการลา': 'รวมทั้งหมด',
            'เริ่มวันที่': '', 'ถึงวันที่': '',
            'จำนวน (วัน)': totalDays, 'จำนวน (ครั้ง)': totalCount,
            'สาเหตุ': '', 'ที่อยู่ติดต่อ': '', 'เบอร์โทรศัพท์': '', 'สถานะ': '', 'เหตุผล (กรณีไม่อนุมัติ)': ''
        });
    }

    const ws = XLSX.utils.json_to_sheet(exportData);
    ws['!cols'] = [
        { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 20 },
        { wch: 15 }, { wch: 15 }, { wch: 12 }, { wch: 12 },
        { wch: 35 }, { wch: 35 }, { wch: 15 }, { wch: 15 }, { wch: 30 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ประวัติการลา");
    XLSX.writeFile(wb, `ประวัติการลา_${window.currentProfile.first_name}.xlsx`);

    window.logUserAction('ส่งออกประวัติการลา (Excel)', 'leave');
};

// ==========================================
// แสดงเหตุผลที่ไม่อนุมัติ
// ==========================================
window.showRejectComment = function (comment) {
    Swal.fire({
        icon: 'info',
        title: 'เหตุผลที่ไม่อนุมัติ',
        html: `<div class="text-left bg-rose-50 p-4 rounded-xl border border-rose-100 text-rose-800 mt-2 font-medium">${comment}</div>`,
        confirmButtonColor: '#4f46e5',
        confirmButtonText: 'ปิดหน้าต่าง'
    });
};

// ==========================================
// ดูลายเซ็น
// ==========================================
window.viewSignature = async function () {
    $('#signatureModal').removeClass('hidden').addClass('flex');
    $('#sig-loading').removeClass('hidden').addClass('flex');
    $('#sig-img').addClass('hidden');
    $('#sig-empty').addClass('hidden').removeClass('flex');

    try {
        const userId = window.currentUser.id;
        const { data, error } = await db
            .from('core_personnel')
            .select('signature_file_id')
            .eq('id', userId)
            .single();

        $('#sig-loading').addClass('hidden').removeClass('flex');

        if (!error && data?.signature_file_id) {
            const sigUrl = `https://lh5.googleusercontent.com/d/${data.signature_file_id}`;
            $('#sig-img').attr('src', sigUrl).removeClass('hidden');
        } else {
            $('#sig-empty').removeClass('hidden').addClass('flex');
        }
    } catch (err) {
        $('#sig-loading').addClass('hidden').removeClass('flex');
        $('#sig-empty').removeClass('hidden').addClass('flex');
        console.error('Error loading signature:', err);
    }
};

window.closeSignatureModal = function () {
    $('#signatureModal').addClass('hidden').removeClass('flex');
};

// ==========================================
// ✅ Hook: re-apply UI หลัง sidebar render ใหม่
// ==========================================
window.onSidebarRendered = function () {
    if (typeof window.refreshNavButtons === 'function') window.refreshNavButtons();
};

console.log('✅ leave_teacher.js loaded (template-compliant + nav buttons + WRKModuleAdmin)');

// ==========================================
// 💬 ติดต่อแอดมินระบบการลา (LINE)
// ==========================================
window.contactLeaveAdmin = function () {
    Swal.fire({
        title: 'ติดต่อแอดมินระบบการลา',
        html: `
            <img src="line-leave-admin.jpg" alt="QR Code เพิ่มเพื่อน LINE" style="width:220px;max-width:100%;margin:0 auto 12px">
            <div style="font-size:15px">LINE ID: <b>@489yzbkt</b></div>
            <a href="https://lin.ee/tOjybynX" target="_blank" rel="noopener" style="display:inline-block;margin-top:6px;color:#2563eb;text-decoration:underline">https://lin.ee/tOjybynX</a><br>
            <a href="https://lin.ee/tOjybynX" target="_blank" rel="noopener" style="display:inline-block;margin-top:14px;background:#06c755;color:#fff;font-weight:700;padding:10px 24px;border-radius:12px"><i class="fab fa-line"></i> เพิ่มเพื่อน</a>`,
        showConfirmButton: false,
        showCloseButton: true
    });
};

// ==========================================
// 🧭 ติดตามสถานะใบลา
// ==========================================
const _trackEsc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _trackDate = (v, time = false) => v
    ? new Date(v).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', ...(time && String(v).length > 10 ? { hour: '2-digit', minute: '2-digit' } : {}) })
    : '';

// ลำดับขั้นตอนตามประเภทบุคลากรของผู้ลา
function _trackSteps(l, heads) {
    const info = { ...l, core_personnel: window.currentProfile };
    const steps = [{ label: 'ส่งใบลา', done: true, at: l.submitted_date || l.created_at }];

    if (window.needsAcademicAckByLeave(info, heads)) {
        steps.push({ label: 'รองผู้อำนวยการกลุ่มบริหารวิชาการรับทราบ', done: l.ack_academic, at: l.ack_academic_at });
    } else if (l.ack_head || window.needsHeadAckByDept(info, heads)) {
        steps.push({ label: 'หัวหน้ากลุ่มสาระฯ รับทราบ', done: l.ack_head, at: l.ack_head_at });
    }
    steps.push(
        { label: 'แอดมินระบบการลาตรวจสอบ', done: l.ack_admin, at: l.ack_admin_at },
        { label: 'รองผู้อำนวยการรับทราบ', done: l.ack_deputy, at: l.ack_deputy_at },
        {
            label: l.status === 'ไม่อนุมัติ' ? 'ผู้อำนวยการ: ไม่อนุมัติ' : 'ผู้อำนวยการอนุมัติ',
            done: l.status !== 'รออนุมัติ', rejected: l.status === 'ไม่อนุมัติ',
            at: l.approved_date || l.approved_at
        }
    );
    return steps;
}

async function _showTrackDetail(l, heads) {
    const steps = _trackSteps(l, heads);
    const pending = l.status === 'รออนุมัติ';
    const current = pending ? steps.findIndex(s => !s.done) : -1;

    const rows = steps.map((s, i) => {
        const [color, icon, text] = s.rejected ? ['#e11d48', 'fa-xmark', 'ไม่อนุมัติ']
            : s.done ? ['#059669', 'fa-check', 'เรียบร้อย']
            : i === current ? ['#d97706', 'fa-hourglass-half', 'กำลังรอขั้นตอนนี้']
            : ['#94a3b8', 'fa-minus', pending ? 'ยังไม่ถึง' : 'ไม่ได้บันทึกการรับทราบ'];
        return `<li style="display:flex;gap:12px;padding:8px 0">
            <span style="flex:none;width:30px;height:30px;border-radius:50%;background:${color};color:#fff;display:grid;place-items:center"><i class="fas ${icon}"></i></span>
            <span><b style="font-size:14px">${s.label}</b><br>
            <span style="font-size:12px;color:${color}">${text}${s.done && s.at ? ' · ' + _trackDate(s.at, true) : ''}</span></span>
        </li>`;
    }).join('');

    const res = await Swal.fire({
        title: 'ติดตามสถานะใบลา',
        html: `<div style="text-align:left">
            <div style="background:#f1f5f9;border-radius:12px;padding:10px 14px;font-size:13px">
                <b>${_trackEsc(l.type)}</b> · ${l.is_half_day ? 0.5 : l.total_days} วัน<br>
                ${_trackDate(l.start_date)} - ${_trackDate(l.end_date)}
            </div>
            <ul style="margin-top:8px">${rows}</ul>
            ${l.status === 'ไม่อนุมัติ' && l.reject_comment ? `<div style="color:#be123c;font-size:13px">เหตุผล: ${_trackEsc(l.reject_comment)}</div>` : ''}
        </div>`,
        confirmButtonText: 'ปิด',
        showDenyButton: true,
        denyButtonText: 'เลือกใบลาอื่น',
        denyButtonColor: '#64748b'
    });
    if (res.isDenied) window.trackLeaveStatus();
}

window.trackLeaveStatus = async function (id) {
    Swal.fire({ title: 'กำลังตรวจสอบสถานะ...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    const [leaveRes, headRes] = await Promise.all([
        db.from('leave_requests').select('*').eq('personnel_id', window.currentUser.id).order('created_at', { ascending: false }),
        db.from('core_department_heads').select('*')
    ]);
    if (leaveRes.error || headRes.error) return Swal.fire('เกิดข้อผิดพลาด', (leaveRes.error || headRes.error).message, 'error');

    const leaves = leaveRes.data || [];
    const heads = headRes.data || [];
    if (id) {
        const one = leaves.find(x => String(x.id) === String(id));
        return one ? _showTrackDetail(one, heads) : Swal.fire('ไม่พบใบลา', 'กรุณารีเฟรชหน้าแล้วลองใหม่', 'info');
    }
    if (!leaves.length) return Swal.fire('ยังไม่มีใบลา', '', 'info');

    const colors = { 'อนุมัติ': '#059669', 'ไม่อนุมัติ': '#e11d48', 'รออนุมัติ': '#d97706' };
    Swal.fire({
        title: 'เลือกใบลาที่ต้องการติดตาม',
        html: `<div style="max-height:55vh;overflow-y:auto">${leaves.map((l, i) => `
            <button type="button" data-track="${i}" style="display:block;width:100%;text-align:left;border:1px solid #e2e8f0;border-radius:12px;padding:10px 14px;margin-bottom:8px">
                <b style="font-size:14px">ขอลาวันที่ ${_trackDate(l.start_date)}${l.end_date !== l.start_date ? ' - ' + _trackDate(l.end_date) : ''}</b><br>
                <span style="font-size:12px;color:#64748b">${_trackEsc(l.type)} · </span>
                <span style="font-size:12px;font-weight:700;color:${colors[l.status] || '#64748b'}">${_trackEsc(l.status)}</span>
            </button>`).join('')}</div>`,
        showConfirmButton: false,
        showCloseButton: true,
        didOpen: popup => popup.querySelectorAll('[data-track]').forEach(btn =>
            btn.addEventListener('click', () => _showTrackDetail(leaves[btn.dataset.track], heads)))
    });
};