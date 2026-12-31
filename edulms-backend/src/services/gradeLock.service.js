const mongoose = require("mongoose");
const GradeLock = require("../models/GradeLock");
const GradeRecord = require("../models/GradeRecord");
const Exam = require("../models/Exam");
const ExamAttempt = require("../models/ExamAttempt");
const User = require("../models/User");
const Notification = require("../models/Notification");
const TeachingAssignment = require("../models/TeachingAssignment");
const ClassModel = require("../models/Class");
const Grade = require("../models/Grade");

const createAppError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getGradeLocks = async (filter = {}) => {
  const query = {};
  if (filter.scope) query.scope = filter.scope;
  if (filter.academicYear) query.academicYear = filter.academicYear;
  if (filter.gradeLevel) query.gradeLevel = Number(filter.gradeLevel);
  if (filter.classId) query.classId = filter.classId;
  if (filter.semester) query.semester = filter.semester;
  if (filter.gradeType) query.gradeType = filter.gradeType;
  return GradeLock.find(query)
    .populate("classId", "name grade")
    .populate("updatedBy", "fullName email")
    .populate("history.updatedBy", "fullName email")
    .sort({ scope: 1, semester: 1, gradeType: 1 });
};

const upsertGradeLock = async (payload, adminId) => {
  const {
    _id,
    academicYear = null,
    scope = "school",
    gradeLevel = null,
    classId = null,
    semester,
    gradeType = "all",
    isLocked,
    lockAt,
    unlockAt,
    note,
  } = payload;
  if (!semester) {
    throw createAppError("Học kỳ (semester) là bắt buộc", 400);
  }
  if (!["school", "grade", "class"].includes(scope) ||
      (scope === "grade" && ![10, 11, 12].includes(Number(gradeLevel))) ||
      (scope === "class" && !mongoose.isValidObjectId(classId))) {
    throw createAppError("Phạm vi khóa không hợp lệ");
  }
  if (academicYear && !/^\d{4}-\d{4}$/.test(academicYear)) {
    throw createAppError("Năm học không hợp lệ");
  }
  if ((lockAt && Number.isNaN(new Date(lockAt).getTime())) ||
      (unlockAt && Number.isNaN(new Date(unlockAt).getTime())) ||
      (lockAt && unlockAt && new Date(unlockAt) <= new Date(lockAt))) {
    throw createAppError("Thời gian khóa và mở lại không hợp lệ");
  }
  const normalizedGradeLevel = scope === "grade" && gradeLevel ? Number(gradeLevel) : null;
  const normalizedClassId = scope === "class" && classId ? classId : null;
  const update = {
    updatedBy: adminId || null,
  };
  if (typeof isLocked === "boolean") update.isLocked = isLocked;
  if (lockAt !== undefined) update.lockAt = lockAt ? new Date(lockAt) : null;
  if (unlockAt !== undefined)
    update.unlockAt = unlockAt ? new Date(unlockAt) : null;
  if (note !== undefined) update.note = String(note).trim();

  const historyEntry = {
    action: isLocked ? "Khóa nhập điểm" : "Mở khóa / Cập nhật lịch",
    isLocked: Boolean(isLocked),
    lockAt: lockAt ? new Date(lockAt) : null,
    unlockAt: unlockAt ? new Date(unlockAt) : null,
    note: note ? String(note).trim() : "",
    updatedBy: adminId || null,
    updatedAt: new Date(),
  };

  const key = {
      academicYear,
      scope,
      gradeLevel: normalizedGradeLevel,
      classId: normalizedClassId,
      semester,
      gradeType,
  };
  const saved = await GradeLock.findOneAndUpdate(
    _id ? { _id } : key,
    {
      $set: { ...update, ...key },
      $push: { history: { $each: [historyEntry], $slice: -20 } },
    },
    { new: true, upsert: !_id, runValidators: true }
  )
    .populate("classId", "name grade")
    .populate("updatedBy", "fullName email")
    .populate("history.updatedBy", "fullName email");
  if (!saved) throw createAppError("Không tìm thấy cấu hình khóa", 404);

  // Gửi thông báo đến đúng các giáo viên có liên quan kèm liên kết đến Sổ điểm
  try {
    let recipientIds = [];
    if (scope === "class" && normalizedClassId) {
      const tas = await TeachingAssignment.find({
        class: normalizedClassId,
        isDeleted: false,
      }).select("teacher");
      recipientIds = [...new Set(tas.map((t) => t.teacher?.toString()).filter(Boolean))];
    } else if (scope === "grade" && normalizedGradeLevel) {
      const gradeDoc = await Grade.findOne({ level: normalizedGradeLevel }).select("_id");
      const classQuery = gradeDoc
        ? { $or: [{ grade: gradeDoc._id }, { level: normalizedGradeLevel }], isDeleted: false }
        : { level: normalizedGradeLevel, isDeleted: false };
      const classesInGrade = await ClassModel.find(classQuery).select("_id");
      const classIds = classesInGrade.map((c) => c._id);
      if (classIds.length > 0) {
        const tas = await TeachingAssignment.find({
          class: { $in: classIds },
          isDeleted: false,
        }).select("teacher");
        recipientIds = [...new Set(tas.map((t) => t.teacher?.toString()).filter(Boolean))];
      }
    } else {
      const teachers = await User.find({
        role: "teacher",
        isDeleted: false,
        isActive: true,
      }).select("_id");
      recipientIds = teachers.map((t) => t._id.toString());
    }

    if (recipientIds.length > 0) {
      const scopeText =
        scope === "grade"
          ? `Khối ${normalizedGradeLevel}`
          : scope === "class"
            ? `Lớp ${saved?.classId?.name || ""}`
            : "Cả trường";
      const title = isLocked
        ? `🔒 Đã khóa nhập điểm (${scopeText} - ${semester})`
        : `🔓 Đã mở nhập điểm (${scopeText} - ${semester})`;
      const content = note
        ? `${title}. Ghi chú: ${note}`
        : `${title}. Nhấn để mở Sổ điểm.`;
      await Notification.insertMany(
        recipientIds.map((rid) => ({
          recipient: rid,
          sender: adminId || null,
          title,
          content,
          message: content,
          type: "system",
          link: "/teacher/gradebook",
        }))
      );
    }
  } catch (notifErr) {
    console.error("Lỗi gửi thông báo khóa nhập điểm:", notifErr?.message || notifErr);
  }

  return saved;
};

