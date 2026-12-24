const Timetable = require("../models/Timetable");
const TeachingAssignment = require("../models/TeachingAssignment");
const Class = require("../models/Class");
const Subject = require("../models/Subject");
const User = require("../models/User");

/* ============================================================================
   HẰNG SỐ CẤU HÌNH THỜI KHÓA BIỂU & TẠO LỊCH TỰ ĐỘNG (Dễ dàng tùy chỉnh)
============================================================================ */
// Phạm vi thứ trong tuần (2 = Thứ Hai, ..., 7 = Thứ Bảy, 8 = Chủ Nhật)
const TIMETABLE_MIN_DAY = 2;
const TIMETABLE_MAX_DAY = 8;
const AUTO_GEN_MAX_DAY_WITH_SATURDAY = 7; // Thứ Hai -> Thứ Bảy
const AUTO_GEN_MAX_DAY_WITHOUT_SATURDAY = 6; // Thứ Hai -> Thứ Sáu

// Phạm vi tiết học: Buổi sáng đủ 5 tiết (1-5), Buổi chiều đủ 5 tiết (6-10)
const MORNING_START_PERIOD = 1;
const MORNING_END_PERIOD = 5;
const AFTERNOON_START_PERIOD = 6;
const AFTERNOON_END_PERIOD = 10;

// Cặp tiết đôi liên tiếp ưu tiên (sáng: 1-2, 3-4, 4-5; chiều: 6-7, 8-9, 9-10)
const MORNING_DOUBLE_PERIOD_PAIRS = [
  [1, 2],
  [3, 4],
  [4, 5],
];
const AFTERNOON_DOUBLE_PERIOD_PAIRS = [
  [6, 7],
  [8, 9],
  [9, 10],
];

// Cấu hình mặc định cho thuật toán tạo thời khóa biểu tự động
const DEFAULT_ACADEMIC_YEAR = "2025-2026";
const DEFAULT_SEMESTER = "CaNam";
const DEFAULT_MAX_PERIODS_PER_SESSION = 2; // Tối đa số tiết/buổi cho 1 môn của 1 lớp
const DEFAULT_PRIORITY_SUBJECT_CODES = ["TIN", "QP", "TOAN", "VAN", "ANH", "AV"];
const DEFAULT_INCLUDE_AFTERNOON = true;
const DEFAULT_INCLUDE_SATURDAY = true;
const DEFAULT_REPLACE_EXISTING = true;

/**
 * Lấy danh sách các học kỳ có khả năng xung đột thời gian
 */
const getConflictingSemesters = (semester) => {
  if (semester === "CaNam") return ["HK1", "HK2", "CaNam"];
  return [semester, "CaNam"];
};

/**
 * Chuyển đổi mã thứ sang tên tiếng Việt
 */
const getDayLabel = (dayOfWeek) => {
  const day = Number(dayOfWeek);
  if (day === 8) return "Chủ Nhật";
  return `Thứ ${day}`;
};

/**
 * Định dạng lưới thời khóa biểu tuần (2D Grid: Thứ 2-8 x Tiết 1-10)
 */
const formatWeeklyGrid = (slots = []) => {
  const days = [2, 3, 4, 5, 6, 7, 8];
  const grid = {};

  days.forEach((day) => {
    grid[day] = {};
    for (let p = 1; p <= 10; p++) {
      grid[day][p] = null;
    }
  });

  slots.forEach((slot) => {
    const d = slot.dayOfWeek;
    const p = slot.period;
    if (!grid[d]) {
      grid[d] = {};
    }
    grid[d][p] = slot;
  });

  return grid;
};

/**
 * Kiểm tra xung đột lịch thời khóa biểu
 * 1. Trùng lịch của Giáo viên (Teacher Conflict): Cùng 1 thứ & tiết, giáo viên không thể dạy 2 lớp khác nhau
 * 2. Trùng lịch của Lớp học (Class Conflict): Cùng 1 thứ & tiết, lớp không thể học 2 môn khác nhau
 */
const checkTimetableConflict = async ({
  class: classId,
  teacher: teacherId,
  dayOfWeek,
  period,
  academicYear,
  semester = "CaNam",
  excludeId = null,
  excludeIds = null,
}) => {
  const conflictingSemesters = getConflictingSemesters(semester);
  const numDay = Number(dayOfWeek);
  const numPeriod = Number(period);

  const normalizedExcludeIds = Array.isArray(excludeIds)
    ? excludeIds.filter(Boolean)
    : excludeId
      ? [excludeId]
      : [];

  const baseFilter = {
    academicYear: academicYear?.trim(),
    semester: { $in: conflictingSemesters },
    dayOfWeek: numDay,
    period: numPeriod,
    isDeleted: false,
    ...(normalizedExcludeIds.length === 1
      ? { _id: { $ne: normalizedExcludeIds[0] } }
      : normalizedExcludeIds.length > 1
        ? { _id: { $nin: normalizedExcludeIds } }
        : {}),
  };

  // 1. Kiểm tra trùng tiết của Giáo viên
  if (teacherId) {
    const teacherConflict = await Timetable.findOne({
      ...baseFilter,
      teacher: teacherId,
    })
      .populate("class", "name")
      .populate("subject", "name")
      .populate("teacher", "fullName userCode")
      .lean();

    if (teacherConflict) {
      const teacherName = teacherConflict.teacher?.fullName || "Giáo viên";
      const className = teacherConflict.class?.name || "Lớp khác";
      const subjectName = teacherConflict.subject?.name || "Môn học";
      const dayLabel = getDayLabel(numDay);

      return {
        hasConflict: true,
        type: "TEACHER_PERIOD_CONFLICT",
        message: `Giáo viên ${teacherName} đã có lịch dạy lớp ${className} (môn ${subjectName}) vào ${dayLabel}, tiết ${numPeriod}!`,
        conflictSlot: teacherConflict,
      };
    }
  }

  // 2. Kiểm tra trùng tiết trong cùng một Lớp học
  if (classId) {
    const classConflict = await Timetable.findOne({
      ...baseFilter,
      class: classId,
    })
      .populate("class", "name")
      .populate("subject", "name")
      .populate("teacher", "fullName userCode")
      .lean();

    if (classConflict) {
      const className = classConflict.class?.name || "Lớp học";
      const subjectName = classConflict.subject?.name || "Môn học khác";
      const teacherName = classConflict.teacher?.fullName || "Giáo viên";
      const dayLabel = getDayLabel(numDay);

      return {
        hasConflict: true,
        type: "CLASS_PERIOD_CONFLICT",
        message: `Lớp ${className} đã có lịch học môn ${subjectName} (GV: ${teacherName}) vào ${dayLabel}, tiết ${numPeriod}!`,
        conflictSlot: classConflict,
      };
    }
  }

  return {
    hasConflict: false,
    type: null,
    message: null,
  };
};

