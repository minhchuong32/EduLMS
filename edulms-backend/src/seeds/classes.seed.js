/**
 * Seed dữ liệu mẫu Khối học (Grade), Môn học (Subject) và Lớp học (Class)
 * File: edulms-backend/src/seeds/classes.seed.js
 *
 * - Bao phủ 3 khối (10, 11, 12), 12 môn học (gồm QP cho tiết đôi ưu tiên),
 *   và 15 lớp học (mỗi khối 5 lớp: 10A1..10A5, 11A1..11A5, 12A1..12A5).
 * - Cơ chế Idempotent (upsert theo khóa tự nhiên).
 */

const Grade = require("../models/Grade");
const Subject = require("../models/Subject");
const Class = require("../models/Class");
const User = require("../models/User");

/* ============================================================================
   HẰNG SỐ CẤU HÌNH KHỐI - MÔN - LỚP
============================================================================ */
const ACADEMIC_YEAR = "2025-2026";
const CLASSES_PER_GRADE = 5;

const GRADES_DATA = [
  { level: 10, name: "Khối 10", description: "Khối lớp 10 THPT", isActive: true },
  { level: 11, name: "Khối 11", description: "Khối lớp 11 THPT", isActive: true },
  { level: 12, name: "Khối 12", description: "Khối lớp 12 THPT", isActive: true },
];

const SUBJECTS_DATA = [
  { code: "TOAN", name: "Toán học", periodsPerWeek: 4, description: "Môn Toán học THPT", isActive: true },
  { code: "VAN", name: "Ngữ văn", periodsPerWeek: 4, description: "Môn Ngữ văn THPT", isActive: true },
  { code: "ANH", name: "Tiếng Anh", periodsPerWeek: 3, description: "Môn Tiếng Anh THPT", isActive: true },
  { code: "LY", name: "Vật lí", periodsPerWeek: 2, description: "Môn Vật lí THPT", isActive: true },
  { code: "HOA", name: "Hóa học", periodsPerWeek: 2, description: "Môn Hóa học THPT", isActive: true },
  { code: "SINH", name: "Sinh học", periodsPerWeek: 2, description: "Môn Sinh học THPT", isActive: true },
  { code: "SU", name: "Lịch sử", periodsPerWeek: 2, description: "Môn Lịch sử THPT", isActive: true },
  { code: "DIA", name: "Địa lí", periodsPerWeek: 2, description: "Môn Địa lí THPT", isActive: true },
  { code: "TIN", name: "Tin học", periodsPerWeek: 2, description: "Môn Tin học ứng dụng", isActive: true },
  { code: "GDCD", name: "Giáo dục công dân", periodsPerWeek: 1, description: "Môn GDCD & Pháp luật", isActive: true },
  { code: "GDTC", name: "Giáo dục thể chất", periodsPerWeek: 2, description: "Môn Thể dục thể thao", isActive: true },
  { code: "QP", name: "Giáo dục quốc phòng", periodsPerWeek: 2, description: "Môn Giáo dục Quốc phòng & An ninh", isActive: true },
];

