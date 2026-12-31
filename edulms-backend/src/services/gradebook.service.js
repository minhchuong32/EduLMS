const mongoose = require("mongoose");
const GradeRecord = require("../models/GradeRecord");
const { checkGradeLocked, getLockContext } = require("./gradeLock.service");
const TeachingAssignment = require("../models/TeachingAssignment");
const User = require("../models/User");
const Class = require("../models/Class");
const Grade = require("../models/Grade");
const Subject = require("../models/Subject");
const ClassHistory = require("../models/ClassHistory");
const notificationService = require("./notification.service");
const emailNotificationService = require("./emailNotification.service");

const {
  DEFAULT_GRADE_WEIGHTS,
  SUPPORTED_GRADE_TYPES,
  SUPPORTED_SEMESTERS,
} = GradeRecord;

/**
 * Tạo lỗi nghiệp vụ có gắn statusCode chuẩn HTTP
 */
const createAppError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const assertGradeOpen = async (semester, gradeType, context) => {
  const { locked, lock } = await checkGradeLocked(semester, gradeType, context);
  if (locked) {
    throw createAppError(
      `Sổ điểm đã bị Admin khóa nhập điểm${lock?.note ? ` (${lock.note})` : ""}`,
      403
    );
  }
};

/**
 * Đọc cấu hình hệ số từ biến môi trường GRADE_WEIGHT_CONFIG (nếu có)
 */
const loadEnvGradeWeights = () => {
  if (!process.env.GRADE_WEIGHT_CONFIG) return {};
  try {
    const parsed = JSON.parse(process.env.GRADE_WEIGHT_CONFIG);
    if (parsed && typeof parsed === "object") {
      const validEntries = {};
      for (const [key, val] of Object.entries(parsed)) {
        const num = Number(val);
        if (Number.isFinite(num) && num > 0) {
          validEntries[key.toLowerCase().trim()] = num;
        }
      }
      return validEntries;
    }
  } catch {
    // Bỏ qua nếu JSON cấu hình trong env không hợp lệ
  }
  return {};
};

// Trạng thái cấu hình hệ số điểm trong runtime (thay vì hard-code cố định)
let runtimeGradeWeights = {
  ...DEFAULT_GRADE_WEIGHTS,
  ...loadEnvGradeWeights(),
};

/**
 * Lấy bảng cấu hình hệ số điểm hiện tại (có thể gộp với overrides tùy chọn)
 * @param {Record<string, number>} [overrides={}]
 * @returns {Record<string, number>}
 */
const getGradeWeightConfig = (overrides = {}) => {
  const merged = {
    ...DEFAULT_GRADE_WEIGHTS,
    ...loadEnvGradeWeights(),
    ...runtimeGradeWeights,
  };

  if (overrides && typeof overrides === "object") {
    for (const [key, val] of Object.entries(overrides)) {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0) {
        merged[key.toLowerCase().trim()] = num;
      }
    }
  }

  return merged;
};

/**
 * Cập nhật cấu hình hệ số điểm trong hệ thống
 * @param {Record<string, number>} newWeights
 * @returns {Record<string, number>}
 */
const setGradeWeightConfig = (newWeights = {}) => {
  if (!newWeights || typeof newWeights !== "object" || Array.isArray(newWeights)) {
    throw createAppError("Cấu hình hệ số điểm không hợp lệ", 400);
  }

  const nextWeights = { ...runtimeGradeWeights };

  for (const [rawKey, rawVal] of Object.entries(newWeights)) {
    const key = String(rawKey).toLowerCase().trim();
    const num = Number(rawVal);

    if (
      rawVal === null ||
      rawVal === undefined ||
      rawVal === "" ||
      typeof rawVal === "boolean" ||
      Number.isNaN(num) ||
      !Number.isFinite(num) ||
      num <= 0
    ) {
      throw createAppError(
        `Hệ số cho loại điểm '${rawKey}' phải là một số dương lớn hơn 0`,
        400
      );
    }

    nextWeights[key] = num;
  }

  runtimeGradeWeights = nextWeights;
  return { ...runtimeGradeWeights };
};

/**
 * Khôi phục cấu hình hệ số điểm về mặc định ban đầu
 */
const resetGradeWeightConfig = () => {
  runtimeGradeWeights = {
    ...DEFAULT_GRADE_WEIGHTS,
    ...loadEnvGradeWeights(),
  };
  return { ...runtimeGradeWeights };
};

/**
 * Xác định hệ số (weight) cho một loại điểm cụ thể từ cấu hình
 * @param {string} gradeType
 * @param {number|string} [explicitWeight]
 * @param {Record<string, number>} [customWeightConfig]
 * @returns {number}
 */
const resolveGradeWeight = (gradeType, explicitWeight, customWeightConfig = {}) => {
  if (
    explicitWeight !== undefined &&
    explicitWeight !== null &&
    String(explicitWeight).trim() !== ""
  ) {
    if (typeof explicitWeight === "boolean") {
      throw createAppError("Hệ số điểm (weight) phải là số dương lớn hơn 0", 400);
    }
    const numericWeight = Number(explicitWeight);
    if (
      Number.isNaN(numericWeight) ||
      !Number.isFinite(numericWeight) ||
      numericWeight <= 0
    ) {
      throw createAppError("Hệ số điểm (weight) phải là số dương lớn hơn 0", 400);
    }
    return numericWeight;
  }

  const normalizedType = String(gradeType || "").toLowerCase().trim();
  const config = getGradeWeightConfig(customWeightConfig);
  return config[normalizedType] !== undefined ? config[normalizedType] : 1;
};

/**
 * Kiểm tra và chuẩn hóa giá trị điểm số (value phải nằm trong khoảng 0 - 10)
 * @param {number|string} value
 * @returns {number}
 */
const validateGradeValue = (value) => {
  if (
    value === undefined ||
    value === null ||
    String(value).trim() === "" ||
    typeof value === "boolean"
  ) {
    throw createAppError("Giá trị điểm (value) là bắt buộc", 400);
  }

  const numericValue = Number(value);
  if (
    Number.isNaN(numericValue) ||
    !Number.isFinite(numericValue) ||
    numericValue < 0 ||
    numericValue > 10
  ) {
    throw createAppError(
      "Điểm số (value) phải nằm trong khoảng từ 0 đến 10",
      400
    );
  }

  return Math.round(numericValue * 100) / 100;
};

/**
 * Tính điểm trung bình theo hệ số được cấu hình từ danh sách GradeRecord
 * @param {Array<{ value: number, weight?: number, gradeType?: string }>} records
 * @param {Record<string, number>} [customWeightConfig={}] - Cấu hình hệ số tùy chỉnh (nếu truyền sẽ ưu tiên áp dụng theo gradeType)
 * @param {number} [precision=1] - Số chữ số thập phân làm tròn (mặc định 1 chữ số theo chuẩn THPT)
 * @returns {number|null}
 */
const calculateWeightedAverage = (
  records = [],
  customWeightConfig = {},
  precision = 1
) => {
  if (!Array.isArray(records) || records.length === 0) return null;

  const hasCustomOverride =
    customWeightConfig &&
    typeof customWeightConfig === "object" &&
    Object.keys(customWeightConfig).length > 0;
  const weightMap = getGradeWeightConfig(customWeightConfig);

  let totalWeightedScore = 0;
  let totalWeight = 0;

  for (const item of records) {
    if (!item || typeof item !== "object") continue;

    const rawVal = item.value !== undefined ? item.value : item.score;
    if (
      rawVal === null ||
      rawVal === undefined ||
      rawVal === "" ||
      typeof rawVal === "boolean"
    ) {
      continue;
    }

    const numericVal = Number(rawVal);
    if (
      Number.isNaN(numericVal) ||
      !Number.isFinite(numericVal) ||
      numericVal < 0 ||
      numericVal > 10
    ) {
      continue;
    }

    const normalizedType = item.gradeType
      ? String(item.gradeType).toLowerCase().trim()
      : "";

    let itemWeight;

    // Nếu người gọi truyền customWeightConfig cho gradeType đó thì ưu tiên hệ số cấu hình truyền vào
    if (
      hasCustomOverride &&
      normalizedType &&
      customWeightConfig[normalizedType] !== undefined
    ) {
      itemWeight = Number(customWeightConfig[normalizedType]);
    } else if (
      item.weight !== undefined &&
      item.weight !== null &&
      typeof item.weight !== "boolean" &&
      Number.isFinite(Number(item.weight)) &&
      Number(item.weight) > 0
    ) {
      itemWeight = Number(item.weight);
    } else if (normalizedType && weightMap[normalizedType] !== undefined) {
      itemWeight = Number(weightMap[normalizedType]);
    } else {
      itemWeight = 1;
    }

    if (!Number.isFinite(itemWeight) || itemWeight <= 0) continue;

    totalWeightedScore += numericVal * itemWeight;
    totalWeight += itemWeight;
  }

  if (totalWeight === 0) return null;

  const factor = Math.pow(10, precision);
  return Math.round((totalWeightedScore / totalWeight) * factor) / factor;
};

