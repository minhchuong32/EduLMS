/**
 * Seed dữ liệu mẫu Giáo viên (Teachers)
 * File: edulms-backend/src/seeds/teachers.seed.js
 *
 * - Giữ nguyên GV001..GV009 tương thích với seed.js gốc
 * - Bổ sung GV010..GV027 (tổng 27 giáo viên — 3 GV mỗi tổ bộ môn)
 *   để đáp ứng 15 lớp học x 12 môn = 180 phân công, xếp TKB tự động không nghẽn lịch.
 * - Cơ chế Idempotent (upsert theo userCode).
 */

const User = require("../models/User");

/* ============================================================================
   HẰNG SỐ CẤU HÌNH SEED GIÁO VIÊN
============================================================================ */
const TEACHER_ROLE = "teacher";

const TEACHERS_DATA = [
  // Tổ Toán (3 GV)
  { userCode: "GV001", email: "teacher1@edulms.test", fullName: "Thầy Nguyễn Văn Toán", phone: "0902000001", department: "Toán" },
  { userCode: "GV010", email: "teacher10@edulms.test", fullName: "Cô Nguyễn Thị Hằng", phone: "0902000010", department: "Toán" },
  { userCode: "GV019", email: "teacher19@edulms.test", fullName: "Thầy Trần Minh Hải", phone: "0902000019", department: "Toán" },

  // Tổ Ngữ văn (3 GV)
  { userCode: "GV002", email: "teacher2@edulms.test", fullName: "Cô Trần Thị Văn", phone: "0902000002", department: "Ngữ văn" },
  { userCode: "GV011", email: "teacher11@edulms.test", fullName: "Thầy Lê Minh Tuấn", phone: "0902000011", department: "Ngữ văn" },
  { userCode: "GV020", email: "teacher20@edulms.test", fullName: "Cô Phạm Ngọc Mai", phone: "0902000020", department: "Ngữ văn" },

  // Tổ Tiếng Anh (3 GV)
  { userCode: "GV003", email: "teacher3@edulms.test", fullName: "Thầy Lê Văn Anh", phone: "0902000003", department: "Tiếng Anh" },
  { userCode: "GV012", email: "teacher12@edulms.test", fullName: "Cô Phạm Thu Hương", phone: "0902000012", department: "Tiếng Anh" },
  { userCode: "GV021", email: "teacher21@edulms.test", fullName: "Thầy Nguyễn Quốc Bảo", phone: "0902000021", department: "Tiếng Anh" },

  // Tổ Vật lí (3 GV)
  { userCode: "GV004", email: "teacher4@edulms.test", fullName: "Cô Phạm Thị Lý", phone: "0902000004", department: "Vật lí" },
  { userCode: "GV013", email: "teacher13@edulms.test", fullName: "Thầy Võ Hoàng Nam", phone: "0902000013", department: "Vật lí" },
  { userCode: "GV022", email: "teacher22@edulms.test", fullName: "Cô Đặng Thị Tuyết", phone: "0902000022", department: "Vật lí" },

  // Tổ Hóa học (3 GV)
  { userCode: "GV005", email: "teacher5@edulms.test", fullName: "Thầy Hoàng Văn Hóa", phone: "0902000005", department: "Hóa học" },
  { userCode: "GV014", email: "teacher14@edulms.test", fullName: "Cô Đinh Thị Lan", phone: "0902000014", department: "Hóa học" },
  { userCode: "GV023", email: "teacher23@edulms.test", fullName: "Thầy Vũ Thành Đạt", phone: "0902000023", department: "Hóa học" },

  // Tổ Sinh học (3 GV)
  { userCode: "GV006", email: "teacher6@edulms.test", fullName: "Cô Vũ Thị Sinh", phone: "0902000006", department: "Sinh học" },
  { userCode: "GV015", email: "teacher15@edulms.test", fullName: "Thầy Bùi Quang Huy", phone: "0902000015", department: "Sinh học" },
  { userCode: "GV024", email: "teacher24@edulms.test", fullName: "Cô Hồ Thị Phương", phone: "0902000024", department: "Sinh học" },

  // Tổ Lịch sử / GDCD (3 GV)
  { userCode: "GV007", email: "teacher7@edulms.test", fullName: "Thầy Đỗ Văn Sử", phone: "0902000007", department: "Lịch sử / GDCD" },
  { userCode: "GV016", email: "teacher16@edulms.test", fullName: "Cô Huỳnh Ngọc Ánh", phone: "0902000016", department: "Lịch sử / GDCD" },
  { userCode: "GV025", email: "teacher25@edulms.test", fullName: "Thầy Ngô Đức Thịnh", phone: "0902000025", department: "Lịch sử / GDCD" },

  // Tổ Địa lí / GDTC (3 GV)
  { userCode: "GV008", email: "teacher8@edulms.test", fullName: "Cô Bùi Thị Địa", phone: "0902000008", department: "Địa lí / GDTC" },
  { userCode: "GV017", email: "teacher17@edulms.test", fullName: "Thầy Đặng Thành Long", phone: "0902000017", department: "Địa lí / GDTC" },
  { userCode: "GV026", email: "teacher26@edulms.test", fullName: "Cô Trịnh Minh Châu", phone: "0902000026", department: "Địa lí / GDTC" },

  // Tổ Tin học / QP (3 GV)
  { userCode: "GV009", email: "teacher9@edulms.test", fullName: "Thầy Ngô Văn Tin", phone: "0902000009", department: "Tin học / QP" },
  { userCode: "GV018", email: "teacher18@edulms.test", fullName: "Thầy Phan Quốc Việt", phone: "0902000018", department: "Tin học / QP" },
  { userCode: "GV027", email: "teacher27@edulms.test", fullName: "Thầy Lý Hoàng Khang", phone: "0902000027", department: "Tin học / QP" },
];

/**
 * Seed danh sách giáo viên (idempotent upsert theo userCode)
 * @param {object} options
 * @param {string} options.passwordHash - Mật khẩu đã băm bằng bcrypt
 * @returns {Promise<Map<string, object>>} Map<userCode, UserDoc>
 */
async function seedTeachers({ passwordHash }) {
  const teacherMap = new Map();

  for (const t of TEACHERS_DATA) {
    const doc = await User.findOneAndUpdate(
      { userCode: t.userCode },
      {
        $set: {
          email: t.email,
          fullName: t.fullName,
          role: TEACHER_ROLE,
          phone: t.phone,
          className: null,
          isActivated: true,
        },
        $setOnInsert: {
          password: passwordHash,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    teacherMap.set(t.userCode, doc);
  }

  return teacherMap;
}

module.exports = {
  TEACHERS_DATA,
  seedTeachers,
};
