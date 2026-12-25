/**
 * Seed dữ liệu mẫu Thời khóa biểu (Timetable)
 * File: edulms-backend/src/seeds/timetable.seed.js
 *
 * - Dùng trực tiếp thuật toán `autoGenerateTimetable` (đủ 5 tiết sáng + 5 tiết chiều)
 *   để sinh thời khóa biểu hoàn chỉnh từ bảng TeachingAssignment.
 * - Hỗ trợ hàm kiểm tra dry-run hoàn toàn trong bộ nhớ (xác minh 0 xung đột).
 */

const { autoGenerateTimetable, TIMETABLE_CONSTANTS } = require("../services/timetable.service");
const { TEACHING_ASSIGNMENTS_DATA, ACADEMIC_YEAR, DEFAULT_SEMESTER } = require("./teaching-assignments.seed");

/* ============================================================================
   HẰNG SỐ CẤU HÌNH SEED THỜI KHÓA BIỂU
============================================================================ */
const TIMETABLE_SEED_CONFIG = {
  academicYear: ACADEMIC_YEAR,
  semester: DEFAULT_SEMESTER,
  replaceExisting: true,
  includeAfternoon: true, // Đủ 5 tiết chiều (6-10)
  includeSaturday: true, // Thứ 2 -> Thứ 7
  maxPeriodsPerSession: TIMETABLE_CONSTANTS.DEFAULT_MAX_PERIODS_PER_SESSION,
  prioritySubjectCodes: TIMETABLE_CONSTANTS.DEFAULT_PRIORITY_SUBJECT_CODES,
};

/**
 * Kiểm tra hoàn toàn trong bộ nhớ rằng dữ liệu phân công có thể xếp đủ 100% không xung đột
 */
function runTimetableDryRun(config = TIMETABLE_SEED_CONFIG) {
  const prioritySet = new Set(
    (config.prioritySubjectCodes || []).map((c) => String(c).toUpperCase())
  );
  const maxDay = config.includeSaturday ? 7 : 6;
  const maxPeriod = config.includeAfternoon
    ? TIMETABLE_CONSTANTS.AFTERNOON_END_PERIOD
    : TIMETABLE_CONSTANTS.MORNING_END_PERIOD;
  const pairs = config.includeAfternoon
    ? [
        ...TIMETABLE_CONSTANTS.MORNING_DOUBLE_PERIOD_PAIRS,
        ...TIMETABLE_CONSTANTS.AFTERNOON_DOUBLE_PERIOD_PAIRS,
      ]
    : [...TIMETABLE_CONSTANTS.MORNING_DOUBLE_PERIOD_PAIRS];

  const doubleSlots = [];
  const singleSlots = [];
  for (let d = TIMETABLE_CONSTANTS.TIMETABLE_MIN_DAY; d <= maxDay; d++) {
    for (const [p1, p2] of pairs) doubleSlots.push({ dayOfWeek: d, p1, p2 });
    for (let p = TIMETABLE_CONSTANTS.MORNING_START_PERIOD; p <= maxPeriod; p++) {
      singleSlots.push({ dayOfWeek: d, p });
    }
  }

  const sorted = [...TEACHING_ASSIGNMENTS_DATA].sort((a, b) => {
    const pA = prioritySet.has(a.subjectCode) ? 0 : 1;
    const pB = prioritySet.has(b.subjectCode) ? 0 : 1;
    if (pA !== pB) return pA - pB;
    if (a.className !== b.className) return a.className.localeCompare(b.className);
    return a.subjectCode.localeCompare(b.subjectCode);
  });

  const occClass = new Set();
  const occTeacher = new Set();
  const sessCount = new Map();
  const sessionOf = (p) => (p <= TIMETABLE_CONSTANTS.MORNING_END_PERIOD ? 0 : 1);

  const isFree = (cls, tch, d, p) =>
    !occClass.has(`${cls}-${d}-${p}`) && !occTeacher.has(`${tch}-${d}-${p}`);
  const canSess = (cls, sub, d, p, add) =>
    (sessCount.get(`${cls}-${sub}-${d}-${sessionOf(p)}`) || 0) + add <=
    config.maxPeriodsPerSession;
  const mark = (cls, sub, tch, d, p) => {
    occClass.add(`${cls}-${d}-${p}`);
    occTeacher.add(`${tch}-${d}-${p}`);
    const k = `${cls}-${sub}-${d}-${sessionOf(p)}`;
    sessCount.set(k, (sessCount.get(k) || 0) + 1);
  };

  let totalScheduled = 0;
  const unscheduled = [];

  for (const ta of sorted) {
    let rem = ta.periodsPerWeek;
    if (prioritySet.has(ta.subjectCode) && rem >= 2) {
      for (const s of doubleSlots) {
        if (rem < 2) break;
        if (
          isFree(ta.className, ta.teacherCode, s.dayOfWeek, s.p1) &&
          isFree(ta.className, ta.teacherCode, s.dayOfWeek, s.p2) &&
          canSess(ta.className, ta.subjectCode, s.dayOfWeek, s.p1, 2)
        ) {
          mark(ta.className, ta.subjectCode, ta.teacherCode, s.dayOfWeek, s.p1);
          mark(ta.className, ta.subjectCode, ta.teacherCode, s.dayOfWeek, s.p2);
          rem -= 2;
          totalScheduled += 2;
        }
      }
    }
    for (const s of singleSlots) {
      if (rem <= 0) break;
      if (
        isFree(ta.className, ta.teacherCode, s.dayOfWeek, s.p) &&
        canSess(ta.className, ta.subjectCode, s.dayOfWeek, s.p, 1)
      ) {
        mark(ta.className, ta.subjectCode, ta.teacherCode, s.dayOfWeek, s.p);
        rem -= 1;
        totalScheduled += 1;
      }
    }
    if (rem > 0) {
      unscheduled.push({ ...ta, missingPeriods: rem });
    }
  }

  return {
    totalAssignments: sorted.length,
    totalScheduled,
    unscheduled,
    maxSlotsPerClass: (maxDay - TIMETABLE_CONSTANTS.TIMETABLE_MIN_DAY + 1) * maxPeriod,
  };
}

/**
 * Thực thi tạo Thời khóa biểu vào MongoDB bằng autoGenerateTimetable
 */
async function seedTimetables(overrides = {}) {
  const config = { ...TIMETABLE_SEED_CONFIG, ...overrides };
  return await autoGenerateTimetable(config);
}

module.exports = {
  TIMETABLE_SEED_CONFIG,
  runTimetableDryRun,
  seedTimetables,
};