/**
 * Tính điểm Trung bình môn (TBM) theo nhóm điểm thường xuyên, giữa kỳ, cuối kỳ
 * Sử dụng hệ số có thể cấu hình (mặc định đọc từ runtimeGradeWeights: regular=1, midterm=2, final=3)
 * @param {Array<number>} coeff1 Danh sách điểm thường xuyên (Miệng/15 phút)
 * @param {Array<number>} coeff2 Danh sách điểm định kỳ (1 Tiết/Giữa kỳ)
 * @param {Array<number>} coeff3 Danh sách điểm thi cuối kỳ
 * @param {object} [weightOptions={}] Cấu hình hệ số tùy chọn { coeff1, coeff2, coeff3 } hoặc { regular, midterm, final }
 * @returns {number|null} Điểm TBM làm tròn 1 chữ số thập phân
 */
const calculateSubjectGPA = (
  coeff1 = [],
  coeff2 = [],
  coeff3 = [],
  weightOptions = {}
) => {
  const currentWeights = getGradeWeightConfig(weightOptions);
  const w1 =
    Number(
      weightOptions.coeff1 ??
        weightOptions.regular ??
        currentWeights.regular ??
        1
    ) || 1;
  const w2 =
    Number(
      weightOptions.coeff2 ??
        weightOptions.midterm ??
        currentWeights.midterm ??
        2
    ) || 2;
  const w3 =
    Number(
      weightOptions.coeff3 ?? weightOptions.final ?? currentWeights.final ?? 3
    ) || 3;

  const valid1 = (Array.isArray(coeff1) ? coeff1 : []).filter(
    (score) => typeof score === "number" && !isNaN(score)
  );
  const valid2 = (Array.isArray(coeff2) ? coeff2 : []).filter(
    (score) => typeof score === "number" && !isNaN(score)
  );
  const valid3 = (Array.isArray(coeff3) ? coeff3 : []).filter(
    (score) => typeof score === "number" && !isNaN(score)
  );

  const sum1 = valid1.reduce((acc, val) => acc + val, 0);
  const sum2 = valid2.reduce((acc, val) => acc + val, 0);
  const sum3 = valid3.reduce((acc, val) => acc + val, 0);

  const totalCoefficients =
    valid1.length * w1 + valid2.length * w2 + valid3.length * w3;

  if (totalCoefficients === 0) return null;

  const rawGpa = (sum1 * w1 + sum2 * w2 + sum3 * w3) / totalCoefficients;
  return Math.round(rawGpa * 10) / 10;
};

/**
 * Tính Điểm trung bình chung tích lũy (Overall GPA)
 * @param {Array<{ subjectName: string, gpa: number, weight?: number }>} subjects
 * @returns {number|null}
 */
const calculateOverallGPA = (subjects = []) => {
  const validSubjects = subjects.filter(
    (sub) => typeof sub.gpa === "number" && !isNaN(sub.gpa)
  );

  if (validSubjects.length === 0) return null;

  const totalWeightedSum = validSubjects.reduce((acc, sub) => {
    const weight = sub.weight || 1;
    return acc + sub.gpa * weight;
  }, 0);

  const totalWeights = validSubjects.reduce(
    (acc, sub) => acc + (sub.weight || 1),
    0
  );

  const overallGpa = totalWeightedSum / totalWeights;
  return Math.round(overallGpa * 10) / 10;
};

/**
 * Xếp loại học lực theo điểm trung bình tổng kết chuẩn Bộ GD&ĐT THPT
 * @param {number} gpa Điểm tổng kết hệ 10
 * @returns {string} 'Xuất sắc' | 'Giỏi' | 'Khá' | 'Trung bình' | 'Yếu' | 'Kém' | 'Chưa xếp loại'
 */
const classifyAcademicPerformance = (gpa) => {
  if (typeof gpa !== "number" || isNaN(gpa)) return "Chưa xếp loại";
  if (gpa >= 9.0) return "Xuất sắc";
  if (gpa >= 8.0) return "Giỏi";
  if (gpa >= 6.5) return "Khá";
  if (gpa >= 5.0) return "Trung bình";
  if (gpa >= 3.5) return "Yếu";
  return "Kém";
};

/**
 * Kiểm tra quyền sở hữu TeachingAssignment của Giáo viên
 */
const verifyTeacherAssignmentOwnership = async (
  teachingAssignmentId,
  user,
  preloadedTa = null
) => {
  let ta = preloadedTa;
  if (!ta) {
    if (!teachingAssignmentId) {
      throw createAppError(
        "Phân công giảng dạy (teachingAssignment) là bắt buộc",
        400
      );
    }
    if (!mongoose.Types.ObjectId.isValid(teachingAssignmentId)) {
      throw createAppError(
        "Mã phân công giảng dạy (teachingAssignment) không hợp lệ",
        400
      );
    }

    ta = await TeachingAssignment.findOne({
      _id: teachingAssignmentId,
      isDeleted: false,
    });

    if (!ta) {
      throw createAppError(
        "Phân công giảng dạy không tồn tại hoặc đã bị xóa",
        404
      );
    }
  }

  if (user) {
    const { role, userId } = user;
    if (!["admin", "teacher"].includes(role)) {
      throw createAppError(
        `Tài khoản với vai trò '${role}' không có quyền nhập hoặc sửa điểm!`,
        403
      );
    }

    const assignedTeacherId = (ta.teacher?._id || ta.teacher)?.toString();
    const currentUserId = (userId || user._id || user.id)?.toString();

    if (role === "teacher" && assignedTeacherId !== currentUserId) {
      throw createAppError(
        "Bạn không được phân công giảng dạy lớp và môn học này, không có quyền nhập hoặc sửa điểm!",
        403
      );
    }
  }

  return ta;
};

/**
 * Kiểm tra học sinh tồn tại và thuộc lớp của TeachingAssignment (nếu học sinh đã có thông tin lớp)
 */
const verifyStudentForTeachingAssignment = async (studentId, teachingAssignment) => {
  if (!studentId) {
    throw createAppError("Mã học sinh (student) là bắt buộc", 400);
  }
  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw createAppError("Mã học sinh (student) không hợp lệ", 400);
  }

  const studentDoc = await User.findOne({
    _id: studentId,
    isDeleted: { $ne: true },
  });

  if (!studentDoc) {
    throw createAppError("Học sinh không tồn tại trong hệ thống", 404);
  }

  if (studentDoc.role && studentDoc.role !== "student") {
    throw createAppError("Tài khoản được chọn không phải là học sinh", 400);
  }

  const assignedClassId = (
    teachingAssignment?.class?._id || teachingAssignment?.class
  )?.toString();

  if (assignedClassId) {
    if (studentDoc.classRef) {
      if (studentDoc.classRef.toString() !== assignedClassId) {
        throw createAppError(
          "Học sinh không thuộc lớp học của phân công giảng dạy này!",
          400
        );
      }
    } else if (studentDoc.className) {
      const classDoc = await Class.findOne({
        _id: assignedClassId,
        isDeleted: false,
      });
      if (
        classDoc &&
        classDoc.name &&
        classDoc.name.toLowerCase() !== studentDoc.className.toLowerCase()
      ) {
        throw createAppError(
          "Học sinh không thuộc lớp học của phân công giảng dạy này!",
          400
        );
      }
    }
  }

  return studentDoc;
};

/**
 * Nhập mới một bản ghi điểm (GradeRecord)
 */