const getLockContext = async (assignment) => {
  const ta = assignment?.class
    ? assignment
    : await TeachingAssignment.findById(assignment).select("class academicYear");
  if (!ta) throw createAppError("Không tìm thấy phân công giảng dạy", 404);
  const cls = await ClassModel.findById(ta.class).populate("grade", "level");
  if (!cls) throw createAppError("Không tìm thấy lớp học", 404);
  return { classId: cls._id, gradeLevel: cls.grade?.level, academicYear: ta.academicYear };
};

const lockMatchesContext = (lock, context = {}) => {
  if (lock.academicYear && lock.academicYear !== context.academicYear) return false;
  if (lock.scope === "class") return Boolean(context.classId) && String(lock.classId) === String(context.classId);
  if (lock.scope === "grade") return context.gradeLevel != null && Number(lock.gradeLevel) === Number(context.gradeLevel);
  return lock.scope === "school";
};

const checkGradeLocked = async (semester, gradeType, context, now = new Date()) => {
  if (mongoose.connection.readyState !== 1) {
    return { locked: false, lock: null };
  }
  const locks = await GradeLock.find({
    semester,
    gradeType: { $in: ["all", gradeType] },
  });
  for (const lock of locks) {
    if (!lockMatchesContext(lock, context)) continue;
    if (lock.isCurrentlyLocked(now)) {
      return { locked: true, lock };
    }
  }
  return { locked: false, lock: null };
};

/**
 * Đồng bộ điểm từ kết quả thi trực tuyến (ExamAttempt) sang Sổ điểm (GradeRecord).
 * Kiểm tra khóa nhập điểm do Admin quản lý trước khi ghi.
 */
