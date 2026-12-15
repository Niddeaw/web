/**
 * mbti_data.js — ข้อมูลแบบประเมิน MBTI 60 ข้อ
 * 4 มิติ × 15 ข้อ, Likert 5 ระดับ, มี reverse scoring
 */
const MBTI_DELAY_DEFAULT = 8;

// 4 มิติหลัก
const MBTI_DIMENSIONS = [
    { key: 'EI', label: 'พลังงาน (E/I)', left: 'E', right: 'I',
      leftLabel: 'เปิดเผย (Extraversion)', rightLabel: 'เก็บตัว (Introversion)',
      color: '#6366f1' },
    { key: 'SN', label: 'การรับรู้ (S/N)', left: 'S', right: 'N',
      leftLabel: 'รูปธรรม (Sensing)', rightLabel: 'นามธรรม (iNtuition)',
      color: '#10b981' },
    { key: 'TF', label: 'การตัดสินใจ (T/F)', left: 'T', right: 'F',
      leftLabel: 'เหตุผล (Thinking)', rightLabel: 'ความรู้สึก (Feeling)',
      color: '#0ea5e9' },
    { key: 'JP', label: 'รูปแบบชีวิต (J/P)', left: 'J', right: 'P',
      leftLabel: 'วางแผน (Judging)', rightLabel: 'ยืดหยุ่น (Perceiving)',
      color: '#f59e0b' }
];

// ตัวเลือก Likert 5 ระดับ
const MBTI_CHOICES = [
    { value: 1, label: 'ไม่เห็นด้วยอย่างยิ่ง', short: 'ไม่เห็นด้วยอย่างยิ่ง', color: '#ef4444' },
    { value: 2, label: 'ไม่เห็นด้วย', short: 'ไม่เห็นด้วย', color: '#f59e0b' },
    { value: 3, label: 'เฉยๆ', short: 'เฉยๆ', color: '#3b82f6' },
    { value: 4, label: 'เห็นด้วย', short: 'เห็นด้วย', color: '#8b5cf6' },
    { value: 5, label: 'เห็นด้วยอย่างยิ่ง', short: 'เห็นด้วยอย่างยิ่ง', color: '#22c55e' }
];