const createGradeRecord = async (data = {}, context = {}) => {
  const lockContext = await getLockContext(data.teachingAssignment);
  await assertGradeOpen(data.semester || "HK1", String(data.gradeType || "regular").trim().toLowerCase(), lockContext);
  const { user, targetTeachingAssignment } = context;

  const {
    student,
    teachingAssignment,
    semester = "HK1",
    gradeType,
    value,
    weight,
    note = "",
  } = data;

  const validatedValue = validateGradeValue(value);

  if (!gradeType || !String(gradeType).trim()) {
    throw createAppError("Loại điểm (gradeType) là bắt buộc", 400);
  }
  const normalizedGradeType = String(gradeType).toLowerCase().trim();
  if (!SUPPORTED_GRADE_TYPES.includes(normalizedGradeType)) {
    throw createAppError(
      `Loại điểm '${gradeType}' không hợp lệ. Các loại điểm hỗ trợ: ${SUPPORTED_GRADE_TYPES.join(", ")}`,
      400
    );
  }

  const normalizedSemester = String(semester || "HK1").trim();
  if (!SUPPORTED_SEMESTERS.includes(normalizedSemester)) {
    throw createAppError(
      `Học kỳ '${semester}' không hợp lệ. Chỉ chấp nhận: ${SUPPORTED_SEMESTERS.join(", ")}`,
      400
    );
  }

  const resolvedWeight = resolveGradeWeight(normalizedGradeType, weight);

  const taDoc = await verifyTeacherAssignmentOwnership(
    teachingAssignment,
    user,
    targetTeachingAssignment
  );

  await verifyStudentForTeachingAssignment(student, taDoc);

  const actorId = user?.userId || user?._id || user?.id || null;

  const newRecord = new GradeRecord({
    student,
    teachingAssignment: taDoc._id,
    semester: normalizedSemester,
    gradeType: normalizedGradeType,
    value: validatedValue,
    weight: resolvedWeight,
    note: note ? String(note).trim() : "",
    createdBy: actorId,
    updatedBy: actorId,
  });

  const savedRecord = await newRecord.save();

  // Trigger tự động tạo thông báo cho học sinh khi có điểm mới
  try {
    await notificationService.createGradeRecordNotification({
      recipient: student,
      sender: actorId,
      gradeRecord: savedRecord,
      teachingAssignment: taDoc,
      isUpdate: false,
    });
  } catch (notifyErr) {
    console.error(
      "[Gradebook] Không thể tạo thông báo nhập điểm mới:",
      notifyErr.message
    );
  }

  // Trigger tự động gửi email thông báo kết quả học tập / cảnh báo điểm thấp (< 5.0) cho Phụ huynh được liên kết
  try {
    await emailNotificationService.triggerParentAcademicGradeEmail({
      student,
      gradeRecord: savedRecord,
      teachingAssignment: taDoc,
      score: validatedValue,
      gradeType: normalizedGradeType,
      semester: normalizedSemester,
      note: savedRecord.note,
    });
  } catch (emailErr) {
    console.error(
      "[Gradebook] Không thể gửi email cảnh báo điểm thấp cho Phụ huynh:",
      emailErr.message
    );
  }

  return savedRecord;
};

/**
 * Cập nhật một bản ghi điểm (GradeRecord)
 */
const updateGradeRecord = async (id, data = {}, context = {}) => {
  const { user, targetGradeRecord, targetTeachingAssignment } = context;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createAppError("Mã bản ghi điểm không hợp lệ", 400);
  }

  let recordDoc = targetGradeRecord;
  if (!recordDoc) {
    recordDoc = await GradeRecord.findOne({ _id: id, isDeleted: false });
    if (!recordDoc) {
      throw createAppError("Bản ghi điểm không tồn tại hoặc đã bị xóa", 404);
    }
  }

  await verifyTeacherAssignmentOwnership(
    recordDoc.teachingAssignment,
    user,
    targetTeachingAssignment
  );

  const { value, gradeType, weight, semester, note } = data;
  const lockContext = await getLockContext(recordDoc.teachingAssignment);
  await assertGradeOpen(recordDoc.semester, recordDoc.gradeType, lockContext);
  await assertGradeOpen(semester || recordDoc.semester, String(gradeType || recordDoc.gradeType).trim().toLowerCase(), lockContext);

  if (value !== undefined) {
    recordDoc.value = validateGradeValue(value);
  }

  if (semester !== undefined) {
    const normalizedSemester = String(semester).trim();
    if (!SUPPORTED_SEMESTERS.includes(normalizedSemester)) {
      throw createAppError(
        `Học kỳ '${semester}' không hợp lệ. Chỉ chấp nhận: ${SUPPORTED_SEMESTERS.join(", ")}`,
        400
      );
    }
    recordDoc.semester = normalizedSemester;
  }

  if (gradeType !== undefined) {
    const normalizedGradeType = String(gradeType).toLowerCase().trim();
    if (!SUPPORTED_GRADE_TYPES.includes(normalizedGradeType)) {
      throw createAppError(
        `Loại điểm '${gradeType}' không hợp lệ. Các loại điểm hỗ trợ: ${SUPPORTED_GRADE_TYPES.join(", ")}`,
        400
      );
    }
    recordDoc.gradeType = normalizedGradeType;

    // Nếu đổi loại điểm mà không truyền hệ số riêng thì tự động cập nhật hệ số theo cấu hình mới
    if (weight === undefined) {
      recordDoc.weight = resolveGradeWeight(normalizedGradeType);
    }
  }

  if (weight !== undefined) {
    recordDoc.weight = resolveGradeWeight(recordDoc.gradeType, weight);
  }

  if (note !== undefined) {
    recordDoc.note = String(note).trim();
  }

  const actorId = user?.userId || user?._id || user?.id || null;
  if (actorId) {
    recordDoc.updatedBy = actorId;
  }

  const updatedRecord = await recordDoc.save();

  // Trigger tự động tạo thông báo cho học sinh khi cập nhật điểm
  try {
    await notificationService.createGradeRecordNotification({
      recipient: updatedRecord.student || recordDoc.student,
      sender: actorId,
      gradeRecord: updatedRecord,
      teachingAssignment: targetTeachingAssignment,
      isUpdate: true,
    });
  } catch (notifyErr) {
    console.error(
      "[Gradebook] Không thể tạo thông báo cập nhật điểm:",
      notifyErr.message
    );
  }

  // Trigger tự động gửi email thông báo kết quả học tập / cảnh báo điểm thấp (< 5.0) cho Phụ huynh được liên kết
  try {
    await emailNotificationService.triggerParentAcademicGradeEmail({
      student: updatedRecord.student || recordDoc.student,
      gradeRecord: updatedRecord,
      teachingAssignment: targetTeachingAssignment,
      score: updatedRecord.value,
      gradeType: updatedRecord.gradeType,
      semester: updatedRecord.semester,
      note: updatedRecord.note,
    });
  } catch (emailErr) {
    console.error(
      "[Gradebook] Không thể gửi email cập nhật điểm cho Phụ huynh:",
      emailErr.message
    );
  }

  return updatedRecord;
};

/**
 * Xóa mềm một bản ghi điểm (GradeRecord)
 */
const deleteGradeRecord = async (id, context = {}) => {
  const { user, targetGradeRecord, targetTeachingAssignment } = context;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createAppError("Mã bản ghi điểm không hợp lệ", 400);
  }

  let recordDoc = targetGradeRecord;
  if (!recordDoc) {
    recordDoc = await GradeRecord.findOne({ _id: id, isDeleted: false });
    if (!recordDoc) {
      throw createAppError("Bản ghi điểm không tồn tại hoặc đã bị xóa", 404);
    }
  }

  await assertGradeOpen(recordDoc.semester, recordDoc.gradeType, await getLockContext(recordDoc.teachingAssignment));
  await verifyTeacherAssignmentOwnership(
    recordDoc.teachingAssignment,
    user,
    targetTeachingAssignment
  );

  recordDoc.isDeleted = true;
  const actorId = user?.userId || user?._id || user?.id || null;
  if (actorId) {
    recordDoc.updatedBy = actorId;
  }

  await recordDoc.save();
  return null;
};

/**
 * Lưu hàng loạt (Bulk Upsert) nhiều đầu điểm của học sinh trong một lần thao tác
 * @param {object} payload - { teachingAssignment, semester, records: Array }
 * @param {object} context - { user, targetTeachingAssignment }
 */