/**
 * Xác thực tính hợp lệ của TeachingAssignment và đồng bộ thông tin
 */
const validateAndResolveAssignment = async ({
  teachingAssignment: assignmentId,
  class: classId,
  subject: subjectId,
  teacher: teacherId,
  academicYear,
  semester = "CaNam",
}) => {
  const conflictingSemesters = getConflictingSemesters(semester);

  let assignment;

  if (assignmentId) {
    assignment = await TeachingAssignment.findOne({
      _id: assignmentId,
      isDeleted: false,
    });

    if (!assignment) {
      const error = new Error("Phân công giảng dạy không tồn tại hoặc đã bị hủy!");
      error.statusCode = 404;
      throw error;
    }

    if (classId && String(assignment.class) !== String(classId)) {
      const error = new Error("Lớp học không khớp với thông tin trong phân công giảng dạy!");
      error.statusCode = 400;
      throw error;
    }

    if (subjectId && String(assignment.subject) !== String(subjectId)) {
      const error = new Error("Môn học không khớp với thông tin trong phân công giảng dạy!");
      error.statusCode = 400;
      throw error;
    }

    if (teacherId && String(assignment.teacher) !== String(teacherId)) {
      const error = new Error("Giáo viên không khớp với thông tin trong phân công giảng dạy!");
      error.statusCode = 400;
      throw error;
    }
  } else {
    if (!classId || !subjectId || !teacherId || !academicYear) {
      const error = new Error("Cần cung cấp đầy đủ Lớp, Môn học, Giáo viên và Năm học!");
      error.statusCode = 400;
      throw error;
    }

    assignment = await TeachingAssignment.findOne({
      class: classId,
      subject: subjectId,
      teacher: teacherId,
      academicYear: academicYear.trim(),
      semester: { $in: conflictingSemesters },
      isDeleted: false,
    });

    if (!assignment) {
      const error = new Error(
        "Không tìm thấy phân công giảng dạy phù hợp cho Lớp, Môn học và Giáo viên này trong năm học đã chọn!"
      );
      error.statusCode = 400;
      throw error;
    }
  }

  return assignment;
};

/**
 * Tạo mới 1 tiết trong Thời khóa biểu
 */
const createTimetableEntry = async (data) => {
  const {
    class: inputClass,
    subject: inputSubject,
    teacher: inputTeacher,
    teachingAssignment: inputAssignment,
    dayOfWeek,
    period,
    academicYear: inputAcademicYear,
    semester = "CaNam",
    room = "",
    note = "",
  } = data;

  if (!dayOfWeek || Number(dayOfWeek) < 2 || Number(dayOfWeek) > 8) {
    const error = new Error("Thứ trong tuần không hợp lệ (chỉ từ 2 đến 8)!");
    error.statusCode = 400;
    throw error;
  }

  if (!period || Number(period) < 1 || Number(period) > 10) {
    const error = new Error("Tiết học không hợp lệ (chỉ từ 1 đến 10)!");
    error.statusCode = 400;
    throw error;
  }

  // 1. Xác thực và liên kết với TeachingAssignment
  const assignment = await validateAndResolveAssignment({
    teachingAssignment: inputAssignment,
    class: inputClass,
    subject: inputSubject,
    teacher: inputTeacher,
    academicYear: inputAcademicYear,
    semester,
  });

  const finalClassId = inputClass || assignment.class;
  const finalSubjectId = inputSubject || assignment.subject;
  const finalTeacherId = inputTeacher || assignment.teacher;
  const finalAcademicYear = (inputAcademicYear || assignment.academicYear).trim();
  const finalSemester = semester || assignment.semester;

  // 2. Kiểm tra thực thể Lớp, Môn, Giáo viên tồn tại
  const [classDoc, subjectDoc, teacherDoc] = await Promise.all([
    Class.findOne({ _id: finalClassId, isDeleted: false }),
    Subject.findOne({ _id: finalSubjectId, isDeleted: false }),
    User.findOne({ _id: finalTeacherId }),
  ]);

  if (!classDoc) {
    const error = new Error("Lớp học không tồn tại hoặc đã bị xóa!");
    error.statusCode = 404;
    throw error;
  }

  if (!subjectDoc) {
    const error = new Error("Môn học không tồn tại hoặc đã bị xóa!");
    error.statusCode = 404;
    throw error;
  }

  if (!teacherDoc || teacherDoc.role !== "teacher") {
    const error = new Error("Giáo viên không tồn tại hoặc tài khoản không phải là giáo viên!");
    error.statusCode = 404;
    throw error;
  }

  // 3. Kiểm tra xung đột lịch
  const conflict = await checkTimetableConflict({
    class: finalClassId,
    teacher: finalTeacherId,
    dayOfWeek: Number(dayOfWeek),
    period: Number(period),
    academicYear: finalAcademicYear,
    semester: finalSemester,
  });

  if (conflict.hasConflict) {
    const error = new Error(conflict.message);
    error.statusCode = 400;
    error.conflictType = conflict.type;
    throw error;
  }

  // 4. Tạo bản ghi Thời khóa biểu
  const newEntry = await Timetable.create({
    class: finalClassId,
    subject: finalSubjectId,
    teacher: finalTeacherId,
    teachingAssignment: assignment._id,
    dayOfWeek: Number(dayOfWeek),
    period: Number(period),
    academicYear: finalAcademicYear,
    semester: finalSemester,
    room: room || classDoc.room || "",
    note,
    isActive: true,
    isDeleted: false,
  });

  return await getTimetableById(newEntry._id);
};