// 60 ข้อ: 15 ข้อ/มิติ — แบ่งเป็น 8 ข้อตรง + 7 ข้อกลับ
// scoring: ถ้าตอบด้าน pole ตรง = ค่าที่ตอบ, ด้านตรงข้าม = 6-ค่า
const MBTI_QUESTIONS = [
    // ============ E / I (1-15) ============
    { q: 1,  dim: 'EI', pole: 'E', text: 'ฉันชอบเข้าสังคมและพบปะผู้คนใหม่ๆ' },
    { q: 2,  dim: 'EI', pole: 'E', text: 'ฉันรู้สึกมีพลังเมื่อได้พูดคุยกับคนอื่น' },
    { q: 3,  dim: 'EI', pole: 'E', text: 'ฉันมักจะเป็นคนเริ่มบทสนทนาก่อน' },
    { q: 4,  dim: 'EI', pole: 'E', text: 'ฉันชอบกิจกรรมที่มีคนเยอะๆ' },
    { q: 5,  dim: 'EI', pole: 'E', text: 'ฉันชอบคิดออกมาดังๆ มากกว่าคิดในใจ' },
    { q: 6,  dim: 'EI', pole: 'E', text: 'ฉันชอบทำงานเป็นทีมมากกว่าทำคนเดียว' },
    { q: 7,  dim: 'EI', pole: 'E', text: 'ฉันรู้สึกสบายใจเมื่อได้เป็นจุดสนใจ' },
    { q: 8,  dim: 'EI', pole: 'E', text: 'ฉันมีเพื่อนเยอะและชอบทำกิจกรรมร่วมกับผู้อื่น' },
    { q: 9,  dim: 'EI', pole: 'I', text: 'ฉันชอบอยู่คนเดียวเพื่อพักผ่อน' },
    { q: 10, dim: 'EI', pole: 'I', text: 'ฉันรู้สึกหมดพลังงานหลังเข้าสังคมเป็นเวลานาน' },
    { q: 11, dim: 'EI', pole: 'I', text: 'ฉันชอบคิดก่อนพูดเสมอ' },
    { q: 12, dim: 'EI', pole: 'I', text: 'ฉันชอบทำงานคนเดียวมากกว่าทำงานเป็นทีม' },
    { q: 13, dim: 'EI', pole: 'I', text: 'ฉันไม่ค่อยชอบการรวมกลุ่มที่มีคนเยอะ' },
    { q: 14, dim: 'EI', pole: 'I', text: 'ฉันต้องใช้เวลาส่วนตัวเพื่อเติมพลังงาน' },
    { q: 15, dim: 'EI', pole: 'I', text: 'ฉันมักจะสังเกตก่อนที่จะเข้าร่วมกิจกรรม' },

    // ============ S / N (16-30) ============
    { q: 16, dim: 'SN', pole: 'S', text: 'ฉันให้ความสำคัญกับข้อเท็จจริงและรายละเอียด' },
    { q: 17, dim: 'SN', pole: 'S', text: 'ฉันชอบเรียนรู้จากประสบการณ์ตรง' },
    { q: 18, dim: 'SN', pole: 'S', text: 'ฉันทำตามขั้นตอนที่ชัดเจนและเป็นระบบ' },
    { q: 19, dim: 'SN', pole: 'S', text: 'ฉันให้ความสำคัญกับปัจจุบันมากกว่าอนาคต' },
    { q: 20, dim: 'SN', pole: 'S', text: 'ฉันชอบงานที่ต้องใช้ทักษะที่มีอยู่จริง' },
    { q: 21, dim: 'SN', pole: 'S', text: 'ฉันไว้ใจข้อมูลจากประสาทสัมผัสของตัวเอง' },
    { q: 22, dim: 'SN', pole: 'S', text: 'ฉันมักจะพูดถึงสิ่งที่เป็นรูปธรรม' },
    { q: 23, dim: 'SN', pole: 'S', text: 'ฉันทำงานได้ดีเมื่อมีตัวอย่างหรือแนวทางชัดเจน' },
    { q: 24, dim: 'SN', pole: 'N', text: 'ฉันชอบคิดถึงความเป็นไปได้ในอนาคต' },
    { q: 25, dim: 'SN', pole: 'N', text: 'ฉันชอบจินตนาการและความคิดสร้างสรรค์' },
    { q: 26, dim: 'SN', pole: 'N', text: 'ฉันมักจะมองภาพรวมมากกว่ารายละเอียด' },
    { q: 27, dim: 'SN', pole: 'N', text: 'ฉันชอบคิดค้นไอเดียใหม่ๆ อยู่เสมอ' },
    { q: 28, dim: 'SN', pole: 'N', text: 'ฉันเชื่อสัญชาตญาณของตัวเอง' },
    { q: 29, dim: 'SN', pole: 'N', text: 'ฉันชอบพูดคุยเรื่องนามธรรมและแนวคิด' },
    { q: 30, dim: 'SN', pole: 'N', text: 'ฉันชอบแก้ปัญหาด้วยวิธีใหม่ๆ ที่ไม่เหมือนใคร' },

    // ============ T / F (31-45) ============
    { q: 31, dim: 'TF', pole: 'T', text: 'ฉันตัดสินใจโดยใช้เหตุผลและตรรกะ' },
    { q: 32, dim: 'TF', pole: 'T', text: 'ฉันให้ความสำคัญกับความถูกต้องมากกว่าความรู้สึก' },
    { q: 33, dim: 'TF', pole: 'T', text: 'ฉันชอบวิเคราะห์ปัญหาอย่างเป็นกลาง' },
    { q: 34, dim: 'TF', pole: 'T', text: 'ฉันสามารถวิจารณ์ผู้อื่นได้โดยไม่รู้สึกแย่' },
    { q: 35, dim: 'TF', pole: 'T', text: 'ฉันให้ความสำคัญกับประสิทธิภาพและผลลัพธ์' },
    { q: 36, dim: 'TF', pole: 'T', text: 'ฉันเชื่อว่าความจริงสำคัญกว่าความรู้สึก' },
    { q: 37, dim: 'TF', pole: 'T', text: 'ฉันมักจะหาข้อผิดพลาดในงานเพื่อปรับปรุง' },
    { q: 38, dim: 'TF', pole: 'T', text: 'ฉันตัดสินใจได้ง่ายเมื่อมีข้อมูลเพียงพอ' },
    { q: 39, dim: 'TF', pole: 'F', text: 'ฉันให้ความสำคัญกับความรู้สึกของผู้อื่น' },
    { q: 40, dim: 'TF', pole: 'F', text: 'ฉันตัดสินใจโดยคำนึงถึงผลกระทบต่อความรู้สึกคนอื่น' },
    { q: 41, dim: 'TF', pole: 'F', text: 'ฉันชอบช่วยเหลือและให้กำลังใจผู้อื่น' },
    { q: 42, dim: 'TF', pole: 'F', text: 'ฉันใส่ใจบรรยากาศและความสัมพันธ์ในทีม' },
    { q: 43, dim: 'TF', pole: 'F', text: 'ฉันมักจะเห็นอกเห็นใจผู้อื่น' },
    { q: 44, dim: 'TF', pole: 'F', text: 'ฉันให้ความสำคัญกับความกลมเกลียวในทีม' },
    { q: 45, dim: 'TF', pole: 'F', text: 'ฉันเชื่อว่าความรู้สึกสำคัญไม่แพ้เหตุผล' },

    // ============ J / P (46-60) ============
    { q: 46, dim: 'JP', pole: 'J', text: 'ฉันชอบวางแผนและจัดตารางเวลาล่วงหน้า' },
    { q: 47, dim: 'JP', pole: 'J', text: 'ฉันรู้สึกไม่สบายใจเมื่อไม่มีกำหนดการชัดเจน' },
    { q: 48, dim: 'JP', pole: 'J', text: 'ฉันชอบทำงานให้เสร็จก่อนกำหนด' },
    { q: 49, dim: 'JP', pole: 'J', text: 'ฉันชอบตัดสินใจให้เด็ดขาด' },
    { q: 50, dim: 'JP', pole: 'J', text: 'ฉันชอบมีระเบียบและจัดของเป็นที่เป็นทาง' },
    { q: 51, dim: 'JP', pole: 'J', text: 'ฉันทำงานตามแผนที่วางไว้อย่างเคร่งครัด' },
    { q: 52, dim: 'JP', pole: 'J', text: 'ฉันรู้สึกดีเมื่อทุกอย่างเสร็จตามกำหนด' },
    { q: 53, dim: 'JP', pole: 'J', text: 'ฉันชอบความชัดเจนและความเป็นระบบ' },
    { q: 54, dim: 'JP', pole: 'P', text: 'ฉันชอบความยืดหยุ่นและปรับตัวได้ง่าย' },
    { q: 55, dim: 'JP', pole: 'P', text: 'ฉันชอบทำงานแบบสบายๆ ไม่กดดันตัวเอง' },
    { q: 56, dim: 'JP', pole: 'P', text: 'ฉันเปิดรับทางเลือกใหม่ๆ อยู่เสมอ' },
    { q: 57, dim: 'JP', pole: 'P', text: 'ฉันชอบตัดสินใจเมื่อถึงเวลาจริงๆ' },
    { q: 58, dim: 'JP', pole: 'P', text: 'ฉันไม่ค่อยกังวลเรื่องกำหนดส่ง' },
    { q: 59, dim: 'JP', pole: 'P', text: 'ฉันชอบทำอะไรตามใจนึก แบบไม่ได้วางแผนล่วงหน้า' },
    { q: 60, dim: 'JP', pole: 'P', text: 'ฉันปรับแผนได้ง่ายเมื่อสถานการณ์เปลี่ยน' }
];