const bulkUpsertGradeRecords = async (payload = {}, context = {}) => {
  const { user, targetTeachingAssignment } = context;
  const {
    teachingAssignment: rootTaId,
    semester: rootSemester = "HK1",
    records = [],
  } = payload;

  if (!Array.isArray(records) || records.length === 0) {
    throw createAppError(
      "Danh sách điểm cần lưu (records) không được để trống",
      400
    );
  }

  const primaryTaId = rootTaId || records[0]?.teachingAssignment;
  const taDoc = await verifyTeacherAssignmentOwnership(
    primaryTaId,
    user,
    targetTeachingAssignment
  );
  const lockContext = await getLockContext(taDoc);
  const checked = new Set();
  for (const item of records) {
    if (!item || typeof item !== "object") continue;
    const semester = String(item.semester || rootSemester).trim();
    const type = String(item.gradeType || "").trim().toLowerCase();
    const key = `${semester}:${type}`;
    if (!checked.has(key)) {
      await assertGradeOpen(semester, type, lockContext);
      checked.add(key);
    }
  }

  const actorId = user?.userId || user?._id || user?.id || null;
  const savedRecords = [];

  for (const item of records) {
    if (!item || typeof item !== "object") continue;

    const itemStudentId = item.student?._id || item.student;
    const itemGradeType = String(item.gradeType || "")
      .toLowerCase()
      .trim();
    const itemSemester = String(item.semester || rootSemester || "HK1").trim();

    if (!itemStudentId || !mongoose.Types.ObjectId.isValid(itemStudentId)) {
      throw createAppError("Mã học sinh (student) trong danh sách không hợp lệ", 400);
    }

    if (!SUPPORTED_GRADE_TYPES.includes(itemGradeType)) {
      throw createAppError(
        `Loại điểm '${item.gradeType}' không hợp lệ. Các loại điểm hỗ trợ: ${SUPPORTED_GRADE_TYPES.join(", ")}`,
        400
      );
    }

    if (!SUPPORTED_SEMESTERS.includes(itemSemester)) {
      throw createAppError(
        `Học kỳ '${itemSemester}' không hợp lệ. Chỉ chấp nhận: ${SUPPORTED_SEMESTERS.join(", ")}`,
        400
      );
    }

    const validatedValue = validateGradeValue(item.value);
    const resolvedWeight = resolveGradeWeight(itemGradeType, item.weight);

    let recordDoc = null;
    if (item._id && mongoose.Types.ObjectId.isValid(item._id)) {
      recordDoc = await GradeRecord.findOne({
        _id: item._id,
        teachingAssignment: taDoc._id,
        isDeleted: false,
      });
    }

    if (!recordDoc) {
      recordDoc = await GradeRecord.findOne({
        student: itemStudentId,
        teachingAssignment: taDoc._id,
        semester: itemSemester,
        gradeType: itemGradeType,
        isDeleted: false,
      });
    }

    if (recordDoc) {
      recordDoc.value = validatedValue;
      recordDoc.weight = resolvedWeight;
      if (item.note !== undefined) {
        recordDoc.note = String(item.note).trim();
      }
      if (actorId) {
        recordDoc.updatedBy = actorId;
      }
      const updated = await recordDoc.save();
      savedRecords.push(updated);

      try {
        await notificationService.createGradeRecordNotification({
          recipient: itemStudentId,
          sender: actorId,
          gradeRecord: updated,
          teachingAssignment: taDoc,
          isUpdate: true,
        });
        await emailNotificationService.triggerParentAcademicGradeEmail({
          student: itemStudentId,
          gradeRecord: updated,
          teachingAssignment: taDoc,
          score: validatedValue,
          gradeType: itemGradeType,
          semester: itemSemester,
          note: updated.note,
        });
      } catch {
        // Bỏ qua lỗi tạo thông báo để không gián đoạn lưu hàng loạt
      }
    } else {
      const created = new GradeRecord({
        student: itemStudentId,
        teachingAssignment: taDoc._id,
        semester: itemSemester,
        gradeType: itemGradeType,
        value: validatedValue,
        weight: resolvedWeight,
        note: item.note ? String(item.note).trim() : "",
        createdBy: actorId,
        updatedBy: actorId,
      });
      const saved = await created.save();
      savedRecords.push(saved);

      try {
        await notificationService.createGradeRecordNotification({
          recipient: itemStudentId,
          sender: actorId,
          gradeRecord: saved,
          teachingAssignment: taDoc,
          isUpdate: false,
        });
        await emailNotificationService.triggerParentAcademicGradeEmail({
          student: itemStudentId,
          gradeRecord: saved,
          teachingAssignment: taDoc,
          score: validatedValue,
          gradeType: itemGradeType,
          semester: itemSemester,
          note: saved.note,
        });
      } catch {
        // Bỏ qua lỗi tạo thông báo để không gián đoạn lưu hàng loạt
      }
    }
  }

  return {
    records: savedRecords,
    count: savedRecords.length,
  };
};

/**
 * Truy vấn danh sách điểm và tính điểm trung bình theo học sinh / lớp / môn / học kỳ
 */