/**
 * Lấy chi tiết tiết thời khóa biểu theo ID
 */
const getTimetableById = async (id) => {
  const entry = await Timetable.findOne({ _id: id, isDeleted: false })
    .populate({
      path: "class",
      select: "name academicYear room grade homeroomTeacher",
      populate: { path: "grade", select: "level name" },
    })
    .populate("subject", "name code periodsPerWeek")
    .populate("teacher", "fullName userCode email")
    .populate("teachingAssignment")
    .lean();

  if (!entry) {
    const error = new Error("Tiết thời khóa biểu không tồn tại hoặc đã bị xóa!");
    error.statusCode = 404;
    throw error;
  }

  return entry;
};

/**
 * Cập nhật một tiết thời khóa biểu
 */
const updateTimetableEntry = async (id, updateData) => {
  const existing = await Timetable.findOne({ _id: id, isDeleted: false });
  if (!existing) {
    const error = new Error("Tiết thời khóa biểu không tồn tại hoặc đã bị xóa!");
    error.statusCode = 404;
    throw error;
  }

  const targetDayOfWeek =
    updateData.dayOfWeek !== undefined ? Number(updateData.dayOfWeek) : existing.dayOfWeek;
  const targetPeriod =
    updateData.period !== undefined ? Number(updateData.period) : existing.period;
  const targetAcademicYear = (
    updateData.academicYear !== undefined ? updateData.academicYear : existing.academicYear
  ).trim();
  const targetSemester =
    updateData.semester !== undefined ? updateData.semester : existing.semester;

  if (targetDayOfWeek < 2 || targetDayOfWeek > 8) {
    const error = new Error("Thứ trong tuần không hợp lệ (chỉ từ 2 đến 8)!");
    error.statusCode = 400;
    throw error;
  }

  if (targetPeriod < 1 || targetPeriod > 10) {
    const error = new Error("Tiết học không hợp lệ (chỉ từ 1 đến 10)!");
    error.statusCode = 400;
    throw error;
  }

  let finalAssignmentId = updateData.teachingAssignment || existing.teachingAssignment;
  let targetClassId = updateData.class || existing.class;
  let targetSubjectId = updateData.subject || existing.subject;
  let targetTeacherId = updateData.teacher || existing.teacher;

  // Nếu có thay đổi liên quan đến phân công giảng dạy
  if (
    updateData.teachingAssignment ||
    updateData.class ||
    updateData.subject ||
    updateData.teacher ||
    updateData.academicYear ||
    updateData.semester
  ) {
    const assignment = await validateAndResolveAssignment({
      teachingAssignment: finalAssignmentId,
      class: targetClassId,
      subject: targetSubjectId,
      teacher: targetTeacherId,
      academicYear: targetAcademicYear,
      semester: targetSemester,
    });

    finalAssignmentId = assignment._id;
    targetClassId = assignment.class;
    targetSubjectId = assignment.subject;
    targetTeacherId = assignment.teacher;
  }

  // Kiểm tra xung đột (loại trừ chính bản ghi đang cập nhật)
  const conflict = await checkTimetableConflict({
    class: targetClassId,
    teacher: targetTeacherId,
    dayOfWeek: targetDayOfWeek,
    period: targetPeriod,
    academicYear: targetAcademicYear,
    semester: targetSemester,
    excludeId: id,
  });

  if (conflict.hasConflict) {
    const error = new Error(conflict.message);
    error.statusCode = 400;
    error.conflictType = conflict.type;
    throw error;
  }

  existing.class = targetClassId;
  existing.subject = targetSubjectId;
  existing.teacher = targetTeacherId;
  existing.teachingAssignment = finalAssignmentId;
  existing.dayOfWeek = targetDayOfWeek;
  existing.period = targetPeriod;
  existing.academicYear = targetAcademicYear;
  existing.semester = targetSemester;

  if (updateData.room !== undefined) existing.room = updateData.room;
  if (updateData.note !== undefined) existing.note = updateData.note;
  if (updateData.isActive !== undefined) existing.isActive = updateData.isActive;

  await existing.save();

  return await getTimetableById(id);
};

/**
 * Xóa một tiết thời khóa biểu (Soft delete)
 */
const deleteTimetableEntry = async (id) => {
  const entry = await Timetable.findOne({ _id: id, isDeleted: false });
  if (!entry) {
    const error = new Error("Tiết thời khóa biểu không tồn tại hoặc đã bị xóa trước đó!");
    error.statusCode = 404;
    throw error;
  }

  entry.isDeleted = true;
  entry.isActive = false;
  await entry.save();

  return {
    success: true,
    message: "Xóa tiết học khỏi thời khóa biểu thành công!",
    id,
  };
};

/**
 * Lấy danh sách thời khóa biểu với bộ lọc linh hoạt
 */