// ── บ้านบุคลิกภาพ (จัดกลุ่ม 16 ไทป์เป็น 4 บ้าน) ──
const MBTI_HOUSES = {
    purple: { name: 'บ้านม่วง',  traits: 'N+T', color: '#7e22ce', types: ['INTJ', 'INTP', 'ENTJ', 'ENTP'] },
    yellow: { name: 'บ้านเหลือง', traits: 'S+P', color: '#ca8a04', types: ['ISTP', 'ISFP', 'ESTP', 'ESFP'] },
    blue:   { name: 'บ้านฟ้า',   traits: 'S+J', color: '#0284c7', types: ['ISTJ', 'ISFJ', 'ESTJ', 'ESFJ'] },
    green:  { name: 'บ้านเขียว', traits: 'N+F', color: '#16a34a', types: ['INFJ', 'INFP', 'ENFJ', 'ENFP'] }
};

// 16 บุคลิกภาพ
const MBTI_TYPES = {
    INTJ: { name: 'นักวางแผนกลยุทธ์',    emoji: '♟️', house: 'purple', color: '#4c1d95', desc: 'คิดวิเคราะห์ลึกซึ้ง เป็นอิสระ ชอบวางแผนระยะยาว มีวิสัยทัศน์ชัดเจน' },
    INTP: { name: 'นักคิดวิเคราะห์',      emoji: '🔬', house: 'purple', color: '#6d28d9', desc: 'ชอบวิเคราะห์เชิงตรรกะ อยากรู้อยากเห็นทางปัญญา ชอบแก้ปัญหาซับซ้อน' },
    ENTJ: { name: 'ผู้บัญชาการ',          emoji: '👑', house: 'purple', color: '#7e22ce', desc: 'มั่นใจ เป็นผู้นำโดยธรรมชาติ กล้าตัดสินใจ เด็ดขาด มุ่งผลลัพธ์' },
    ENTP: { name: 'นักโต้แย้ง',            emoji: '⚡', house: 'purple', color: '#9333ea', desc: 'คิดเร็ว ชอบความท้าทาย สร้างสรรค์ ชอบอภิปรายหาเหตุผล' },
    INFJ: { name: 'ผู้ให้คำปรึกษา',        emoji: '🌙', house: 'green', color: '#166534', desc: 'เห็นอกเห็นใจ มีอุดมการณ์ ลึกซึ้ง เข้าใจความรู้สึกผู้อื่นได้ดี' },
    INFP: { name: 'ผู้ไกล่เกลี่ย',          emoji: '🕊️', house: 'green', color: '#15803d', desc: 'อ่อนโยน มีอุดมคติ ซื่อสัตย์ต่อตัวเอง คิดถึงคุณค่าภายใน' },
    ENFJ: { name: 'ผู้สร้างแรงบันดาลใจ',   emoji: '🌟', house: 'green', color: '#047857', desc: 'เข้าใจผู้อื่น เป็นผู้นำที่มีเสน่ห์ ชอบสร้างแรงบันดาลใจ' },
    ENFP: { name: 'นักสำรวจความคิด',      emoji: '🎨', house: 'green', color: '#16a34a', desc: 'กระตือรือร้น สร้างสรรค์ เข้ากับคนง่าย เปิดรับประสบการณ์ใหม่' },
    ISTJ: { name: 'ผู้ตรวจสอบ',           emoji: '📋', house: 'blue', color: '#075985', desc: 'รับผิดชอบ ละเอียดรอบคอบ มีระเบียบ ยึดหลักการและข้อเท็จจริง' },
    ISFJ: { name: 'ผู้ปกป้อง',             emoji: '🛡️', house: 'blue', color: '#0369a1', desc: 'ใจดี ซื่อสัตย์ คอยดูแลผู้อื่น รักความสงบและมั่นคง' },
    ESTJ: { name: 'ผู้บริหาร',             emoji: '📊', house: 'blue', color: '#0284c7', desc: 'มีระเบียบ เป็นผู้นำ จริงจัง ชอบความชัดเจนและมีประสิทธิภาพ' },
    ESFJ: { name: 'ผู้ดูแล',               emoji: '💝', house: 'blue', color: '#0e7490', desc: 'เอาใจใส่ ชอบช่วยเหลือ เข้ากับคนง่าย ใส่ใจความสัมพันธ์' },
    ISTP: { name: 'ช่างฝีมือ',              emoji: '🔧', house: 'yellow', color: '#854d0e', desc: 'ปรับตัวได้ ชอบแก้ปัญหา ลงมือทำจริง สงบและมีเหตุผล' },
    ISFP: { name: 'ศิลปิน',                 emoji: '🎭', house: 'yellow', color: '#a16207', desc: 'อ่อนโยน รักอิสระ ชอบศิลปะและความงาม ใช้ชีวิตตามใจตัวเอง' },
    ESTP: { name: 'นักผจญภัย',            emoji: '🏄', house: 'yellow', color: '#b45309', desc: 'กล้าเสี่ยง ชอบแอคชั่น ใช้ประสาทสัมผัส ตื่นเต้นตลอดเวลา' },
    ESFP: { name: 'ผู้แสดง',                emoji: '🎤', house: 'yellow', color: '#ca8a04', desc: 'สนุกสนาน ร่าเริง ชอบเป็นจุดสนใจ ใช้ชีวิตเรียบง่าย' }
};

