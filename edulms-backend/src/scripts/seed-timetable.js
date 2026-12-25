/**
 * Script điều phối Seed dữ liệu riêng cho phân hệ Thời khóa biểu
 * File: edulms-backend/src/scripts/seed-timetable.js
 *
 * Thứ tự chạy:
 *   1. teachers.seed.js             (Giáo viên GV001..GV018)
 *   2. classes.seed.js              (Khối, 12 Môn học, 7 Lớp học)
 *   3. students.seed.js             (35 Học sinh phân bổ đều 7 lớp)
 *   4. teaching-assignments.seed.js (84 Phân công giảng dạy cân bằng)
 *   5. timetable.seed.js            (Thời khóa biểu tự động: 5 sáng + 5 chiều, 0 xung đột)
 *
 * Cờ hỗ trợ:
 *   --dry-run      : Kiểm tra dữ liệu & mô phỏng xếp TKB trong bộ nhớ, không ghi DB
 *   --only=<part>  : Chạy riêng 1 phần (teachers | classes | students | assignments | timetable)
 *   --no-replace   : Giữ nguyên tiết TKB cũ khi tạo bổ sung
 */

const path = require("path");
if (process.env.NODE_ENV !== "test") {
  require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });
}

const dns = require("node:dns");
if (process.env.DNS_SERVERS) {
  const servers = process.env.DNS_SERVERS.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (servers.length > 0) {
    dns.setServers(servers);
  }
}

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { assertSeedAllowed, assertSeedPasswordValid } = require("./seed");

const { TEACHERS_DATA, seedTeachers } = require("../seeds/teachers.seed");
const {
  ACADEMIC_YEAR,
  GRADES_DATA,
  SUBJECTS_DATA,
  CLASSES_DATA,
  seedGradesSubjectsClasses,
} = require("../seeds/classes.seed");
const { STUDENTS_DATA, seedStudents } = require("../seeds/students.seed");
const {
  TEACHING_ASSIGNMENTS_DATA,
  seedTeachingAssignments,
} = require("../seeds/teaching-assignments.seed");
const {
  TIMETABLE_SEED_CONFIG,
  runTimetableDryRun,
  seedTimetables,
} = require("../seeds/timetable.seed");

const getArgValue = (prefix) => {
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : "";
};

async function runTimetableSeedScript(options = {}) {
  const args = process.argv.slice(2);
  const isDryRun = Boolean(options.dryRun || args.includes("--dry-run"));
  const noReplace = Boolean(options.noReplace || args.includes("--no-replace"));
  const only = (options.only || getArgValue("--only=")).toLowerCase();

  const shouldRun = (part) => !only || only === part;

  if (isDryRun) {
    console.log("======================================================================");
    console.log("   DRY-RUN: SEED DỮ LIỆU PHÂN HỆ THỜI KHÓA BIỂU (KHÔNG GHI DB)");
    console.log("======================================================================");
    console.log(`- Giáo viên:            ${TEACHERS_DATA.length} giáo viên (GV001..GV027)`);
    console.log(`- Khối học:             ${GRADES_DATA.length} khối`);
    console.log(`- Môn học:              ${SUBJECTS_DATA.length} môn`);
    console.log(`- Lớp học:              ${CLASSES_DATA.length} lớp (5 lớp/khối)`);
    console.log(`- Học sinh:             ${STUDENTS_DATA.length} học sinh (10 HS/lớp)`);
    console.log(`- Phân công giảng dạy:  ${TEACHING_ASSIGNMENTS_DATA.length} phân công`);

    const sim = runTimetableDryRun(TIMETABLE_SEED_CONFIG);
    console.log(
      `- Mô phỏng xếp TKB:     ${sim.totalScheduled} tiết đã xếp / ${sim.totalAssignments} phân công (tối đa ${sim.maxSlotsPerClass} tiết/lớp/tuần)`
    );
    console.log(`- Chưa xếp đủ:          ${sim.unscheduled.length} phân công`);
    if (sim.unscheduled.length > 0) {
      console.error("DANH SÁCH CHƯA XẾP ĐỦ:", sim.unscheduled);
      process.exit(1);
    }
    console.log("\n[DRY-RUN PASS] Dữ liệu hoàn chỉnh và xếp đủ 100% thời khóa biểu không xung đột!");
    return sim;
  }

  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  const seedPassword = options.password || process.env.SEED_PASSWORD || "";

  assertSeedAllowed(uri, process.env);
  if (shouldRun("teachers") || shouldRun("students")) {
    assertSeedPasswordValid(seedPassword);
  }

  await mongoose.connect(uri);
  try {
    const passwordHash = seedPassword ? await bcrypt.hash(seedPassword, 10) : "";

    let teacherMap = new Map();
    let classMap = new Map();
    let subjectMap = new Map();

    if (shouldRun("teachers")) {
      teacherMap = await seedTeachers({ passwordHash });
      console.log(`✓ [1/5] Đã seed ${teacherMap.size} giáo viên.`);
    }

    if (shouldRun("classes")) {
      const res = await seedGradesSubjectsClasses({ teacherMap });
      classMap = res.classMap;
      subjectMap = res.subjectMap;
      console.log(
        `✓ [2/5] Đã seed ${res.gradeMap.size} khối, ${subjectMap.size} môn, ${classMap.size} lớp.`
      );
    }

    if (shouldRun("students")) {
      const studentMap = await seedStudents({ passwordHash, classMap, academicYear: ACADEMIC_YEAR });
      console.log(`✓ [3/5] Đã seed ${studentMap.size} học sinh.`);
    }

    if (shouldRun("assignments")) {
      const taMap = await seedTeachingAssignments({ classMap, subjectMap, teacherMap });
      console.log(`✓ [4/5] Đã seed ${taMap.size} phân công giảng dạy.`);
    }

    if (shouldRun("timetable")) {
      const ttRes = await seedTimetables({ replaceExisting: !noReplace });
      console.log(
        `✓ [5/5] Đã tạo TKB tự động: ${ttRes.totalScheduled} tiết đã xếp, ${ttRes.unscheduled.length} phân công chưa xếp đủ.`
      );
    }

    console.log("\nHoàn tất seed phân hệ Thời khóa biểu!");
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  runTimetableSeedScript().catch((err) => {
    console.error("LỖI KHI CHẠY SEED-TIMETABLE:", err.message || err);
    process.exit(1);
  });
}

module.exports = { runTimetableSeedScript };