const getTimetables = async (query = {}) => {
  const filter = { isDeleted: false };

  if (query.class) filter.class = query.class;
  if (query.subject) filter.subject = query.subject;
  if (query.teacher) filter.teacher = query.teacher;
  if (query.academicYear) filter.academicYear = query.academicYear.trim();
  if (query.semester) filter.semester = query.semester;
  if (query.dayOfWeek) filter.dayOfWeek = Number(query.dayOfWeek);
  if (query.period) filter.period = Number(query.period);
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === "true" || query.isActive === true;
  }

  const list = await Timetable.find(filter)
    .populate({
      path: "class",
      select: "name academicYear room grade homeroomTeacher",
      populate: { path: "grade", select: "level name" },
    })
    .populate("subject", "name code periodsPerWeek")
    .populate("teacher", "fullName userCode email")
    .populate("teachingAssignment")
    .sort({ dayOfWeek: 1, period: 1 })
    .lean();

  if (query.view === "grid") {
    return {
      total: list.length,
      list,
      grid: formatWeeklyGrid(list),
    };
  }

  return list;
};

/**
 * Lấy thời khóa biểu theo lớp học (Học sinh và Giáo viên/Admin đều xem được)
 */
const getClassTimetable = async (classId, query = {}) => {
  if (!classId) {
    const error = new Error("Mã lớp học là bắt buộc!");
    error.statusCode = 400;
    throw error;
  }

  const classDoc = await Class.findOne({ _id: classId, isDeleted: false })
    .populate("grade", "level name")
    .populate("homeroomTeacher", "fullName userCode email")
    .lean();

  if (!classDoc) {
    const error = new Error("Lớp học không tồn tại hoặc đã bị xóa!");
    error.statusCode = 404;
    throw error;
  }

  const filter = {
    class: classId,
    isDeleted: false,
    isActive: true,
  };

  if (query.academicYear) filter.academicYear = query.academicYear.trim();
  if (query.semester) filter.semester = query.semester;

  const slots = await Timetable.find(filter)
    .populate("subject", "name code periodsPerWeek")
    .populate("teacher", "fullName userCode email")
    .sort({ dayOfWeek: 1, period: 1 })
    .lean();

  return {
    class: classDoc,
    totalSlots: slots.length,
    slots,
    grid: formatWeeklyGrid(slots),
  };
};

/**
 * Lấy thời khóa biểu theo giáo viên (Giáo viên xem lịch dạy)
 */
const getTeacherTimetable = async (teacherId, query = {}) => {
  if (!teacherId) {
    const error = new Error("Mã giáo viên là bắt buộc!");
    error.statusCode = 400;
    throw error;
  }

  const teacherDoc = await User.findOne({ _id: teacherId }).select("fullName userCode email role").lean();

  if (!teacherDoc || teacherDoc.role !== "teacher") {
    const error = new Error("Giáo viên không tồn tại hoặc tài khoản không phải giáo viên!");
    error.statusCode = 404;
    throw error;
  }

  const filter = {
    teacher: teacherId,
    isDeleted: false,
    isActive: true,
  };

  if (query.academicYear) filter.academicYear = query.academicYear.trim();
  if (query.semester) filter.semester = query.semester;

  const slots = await Timetable.find(filter)
    .populate({
      path: "class",
      select: "name academicYear room grade",
      populate: { path: "grade", select: "level name" },
    })
    .populate("subject", "name code periodsPerWeek")
    .sort({ dayOfWeek: 1, period: 1 })
    .lean();

  return {
    teacher: teacherDoc,
    totalSlots: slots.length,
    slots,
    grid: formatWeeklyGrid(slots),
  };
};

/**
 * Lấy thời khóa biểu của chính người dùng đăng nhập (my-schedule)
 */
const getMyTimetable = async (user, query = {}) => {
  if (!user || !user.userId) {
    const error = new Error("Chưa xác thực thông tin người dùng!");
    error.statusCode = 401;
    throw error;
  }

  if (user.role === "teacher") {
    return await getTeacherTimetable(user.userId, query);
  }

  if (user.role === "student") {
    const student = await User.findById(user.userId).select("classRef className fullName userCode").lean();
    if (!student || !student.classRef) {
      return {
        student,
        message: "Học sinh hiện chưa được xếp vào lớp học nào!",
        totalSlots: 0,
        slots: [],
        grid: formatWeeklyGrid([]),
      };
    }
    return await getClassTimetable(student.classRef, query);
  }

  if (user.role === "admin") {
    if (query.class) {
      return await getClassTimetable(query.class, query);
    }
    if (query.teacher) {
      return await getTeacherTimetable(query.teacher, query);
    }
    return await getTimetables({ ...query, view: "grid" });
  }

  const error = new Error("Vai trò người dùng không hỗ trợ xem thời khóa biểu cá nhân!");
  error.statusCode = 403;
  throw error;
};

/**
 * Tạo / Cập nhật thời khóa biểu hàng loạt cho một Lớp học
 * Hỗ trợ tạo mới toàn bộ hoặc thay thế thời khóa biểu tuần
 */
