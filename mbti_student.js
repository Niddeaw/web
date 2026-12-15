/**
 * mbti_student.js — Logic ฝั่งนักเรียน
 */
let currentStudent = null;
let currentClassroomId = null;
let schoolInfo = null;
let answers = {};
let currentQ = 1;
let timerInterval = null;
let timerSeconds = MBTI_DELAY_DEFAULT;
let canProceed = false;
let delaySeconds = MBTI_DELAY_DEFAULT;

const _OPP = { E:'I', I:'E', S:'N', N:'S', T:'F', F:'T', J:'P', P:'J' };

window.addEventListener('load', async () => {
    // ใช้หน้า loading ในเพจ ไม่ใช้ Swal บล็อกจอ
    const loadingEl = document.getElementById('view-loading');
    const showLoadingMessage = (msg, icon = 'fa-circle-info', color = 'text-slate-400') => {
        loadingEl.innerHTML = `<i class="fas ${icon} text-4xl ${color} mb-4"></i><p class="text-slate-500">${msg}</p>`;
    };
    try {
        const { data: { session } } = await db.auth.getSession();   // อ่านจาก local จึงเร็ว
        if (!session) throw new Error('No session');
        const sidFromEmail = session.user.email.split('@')[0];

        // ขั้นที่ 1: ข้อมูลโรงเรียน + ข้อมูลนักเรียน โหลดพร้อมกัน
        const [siRes, stdRes] = await Promise.all([
            db.from('core_school_info').select('*').single(),
            db.from('core_students')
                .select('id, prefix, first_name, last_name, student_id_card, student_enrollments(classroom_id, student_number, academic_year, semester)')
                .eq('student_id_card', sidFromEmail).single()
        ]);
        const si  = siRes.data;
        const std = stdRes.data;
        if (!si) throw new Error('ไม่พบข้อมูลการตั้งค่าโรงเรียน');
        if (stdRes.error || !std) throw new Error('ไม่พบข้อมูลนักเรียน');
        schoolInfo = si;
        currentStudent = std;

        // ✅ หา classroom_id ตามปีการศึกษา/ภาคเรียนปัจจุบันจากการตั้งค่าระบบ (ถ้าไม่พบใช้รายการล่าสุด)
        const curYear = Number(si.current_academic_year);
        const curSem  = Number(si.current_semester || 1);
        const enrolls = (std.student_enrollments || []).slice().sort((a,b) => {
            if (Number(a.academic_year) !== Number(b.academic_year)) return Number(b.academic_year) - Number(a.academic_year);
            return (b.semester || 0) - (a.semester || 0);
        });
        const enroll = enrolls.find(e => Number(e.academic_year) === curYear && Number(e.semester) === curSem)
                    || enrolls.find(e => Number(e.academic_year) === curYear)
                    || enrolls[0];
        currentClassroomId = enroll?.classroom_id || null;

        document.getElementById('std-name').textContent =
            `${std.prefix || ''}${std.first_name} ${std.last_name}`;

        // ขั้นที่ 2: ตั้งค่าระบบ + ผลประเมินเดิม + แบบร่าง โหลดพร้อมกัน
        const ay = String(si.current_academic_year);
        const [settingRes, existingRes, draftRes] = await Promise.all([
            db.from('mbti_settings').select('delay_seconds, is_active')
                .eq('academic_year', Number(si.current_academic_year)).maybeSingle(),
            db.from('mbti_assessments').select('*')
                .eq('student_id', std.id).eq('academic_year', ay).maybeSingle(),
            db.from('mbti_drafts').select('answers, current_question')
                .eq('student_id', std.id).eq('academic_year', ay).maybeSingle()
        ]);

        const setting = settingRes.data;
        if (setting) {
            if (setting.is_active === false) {
                showLoadingMessage('ระบบแบบประเมินปิดชั่วคราว');
                return Swal.fire('ปิดใช้งาน', 'ระบบแบบประเมินปิดชั่วคราว', 'info');
            }
            delaySeconds = Number(setting.delay_seconds) || MBTI_DELAY_DEFAULT;
        }

        // ✅ มีผลแล้ว → แสดงผลเลย
        if (existingRes.data) { showResult(existingRes.data); return; }

        // ✅ ใช้แบบร่างที่บันทึกไว้
        const draft = draftRes.data;
        if (draft?.answers) {
            answers = draft.answers;
            currentQ = draft.current_question || 1;
        }

        loadingEl.classList.add('hidden');
        document.getElementById('view-assessment').classList.remove('hidden');
        renderQuestion();
    } catch (err) {
        console.error(err);
        showLoadingMessage('โหลดข้อมูลไม่สำเร็จ', 'fa-triangle-exclamation', 'text-rose-400');
        Swal.fire('เกิดข้อผิดพลาด', err.message, 'error');
    }
});