const getGradeRecords = async (query = {}, context = {}) => {
  const { user, targetTeachingAssignment } = context;
  const {
    student,
    studentId,
    teachingAssignment,
    classId,
    class: classParam,
    subjectId,
    subject: subjectParam,
    semester,
    academicYear,
    gradeType,
  } = query;

  const filter = { isDeleted: false };

  const targetStudentId = student || studentId;
  const targetClassId = classId || classParam;
  const targetSubjectId = subjectId || subjectParam;

  // 1. Phân quyền Học sinh: chỉ được xem điểm của chính mình
  if (user?.role === "student") {
    const currentUserId = (user.userId || user._id || user.id)?.toString();
    if (targetStudentId && targetStudentId.toString() !== currentUserId) {
      throw createAppError(
        "Học sinh chỉ có quyền xem điểm số của chính mình!",
        403
      );
    }
    filter.student = currentUserId;
  } else if (user?.role === "parent") {
    // Phân quyền Phụ huynh: chỉ được xem điểm của các học sinh trong childrenRefs
    const currentUserId = (user.userId || user._id || user.id)?.toString();
    const parentQuery = User.findOne({
      _id: currentUserId,
      role: "parent",
      isDeleted: { $ne: true },
    });
    const parentDoc =
      parentQuery && typeof parentQuery.select === "function"
        ? await parentQuery.select("_id childrenRefs").lean()
        : await parentQuery;

    const childrenIdStrings = Array.isArray(parentDoc?.childrenRefs)
      ? parentDoc.childrenRefs
          .map((c) => (c?._id || c)?.toString())
          .filter(Boolean)
      : [];

    if (targetStudentId) {
      if (!childrenIdStrings.includes(targetStudentId.toString())) {
        throw createAppError(
          "Phụ huynh chỉ có quyền xem điểm số của học sinh được liên kết trong danh sách con (childrenRefs)!",
          403
        );
      }
      filter.student = targetStudentId;
    } else {
      filter.student = { $in: childrenIdStrings };
    }
  } else if (targetStudentId) {
    if (!mongoose.Types.ObjectId.isValid(targetStudentId)) {
      throw createAppError("Mã học sinh (student) không hợp lệ", 400);
    }
    filter.student = targetStudentId;
  }

  // 2. Lọc theo học kỳ & loại điểm
  if (semester) {
    const normalizedSemester = String(semester).trim();
    if (!SUPPORTED_SEMESTERS.includes(normalizedSemester)) {
      throw createAppError(
        `Học kỳ '${semester}' không hợp lệ. Chỉ chấp nhận: ${SUPPORTED_SEMESTERS.join(", ")}`,
        400
      );
    }
    filter.semester = normalizedSemester;
  }

  if (gradeType) {
    const normalizedType = String(gradeType).toLowerCase().trim();
    if (!SUPPORTED_GRADE_TYPES.includes(normalizedType)) {
      throw createAppError(`Loại điểm '${gradeType}' không hợp lệ`, 400);
    }
    filter.gradeType = normalizedType;
  }

  // 3. Lọc theo TeachingAssignment hoặc Lớp / Môn / Năm học
  if (teachingAssignment) {
    if (!mongoose.Types.ObjectId.isValid(teachingAssignment)) {
      throw createAppError(
        "Mã phân công giảng dạy (teachingAssignment) không hợp lệ",
        400
      );
    }

    let taDoc = targetTeachingAssignment;
    if (!taDoc) {
      taDoc = await TeachingAssignment.findOne({
        _id: teachingAssignment,
        isDeleted: false,
      });
    }

    if (!taDoc) {
      throw createAppError(
        "Phân công giảng dạy không tồn tại hoặc đã bị xóa",
        404
      );
    }

    if (user?.role === "teacher") {
      const assignedTeacherId = (taDoc.teacher?._id || taDoc.teacher)?.toString();
      const currentUserId = (user.userId || user._id || user.id)?.toString();
      if (assignedTeacherId !== currentUserId) {
        // Kiểm tra xem có phải GVCN của lớp đó không
        const cls = await Class.findOne({
          _id: taDoc.class?._id || taDoc.class,
          isDeleted: false,
        });
        const homeroomId = (
          cls?.homeroomTeacher?._id || cls?.homeroomTeacher
        )?.toString();
        if (!homeroomId || homeroomId !== currentUserId) {
          throw createAppError(
            "Bạn không được phân công giảng dạy lớp/môn học này, không có quyền truy cập sổ điểm!",
            403
          );
        }
      }
    }

    filter.teachingAssignment = taDoc._id;
  } else if (targetClassId || targetSubjectId || academicYear || user?.role === "teacher") {
    const taQuery = { isDeleted: false };

    if (targetClassId) {
      if (!mongoose.Types.ObjectId.isValid(targetClassId)) {
        throw createAppError("Mã lớp học (classId) không hợp lệ", 400);
      }
      taQuery.class = targetClassId;
    }

    if (targetSubjectId) {
      if (!mongoose.Types.ObjectId.isValid(targetSubjectId)) {
        throw createAppError("Mã môn học (subjectId) không hợp lệ", 400);
      }
      taQuery.subject = targetSubjectId;
    }

    if (academicYear) {
      taQuery.academicYear = String(academicYear).trim();
    }

    if (user?.role === "teacher") {
      const currentUserId = (user.userId || user._id || user.id)?.toString();
      const homeroomClasses = await Class.find({
        homeroomTeacher: currentUserId,
        isDeleted: false,
      }).select("_id");
      const homeroomClassIds = homeroomClasses.map((c) => c._id);

      taQuery.$or = [
        { teacher: currentUserId },
        ...(homeroomClassIds.length > 0
          ? [{ class: { $in: homeroomClassIds } }]
          : []),
      ];
    }

    const matchedAssignments = await TeachingAssignment.find(taQuery).select("_id");

    if (
      user?.role === "teacher" &&
      (targetClassId || targetSubjectId) &&
      matchedAssignments.length === 0
    ) {
      // Kiểm tra xem lớp/môn đó có phân công cho GV khác hay không để trả 403 đúng chuẩn
      const rawCheckQuery = { isDeleted: false };
      if (targetClassId) rawCheckQuery.class = targetClassId;
      if (targetSubjectId) rawCheckQuery.subject = targetSubjectId;
      const existingOtherTa = await TeachingAssignment.findOne(rawCheckQuery);
      if (existingOtherTa) {
        throw createAppError(
          "Bạn không được phân công giảng dạy lớp/môn học này, không có quyền truy cập sổ điểm!",
          403
        );
      }
    }

    filter.teachingAssignment = {
      $in: matchedAssignments.map((a) => a._id),
    };
  }

  const hasPagination =
    query.page !== undefined || query.limit !== undefined;
  const pageNum = Math.max(1, parseInt(query.page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(query.limit, 10) || 50));
  const skip = (pageNum - 1) * limitNum;

  const findQuery = GradeRecord.find(filter)
    .sort({ semester: 1, gradeType: 1, createdAt: 1 })
    .populate("student", "fullName userCode email className classRef")
    .populate({
      path: "teachingAssignment",
      select: "class subject teacher academicYear semester",
      populate: [
        { path: "class", select: "name academicYear" },
        { path: "subject", select: "name code" },
        { path: "teacher", select: "fullName userCode email" },
      ],
    });

  let records;
  let total;
  if (hasPagination) {
    [records, total] = await Promise.all([
      findQuery.skip(skip).limit(limitNum).lean(),
      GradeRecord.countDocuments(filter),
    ]);
  } else {
    records = await findQuery.lean();
    total = records.length;
  }

  // Tính điểm trung bình tổng của tập kết quả
  const average = calculateWeightedAverage(records);

  // Nhóm và tính điểm trung bình theo từng (Học sinh - Phân công môn học - Học kỳ)
  const groupedMap = new Map();
  for (const rec of records) {
    const sId = (rec.student?._id || rec.student)?.toString() || "unknown";
    const taId =
      (rec.teachingAssignment?._id || rec.teachingAssignment)?.toString() ||
      "unknown";
    const sem = rec.semester || "HK1";
    const groupKey = `${sId}_${taId}_${sem}`;

    if (!groupedMap.has(groupKey)) {
      groupedMap.set(groupKey, {
        student: rec.student,
        teachingAssignment: rec.teachingAssignment,
        semester: sem,
        records: [],
      });
    }
    groupedMap.get(groupKey).records.push(rec);
  }

  const summaries = Array.from(groupedMap.values()).map((group) => {
    const avg = calculateWeightedAverage(group.records);
    return {
      student: group.student,
      teachingAssignment: group.teachingAssignment,
      semester: group.semester,
      recordCount: group.records.length,
      average: avg,
      academicPerformance: classifyAcademicPerformance(avg),
      records: group.records,
    };
  });

  // Thu thập danh sách năm học có dữ liệu điểm (hỗ trợ xem lại sổ điểm theo từng năm học)
  let availableAcademicYears = [];
  if (mongoose.connection?.readyState === 1) {
    try {
      if (filter.student) {
        const studentTaIds = await GradeRecord.distinct("teachingAssignment", {
          student: filter.student,
          isDeleted: false,
        });
        if (studentTaIds.length > 0) {
          const years = await TeachingAssignment.distinct("academicYear", {
            _id: { $in: studentTaIds },
            isDeleted: false,
          });
          availableAcademicYears = years.filter(Boolean).sort().reverse();
        }
      } else if (user?.role === "admin") {
        const years = await TeachingAssignment.distinct("academicYear", {
          isDeleted: false,
        });
        availableAcademicYears = years.filter(Boolean).sort().reverse();
      }
    } catch {
      availableAcademicYears = [];
    }
  }

  return {
    records,
    average,
    academicPerformance: classifyAcademicPerformance(average),
    weightConfig: getGradeWeightConfig(),
    summaries,
    availableAcademicYears,
    pagination: {
      total,
      page: hasPagination ? pageNum : 1,
      limit: hasPagination ? limitNum : total || 50,
      totalPages: hasPagination ? Math.ceil(total / limitNum) || 1 : 1,
    },
  };
};

/**
 * [Admin] Tra cứu sổ điểm toàn trường theo năm học, khối, lớp, môn học, học kỳ và học sinh
 */