// ==========================================================
// Scoring
// ==========================================================
const _MBTI_OPP = { E:'I', I:'E', S:'N', N:'S', T:'F', F:'T', J:'P', P:'J' };

function calcScoreMBTI(answers) {
    const scores = { E:0, I:0, S:0, N:0, T:0, F:0, J:0, P:0 };
    for (const q of MBTI_QUESTIONS) {
        const raw = answers[`q${q.q}`];
        if (raw === undefined || raw === null || raw === '') continue;
        const v = Number(raw);
        scores[q.pole] += v;
        scores[_MBTI_OPP[q.pole]] += (6 - v);
    }

    const resultType =
        (scores.E >= scores.I ? 'E' : 'I') +
        (scores.S >= scores.N ? 'S' : 'N') +
        (scores.T >= scores.F ? 'T' : 'F') +
        (scores.J >= scores.P ? 'J' : 'P');

    // ความแรงของแต่ละมิติ (%)
    const dims = {};
    for (const dim of MBTI_DIMENSIONS) {
        const L = scores[dim.left];
        const R = scores[dim.right];
        const total = L + R;
        const Lpct = total > 0 ? Math.round((L / total) * 100) : 50;
        const Rpct = 100 - Lpct;
        const diff = Math.abs(Lpct - Rpct);
        let level;
        if (diff < 10) level = 'ก้ำกึ่ง';
        else if (diff < 25) level = 'ค่อนข้างชัดเจน';
        else if (diff < 50) level = 'ชัดเจน';
        else level = 'ชัดเจนมาก';
        dims[dim.key] = {
            left: dim.left, right: dim.right,
            leftScore: L, rightScore: R,
            leftPct: Lpct, rightPct: Rpct,
            dominant: L >= R ? dim.left : dim.right,
            level
        };
    }

    return { scores, resultType, dims, type: MBTI_TYPES[resultType] || null };
}

function buildAssessmentPayloadMBTI(studentId, classroomId, academicYear, semester, answers, recorderId = null) {
    const r = calcScoreMBTI(answers);
    return {
        student_id: studentId,
        classroom_id: classroomId,
        academic_year: academicYear,
        semester: semester,
        answers: answers,
        score_e: r.scores.E, score_i: r.scores.I,
        score_s: r.scores.S, score_n: r.scores.N,
        score_t: r.scores.T, score_f: r.scores.F,
        score_j: r.scores.J, score_p: r.scores.P,
        result_type: r.resultType,
        completed_at: new Date().toISOString(),
        recorder_id: recorderId
    };
}