function renderQuestion() {
    const q = MBTI_QUESTIONS[currentQ - 1];
    const dim = MBTI_DIMENSIONS.find(d => d.key === q.dim);
    document.getElementById('q-counter').textContent = `${currentQ} / 60`;
    document.getElementById('progress-bar').style.width = `${((currentQ - 1) / 60) * 100}%`;
    document.getElementById('q-dim-label').textContent = `ด้าน${dim?.label || ''}`;
    document.getElementById('q-text').textContent = q.text;

    const container = document.getElementById('choices-container');
    container.innerHTML = MBTI_CHOICES.map(ch => {
        const active = answers[`q${currentQ}`] === ch.value ? 'active' : '';
        return `<button data-val="${ch.value}" onclick="selectChoice(${ch.value})" class="${active}">
            <div style="font-size:18px; margin-bottom:4px;">${ch.value}</div>
            <div>${ch.short}</div>
        </button>`;
    }).join('');

    document.getElementById('btn-prev').disabled = currentQ <= 1;

    if (answers[`q${currentQ}`]) {
        canProceed = true;
        enableNext();
        clearInterval(timerInterval);
        document.getElementById('timer-section').classList.add('hidden');
    } else {
        canProceed = false;
        document.getElementById('btn-next').disabled = true;
        startTimer();
    }
}

function startTimer() {
    clearInterval(timerInterval);
    timerSeconds = delaySeconds;
    const section = document.getElementById('timer-section');
    const countEl = document.getElementById('timer-count');
    if (!section || !countEl) return;
    section.classList.remove('hidden');
    countEl.textContent = timerSeconds;
    timerInterval = setInterval(() => {
        timerSeconds--;
        countEl.textContent = timerSeconds;
        if (timerSeconds <= 0) {
            clearInterval(timerInterval);
            canProceed = true;
            section.classList.add('hidden');
            if (answers[`q${currentQ}`]) enableNext();
        }
    }, 1000);
}

function enableNext() {
    const btn = document.getElementById('btn-next');
    if (btn) btn.disabled = false;
}

function selectChoice(val) {
    answers[`q${currentQ}`] = val;
    document.querySelectorAll('#choices-container button').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.val) === val);
    });
    if (canProceed) enableNext();
    scheduleDraft();
}

function prevQuestion() {
    if (currentQ <= 1) return;
    clearInterval(timerInterval);
    currentQ--;
    renderQuestion();
}

async function nextQuestion() {
    if (!answers[`q${currentQ}`]) {
        return Swal.fire({ toast: true, position: 'top', icon: 'warning',
            title: 'กรุณาเลือกคำตอบก่อน', timer: 2000, showConfirmButton: false });
    }
    clearInterval(timerInterval);
    if (currentQ === 60) { await submitAssessment(); return; }
    currentQ++;
    renderQuestion();
    clearTimeout(draftTimer);
    saveDraft();
}

let draftTimer = null;
function scheduleDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 600);   // รวมการเลือกถี่ๆ เป็นการบันทึกครั้งเดียว
}

async function saveDraft() {
    if (!currentStudent || !schoolInfo) return;
    await db.from('mbti_drafts').upsert({
        student_id: currentStudent.id,
        academic_year: String(schoolInfo.current_academic_year),
        answers: answers,
        current_question: currentQ,
        updated_at: new Date().toISOString()
    }, { onConflict: 'student_id,academic_year' });
}