const batchCreateOrUpdateTimetable = async ({
  class: classId,
  academicYear,
  semester = "CaNam",
  replaceExisting = false,
  slots = [],
}) => {
  if (!classId) {
    const error = new Error("Lớp học là bắt buộc!");
    error.statusCode = 400;
    throw error;
  }

  if (!academicYear) {
    const error = new Error("Năm học là bắt buộc!");
    error.statusCode = 400;
    throw error;
  }

  if (!Array.isArray(slots) || slots.length === 0) {
    const error = new Error("Danh sách tiết học (slots) không được để trống!");
    error.statusCode = 400;
    throw error;
  }

  const classDoc = await Class.findOne({ _id: classId, isDeleted: false });
  if (!classDoc) {
    const error = new Error("Lớp học không tồn tại hoặc đã bị xóa!");
    error.statusCode = 404;
    throw error;
  }

  // 1. Kiểm tra tính hợp lệ và xung đột ngay trong mảng slots truyền vào
  const seenClassPeriods = new Set();
  const seenTeacherPeriods = new Set();

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const d = Number(slot.dayOfWeek);
    const p = Number(slot.period);

    if (isNaN(d) || d < 2 || d > 8) {
      const error = new Error(`Slot #${i + 1}: Thứ trong tuần không hợp lệ (2 - 8)!`);
      error.statusCode = 400;
      throw error;
    }

    if (isNaN(p) || p < 1 || p > 10) {
      const error = new Error(`Slot #${i + 1}: Tiết học không hợp lệ (1 - 10)!`);
      error.statusCode = 400;
      throw error;
    }

    const classPeriodKey = `${d}-${p}`;
    if (seenClassPeriods.has(classPeriodKey)) {
      const error = new Error(
        `Dữ liệu gửi lên bị trùng tiết học trong lớp: ${getDayLabel(d)}, Tiết ${p} xuất hiện nhiều lần!`
      );
      error.statusCode = 400;
      throw error;
    }
    seenClassPeriods.add(classPeriodKey);

    const teacherId = slot.teacher || slot.teacherId;
    if (teacherId) {
      const teacherPeriodKey = `${teacherId}-${d}-${p}`;
      if (seenTeacherPeriods.has(teacherPeriodKey)) {
        const error = new Error(
          `Giáo viên bị xếp trùng tiết trong cùng yêu cầu: ${getDayLabel(d)}, Tiết ${p}!`
        );
        error.statusCode = 400;
        throw error;
      }
      seenTeacherPeriods.add(teacherPeriodKey);
    }
  }

  // 2. Nếu replaceExisting = true, lấy ID các slot cũ của lớp để loại trừ khi kiểm tra xung đột với lớp khác
  let existingClassSlotIds = [];
  if (replaceExisting) {
    const existing = await Timetable.find({
      class: classId,
      academicYear: academicYear.trim(),
      semester,
      isDeleted: false,
    }).select("_id");
    existingClassSlotIds = existing.map((e) => e._id);
  }

  // 3. Kiểm tra từng slot với CSDL
  const preparedDocs = [];

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const assignment = await validateAndResolveAssignment({
      teachingAssignment: slot.teachingAssignment,
      class: classId,
      subject: slot.subject,
      teacher: slot.teacher,
      academicYear,
      semester,
    });

    const teacherId = slot.teacher || assignment.teacher;
    const subjectId = slot.subject || assignment.subject;

    // Kiểm tra xung đột với các lớp khác
    const conflictingSemesters = getConflictingSemesters(semester);
    const teacherConflictQuery = {
      teacher: teacherId,
      academicYear: academicYear.trim(),
      semester: { $in: conflictingSemesters },
      dayOfWeek: Number(slot.dayOfWeek),
      period: Number(slot.period),
      isDeleted: false,
    };

    if (replaceExisting && existingClassSlotIds.length > 0) {
      teacherConflictQuery._id = { $nin: existingClassSlotIds };
    }

    const teacherConflict = await Timetable.findOne(teacherConflictQuery)
      .populate("class", "name")
      .populate("subject", "name")
      .populate("teacher", "fullName")
      .lean();

    if (teacherConflict) {
      const error = new Error(
        `Giáo viên ${teacherConflict.teacher?.fullName} đã có lịch dạy lớp ${teacherConflict.class?.name} môn ${teacherConflict.subject?.name} vào ${getDayLabel(slot.dayOfWeek)}, tiết ${slot.period}!`
      );
      error.statusCode = 400;
      error.conflictType = "TEACHER_PERIOD_CONFLICT";
      throw error;
    }

    if (!replaceExisting) {
      const classConflict = await Timetable.findOne({
        class: classId,
        academicYear: academicYear.trim(),
        semester: { $in: conflictingSemesters },
        dayOfWeek: Number(slot.dayOfWeek),
        period: Number(slot.period),
        isDeleted: false,
      })
        .populate("subject", "name")
        .populate("teacher", "fullName")
        .lean();

      if (classConflict) {
        const error = new Error(
          `Lớp đã có lịch học môn ${classConflict.subject?.name} (GV: ${classConflict.teacher?.fullName}) vào ${getDayLabel(slot.dayOfWeek)}, tiết ${slot.period}!`
        );
        error.statusCode = 400;
        error.conflictType = "CLASS_PERIOD_CONFLICT";
        throw error;
      }
    }

    preparedDocs.push({
      class: classId,
      subject: subjectId,
      teacher: teacherId,
      teachingAssignment: assignment._id,
      dayOfWeek: Number(slot.dayOfWeek),
      period: Number(slot.period),
      academicYear: academicYear.trim(),
      semester,
      room: slot.room || classDoc.room || "",
      note: slot.note || "",
      isActive: true,
      isDeleted: false,
    });
  }

  // 4. Nếu replaceExisting = true, soft delete các slot cũ
  if (replaceExisting && existingClassSlotIds.length > 0) {
    await Timetable.updateMany(
      { _id: { $in: existingClassSlotIds } },
      { $set: { isDeleted: true, isActive: false } }
    );
  }

  // 5. Lưu toàn bộ các bản ghi mới
  await Timetable.insertMany(preparedDocs);

  return await getClassTimetable(classId, { academicYear, semester });
};

/**
 * Hoán đổi vị trí (thứ & tiết) giữa hai ô thời khóa biểu, kiểm tra xung đột cho cả hai
 */