const syncExamGradesToGradebook = async (examId, options = {}, actor = null) => {
  const exam = await Exam.findOne({ _id: examId, isDeleted: false });
  if (!exam) {
    throw createAppError("Không tìm thấy đề kiểm tra", 404);
  }

  const semester = options.semester || exam.semester || "HK1";
  const mappedGradeType =
    options.gradeType ||
    (exam.assessmentType && exam.assessmentType !== "practice"
      ? exam.assessmentType
      : "regular");

  if (!GradeRecord.SUPPORTED_GRADE_TYPES.includes(mappedGradeType)) {
    throw createAppError(
      `Loại điểm '${mappedGradeType}' không hỗ trợ đồng bộ vào sổ điểm`,
      400
    );
  }

  const context = await getLockContext(exam.teachingAssignment);
  const { locked, lock } = await checkGradeLocked(semester, mappedGradeType, context);
  if (locked) {
    const reason = lock?.note ? ` (${lock.note})` : "";
    throw createAppError(
      `Sổ điểm học kỳ ${semester} cho loại điểm '${mappedGradeType}' đã bị Admin khóa nhập điểm${reason}`,
      403
    );
  }

  const attemptFilter = {
    exam: exam._id,
    isDeleted: false,
    status: "completed",
  };
  if (Array.isArray(options.studentIds) && options.studentIds.length > 0) {
    attemptFilter.student = { $in: options.studentIds };
  }

  const attempts = await ExamAttempt.find(attemptFilter).sort({
    submittedAt: -1,
  });

  // Chọn điểm cao nhất (hoặc mới nhất nếu bằng nhau) cho mỗi học sinh
  const bestByStudent = new Map();
  for (const att of attempts) {
    const sid = att.student.toString();
    const existing = bestByStudent.get(sid);
    if (!existing || att.score / (att.scoreWeight || 10) > existing.score / (existing.scoreWeight || 10)) {
      bestByStudent.set(sid, att);
    }
  }

  const weight =
    GradeRecord.DEFAULT_GRADE_WEIGHTS[mappedGradeType] !== undefined
      ? GradeRecord.DEFAULT_GRADE_WEIGHTS[mappedGradeType]
      : 1;

  let syncedCount = 0;
  let skippedCount = 0;
  const preview = [];
  const noteText = `Đồng bộ từ bài thi trực tuyến: ${exam.title}`;

  for (const [studentId, attempt] of bestByStudent.entries()) {
    const scale = Number(attempt.scoreWeight || exam.scoreWeight || 10);
    const score10 = Number(((attempt.score / scale) * 10).toFixed(2));
    const clampedScore = Math.max(0, Math.min(10, score10));

    const recordKey = {
      student: studentId,
      teachingAssignment: exam.teachingAssignment,
      semester,
      gradeType: mappedGradeType,
      isDeleted: false,
    };
    const existingRecord = await GradeRecord.findOne({ ...recordKey, sourceExam: exam._id }) ||
      await GradeRecord.findOne({ ...recordKey, sourceExam: null, note: noteText });

    if (options.dryRun === true) {
      preview.push({ studentId, value: clampedScore, exists: Boolean(existingRecord) });
      continue;
    }

    if (existingRecord) {
      if (options.overwrite === false) {
        skippedCount += 1;
        continue;
      }
      existingRecord.value = clampedScore;
      existingRecord.sourceExam = exam._id;
      existingRecord.weight = weight;
      existingRecord.updatedBy = actor?._id || null;
      await existingRecord.save();
      syncedCount += 1;
    } else {
      await GradeRecord.create({
        sourceExam: exam._id,
        student: studentId,
        teachingAssignment: exam.teachingAssignment,
        semester,
        gradeType: mappedGradeType,
        value: clampedScore,
        weight,
        note: noteText,
        createdBy: actor?._id || null,
        updatedBy: actor?._id || null,
      });
      syncedCount += 1;
    }
  }

  if (options.dryRun === true) {
    return { examId: exam._id, semester, gradeType: mappedGradeType, preview, totalStudents: bestByStudent.size };
  }
  if (syncedCount === 0) {
    return { examId: exam._id, semester, gradeType: mappedGradeType, syncedCount, skippedCount, totalStudents: bestByStudent.size };
  }
  exam.gradeSyncedAt = new Date();
  exam.gradeSyncedBy = actor?._id || null;
  await exam.save();

  return {
    examId: exam._id,
    semester,
    gradeType: mappedGradeType,
    syncedCount,
    skippedCount,
    totalStudents: bestByStudent.size,
    syncedAt: exam.gradeSyncedAt,
  };
};

module.exports = {
  getGradeLocks,
  upsertGradeLock,
  checkGradeLocked,
  getLockContext,
  lockMatchesContext,
  syncExamGradesToGradebook,
};
