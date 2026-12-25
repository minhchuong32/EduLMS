/**
 * Seed dữ liệu mẫu Học sinh (Students) & Lịch sử xếp lớp (ClassHistory)
 * File: edulms-backend/src/seeds/students.seed.js
 *
 * - Giữ nguyên HS001..HS010 tương thích với seed.js gốc
 * - Sinh đủ 10 học sinh mỗi lớp x 15 lớp = 150 học sinh (HS001..HS150),
 *   tất cả đã kích hoạt tài khoản với mật khẩu lấy từ SEED_PASSWORD trong .env.
 * - Cơ chế Idempotent (upsert theo userCode).
 */

const User = require("../models/User");
const Class = require("../models/Class");
const ClassHistory = require("../models/ClassHistory");
const { ACADEMIC_YEAR, CLASSES_DATA } = require("./classes.seed");

/* ============================================================================
   HẰNG SỐ CẤU HÌNH SEED HỌC SINH
============================================================================ */
const STUDENT_ROLE = "student";
const STUDENTS_PER_CLASS = 10;

// Danh sách học sinh gốc (tương thích với seed.js)
const BASE_STUDENTS = [
  { userCode: "HS001", email: "student1@edulms.test", fullName: "Nguyễn Văn An", phone: "0903000001", className: "10A1" },
  { userCode: "HS002", email: "student2@edulms.test", fullName: "Trần Thị Bình", phone: "0903000002", className: "10A1" },
  { userCode: "HS007", email: "student7@edulms.test", fullName: "Đặng Quốc Bảo", phone: "0903000007", className: "10A1" },
  { userCode: "HS008", email: "student8@edulms.test", fullName: "Lý Thanh Thảo", phone: "0903000008", className: "10A1" },
  { userCode: "HS003", email: "student3@edulms.test", fullName: "Lê Hoàng Cường", phone: "0903000003", className: "10A2" },
  { userCode: "HS009", email: "student9@edulms.test", fullName: "Phan Minh Khang", phone: "0903000009", className: "10A2" },
  { userCode: "HS004", email: "student4@edulms.test", fullName: "Phạm Ngọc Dung", phone: "0903000004", className: "11A1" },
  { userCode: "HS010", email: "student10@edulms.test", fullName: "Trịnh Gia Huy", phone: "0903000010", className: "11A1" },
  { userCode: "HS005", email: "student5@edulms.test", fullName: "Hoàng Minh Đức", phone: "0903000005", className: "11A2" },
  { userCode: "HS006", email: "student6@edulms.test", fullName: "Vũ Hải Yến", phone: "0903000006", className: "12A1" },
];

const LAST_NAMES = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const MIDDLE_NAMES = ["Văn", "Thị", "Minh", "Ngọc", "Hoàng", "Quốc", "Thanh", "Gia", "Đức", "Anh", "Thu", "Khánh"];
const FIRST_NAMES = ["An", "Bình", "Châu", "Dũng", "Giang", "Hà", "Hải", "Huy", "Khoa", "Linh", "Long", "Mai", "Nam", "Ngân", "Phong", "Quân", "Sơn", "Thảo", "Trang", "Uyên", "Vy", "Yến"];

function buildStudentsData() {
  const result = [...BASE_STUDENTS];
  const countByClass = new Map();
  for (const s of BASE_STUDENTS) {
    countByClass.set(s.className, (countByClass.get(s.className) || 0) + 1);
  }

  let nextNum = 11;
  for (const cls of CLASSES_DATA) {
    const existingCount = countByClass.get(cls.name) || 0;
    const toCreate = Math.max(0, STUDENTS_PER_CLASS - existingCount);
    for (let i = 0; i < toCreate; i++) {
      const code = `HS${String(nextNum).padStart(3, "0")}`;
      const ln = LAST_NAMES[(nextNum * 3) % LAST_NAMES.length];
      const mn = MIDDLE_NAMES[(nextNum * 5) % MIDDLE_NAMES.length];
      const fn = FIRST_NAMES[(nextNum * 7) % FIRST_NAMES.length];
      result.push({
        userCode: code,
        email: `student${nextNum}@edulms.test`,
        fullName: `${ln} ${mn} ${fn}`,
        phone: `0903${String(nextNum).padStart(6, "0")}`,
        className: cls.name,
      });
      nextNum++;
    }
  }
  return result;
}

const STUDENTS_DATA = buildStudentsData();

/**
 * Seed danh sách học sinh và gán lớp (idempotent upsert)
 * @param {object} options
 * @param {string} options.passwordHash - Mật khẩu đã băm bằng bcrypt (từ SEED_PASSWORD)
 * @param {Map<string, object>} [options.classMap] - Map<className, ClassDoc> (tùy chọn)
 * @param {string} [options.academicYear]
 * @returns {Promise<Map<string, object>>} Map<userCode, UserDoc>
 */
async function seedStudents({
  passwordHash,
  classMap = new Map(),
  academicYear = ACADEMIC_YEAR,
}) {
  const studentMap = new Map();
  const adminDoc = await User.findOne({ role: "admin" }).select("_id").lean();

  for (const s of STUDENTS_DATA) {
    let classDoc = classMap.get(s.className);
    if (!classDoc) {
      classDoc = await Class.findOne({
        name: s.className,
        academicYear,
        isDeleted: false,
      }).lean();
    }

    const doc = await User.findOneAndUpdate(
      { userCode: s.userCode },
      {
        $set: {
          email: s.email,
          fullName: s.fullName,
          role: STUDENT_ROLE,
          phone: s.phone,
          className: s.className,
          classRef: classDoc ? classDoc._id : null,
          isActivated: true,
        },
        $setOnInsert: {
          password: passwordHash,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    studentMap.set(s.userCode, doc);

    if (classDoc && adminDoc) {
      await ClassHistory.findOneAndUpdate(
        {
          student: doc._id,
          toClass: classDoc._id,
          action: "ASSIGN",
          academicYear,
        },
        {
          $setOnInsert: {
            fromClass: null,
            note: `Xếp học sinh vào lớp ${s.className} (seed)`,
            changedBy: adminDoc._id,
            changedAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );
    }
  }

  return studentMap;
}

module.exports = {
  STUDENTS_PER_CLASS,
  STUDENTS_DATA,
  seedStudents,
};