const swapTimetableEntries = async ({ sourceId, targetId }) => {
  if (!sourceId || !targetId || String(sourceId) === String(targetId)) {
    const error = new Error("Cần chọn hai tiết thời khóa biểu khác nhau để hoán đổi!");
    error.statusCode = 400;
    throw error;
  }

  const [source, target] = await Promise.all([
    Timetable.findOne({ _id: sourceId, isDeleted: false }),
    Timetable.findOne({ _id: targetId, isDeleted: false }),
  ]);

  if (!source || !target) {
    const error = new Error("Không tìm thấy tiết thời khóa biểu cần hoán đổi!");
    error.statusCode = 404;
    throw error;
  }

  if (source.academicYear !== target.academicYear) {
    const error = new Error("Không thể hoán đổi hai tiết khác năm học!");
    error.statusCode = 400;
    throw error;
  }

  if (
    source.semester !== target.semester &&
    source.semester !== "CaNam" &&
    target.semester !== "CaNam"
  ) {
    const error = new Error("Không thể hoán đổi hai tiết khác học kỳ!");
    error.statusCode = 400;
    throw error;
  }

  if (
    Number(source.dayOfWeek) === Number(target.dayOfWeek) &&
    Number(source.period) === Number(target.period)
  ) {
    const [sameSource, sameTarget] = await Promise.all([
      getTimetableById(source._id),
      getTimetableById(target._id),
    ]);
    return {
      source: sameSource,
      target: sameTarget,
    };
  }

  const excludeIds = [source._id, target._id];

  const [sourceAtTargetConflict, targetAtSourceConflict] = await Promise.all([
    checkTimetableConflict({
      class: source.class,
      teacher: source.teacher,
      dayOfWeek: target.dayOfWeek,
      period: target.period,
      academicYear: source.academicYear,
      semester: source.semester,
      excludeIds,
    }),
    checkTimetableConflict({
      class: target.class,
      teacher: target.teacher,
      dayOfWeek: source.dayOfWeek,
      period: source.period,
      academicYear: target.academicYear,
      semester: target.semester,
      excludeIds,
    }),
  ]);

  if (sourceAtTargetConflict.hasConflict) {
    const error = new Error(sourceAtTargetConflict.message);
    error.statusCode = 400;
    error.conflictType = sourceAtTargetConflict.type;
    throw error;
  }

  if (targetAtSourceConflict.hasConflict) {
    const error = new Error(targetAtSourceConflict.message);
    error.statusCode = 400;
    error.conflictType = targetAtSourceConflict.type;
    throw error;
  }

  const origSourceDay = source.dayOfWeek;
  const origSourcePeriod = source.period;
  source.dayOfWeek = target.dayOfWeek;
  source.period = target.period;
  target.dayOfWeek = origSourceDay;
  target.period = origSourcePeriod;

  await Promise.all([source.save(), target.save()]);

  const [updatedSource, updatedTarget] = await Promise.all([
    getTimetableById(source._id),
    getTimetableById(target._id),
  ]);

  return {
    source: updatedSource,
    target: updatedTarget,
  };
};

/**
 * Xáo trộn ngẫu nhiên mảng theo thuật toán Fisher-Yates
 */