const CLASSES_DATA = [
  // Khối 10 (5 lớp)
  { name: "10A1", gradeLevel: 10, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV001", room: "P.101", capacity: 45, description: "Lớp chọn Khoa học Tự nhiên Khối 10" },
  { name: "10A2", gradeLevel: 10, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV002", room: "P.102", capacity: 45, description: "Lớp chọn Khoa học Xã hội Khối 10" },
  { name: "10A3", gradeLevel: 10, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV010", room: "P.103", capacity: 40, description: "Lớp cơ bản Khối 10" },
  { name: "10A4", gradeLevel: 10, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV012", room: "P.104", capacity: 40, description: "Lớp định hướng Tin học & Ngoại ngữ Khối 10" },
  { name: "10A5", gradeLevel: 10, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV013", room: "P.105", capacity: 40, description: "Lớp định hướng KHTN Khối 10" },

  // Khối 11 (5 lớp)
  { name: "11A1", gradeLevel: 11, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV003", room: "P.201", capacity: 42, description: "Lớp định hướng Ngoại ngữ & Tin học Khối 11" },
  { name: "11A2", gradeLevel: 11, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV005", room: "P.202", capacity: 42, description: "Lớp định hướng KHTN Khối 11" },
  { name: "11A3", gradeLevel: 11, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV014", room: "P.203", capacity: 40, description: "Lớp cơ bản Khối 11" },
  { name: "11A4", gradeLevel: 11, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV015", room: "P.204", capacity: 40, description: "Lớp định hướng KHXH Khối 11" },
  { name: "11A5", gradeLevel: 11, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV016", room: "P.205", capacity: 40, description: "Lớp định hướng Tự nhiên - Công nghệ Khối 11" },

  // Khối 12 (5 lớp)
  { name: "12A1", gradeLevel: 12, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV004", room: "P.301", capacity: 40, description: "Lớp trọng điểm ôn thi THPT Quốc gia" },
  { name: "12A2", gradeLevel: 12, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV011", room: "P.302", capacity: 40, description: "Lớp chuẩn bị thi TN THPT" },
  { name: "12A3", gradeLevel: 12, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV017", room: "P.303", capacity: 40, description: "Lớp định hướng KHXH Khối 12" },
  { name: "12A4", gradeLevel: 12, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV019", room: "P.304", capacity: 40, description: "Lớp định hướng Khối A Khối 12" },
  { name: "12A5", gradeLevel: 12, academicYear: ACADEMIC_YEAR, homeroomTeacherCode: "GV020", room: "P.305", capacity: 40, description: "Lớp định hướng Khối D Khối 12" },
];

/**
 * Seed Khối học, Môn học và Lớp học (idempotent upsert)
 * @param {object} options
 * @param {Map<string, object>} [options.teacherMap] - Map<userCode, UserDoc> (tùy chọn)
 * @returns {Promise<{gradeMap: Map, subjectMap: Map, classMap: Map}>}
 */
async function seedGradesSubjectsClasses({ teacherMap = new Map() } = {}) {
  const gradeMap = new Map();
  for (const g of GRADES_DATA) {
    const doc = await Grade.findOneAndUpdate(
      { level: g.level },
      { $set: { ...g, isDeleted: false } },
      { upsert: true, new: true, runValidators: true }
    );
    gradeMap.set(g.level, doc);
  }

  const subjectMap = new Map();
  for (const s of SUBJECTS_DATA) {
    const doc = await Subject.findOneAndUpdate(
      { code: s.code },
      { $set: { ...s, isDeleted: false } },
      { upsert: true, new: true, runValidators: true }
    );
    subjectMap.set(s.code, doc);
  }

  const classMap = new Map();
  for (const c of CLASSES_DATA) {
    const gradeDoc = gradeMap.get(c.gradeLevel);
    if (!gradeDoc) continue;

    let homeroomTeacher = null;
    if (c.homeroomTeacherCode) {
      const fromMap = teacherMap.get(c.homeroomTeacherCode);
      if (fromMap) {
        homeroomTeacher = fromMap._id;
      } else {
        const found = await User.findOne({ userCode: c.homeroomTeacherCode }).select("_id").lean();
        if (found) homeroomTeacher = found._id;
      }
    }

    const doc = await Class.findOneAndUpdate(
      { name: c.name, academicYear: c.academicYear },
      {
        $set: {
          grade: gradeDoc._id,
          homeroomTeacher,
          room: c.room,
          capacity: c.capacity,
          description: c.description,
          isActive: true,
          isDeleted: false,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    classMap.set(c.name, doc);
  }

  return { gradeMap, subjectMap, classMap };
}

module.exports = {
  ACADEMIC_YEAR,
  CLASSES_PER_GRADE,
  GRADES_DATA,
  SUBJECTS_DATA,
  CLASSES_DATA,
  seedGradesSubjectsClasses,
};