async function submitAssessment() {
    clearTimeout(draftTimer);   // กันแบบร่างที่ค้างอยู่เขียนทับหลังส่งผลแล้ว
    const answered = Object.keys(answers).filter(k => answers[k] > 0).length;
    if (answered < 60) {
        return Swal.fire('ยังไม่ครบ', `ตอบแล้ว ${answered}/60 ข้อ`, 'warning');
    }

    let classroomId = currentClassroomId;
    if (!classroomId) {
        const { data: enr } = await db.from('student_enrollments')
            .select('classroom_id')
            .eq('student_id', currentStudent.id)
            .order('academic_year', { ascending: false })
            .order('semester', { ascending: false })
            .limit(1).maybeSingle();
        if (!enr?.classroom_id) {
            return Swal.fire('ไม่พบข้อมูลห้องเรียน', 'กรุณาติดต่อครูที่ปรึกษา', 'error');
        }
        classroomId = enr.classroom_id;
    }

    Swal.fire({ title: 'กำลังบันทึกผล...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const payload = buildAssessmentPayloadMBTI(
        currentStudent.id, classroomId,
        String(schoolInfo.current_academic_year),
        Number(schoolInfo.current_semester || 1),
        answers
    );

    try {
        const { data, error } = await db.from('mbti_assessments')
            .upsert(payload, { onConflict: 'student_id,academic_year' })
            .select().single();
        if (error) throw error;

        await db.from('mbti_drafts').delete()
            .eq('student_id', currentStudent.id)
            .eq('academic_year', String(schoolInfo.current_academic_year));

        Swal.close();
        showResult(data);
    } catch (err) {
        Swal.close();
        Swal.fire('บันทึกไม่สำเร็จ', err.message, 'error');
    }
}

function showResult(data) {
    // เตรียมไลบรารี PDF ล่วงหน้าตอนว่าง เพื่อให้กดพิมพ์แล้วเร็ว
    (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => ensureHtml2pdf().catch(() => {}));
    document.getElementById('view-loading').classList.add('hidden');
    document.getElementById('view-assessment').classList.add('hidden');
    document.getElementById('view-result').classList.remove('hidden');

    const fullName = `${currentStudent.prefix || ''}${currentStudent.first_name} ${currentStudent.last_name}`;
    document.getElementById('res-name').innerText = fullName;

    const resultType = data.result_type;
    const typeInfo = MBTI_TYPES[resultType] || { name: resultType, desc: '', color: '#6366f1' };
    const badge = document.getElementById('res-type-badge');
    badge.style.background = `linear-gradient(135deg, ${typeInfo.color || '#6366f1'}, ${typeInfo.color || '#8b5cf6'})`;
    document.getElementById('res-type-letter').textContent = resultType;
    document.getElementById('res-type-name').textContent = `${typeInfo.emoji || '🧠'} ${typeInfo.name}`;
    document.getElementById('res-type-desc').textContent = typeInfo.desc || '';

    // วาดแท่ง 4 มิติ
    const dimBars = document.getElementById('dim-bars');
    dimBars.innerHTML = MBTI_DIMENSIONS.map(dim => {
        const L = data[`score_${dim.left.toLowerCase()}`] || 0;
        const R = data[`score_${dim.right.toLowerCase()}`] || 0;
        const total = L + R;
        const Lpct = total > 0 ? Math.round((L / total) * 100) : 50;
        const Rpct = 100 - Lpct;
        const dominant = L >= R ? dim.left : dim.right;

        return `
            <div>
                <div class="flex justify-between text-xs font-bold mb-1">
                    <span style="color:${dominant === dim.left ? dim.color : '#94a3b8'}">
                        ${dim.left} · ${Lpct}% (${L})
                    </span>
                    <span class="text-slate-400 font-medium text-[10px]">${dim.label}</span>
                    <span style="color:${dominant === dim.right ? dim.color : '#94a3b8'}">
                        ${dim.right} · ${Rpct}% (${R})
                    </span>
                </div>
                <div class="flex h-3 rounded-full overflow-hidden bg-slate-200">
                    <div style="width:${Lpct}%; background:${dim.color}"></div>
                    <div style="width:${Rpct}%; background:${dim.color}80"></div>
                </div>
                <div class="text-center text-[10px] text-slate-400 mt-1">
                    ${Math.abs(Lpct - Rpct) < 10 ? 'ก้ำกึ่ง' :
                      Math.abs(Lpct - Rpct) < 25 ? 'ค่อนข้างชัดเจน' :
                      Math.abs(Lpct - Rpct) < 50 ? 'ชัดเจน' : 'ชัดเจนมาก'}
                </div>
            </div>
        `;
    }).join('');

    if (typeof Confetti !== 'undefined') Confetti.success();
}

// โหลดตัวสร้าง PDF เมื่อจำเป็นเท่านั้น (ไม่โหลดตอนเปิดหน้า)
let _pdfLibPromise = null;
function ensureHtml2pdf() {
    if (typeof html2pdf !== 'undefined') return Promise.resolve();
    if (_pdfLibPromise) return _pdfLibPromise;
    _pdfLibPromise = new Promise((resolve, reject) => {
        const el = document.createElement('script');
        el.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.12.1/html2pdf.bundle.min.js';
        el.onload = resolve;
        el.onerror = () => { _pdfLibPromise = null; reject(new Error('โหลดตัวสร้าง PDF ไม่สำเร็จ')); };
        document.head.appendChild(el);
    });
    return _pdfLibPromise;
}

async function printResult() {
    Swal.fire({ title: 'กำลังสร้าง PDF...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        await ensureHtml2pdf();
        const { data: assessment, error } = await db.from('mbti_assessments')
            .select('*')
            .eq('student_id', currentStudent.id)
            .eq('academic_year', String(schoolInfo.current_academic_year))
            .single();
        if (error || !assessment) throw new Error('ไม่พบข้อมูล');

        let adviser1 = '-', adviser2 = '-';
        let gradeLevel = '', roomNumber = '', studentNumber = '';
        if (assessment.classroom_id) {
            const { data: cls } = await db.from('core_classrooms')
                .select('grade_level, room_number, adviser1:core_personnel!adviser_id_1(prefix, first_name, last_name), adviser2:core_personnel!adviser_id_2(prefix, first_name, last_name)')
                .eq('id', assessment.classroom_id).single();
            if (cls) {
                gradeLevel = cls.grade_level || '';
                roomNumber = cls.room_number || '';
                if (cls.adviser1) adviser1 = `${cls.adviser1.prefix || ''}${cls.adviser1.first_name} ${cls.adviser1.last_name}`;
                if (cls.adviser2) adviser2 = `${cls.adviser2.prefix || ''}${cls.adviser2.first_name} ${cls.adviser2.last_name}`;
            }
            const { data: enr } = await db.from('student_enrollments')
                .select('student_number')
                .eq('student_id', currentStudent.id)
                .eq('classroom_id', assessment.classroom_id)
                .order('semester', { ascending: false })
                .limit(1).maybeSingle();
            if (enr) studentNumber = enr.student_number || '';
        }

        const html = buildMBTIPdfHtml({
            assessment, schoolInfo,
            gradeLevel, roomNumber, studentNumber,
            adviser1, adviser2,
            student: currentStudent
        });
        Swal.close();
        html2pdf().set({
            margin: [0.4, 0.4, 0.6, 0.4],
            filename: `MBTI_${currentStudent.first_name}_${currentStudent.last_name}.pdf`,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, windowWidth: 794 },
            jsPDF: { unit: 'cm', format: 'a4', orientation: 'portrait' }
        }).from(html, 'string').save();
    } catch (err) {
        Swal.close();
        Swal.fire('เกิดข้อผิดพลาด', err.message, 'error');
    }
}

function buildMBTIPdfHtml(opts) {
    const a = opts.assessment || {};
    const si = opts.schoolInfo || {};
    const std = opts.student || {};
    const typeInfo = MBTI_TYPES[a.result_type] || { name: a.result_type, desc: '' };
    const typeColor = typeInfo.color || '#6366f1';   // สีตามบ้านเดียวกับหน้าจอ
    const fullName = `${std.prefix || ''}${std.first_name} ${std.last_name}`;
    const logoUrl = si.logo_url || 'https://i.ibb.co/94wLv5v/WRK-PNG-200px.png';
    const schoolName = si.school_name || 'โรงเรียน';

    let dimRows = '';
    for (const dim of MBTI_DIMENSIONS) {
        const L = a[`score_${dim.left.toLowerCase()}`] || 0;
        const R = a[`score_${dim.right.toLowerCase()}`] || 0;
        const total = L + R;
        const Lpct = total > 0 ? Math.round((L / total) * 100) : 50;
        const Rpct = 100 - Lpct;
        dimRows += `
            <tr>
                <td style="text-align:left; font-weight:600;">${dim.label}</td>
                <td style="text-align:center;">${dim.left} · ${Lpct}%</td>
                <td style="text-align:center;">${dim.right} · ${Rpct}%</td>
                <td style="text-align:center; font-weight:700;">${L >= R ? dim.left : dim.right}</td>
            </tr>
        `;
    }

    const dateStr = new Date(a.completed_at || new Date()).toLocaleDateString('th-TH', {
        year: 'numeric', month: 'long', day: 'numeric'
    });

    const css = `
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: Sarabun, Anuphan, sans-serif; padding: 10mm; font-size: 12px; color: #1e293b; }
        .header { border-bottom: 2px solid #312e81; padding-bottom: 8px; margin-bottom: 12px; }
        .type-badge { display: inline-block; padding: 12px 24px; background: linear-gradient(135deg, ${typeColor}, ${typeColor}CC); color: white; border-radius: 12px; font-size: 32px; font-weight: 900; letter-spacing: 2px; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 11px; }
        th { background: #312e81; color: white; font-size: 10px; }
        .footer { margin-top: 12px; text-align: center; font-size: 9px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 6px; }
    `;

    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${css}</style></head><body>
        <div class="header">
            <table style="border:none;"><tr>
                <td style="border:none; width:60px;"><img src="${logoUrl}" width="48" height="48"></td>
                <td style="border:none;">
                    <div style="font-size:16px; font-weight:900; color:#312e81;">${schoolName}</div>
                    <div style="font-size:11px; color:#475569;">รายงานผลการประเมิน MBTI</div>
                </td>
                <td style="border:none; text-align:right; font-size:10px; line-height:1.6;">
                    <div><b>ภาคเรียนที่ ${a.semester} ปีการศึกษา ${a.academic_year}</b></div>
                    <div>ครูที่ปรึกษา: ${opts.adviser1}${opts.adviser2 && opts.adviser2 !== '-' ? ' / '+opts.adviser2 : ''}</div>
                    <div>วันที่ประเมิน: ${dateStr}</div>
                </td>
            </tr></table>
        </div>

        <div style="text-align:center; padding:16px; background:#f8fafc; border-radius:10px; margin-bottom:14px;">
            <div class="type-badge">${a.result_type}</div>
            <div style="font-size:18px; font-weight:800; margin-top:10px; color:#1e293b;">
                ${typeInfo.emoji || '🧠'} ${typeInfo.name}
            </div>
            <div style="font-size:11px; color:#64748b; margin-top:6px; max-width:500px; margin-left:auto; margin-right:auto;">
                ${typeInfo.desc || ''}
            </div>
        </div>

        <table style="border:1px solid #e2e8f0; margin-bottom:12px;">
            <tr>
                <td style="border:none; padding:8px;"><b>ชื่อ-สกุล:</b> ${fullName}</td>
                <td style="border:none; padding:8px;"><b>เลขประจำตัว:</b> ${std.student_id_card || '-'}</td>
            </tr>
            <tr>
                <td style="border:none; padding:8px;"><b>ชั้น:</b> ม.${opts.gradeLevel} / ${opts.roomNumber}</td>
                <td style="border:none; padding:8px;"><b>เลขที่:</b> ${opts.studentNumber}</td>
            </tr>
        </table>

        <h3 style="font-size:13px; color:#312e81; margin-bottom:8px;">📊 ผลคะแนน 4 มิติ</h3>
        <table>
            <thead><tr>
                <th style="text-align:left;">มิติ</th>
                <th style="width:20%;">ด้านซ้าย</th>
                <th style="width:20%;">ด้านขวา</th>
                <th style="width:15%;">ผลลัพธ์</th>
            </tr></thead>
            <tbody>${dimRows}</tbody>
        </table>

        <div class="footer">ระบบ WRK School Management System | MBTI 60 ข้อ | พิมพ์วันที่ ${new Date().toLocaleDateString('th-TH')}</div>
    </body></html>`;
}

async function logout() {
    const r = await Swal.fire({ title: 'ออกจากระบบ?', icon: 'question', showCancelButton: true,
        cancelButtonText: 'ยกเลิก', confirmButtonText: 'ออกจากระบบ' });
    if (r.isConfirmed) {
        await db.auth.signOut();
        window.location.replace('login.html');
    }
}