const shuffleArray = (arr) => {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/**
 * Tạo danh sách các cặp tiết đôi hợp lệ trong tuần
 * Dùng hằng số MORNING_DOUBLE_PERIOD_PAIRS (1-5) và AFTERNOON_DOUBLE_PERIOD_PAIRS (6-10)
 */
const buildDoublePeriodSlots = ({
  includeAfternoon = DEFAULT_INCLUDE_AFTERNOON,
  includeSaturday = DEFAULT_INCLUDE_SATURDAY,
} = {}) => {
  const maxDay = includeSaturday
    ? AUTO_GEN_MAX_DAY_WITH_SATURDAY
    : AUTO_GEN_MAX_DAY_WITHOUT_SATURDAY;
  const pairs = includeAfternoon
    ? [...MORNING_DOUBLE_PERIOD_PAIRS, ...AFTERNOON_DOUBLE_PERIOD_PAIRS]
    : [...MORNING_DOUBLE_PERIOD_PAIRS];

  const slots = [];
  for (let dayOfWeek = TIMETABLE_MIN_DAY; dayOfWeek <= maxDay; dayOfWeek++) {
    for (const [period1, period2] of pairs) {
      slots.push({ dayOfWeek, period1, period2 });
    }
  }
  return slots;
};

/**
 * Tạo danh sách các tiết lẻ hợp lệ trong tuần
 * Sáng: đủ 5 tiết (1-5) — Chiều: đủ 5 tiết (6-10)
 */
const buildSinglePeriodSlots = ({
  includeAfternoon = DEFAULT_INCLUDE_AFTERNOON,
  includeSaturday = DEFAULT_INCLUDE_SATURDAY,
  maxAfternoonPeriod = AFTERNOON_END_PERIOD,
} = {}) => {
  const maxDay = includeSaturday
    ? AUTO_GEN_MAX_DAY_WITH_SATURDAY
    : AUTO_GEN_MAX_DAY_WITHOUT_SATURDAY;
  const maxPeriod = includeAfternoon ? maxAfternoonPeriod : MORNING_END_PERIOD;

  const slots = [];
  for (let dayOfWeek = TIMETABLE_MIN_DAY; dayOfWeek <= maxDay; dayOfWeek++) {
    for (let period = MORNING_START_PERIOD; period <= maxPeriod; period++) {
      slots.push({ dayOfWeek, period });
    }
  }
  return slots;
};

/**
 * Xác định buổi học: 0 = Sáng (tiết 1-5), 1 = Chiều (tiết 6-10)
 */
const getSessionIndex = (period) => (Number(period) <= MORNING_END_PERIOD ? 0 : 1);

/**
 * Tự động tạo thời khóa biểu từ danh sách TeachingAssignment (thuật toán cải tiến từ TaoThoiKhoaBieu)
 * - Hỗ trợ đủ 5 tiết sáng (1-5) và đủ 5 tiết chiều (6-10)
 * - Ưu tiên xếp tiết đôi cho các môn ưu tiên (DEFAULT_PRIORITY_SUBJECT_CODES)
 * - Giới hạn tối đa maxPeriodsPerSession (mặc định 2) tiết/buổi cho từng (lớp, môn)
 * - Kiểm tra trùng lịch lớp và trùng lịch giáo viên trong bộ nhớ (O(1))
 * - Hỗ trợ tạo cho 1 lớp cụ thể hoặc toàn bộ các lớp
 */
const autoGenerateTimetable = async ({
  academicYear = DEFAULT_ACADEMIC_YEAR,
  semester = DEFAULT_SEMESTER,
  class: classId = null,
  replaceExisting = DEFAULT_REPLACE_EXISTING,
  includeAfternoon = DEFAULT_INCLUDE_AFTERNOON,
  includeSaturday = DEFAULT_INCLUDE_SATURDAY,
  maxPeriodsPerSession = DEFAULT_MAX_PERIODS_PER_SESSION,
  prioritySubjectCodes = DEFAULT_PRIORITY_SUBJECT_CODES,
} = {}) => {
  const trimmedYear = String(academicYear || "").trim();
  if (!trimmedYear) {
    const error = new Error("Năm học là bắt buộc!");
    error.statusCode = 400;
    throw error;
  }

  const normalizedPriority = new Set(
    (Array.isArray(prioritySubjectCodes) ? prioritySubjectCodes : [])
      .map((c) => String(c || "").trim().toUpperCase())
      .filter(Boolean)
  );
  const conflictingSemesters = getConflictingSemesters(semester);

  const assignmentFilter = {
    academicYear: trimmedYear,
    semester: { $in: conflictingSemesters },
    isDeleted: false,
    isActive: { $ne: false },
    status: { $ne: "cancelled" },
  };

  if (classId) {
    const classDoc = await Class.findOne({ _id: classId, isDeleted: false }).lean();
    if (!classDoc) {
      const error = new Error("Lớp học không tồn tại hoặc đã bị xóa!");
      error.statusCode = 404;
      throw error;
    }
    assignmentFilter.class = classId;
  }

  const assignments = await TeachingAssignment.find(assignmentFilter)
    .populate("class", "name room")
    .populate("subject", "name code periodsPerWeek")
    .populate("teacher", "fullName userCode")
    .lean();

  if (!assignments || assignments.length === 0) {
    const error = new Error(
      classId
        ? "Không tìm thấy phân công giảng dạy nào cho lớp học này trong năm học/học kỳ đã chọn!"
        : "Không tìm thấy phân công giảng dạy nào trong năm học/học kỳ đã chọn!"
    );
    error.statusCode = 400;
    throw error;
  }

  // Sắp xếp ưu tiên: môn ưu tiên tiết đôi trước, sau đó theo tên lớp & mã môn
  const sortedAssignments = [...assignments].sort((a, b) => {
    const codeA = String(a.subject?.code || "").toUpperCase();
    const codeB = String(b.subject?.code || "").toUpperCase();
    const prioA = normalizedPriority.has(codeA) ? 0 : 1;
    const prioB = normalizedPriority.has(codeB) ? 0 : 1;
    if (prioA !== prioB) return prioA - prioB;

    const classA = String(a.class?.name || "");
    const classB = String(b.class?.name || "");
    if (classA !== classB) return classA.localeCompare(classB);

    return codeA.localeCompare(codeB);
  });

  // Tìm các slot cũ cần thay thế (soft delete)
  const replaceFilter = {
    academicYear: trimmedYear,
    semester,
    isDeleted: false,
    ...(classId ? { class: classId } : {}),
  };

  let existingToReplaceIds = [];
  if (replaceExisting) {
    const existingToReplace = await Timetable.find(replaceFilter).select("_id").lean();
    existingToReplaceIds = existingToReplace.map((item) => item._id);
  }

  // Nạp tất cả slot hiện hữu (không bị thay thế) để tránh trùng lịch giáo viên/lớp
  const existingFilter = {
    academicYear: trimmedYear,
    semester: { $in: conflictingSemesters },
    isDeleted: false,
    ...(existingToReplaceIds.length > 0 ? { _id: { $nin: existingToReplaceIds } } : {}),
  };
  const existingSlots = await Timetable.find(existingFilter)
    .select("class subject teacher dayOfWeek period")
    .lean();

  const occupiedClass = new Set();
  const occupiedTeacher = new Set();
  const sessionCount = new Map(); // `${classId}-${subjectId}-${day}-${session}` -> count

  const markOccupied = (cId, sId, tId, dayOfWeek, period) => {
    const session = getSessionIndex(period);
    occupiedClass.add(`${cId}-${dayOfWeek}-${period}`);
    occupiedTeacher.add(`${tId}-${dayOfWeek}-${period}`);
    const sKey = `${cId}-${sId}-${dayOfWeek}-${session}`;
    sessionCount.set(sKey, (sessionCount.get(sKey) || 0) + 1);
  };

  for (const slot of existingSlots) {
    markOccupied(slot.class, slot.subject, slot.teacher, slot.dayOfWeek, slot.period);
  }

  const isSlotFree = (cId, tId, dayOfWeek, period) =>
    !occupiedClass.has(`${cId}-${dayOfWeek}-${period}`) &&
    !occupiedTeacher.has(`${tId}-${dayOfWeek}-${period}`);

  const canAddToSession = (cId, sId, dayOfWeek, period, countToAdd = 1) => {
    const session = getSessionIndex(period);
    const sKey = `${cId}-${sId}-${dayOfWeek}-${session}`;
    const current = sessionCount.get(sKey) || 0;
    return current + countToAdd <= maxPeriodsPerSession;
  };

  const doubleSlots = shuffleArray(buildDoublePeriodSlots({ includeAfternoon, includeSaturday }));
  const singleSlots = shuffleArray(buildSinglePeriodSlots({ includeAfternoon, includeSaturday }));

  const docsToInsert = [];
  const unscheduled = [];

  for (const ta of sortedAssignments) {
    const cId = ta.class?._id || ta.class;
    const sId = ta.subject?._id || ta.subject;
    const tId = ta.teacher?._id || ta.teacher;
    if (!cId || !sId || !tId) continue;

    const subjectCode = String(ta.subject?.code || "").toUpperCase();
    const requestedPeriods = Number(ta.periodsPerWeek || ta.subject?.periodsPerWeek || 0);
    if (requestedPeriods <= 0) continue;

    let remaining = requestedPeriods;
    const defaultRoom = ta.class?.room || "";

    // Bước 1: Ưu tiên xếp các cặp tiết đôi liên tiếp cho môn thuộc danh sách ưu tiên
    if (normalizedPriority.has(subjectCode) && remaining >= 2) {
      for (const slot of doubleSlots) {
        if (remaining < 2) break;
        const { dayOfWeek, period1, period2 } = slot;
        if (
          isSlotFree(cId, tId, dayOfWeek, period1) &&
          isSlotFree(cId, tId, dayOfWeek, period2) &&
          canAddToSession(cId, sId, dayOfWeek, period1, 2)
        ) {
          markOccupied(cId, sId, tId, dayOfWeek, period1);
          markOccupied(cId, sId, tId, dayOfWeek, period2);
          docsToInsert.push(
            {
              class: cId,
              subject: sId,
              teacher: tId,
              teachingAssignment: ta._id,
              dayOfWeek,
              period: period1,
              academicYear: trimmedYear,
              semester,
              room: defaultRoom,
              note: "Tạo tự động (tiết đôi)",
              isActive: true,
              isDeleted: false,
            },
            {
              class: cId,
              subject: sId,
              teacher: tId,
              teachingAssignment: ta._id,
              dayOfWeek,
              period: period2,
              academicYear: trimmedYear,
              semester,
              room: defaultRoom,
              note: "Tạo tự động (tiết đôi)",
              isActive: true,
              isDeleted: false,
            }
          );
          remaining -= 2;
        }
      }
    }

    // Bước 2: Phân bổ các tiết lẻ còn lại
    for (const slot of singleSlots) {
      if (remaining <= 0) break;
      const { dayOfWeek, period } = slot;
      if (
        isSlotFree(cId, tId, dayOfWeek, period) &&
        canAddToSession(cId, sId, dayOfWeek, period, 1)
      ) {
        markOccupied(cId, sId, tId, dayOfWeek, period);
        docsToInsert.push({
          class: cId,
          subject: sId,
          teacher: tId,
          teachingAssignment: ta._id,
          dayOfWeek,
          period,
          academicYear: trimmedYear,
          semester,
          room: defaultRoom,
          note: "Tạo tự động",
          isActive: true,
          isDeleted: false,
        });
        remaining -= 1;
      }
    }

    if (remaining > 0) {
      unscheduled.push({
        assignmentId: ta._id,
        className: ta.class?.name || "",
        subjectName: ta.subject?.name || "",
        subjectCode,
        teacherName: ta.teacher?.fullName || "",
        requestedPeriods,
        scheduledPeriods: requestedPeriods - remaining,
        missingPeriods: remaining,
        reason: "Không đủ tiết trống hợp lệ (tránh trùng giáo viên/lớp hoặc vượt giới hạn tiết/buổi).",
      });
    }
  }

  // Soft delete slot cũ nếu replaceExisting = true
  if (replaceExisting && existingToReplaceIds.length > 0) {
    await Timetable.updateMany(
      { _id: { $in: existingToReplaceIds } },
      { $set: { isDeleted: true, isActive: false } }
    );
  }

  if (docsToInsert.length > 0) {
    await Timetable.insertMany(docsToInsert);
  }

  return {
    totalAssignments: sortedAssignments.length,
    totalScheduled: docsToInsert.length,
    replacedCount: existingToReplaceIds.length,
    unscheduled,
    config: {
      academicYear: trimmedYear,
      semester,
      class: classId || null,
      replaceExisting,
      includeAfternoon,
      includeSaturday,
      maxPeriodsPerSession,
      prioritySubjectCodes: Array.from(normalizedPriority),
    },
  };
};

module.exports = {
  checkTimetableConflict,
  createTimetableEntry,
  getTimetableById,
  updateTimetableEntry,
  deleteTimetableEntry,
  getTimetables,
  getClassTimetable,
  getTeacherTimetable,
  getMyTimetable,
  batchCreateOrUpdateTimetable,
  swapTimetableEntries,
  autoGenerateTimetable,
  formatWeeklyGrid,
  getConflictingSemesters,
  TIMETABLE_CONSTANTS: {
    TIMETABLE_MIN_DAY,
    TIMETABLE_MAX_DAY,
    MORNING_START_PERIOD,
    MORNING_END_PERIOD,
    AFTERNOON_START_PERIOD,
    AFTERNOON_END_PERIOD,
    MORNING_DOUBLE_PERIOD_PAIRS,
    AFTERNOON_DOUBLE_PERIOD_PAIRS,
    DEFAULT_MAX_PERIODS_PER_SESSION,
    DEFAULT_PRIORITY_SUBJECT_CODES,
  },
};
