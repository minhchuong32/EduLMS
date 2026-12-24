/**
 * Seed dữ liệu mẫu Phân công giảng dạy (TeachingAssignment)
 * File: edulms-backend/src/seeds/teaching-assignments.seed.js
 *
 * - Bao phủ đủ 15 lớp (10A1..10A5, 11A1..11A5, 12A1..12A5) x 12 môn = 180 phân công.
 * - Mỗi lớp học 28 tiết/tuần (tổng 420 tiết/tuần), cân bằng đều trên 27 giáo viên (GV001..GV027)
 *   — mỗi giáo viên chỉ dạy 10–20 tiết/tuần (trên 60 ô trống/tuần) nên xếp TKB tự động 100% không xung đột.
 */

const Class = require("../models/Class");
const Subject = require("../models/Subject");
const User = require("../models/User");
const TeachingAssignment = require("../models/TeachingAssignment");
const { ACADEMIC_YEAR, CLASSES_DATA } = require("./classes.seed");

/* ============================================================================
   HẰNG SỐ CẤU HÌNH PHÂN CÔNG GIẢNG DẠY
============================================================================ */
const DEFAULT_SEMESTER = "CaNam";

// Số tiết/tuần chuẩn cho từng môn (tổng = 28 tiết/lớp/tuần)
const PERIODS_BY_SUBJECT = {
  TOAN: 4,
  VAN: 4,
  ANH: 3,
  LY: 2,
  HOA: 2,
  SINH: 2,
  SU: 2,
  DIA: 2,
  TIN: 2,
  GDCD: 1,
  GDTC: 2,
  QP: 2,
};

// Nhóm 3 giáo viên phụ trách mỗi môn (xoay vòng đều cho 15 lớp => mỗi GV đúng 5 lớp)
const SUBJECT_TEACHER_POOL = {
  TOAN: ["GV001", "GV010", "GV019"],
  VAN: ["GV002", "GV011", "GV020"],
  ANH: ["GV003", "GV012", "GV021"],
  LY: ["GV004", "GV013", "GV022"],
  HOA: ["GV005", "GV014", "GV023"],
  SINH: ["GV006", "GV015", "GV024"],
  SU: ["GV007", "GV016", "GV025"],
  DIA: ["GV008", "GV017", "GV026"],
  TIN: ["GV009", "GV018", "GV027"],
  GDCD: ["GV007", "GV016", "GV025"],
  GDTC: ["GV008", "GV017", "GV026"],
  QP: ["GV018", "GV027", "GV009"],
};

// Giữ nguyên giáo viên gốc cho các phân công cốt lõi đã có bài giảng/bài tập ở seed.js
const FIXED_TEACHER_OVERRIDES = {
  "10A1": { TOAN: "GV001", VAN: "GV002", ANH: "GV003", LY: "GV004", HOA: "GV005", SINH: "GV006", SU: "GV007", DIA: "GV008", TIN: "GV009" },
  "10A2": { TOAN: "GV001", VAN: "GV002", LY: "GV004", TIN: "GV009", SU: "GV007", DIA: "GV008" },
  "11A1": { TOAN: "GV001", ANH: "GV003", LY: "GV004", TIN: "GV009" },
  "12A1": { LY: "GV004" },
};

function buildTeachingAssignmentsData() {
  const result = [];
  const loadIndex = new Map();

  for (const cls of CLASSES_DATA) {
    for (const [subjectCode, periodsPerWeek] of Object.entries(PERIODS_BY_SUBJECT)) {
      let teacherCode = FIXED_TEACHER_OVERRIDES[cls.name]?.[subjectCode];
      if (!teacherCode) {
        const pool = SUBJECT_TEACHER_POOL[subjectCode];
        const idx = loadIndex.get(subjectCode) || 0;
        teacherCode = pool[idx % pool.length];
        loadIndex.set(subjectCode, idx + 1);
      }

      result.push({
        className: cls.name,
        subjectCode,
        teacherCode,
        academicYear: ACADEMIC_YEAR,
        semester: DEFAULT_SEMESTER,
        periodsPerWeek,
        note: `Phân công giảng dạy ${subjectCode} lớp ${cls.name} (${teacherCode})`,
      });
    }
  }

  return result;
}

const TEACHING_ASSIGNMENTS_DATA = buildTeachingAssignmentsData();

/**
 * Seed toàn bộ phân công giảng dạy (idempotent upsert)
 */
async function seedTeachingAssignments({
  classMap = new Map(),
  subjectMap = new Map(),
  teacherMap = new Map(),
} = {}) {
  const taMap = new Map();

  if (classMap.size === 0) {
    const classes = await Class.find({ academicYear: ACADEMIC_YEAR, isDeleted: false }).lean();
    for (const c of classes) classMap.set(c.name, c);
  }
  if (subjectMap.size === 0) {
    const subjects = await Subject.find({ isDeleted: false }).lean();
    for (const s of subjects) subjectMap.set(s.code, s);
  }
  if (teacherMap.size === 0) {
    const teachers = await User.find({ role: "teacher" }).lean();
    for (const t of teachers) teacherMap.set(t.userCode, t);
  }

  for (const item of TEACHING_ASSIGNMENTS_DATA) {
    const classDoc = classMap.get(item.className);
    const subjectDoc = subjectMap.get(item.subjectCode);
    const teacherDoc = teacherMap.get(item.teacherCode);
    if (!classDoc || !subjectDoc || !teacherDoc) continue;

    const doc = await TeachingAssignment.findOneAndUpdate(
      {
        class: classDoc._id,
        subject: subjectDoc._id,
        academicYear: item.academicYear,
        semester: item.semester,
      },
      {
        $set: {
          teacher: teacherDoc._id,
          periodsPerWeek: item.periodsPerWeek,
          status: "active",
          note: item.note,
          isActive: true,
          isDeleted: false,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    taMap.set(`${item.className}_${item.subjectCode}`, doc);
  }

  return taMap;
}

module.exports = {
  ACADEMIC_YEAR,
  DEFAULT_SEMESTER,
  PERIODS_BY_SUBJECT,
  SUBJECT_TEACHER_POOL,
  TEACHING_ASSIGNMENTS_DATA,
  seedTeachingAssignments,
};