const getAdminGradebookOverview = async (query = {}, context = {}) => {
  const { user } = context;
  if (!user || user.role !== "admin") {
    throw createAppError(
      "Chỉ Quản trị viên (Admin) mới có quyền xem sổ điểm tổng hợp toàn trường!",
      403
    );
  }

  const {
    academicYear,
    gradeId,
    classId,
    subjectId,
    semester,
    search,
    studentId,
  } = query;

  const pageNum = Math.max(1, parseInt(query.page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(query.limit, 10) || 15));

  // 1. Thu thập toàn bộ danh sách năm học thực tế từ TeachingAssignment, Class và ClassHistory
  const [taYears, classYears, historyYears] = await Promise.all([
    TeachingAssignment.distinct("academicYear", { isDeleted: false }),
    Class.distinct("academicYear", { isDeleted: false }),
    ClassHistory.distinct("academicYear", { isDeleted: false }),
  ]);

  const availableAcademicYears = Array.from(
    new Set([...taYears, ...classYears, ...historyYears].filter(Boolean))
  )
    .map((y) => String(y).trim())
    .filter(Boolean)
    .sort()
    .reverse();

  const normalizedYear =
    academicYear && String(academicYear).trim() && String(academicYear).trim() !== "ALL"
      ? String(academicYear).trim()
      : null;

  if (semester && String(semester).trim() !== "ALL") {
    const normalizedSem = String(semester).trim();
    if (!SUPPORTED_SEMESTERS.includes(normalizedSem)) {
      throw createAppError(
        `Học kỳ '${semester}' không hợp lệ. Chỉ chấp nhận: ${SUPPORTED_SEMESTERS.join(", ")}`,
        400
      );
    }
  }

  // 2. Lấy metadata bộ lọc (Khối, Lớp theo năm học, Môn học)
  const classOptionFilter = { isDeleted: false };
  if (normalizedYear) {
    classOptionFilter.academicYear = normalizedYear;
  }
  const [grades, classes, subjects] = await Promise.all([
    Grade.find({ isDeleted: false }).select("_id name level").sort({ level: 1 }).lean(),
    Class.find(classOptionFilter)
      .populate("grade", "name level")
      .select("_id name academicYear grade")
      .sort({ academicYear: -1, name: 1 })
      .lean(),
    Subject.find({ isDeleted: false }).select("_id name code").sort({ name: 1 }).lean(),
  ]);

  // 3. Lọc TeachingAssignment theo năm học / khối / lớp / môn
  const taFilter = { isDeleted: false };
  if (normalizedYear) {
    taFilter.academicYear = normalizedYear;
  }

  if (classId && String(classId).trim() !== "ALL") {
    if (!mongoose.Types.ObjectId.isValid(classId)) {
      throw createAppError("Mã lớp học (classId) không hợp lệ", 400);
    }
    taFilter.class = classId;
  } else if (gradeId && String(gradeId).trim() !== "ALL") {
    if (!mongoose.Types.ObjectId.isValid(gradeId)) {
      throw createAppError("Mã khối học (gradeId) không hợp lệ", 400);
    }
    const gradeClassFilter = { grade: gradeId, isDeleted: false };
    if (normalizedYear) gradeClassFilter.academicYear = normalizedYear;
    const gradeClasses = await Class.find(gradeClassFilter).select("_id").lean();
    taFilter.class = { $in: gradeClasses.map((c) => c._id) };
  }

  if (subjectId && String(subjectId).trim() !== "ALL") {
    if (!mongoose.Types.ObjectId.isValid(subjectId)) {
      throw createAppError("Mã môn học (subjectId) không hợp lệ", 400);
    }
    taFilter.subject = subjectId;
  }

  const matchedAssignments = await TeachingAssignment.find(taFilter).select("_id").lean();
  const taIds = matchedAssignments.map((ta) => ta._id);

  // 4. Truy vấn GradeRecord (soft-delete isDeleted: false)
  const recordFilter = {
    isDeleted: false,
    teachingAssignment: { $in: taIds },
  };
  if (semester && String(semester).trim() !== "ALL") {
    recordFilter.semester = String(semester).trim();
  }
  if (studentId && String(studentId).trim() !== "ALL") {
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      throw createAppError("Mã học sinh (studentId) không hợp lệ", 400);
    }
    recordFilter.student = studentId;
  }

  const records =
    taIds.length > 0
      ? await GradeRecord.find(recordFilter)
          .sort({ semester: 1, gradeType: 1, createdAt: 1 })
          .populate("student", "fullName userCode email className")
          .populate({
            path: "teachingAssignment",
            select: "class subject teacher academicYear semester",
            populate: [
              {
                path: "class",
                select: "name academicYear grade",
                populate: { path: "grade", select: "name level" },
              },
              { path: "subject", select: "name code" },
              { path: "teacher", select: "fullName userCode" },
            ],
          })
          .lean()
      : [];

  // 5. Gom nhóm thành từng dòng sổ điểm theo (Học sinh - Lớp/Môn - Học kỳ)
  const groupedMap = new Map();
  for (const rec of records) {
    if (!rec.student || !rec.teachingAssignment) continue;
    const sId = (rec.student._id || rec.student).toString();
    const taId = (rec.teachingAssignment._id || rec.teachingAssignment).toString();
    const sem = rec.semester || "HK1";
    const key = `${sId}_${taId}_${sem}`;

    if (!groupedMap.has(key)) {
      groupedMap.set(key, {
        key,
        student: rec.student,
        teachingAssignment: rec.teachingAssignment,
        academicYear:
          rec.teachingAssignment.academicYear ||
          rec.teachingAssignment.class?.academicYear ||
          "",
        semester: sem,
        components: {
          oral: [],
          "15min": [],
          regular: [],
          "45min": [],
          midterm: [],
          final: [],
        },
        records: [],
      });
    }

    const row = groupedMap.get(key);
    row.records.push(rec);
    if (Array.isArray(row.components[rec.gradeType])) {
      row.components[rec.gradeType].push(rec.value);
    }
  }

  let allRows = Array.from(groupedMap.values()).map((row) => {
    const avg = calculateWeightedAverage(row.records);
    return {
      key: row.key,
      student: row.student,
      classInfo: row.teachingAssignment.class || null,
      subject: row.teachingAssignment.subject || null,
      teacher: row.teachingAssignment.teacher || null,
      academicYear: row.academicYear,
      semester: row.semester,
      components: row.components,
      recordCount: row.records.length,
      average: avg,
      academicPerformance: classifyAcademicPerformance(avg),
    };
  });

  // Lọc theo từ khóa tên / mã học sinh / môn học / lớp
  const trimmedSearch = search ? String(search).trim().toLowerCase() : "";
  if (trimmedSearch) {
    allRows = allRows.filter((row) => {
      const hay = [
        row.student?.fullName,
        row.student?.userCode,
        row.student?.email,
        row.classInfo?.name,
        row.subject?.name,
        row.subject?.code,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(trimmedSearch);
    });
  }

  // Sắp xếp ổn định theo Năm học (mới nhất) -> Lớp -> Tên học sinh -> Môn -> Học kỳ
  allRows.sort((a, b) => {
    const yCmp = String(b.academicYear || "").localeCompare(String(a.academicYear || ""));
    if (yCmp !== 0) return yCmp;
    const cCmp = String(a.classInfo?.name || "").localeCompare(String(b.classInfo?.name || ""), "vi");
    if (cCmp !== 0) return cCmp;
    const sCmp = String(a.student?.fullName || "").localeCompare(String(b.student?.fullName || ""), "vi");
    if (sCmp !== 0) return sCmp;
    const subCmp = String(a.subject?.name || "").localeCompare(String(b.subject?.name || ""), "vi");
    if (subCmp !== 0) return subCmp;
    return String(a.semester || "").localeCompare(String(b.semester || ""));
  });

  // 6. Thống kê tổng quan trên toàn tập đã lọc
  const validAvgs = allRows.map((r) => r.average).filter((v) => v !== null && v !== undefined);
  const overallAverage =
    validAvgs.length > 0
      ? Number((validAvgs.reduce((acc, v) => acc + v, 0) / validAvgs.length).toFixed(2))
      : null;

  let excellentCount = 0;
  let goodCount = 0;
  let averageCount = 0;
  let belowAverageCount = 0;
  for (const v of validAvgs) {
    if (v >= 8.0) excellentCount += 1;
    else if (v >= 6.5) goodCount += 1;
    else if (v >= 5.0) averageCount += 1;
    else belowAverageCount += 1;
  }

  const totalRows = allRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / limitNum));
  const safePage = Math.min(pageNum, totalPages);
  const start = (safePage - 1) * limitNum;
  const paginatedRows = allRows.slice(start, start + limitNum);

  return {
    rows: paginatedRows,
    stats: {
      totalRows,
      totalRecords: records.length,
      overallAverage,
      excellentCount,
      goodCount,
      averageCount,
      belowAverageCount,
    },
    weightConfig: getGradeWeightConfig(),
    availableAcademicYears,
    filters: {
      grades,
      classes,
      subjects,
    },
    pagination: {
      page: safePage,
      limit: limitNum,
      total: totalRows,
      totalPages,
    },
  };
};

/**
 * Tính ĐTB cả năm cho 1 môn theo Thông tư 22/2021/TT-BGDĐT: (HK1 + 2 * HK2) / 3.
 * Chỉ tính khi có đủ HK1 & HK2 (hoặc có điểm CaNam trực tiếp); ngược lại trả null (không suy diễn).
 */
const calculateSubjectYearAverage = (hk1Avg, hk2Avg, caNamAvg = null) => {
  if (hk1Avg !== null && hk1Avg !== undefined && hk2Avg !== null && hk2Avg !== undefined) {
    return Number(((hk1Avg + hk2Avg * 2) / 3).toFixed(2));
  }
  if (caNamAvg !== null && caNamAvg !== undefined) {
    return Number(Number(caNamAvg).toFixed(2));
  }
  return null;
};

/**
 * [Admin] Danh sách học sinh toàn trường kèm điểm trung bình cả năm theo năm học (1 hàng = 1 học sinh)
 */
const getAdminStudentGradebooks = async (query = {}, context = {}) => {
  const { user } = context;
  if (!user || user.role !== "admin") {
    throw createAppError(
      "Chỉ Quản trị viên (Admin) mới có quyền xem sổ điểm học sinh toàn trường!",
      403
    );
  }

  const { academicYear, gradeId, classId, search } = query;
  const pageNum = Math.max(1, parseInt(query.page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(query.limit, 10) || 15));

  // 1. Danh sách năm học thực tế
  const [taYears, classYears, historyYears] = await Promise.all([
    TeachingAssignment.distinct("academicYear", { isDeleted: false }),
    Class.distinct("academicYear", { isDeleted: false }),
    ClassHistory.distinct("academicYear", { isDeleted: false }),
  ]);

  const availableAcademicYears = Array.from(
    new Set([...taYears, ...classYears, ...historyYears].filter(Boolean))
  )
    .map((y) => String(y).trim())
    .filter(Boolean)
    .sort()
    .reverse();

  const selectedAcademicYear =
    academicYear && String(academicYear).trim() && String(academicYear).trim() !== "ALL"
      ? String(academicYear).trim()
      : availableAcademicYears[0] || null;

  // 2. Metadata bộ lọc Khối & Lớp theo năm học
  const classOptionFilter = { isDeleted: false };
  if (selectedAcademicYear) {
    classOptionFilter.academicYear = selectedAcademicYear;
  }
  const [grades, allYearClasses] = await Promise.all([
    Grade.find({ isDeleted: false }).select("_id name level").sort({ level: 1 }).lean(),
    Class.find(classOptionFilter)
      .populate("grade", "name level")
      .select("_id name academicYear grade")
      .sort({ academicYear: -1, name: 1 })
      .lean(),
  ]);

  // 3. Lọc lớp mục tiêu theo gradeId / classId
  let targetClasses = allYearClasses;
  if (classId && String(classId).trim() !== "ALL") {
    if (!mongoose.Types.ObjectId.isValid(classId)) {
      throw createAppError("Mã lớp học (classId) không hợp lệ", 400);
    }
    targetClasses = allYearClasses.filter((c) => c._id.toString() === String(classId));
  } else if (gradeId && String(gradeId).trim() !== "ALL") {
    if (!mongoose.Types.ObjectId.isValid(gradeId)) {
      throw createAppError("Mã khối học (gradeId) không hợp lệ", 400);
    }
    targetClasses = allYearClasses.filter(
      (c) => String(c.grade?._id || c.grade) === String(gradeId)
    );
  }

  const targetClassIds = targetClasses.map((c) => c._id);
  const classMap = new Map(allYearClasses.map((c) => [c._id.toString(), c]));

  // 4. Tìm các TeachingAssignment thuộc năm học & lớp mục tiêu
  const taFilter = { isDeleted: false };
  if (selectedAcademicYear) taFilter.academicYear = selectedAcademicYear;
  if (classId && String(classId).trim() !== "ALL") {
    taFilter.class = classId;
  } else if (gradeId && String(gradeId).trim() !== "ALL") {
    taFilter.class = { $in: targetClassIds };
  }

  const matchedAssignments = await TeachingAssignment.find(taFilter)
    .populate("class", "name academicYear grade")
    .populate("subject", "name code")
    .select("_id class subject academicYear")
    .lean();
  const taIds = matchedAssignments.map((ta) => ta._id);
  const taMap = new Map(matchedAssignments.map((ta) => [ta._id.toString(), ta]));

  // 5. Thu thập tất cả học sinh trong phạm vi năm học / khối / lớp (từ User, ClassHistory và GradeRecord)
  const [currentStudents, histories, gradeRecords] = await Promise.all([
    targetClassIds.length > 0
      ? User.find({
          role: "student",
          isDeleted: { $ne: true },
          classRef: { $in: targetClassIds },
        })
          .select("_id fullName userCode email classRef className")
          .lean()
      : [],
    selectedAcademicYear && targetClassIds.length > 0
      ? ClassHistory.find({
          academicYear: selectedAcademicYear,
          classRef: { $in: targetClassIds },
          isDeleted: { $ne: true },
        })
          .populate("student", "fullName userCode email classRef className")
          .lean()
      : [],
    taIds.length > 0
      ? GradeRecord.find({
          isDeleted: false,
          teachingAssignment: { $in: taIds },
        })
          .populate("student", "fullName userCode email classRef className")
          .select("student teachingAssignment semester gradeType value weight")
          .lean()
      : [],
  ]);

  // Bản đồ học sinh: studentId -> { student, classInfo, academicYear, subjectMap }
  const studentMap = new Map();

  const ensureStudentEntry = (studentDoc, clsInfo) => {
    if (!studentDoc || !studentDoc._id) return null;
    const sId = studentDoc._id.toString();
    if (!studentMap.has(sId)) {
      studentMap.set(sId, {
        student: {
          _id: studentDoc._id,
          fullName: studentDoc.fullName || "",
          userCode: studentDoc.userCode || "",
          email: studentDoc.email || "",
        },
        classInfo: clsInfo || null,
        academicYear: selectedAcademicYear || clsInfo?.academicYear || "",
        subjectMap: new Map(), // subjectId -> { hk1: [], hk2: [], CaNam: [] }
      });
    } else if (clsInfo && !studentMap.get(sId).classInfo) {
      studentMap.get(sId).classInfo = clsInfo;
    }
    return studentMap.get(sId);
  };

  for (const st of currentStudents) {
    const cls = st.classRef ? classMap.get(st.classRef.toString()) || null : null;
    ensureStudentEntry(st, cls);
  }

  for (const h of histories) {
    if (!h.student) continue;
    const cls =
      (h.classRef && classMap.get(h.classRef.toString())) ||
      (h.className ? { _id: h.classRef, name: h.className, academicYear: h.academicYear } : null);
    ensureStudentEntry(h.student, cls);
  }

  for (const rec of gradeRecords) {
    if (!rec.student) continue;
    const ta = taMap.get(rec.teachingAssignment?.toString());
    if (!ta) continue;
    const cls = ta.class || null;
    const entry = ensureStudentEntry(rec.student, cls);
    if (!entry) continue;

    const subjectId = (ta.subject?._id || ta.subject || ta._id).toString();
    if (!entry.subjectMap.has(subjectId)) {
      entry.subjectMap.set(subjectId, { HK1: [], HK2: [], CaNam: [] });
    }
    const semBucket = entry.subjectMap.get(subjectId);
    const sem = rec.semester || "HK1";
    if (semBucket[sem]) {
      semBucket[sem].push(rec);
    }
  }

  // 6. Tính điểm HK1, HK2 và Điểm cả năm cho từng học sinh
  let studentsList = Array.from(studentMap.values()).map((entry) => {
    const hk1SubjectAvgs = [];
    const hk2SubjectAvgs = [];
    const yearSubjectAvgs = [];

    for (const semBucket of entry.subjectMap.values()) {
      const hk1Avg = calculateWeightedAverage(semBucket.HK1);
      const hk2Avg = calculateWeightedAverage(semBucket.HK2);
      const caNamAvg = calculateWeightedAverage(semBucket.CaNam);
      if (hk1Avg !== null) hk1SubjectAvgs.push(hk1Avg);
      if (hk2Avg !== null) hk2SubjectAvgs.push(hk2Avg);
      const subYearAvg = calculateSubjectYearAverage(hk1Avg, hk2Avg, caNamAvg);
      if (subYearAvg !== null) yearSubjectAvgs.push(subYearAvg);
    }

    const hk1Average =
      hk1SubjectAvgs.length > 0
        ? Number((hk1SubjectAvgs.reduce((a, b) => a + b, 0) / hk1SubjectAvgs.length).toFixed(2))
        : null;
    const hk2Average =
      hk2SubjectAvgs.length > 0
        ? Number((hk2SubjectAvgs.reduce((a, b) => a + b, 0) / hk2SubjectAvgs.length).toFixed(2))
        : null;
    const yearAverage =
      yearSubjectAvgs.length > 0
        ? Number((yearSubjectAvgs.reduce((a, b) => a + b, 0) / yearSubjectAvgs.length).toFixed(2))
        : null;

    return {
      student: entry.student,
      classInfo: entry.classInfo
        ? {
            _id: entry.classInfo._id,
            name: entry.classInfo.name,
            academicYear: entry.classInfo.academicYear || entry.academicYear,
          }
        : null,
      academicYear: entry.academicYear,
      subjectCount: entry.subjectMap.size,
      hk1Average,
      hk2Average,
      yearAverage,
      academicPerformance:
        yearAverage !== null ? classifyAcademicPerformance(yearAverage) : null,
    };
  });

  // Lọc theo từ khóa tìm kiếm (tên / mã HS / email / lớp)
  const trimmedSearch = search ? String(search).trim().toLowerCase() : "";
  if (trimmedSearch) {
    studentsList = studentsList.filter((item) => {
      const hay = [
        item.student?.fullName,
        item.student?.userCode,
        item.student?.email,
        item.classInfo?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(trimmedSearch);
    });
  }

  // Sắp xếp theo Lớp -> Họ tên học sinh
  studentsList.sort((a, b) => {
    const cCmp = String(a.classInfo?.name || "").localeCompare(String(b.classInfo?.name || ""), "vi");
    if (cCmp !== 0) return cCmp;
    return String(a.student?.fullName || "").localeCompare(String(b.student?.fullName || ""), "vi");
  });

  // 7. Thống kê tổng quan toàn trường
  const validYearAvgs = studentsList
    .map((s) => s.yearAverage)
    .filter((v) => v !== null && v !== undefined);
  const overallYearAverage =
    validYearAvgs.length > 0
      ? Number((validYearAvgs.reduce((a, b) => a + b, 0) / validYearAvgs.length).toFixed(2))
      : null;

  let excellentCount = 0;
  let goodCount = 0;
  let averageCount = 0;
  let belowAverageCount = 0;
  for (const v of validYearAvgs) {
    if (v >= 8.0) excellentCount += 1;
    else if (v >= 6.5) goodCount += 1;
    else if (v >= 5.0) averageCount += 1;
    else belowAverageCount += 1;
  }

  const total = studentsList.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const safePage = Math.min(pageNum, totalPages);
  const start = (safePage - 1) * limitNum;
  const paginatedStudents = studentsList.slice(start, start + limitNum);

  return {
    students: paginatedStudents,
    selectedAcademicYear,
    availableAcademicYears,
    stats: {
      totalStudents: total,
      gradedStudents: validYearAvgs.length,
      overallYearAverage,
      excellentCount,
      goodCount,
      averageCount,
      belowAverageCount,
    },
    filters: {
      grades,
      classes: allYearClasses,
    },
    pagination: {
      page: safePage,
      limit: limitNum,
      total,
      totalPages,
    },
  };
};

/**
 * [Admin] Chi tiết bảng điểm tổng thể tất cả các môn của 1 học sinh trong năm học
 */
const getAdminStudentGradebookDetail = async (studentId, query = {}, context = {}) => {
  const { user } = context;
  if (!user || user.role !== "admin") {
    throw createAppError(
      "Chỉ Quản trị viên (Admin) mới có quyền xem bảng điểm chi tiết của học sinh!",
      403
    );
  }

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw createAppError("Mã học sinh không hợp lệ", 400);
  }

  const studentDoc = await User.findOne({
    _id: studentId,
    role: "student",
    isDeleted: { $ne: true },
  })
    .select("_id fullName userCode email classRef className")
    .populate("classRef", "name academicYear grade")
    .lean();

  if (!studentDoc) {
    throw createAppError("Không tìm thấy học sinh!", 404);
  }

  const requestedYear =
    query.academicYear && String(query.academicYear).trim() && String(query.academicYear).trim() !== "ALL"
      ? String(query.academicYear).trim()
      : null;

  // Lấy toàn bộ bản ghi điểm chưa xóa của học sinh
  const rawRecords = await GradeRecord.find({
    student: studentDoc._id,
    isDeleted: false,
  })
    .sort({ semester: 1, gradeType: 1, createdAt: 1 })
    .populate({
      path: "teachingAssignment",
      select: "class subject teacher academicYear semester",
      populate: [
        { path: "class", select: "name academicYear grade" },
        { path: "subject", select: "name code" },
        { path: "teacher", select: "fullName userCode" },
      ],
    })
    .lean();

  const filteredRecords = rawRecords.filter((rec) => {
    if (!rec.teachingAssignment) return false;
    if (!requestedYear) return true;
    const recYear =
      rec.teachingAssignment.academicYear || rec.teachingAssignment.class?.academicYear || "";
    return recYear === requestedYear;
  });

  // Lấy thông tin lớp theo ClassHistory của năm học (fallback sang classRef)
  let classInfo = null;
  if (requestedYear) {
    const history = await ClassHistory.findOne({
      student: studentDoc._id,
      academicYear: requestedYear,
      isDeleted: { $ne: true },
    })
      .populate("classRef", "name academicYear")
      .lean();
    if (history?.classRef) {
      classInfo = {
        _id: history.classRef._id,
        name: history.classRef.name,
        academicYear: history.academicYear,
      };
    } else if (history?.className) {
      classInfo = {
        _id: history.classRef || null,
        name: history.className,
        academicYear: history.academicYear,
      };
    }
  }
  if (!classInfo && filteredRecords[0]?.teachingAssignment?.class) {
    const c = filteredRecords[0].teachingAssignment.class;
    classInfo = { _id: c._id, name: c.name, academicYear: c.academicYear };
  }
  if (!classInfo && studentDoc.classRef) {
    classInfo = {
      _id: studentDoc.classRef._id,
      name: studentDoc.classRef.name,
      academicYear: studentDoc.classRef.academicYear,
    };
  }

  const emptyComponents = () => ({
    oral: [],
    "15min": [],
    regular: [],
    "45min": [],
    midterm: [],
    final: [],
  });

  // Gom nhóm theo Môn học
  const subjectMap = new Map();
  for (const rec of filteredRecords) {
    const ta = rec.teachingAssignment;
    const subId = (ta.subject?._id || ta.subject || ta._id).toString();
    if (!subjectMap.has(subId)) {
      subjectMap.set(subId, {
        subject: ta.subject || { _id: subId, name: "Môn học", code: "" },
        teacher: ta.teacher || null,
        hk1Records: [],
        hk2Records: [],
        caNamRecords: [],
        hk1Components: emptyComponents(),
        hk2Components: emptyComponents(),
        caNamComponents: emptyComponents(),
        allComponents: emptyComponents(),
        notes: new Set(),
      });
    }

    const bucket = subjectMap.get(subId);
    const sem = rec.semester || "HK1";
    if (sem === "HK1") {
      bucket.hk1Records.push(rec);
      if (bucket.hk1Components[rec.gradeType]) bucket.hk1Components[rec.gradeType].push(rec.value);
    } else if (sem === "HK2") {
      bucket.hk2Records.push(rec);
      if (bucket.hk2Components[rec.gradeType]) bucket.hk2Components[rec.gradeType].push(rec.value);
    } else {
      bucket.caNamRecords.push(rec);
      if (bucket.caNamComponents[rec.gradeType]) bucket.caNamComponents[rec.gradeType].push(rec.value);
    }

    if (bucket.allComponents[rec.gradeType]) {
      bucket.allComponents[rec.gradeType].push(rec.value);
    }
    if (rec.note && String(rec.note).trim()) {
      bucket.notes.add(String(rec.note).trim());
    }
  }

  const subjects = Array.from(subjectMap.values())
    .map((bucket) => {
      const hk1Average = calculateWeightedAverage(bucket.hk1Records);
      const hk2Average = calculateWeightedAverage(bucket.hk2Records);
      const caNamAverage = calculateWeightedAverage(bucket.caNamRecords);
      const yearAverage = calculateSubjectYearAverage(hk1Average, hk2Average, caNamAverage);

      return {
        subject: bucket.subject,
        teacher: bucket.teacher,
        components: {
          HK1: bucket.hk1Components,
          HK2: bucket.hk2Components,
          CaNam: bucket.caNamComponents,
          ALL: bucket.allComponents,
        },
        hk1Average,
        hk2Average,
        yearAverage,
        academicPerformance:
          yearAverage !== null ? classifyAcademicPerformance(yearAverage) : null,
        notes: Array.from(bucket.notes),
      };
    })
    .sort((a, b) =>
      String(a.subject?.name || "").localeCompare(String(b.subject?.name || ""), "vi")
    );

  const hk1Avgs = subjects.map((s) => s.hk1Average).filter((v) => v !== null);
  const hk2Avgs = subjects.map((s) => s.hk2Average).filter((v) => v !== null);
  const yearAvgs = subjects.map((s) => s.yearAverage).filter((v) => v !== null);

  const overallHk1 =
    hk1Avgs.length > 0
      ? Number((hk1Avgs.reduce((a, b) => a + b, 0) / hk1Avgs.length).toFixed(2))
      : null;
  const overallHk2 =
    hk2Avgs.length > 0
      ? Number((hk2Avgs.reduce((a, b) => a + b, 0) / hk2Avgs.length).toFixed(2))
      : null;
  const overallYear =
    yearAvgs.length > 0
      ? Number((yearAvgs.reduce((a, b) => a + b, 0) / yearAvgs.length).toFixed(2))
      : null;

  return {
    student: {
      _id: studentDoc._id,
      fullName: studentDoc.fullName,
      userCode: studentDoc.userCode,
      email: studentDoc.email,
    },
    classInfo,
    academicYear: requestedYear || classInfo?.academicYear || "",
    summary: {
      subjectCount: subjects.length,
      hk1Average: overallHk1,
      hk2Average: overallHk2,
      yearAverage: overallYear,
      academicPerformance:
        overallYear !== null ? classifyAcademicPerformance(overallYear) : null,
    },
    subjects,
    weightConfig: getGradeWeightConfig(),
  };
};

module.exports = {
  DEFAULT_GRADE_WEIGHTS,
  SUPPORTED_GRADE_TYPES,
  SUPPORTED_SEMESTERS,
  createAppError,
  getGradeWeightConfig,
  setGradeWeightConfig,
  resetGradeWeightConfig,
  resolveGradeWeight,
  validateGradeValue,
  calculateWeightedAverage,
  calculateSubjectGPA,
  calculateOverallGPA,
  classifyAcademicPerformance,
  createGradeRecord,
  updateGradeRecord,
  deleteGradeRecord,
  bulkUpsertGradeRecords,
  getGradeRecords,
  getAdminGradebookOverview,
  getAdminStudentGradebooks,
  getAdminStudentGradebookDetail,
};
