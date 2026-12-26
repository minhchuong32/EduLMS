const crypto = require("crypto");
const ExcelJS = require("exceljs");
const mongoose = require("mongoose");
const PlacementBatch = require("../models/PlacementBatch");
const PlacementDetail = require("../models/PlacementDetail");
const User = require("../models/User");
const Grade = require("../models/Grade");
const Class = require("../models/Class");
const ClassHistory = require("../models/ClassHistory");
const { hashPassword, hashPasswordsBatch } = require("../utils/password");
const notificationService = require("./notification.service");
const {
  MAX_PLACEMENT_ROWS,
  parseSpreadsheetBuffer,
  suggestColumnMapping,
  normalizeAndValidatePlacementRow,
  generatePlacementTemplate,
} = require("./placementParser.service");
const {
  runPlacementAlgorithm,
  computePlacementStats,
} = require("./placementAlgorithm.service");

const TEMP_PASSWORD_CHARSET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";

const createAppError = (message, statusCode = 400) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const generateTempPassword = (length = 12) => {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += TEMP_PASSWORD_CHARSET[crypto.randomInt(0, TEMP_PASSWORD_CHARSET.length)];
  }
  return out;
};

const normalizePlannedClasses = (plannedClasses = []) => {
  if (!Array.isArray(plannedClasses)) {
    throw createAppError("Danh sách lớp dự kiến phải là một mảng!", 400);
  }
  const seenNames = new Set();
  return plannedClasses.map((cls, idx) => {
    const name = String(cls?.name || "").trim();
    const combination = String(cls?.combination || "").trim().toUpperCase();
    const capacity = Number(cls?.capacity ?? 40);

    if (!name) {
      throw createAppError(`Lớp dự kiến thứ ${idx + 1} bị thiếu tên lớp!`, 400);
    }
    if (seenNames.has(name.toLowerCase())) {
      throw createAppError(`Tên lớp dự kiến '${name}' bị trùng lặp trong đợt!`, 400);
    }
    seenNames.add(name.toLowerCase());

    if (!combination) {
      throw createAppError(`Lớp '${name}' bị thiếu mã tổ hợp môn!`, 400);
    }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 60) {
      throw createAppError(`Sĩ số tối đa của lớp '${name}' phải là số nguyên từ 1 đến 60!`, 400);
    }

    let homeroomTeacher = null;
    if (cls?.homeroomTeacher) {
      if (!mongoose.Types.ObjectId.isValid(cls.homeroomTeacher)) {
        throw createAppError(`Mã GVCN dự kiến của lớp '${name}' không hợp lệ!`, 400);
      }
      homeroomTeacher = cls.homeroomTeacher;
    }

    return {
      name,
      combination,
      capacity,
      homeroomTeacher,
      room: String(cls?.room || "").trim().slice(0, 50),
    };
  });
};

const findActiveBatchOrThrow = async (batchId) => {
  const batch = await PlacementBatch.findOne({ _id: batchId, isDeleted: false });
  if (!batch) {
    throw createAppError("Đợt xếp lớp không tồn tại hoặc đã bị xóa!", 404);
  }
  return batch;
};

/**
 * Danh sách đợt xếp lớp (phân trang tối đa 50)
 */
const listBatches = async (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 20));
  const filter = { isDeleted: false };

  if (query.status && ["draft", "arranged", "applied"].includes(query.status)) {
    filter.status = query.status;
  }
  if (query.academicYear && String(query.academicYear).trim()) {
    filter.academicYear = String(query.academicYear).trim();
  }
  if (query.gradeLevel) {
    const level = Number(query.gradeLevel);
    if ([10, 11, 12].includes(level)) filter.gradeLevel = level;
  }

  const [batches, total] = await Promise.all([
    PlacementBatch.find(filter)
      .populate("createdBy", "fullName userCode email")
      .populate("appliedBy", "fullName userCode email")
      .populate("plannedClasses.homeroomTeacher", "fullName userCode email")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    PlacementBatch.countDocuments(filter),
  ]);

  const batchIds = batches.map((b) => b._id);
  const countsAgg =
    batchIds.length > 0
      ? await PlacementDetail.aggregate([
          { $match: { batchId: { $in: batchIds } } },
          {
            $group: {
              _id: "$batchId",
              totalStudents: { $sum: 1 },
              assignedStudents: {
                $sum: { $cond: [{ $ne: ["$assignedClassName", null] }, 1, 0] },
              },
            },
          },
        ])
      : [];

  const countMap = new Map(countsAgg.map((c) => [c._id.toString(), c]));
  const enriched = batches.map((b) => {
    const c = countMap.get(b._id.toString());
    return {
      ...b,
      studentCount: c?.totalStudents || 0,
      assignedCount: c?.assignedStudents || 0,
    };
  });

  return {
    batches: enriched,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

/**
 * Tạo đợt xếp lớp mới (trạng thái draft)
 */
const createBatch = async (payload, adminUserId) => {
  const plannedClasses = normalizePlannedClasses(payload.plannedClasses || []);
  const scoreScale = {
    min: Number(payload.scoreScale?.min ?? 0),
    max: Number(payload.scoreScale?.max ?? 50),
  };
  if (
    !Number.isFinite(scoreScale.min) ||
    !Number.isFinite(scoreScale.max) ||
    scoreScale.min < 0 ||
    scoreScale.max <= scoreScale.min
  ) {
    throw createAppError("Thang điểm xét tuyển không hợp lệ (min >= 0 và max > min)!", 400);
  }

  const batch = await PlacementBatch.create({
    name: String(payload.name).trim(),
    academicYear: String(payload.academicYear).trim(),
    gradeLevel: Number(payload.gradeLevel ?? 10),
    status: "draft",
    seed:
      payload.seed !== undefined && Number.isFinite(Number(payload.seed))
        ? Math.trunc(Number(payload.seed))
        : Math.floor(Date.now() % 1000000000) || 202601,
    scoreScale,
    plannedClasses,
    createdBy: adminUserId,
  });

  return PlacementBatch.findById(batch._id)
    .populate("createdBy", "fullName userCode email")
    .populate("plannedClasses.homeroomTeacher", "fullName userCode email")
    .lean();
};

/**
 * Lấy chi tiết đợt kèm danh sách học sinh và thống kê
 */
const getBatchDetail = async (batchId, query = {}) => {
  const batch = await PlacementBatch.findOne({ _id: batchId, isDeleted: false })
    .populate("createdBy", "fullName userCode email")
    .populate("appliedBy", "fullName userCode email")
    .populate("plannedClasses.homeroomTeacher", "fullName userCode email")
    .lean();

  if (!batch) {
    throw createAppError("Đợt xếp lớp không tồn tại hoặc đã bị xóa!", 404);
  }

  const allDetails = await PlacementDetail.find({ batchId: batch._id })
    .sort({ totalScore: -1, examCode: 1 })
    .lean();

  const stats = computePlacementStats(batch.plannedClasses, allDetails, batch.scoreScale);

  let filteredDetails = allDetails;
  if (query.className === "__UNASSIGNED__") {
    filteredDetails = allDetails.filter((d) => !d.assignedClassName);
  } else if (query.className && String(query.className).trim()) {
    filteredDetails = allDetails.filter((d) => d.assignedClassName === String(query.className).trim());
  }

  return {
    batch,
    details: filteredDetails,
    stats,
  };
};

/**
 * Cập nhật thông tin đợt & danh sách lớp dự kiến (chỉ khi chưa applied)
 */
const updateBatch = async (batchId, payload) => {
  const batch = await findActiveBatchOrThrow(batchId);
  if (batch.status === "applied") {
    throw createAppError("Đợt xếp lớp đã được áp dụng chính thức, không thể chỉnh sửa!", 400);
  }

  if (payload.name !== undefined) {
    const trimmed = String(payload.name).trim();
    if (trimmed.length < 2) {
      throw createAppError("Tên đợt xếp lớp phải có ít nhất 2 ký tự!", 400);
    }
    batch.name = trimmed;
  }
  if (payload.academicYear !== undefined) {
    batch.academicYear = String(payload.academicYear).trim();
  }
  if (payload.gradeLevel !== undefined) {
    const lvl = Number(payload.gradeLevel);
    if (![10, 11, 12].includes(lvl)) {
      throw createAppError("Khối học chỉ hỗ trợ 10, 11 hoặc 12!", 400);
    }
    batch.gradeLevel = lvl;
  }
  if (payload.seed !== undefined && Number.isFinite(Number(payload.seed))) {
    batch.seed = Math.trunc(Number(payload.seed));
  }
  if (payload.scoreScale !== undefined) {
    const min = Number(payload.scoreScale?.min ?? batch.scoreScale.min);
    const max = Number(payload.scoreScale?.max ?? batch.scoreScale.max);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max <= min) {
      throw createAppError("Thang điểm xét tuyển không hợp lệ!", 400);
    }
    batch.scoreScale = { min, max };
  }
  if (payload.plannedClasses !== undefined) {
    batch.plannedClasses = normalizePlannedClasses(payload.plannedClasses);
  }

  await batch.save();
  return PlacementBatch.findById(batch._id)
    .populate("createdBy", "fullName userCode email")
    .populate("plannedClasses.homeroomTeacher", "fullName userCode email")
    .lean();
};

/**
 * Xóa mềm đợt (chỉ khi chưa applied)
 */
const deleteBatch = async (batchId) => {
  const batch = await findActiveBatchOrThrow(batchId);
  if (batch.status === "applied") {
    throw createAppError("Không thể xóa đợt xếp lớp đã áp dụng chính thức!", 400);
  }
  batch.isDeleted = true;
  await batch.save();
  return { id: batch._id, deleted: true };
};

/**
 * Xem trước file Excel/CSV: trả header, 5 dòng mẫu và gợi ý ánh xạ cột
 */
const previewImportFile = async (batchId, file) => {
  await findActiveBatchOrThrow(batchId);
  if (!file || !file.buffer) {
    throw createAppError("Vui lòng tải lên file Excel (.xlsx) hoặc CSV (.csv)!", 400);
  }

  let parsed;
  try {
    parsed = await parseSpreadsheetBuffer(file.buffer, file.originalname);
  } catch {
    throw createAppError("Không đọc được file. Vui lòng kiểm tra định dạng .xlsx hoặc .csv!", 400);
  }

  if (parsed.headers.length === 0 || parsed.rows.length === 0) {
    throw createAppError("File không có tiêu đề hoặc không có dòng dữ liệu nào!", 400);
  }
  if (parsed.rows.length > MAX_PLACEMENT_ROWS) {
    throw createAppError(
      `File vượt quá giới hạn tối đa ${MAX_PLACEMENT_ROWS} dòng (hiện có ${parsed.rows.length} dòng)!`,
      400
    );
  }

  const suggestedMapping = suggestColumnMapping(parsed.headers);
  return {
    fileName: file.originalname,
    totalRows: parsed.rows.length,
    headers: parsed.headers,
    sampleRows: parsed.rows.slice(0, 5).map((r) => ({ row: r.rowNumber, ...r.data })),
    suggestedMapping,
  };
};

/**
 * Nhập dữ liệu học sinh vào đợt theo ánh xạ cột, trả danh sách hợp lệ / lỗi / cảnh báo
 */
const importStudentsToBatch = async (batchId, file, mappingInput, options = {}) => {
  const batch = await findActiveBatchOrThrow(batchId);
  if (batch.status === "applied") {
    throw createAppError("Đợt xếp lớp đã áp dụng chính thức, không thể nhập thêm dữ liệu!", 400);
  }
  if (!file || !file.buffer) {
    throw createAppError("Vui lòng tải lên file Excel (.xlsx) hoặc CSV (.csv)!", 400);
  }

  let parsed;
  try {
    parsed = await parseSpreadsheetBuffer(file.buffer, file.originalname);
  } catch {
    throw createAppError("Không đọc được file. Vui lòng kiểm tra định dạng .xlsx hoặc .csv!", 400);
  }

  if (parsed.rows.length === 0) {
    throw createAppError("File không có dòng dữ liệu học sinh nào!", 400);
  }
  if (parsed.rows.length > MAX_PLACEMENT_ROWS) {
    throw createAppError(
      `File vượt quá giới hạn tối đa ${MAX_PLACEMENT_ROWS} dòng (hiện có ${parsed.rows.length} dòng)!`,
      400
    );
  }

  let mapping = mappingInput;
  if (typeof mapping === "string" && mapping.trim()) {
    try {
      mapping = JSON.parse(mapping);
    } catch {
      throw createAppError("Định dạng mapping cột (JSON) không hợp lệ!", 400);
    }
  }
  if (!mapping || typeof mapping !== "object" || Object.keys(mapping).length === 0) {
    mapping = suggestColumnMapping(parsed.headers);
  }

  const validCombinations = new Set(
    (batch.plannedClasses || []).map((c) => String(c.combination).trim().toUpperCase())
  );
  const plannedClassNames = new Set((batch.plannedClasses || []).map((c) => c.name));

  // Kiểm tra trùng với User đã có trong hệ thống
  const existingUsers = await User.find({ isDeleted: { $ne: true } })
    .select("userCode email")
    .lean();
  const existingUserCodes = new Set(existingUsers.map((u) => String(u.userCode || "").trim()));
  const existingEmails = new Set(existingUsers.map((u) => String(u.email || "").trim().toLowerCase()));

  const replaceExisting = options.replaceExisting !== false;
  let existingBatchCodes = new Set();
  if (!replaceExisting) {
    const existingDetails = await PlacementDetail.find({ batchId: batch._id })
      .select("examCode")
      .lean();
    existingBatchCodes = new Set(existingDetails.map((d) => d.examCode));
  }

  const seenInFile = new Map();
  const validRecords = [];
  const errors = [];
  const warnings = [];

  for (const { rowNumber, data } of parsed.rows) {
    const check = normalizeAndValidatePlacementRow(data, mapping, {
      validCombinations,
      plannedClassNames,
      scoreScale: batch.scoreScale,
    });

    const rowErrors = [...check.errors];
    const code = check.parsed.examCode;

    if (code) {
      if (seenInFile.has(code)) {
        rowErrors.push(`Trùng Số báo danh '${code}' với dòng ${seenInFile.get(code)} trong file`);
      } else {
        seenInFile.set(code, rowNumber);
      }

      if (existingUserCodes.has(code)) {
        rowErrors.push(`Số báo danh '${code}' đã tồn tại trong hệ thống tài khoản`);
      } else if (existingBatchCodes.has(code)) {
        rowErrors.push(`Số báo danh '${code}' đã có trong đợt xếp lớp này`);
      }
    }

    if (check.parsed.email && existingEmails.has(check.parsed.email)) {
      rowErrors.push(`Email '${check.parsed.email}' đã tồn tại trong hệ thống`);
    }

    if (check.warnings.length > 0 && rowErrors.length === 0) {
      warnings.push({
        row: rowNumber,
        examCode: code,
        fullName: check.parsed.fullName,
        messages: check.warnings,
      });
    }

    if (rowErrors.length > 0) {
      errors.push({
        row: rowNumber,
        examCode: code,
        fullName: check.parsed.fullName,
        messages: rowErrors,
      });
    } else {
      validRecords.push({
        batchId: batch._id,
        ...check.parsed,
        applyStatus: "pending",
        applyError: "",
      });
    }
  }

  if (replaceExisting) {
    await PlacementDetail.deleteMany({ batchId: batch._id });
    if (batch.status === "arranged") {
      batch.status = "draft";
      await batch.save();
    }
  }

  let importedCount = 0;
  if (validRecords.length > 0) {
    const inserted = await PlacementDetail.insertMany(validRecords, { ordered: true });
    importedCount = inserted.length;
  }

  return {
    totalRows: parsed.rows.length,
    importedCount,
    errorCount: errors.length,
    warningCount: warnings.length,
    errors,
    warnings,
    mappingUsed: mapping,
  };
};

/**
 * Chạy hoặc chạy lại thuật toán xếp lớp (giữ nguyên học sinh isLocked)
 */
const arrangeBatch = async (batchId, options = {}) => {
  const batch = await findActiveBatchOrThrow(batchId);
  if (batch.status === "applied") {
    throw createAppError("Đợt xếp lớp đã được áp dụng chính thức, không thể chạy lại!", 400);
  }
  if (!batch.plannedClasses || batch.plannedClasses.length === 0) {
    throw createAppError("Vui lòng khai báo ít nhất 1 lớp dự kiến trước khi xếp lớp!", 400);
  }

  const details = await PlacementDetail.find({ batchId: batch._id }).lean();
  if (details.length === 0) {
    throw createAppError("Chưa có dữ liệu học sinh trong đợt để xếp lớp!", 400);
  }

  if (options.seed !== undefined && Number.isFinite(Number(options.seed))) {
    batch.seed = Math.trunc(Number(options.seed));
  }

  const assignments = runPlacementAlgorithm(batch.plannedClasses, details, batch.seed);

  const bulkOps = details.map((d) => {
    const res = assignments.get(String(d._id)) || {
      assignedClassName: null,
      matchedWish: null,
      unassignedReason: "Không thể xếp lớp",
      assignmentSource: "auto",
    };
    return {
      updateOne: {
        filter: { _id: d._id },
        update: {
          $set: {
            assignedClassName: res.assignedClassName,
            matchedWish: res.matchedWish,
            unassignedReason: res.unassignedReason,
            assignmentSource: d.isLocked ? d.assignmentSource : res.assignmentSource,
          },
        },
      },
    };
  });

  if (bulkOps.length > 0) {
    await PlacementDetail.bulkWrite(bulkOps);
  }

  batch.status = "arranged";
  await batch.save();

  return getBatchDetail(batch._id);
};

/**
 * Chỉnh tay lớp, bật/tắt khóa (isLocked) hoặc ghi chú cho 1 học sinh trong đợt
 */
const updatePlacementDetail = async (batchId, detailId, payload = {}) => {
  const batch = await findActiveBatchOrThrow(batchId);
  if (batch.status === "applied") {
    throw createAppError("Đợt xếp lớp đã được áp dụng chính thức, không thể chỉnh sửa!", 400);
  }

  const detail = await PlacementDetail.findOne({ _id: detailId, batchId: batch._id });
  if (!detail) {
    throw createAppError("Không tìm thấy học sinh trong đợt xếp lớp này!", 404);
  }

  if (payload.assignedClassName !== undefined) {
    const targetName = payload.assignedClassName ? String(payload.assignedClassName).trim() : null;
    if (targetName === null) {
      detail.assignedClassName = null;
      detail.matchedWish = null;
      detail.unassignedReason = "Đã gỡ khỏi lớp thủ công";
      detail.assignmentSource = "manual";
    } else {
      const targetCls = batch.plannedClasses.find((c) => c.name === targetName);
      if (!targetCls) {
        throw createAppError(`Lớp dự kiến '${targetName}' không tồn tại trong đợt!`, 400);
      }

      // Kiểm tra sĩ số tối đa nếu chuyển sang lớp khác
      if (detail.assignedClassName !== targetName) {
        const currentInTarget = await PlacementDetail.countDocuments({
          batchId: batch._id,
          assignedClassName: targetName,
        });
        if (currentInTarget >= targetCls.capacity) {
          throw createAppError(
            `Lớp '${targetName}' đã đạt sĩ số tối đa (${targetCls.capacity} học sinh)!`,
            400
          );
        }
      }

      detail.assignedClassName = targetName;
      const combo = targetCls.combination;
      detail.matchedWish =
        detail.wish1 === combo ? 1 : detail.wish2 === combo ? 2 : detail.wish3 === combo ? 3 : null;
      detail.unassignedReason = "";
      detail.assignmentSource = "manual";
    }
  }

  if (payload.isLocked !== undefined) {
    detail.isLocked = Boolean(payload.isLocked);
  }

  if (payload.note !== undefined) {
    const noteText = String(payload.note || "").trim();
    if (noteText.length > 300) {
      throw createAppError("Ghi chú không được vượt quá 300 ký tự!", 400);
    }
    detail.note = noteText;
  }

  await detail.save();

  const updatedView = await getBatchDetail(batch._id);
  return {
    detail: detail.toObject(),
    stats: updatedView.stats,
  };
};

/**
 * Áp dụng chính thức đợt xếp lớp — IDEMPOTENT cho MongoDB standalone (không dùng replica-set transaction)
 */
const applyBatch = async (batchId, adminUserId, options = {}) => {
  const batch = await findActiveBatchOrThrow(batchId);
  if (batch.status === "draft") {
    throw createAppError("Vui lòng chạy xếp lớp trước khi áp dụng chính thức!", 400);
  }
  if (batch.status === "applied") {
    return {
      alreadyApplied: true,
      batchStatus: "applied",
      appliedCount: await PlacementDetail.countDocuments({
        batchId: batch._id,
        applyStatus: "applied",
      }),
      failedCount: 0,
      skippedCount: 0,
      temporaryCredentials: [],
      notifiedTeachers: 0,
    };
  }

  const allDetails = await PlacementDetail.find({ batchId: batch._id });
  const unassigned = allDetails.filter((d) => !d.assignedClassName);
  if (unassigned.length > 0 && !options.ignoreUnassigned) {
    throw createAppError(
      `Còn ${unassigned.length} học sinh chưa được xếp lớp. Vui lòng gán lớp thủ công hoặc chọn xác nhận bỏ qua học sinh chưa xếp!`,
      400
    );
  }

  // 1. Đảm bảo Grade tồn tại
  let grade = await Grade.findOne({ level: batch.gradeLevel, isDeleted: false });
  if (!grade) {
    grade = await Grade.create({
      level: batch.gradeLevel,
      name: `Khối ${batch.gradeLevel}`,
    });
  }

  // 2. Đảm bảo từng Class dự kiến tồn tại (tạo mới nếu chưa có)
  const classDocMap = new Map();
  for (const planned of batch.plannedClasses) {
    let cls = await Class.findOne({
      name: planned.name,
      academicYear: batch.academicYear,
      isDeleted: false,
    });
    if (!cls) {
      cls = await Class.create({
        name: planned.name,
        grade: grade._id,
        academicYear: batch.academicYear,
        homeroomTeacher: planned.homeroomTeacher || null,
        room: planned.room || "",
        capacity: planned.capacity,
        description: `Tổ hợp ${planned.combination} — tạo từ đợt xếp lớp: ${batch.name}`,
      });
    } else if (planned.homeroomTeacher && !cls.homeroomTeacher) {
      cls.homeroomTeacher = planned.homeroomTeacher;
      await cls.save();
    }
    classDocMap.set(planned.name, cls);
  }

  // 3. Xử lý từng PlacementDetail đã được xếp lớp mà applyStatus !== "applied"
  const assignedDetails = allDetails.filter((d) => Boolean(d.assignedClassName));
  const pendingDetails = assignedDetails.filter((d) => d.applyStatus !== "applied");

  // Băm sẵn mật khẩu tạm song song bằng worker_threads (bcrypt cost >= 10) để tránh chậm/timeout khi áp dụng hàng trăm HS
  const existingUsersByCode = new Map();
  if (pendingDetails.length > 0) {
    const codes = pendingDetails.map((d) => d.examCode);
    const existingList = await User.find({ userCode: { $in: codes } });
    existingList.forEach((u) => existingUsersByCode.set(u.userCode, u));
  }
  const needNewUserDetails = pendingDetails.filter(
    (d) => !d.userId && !existingUsersByCode.has(d.examCode)
  );
  const preGeneratedMap = new Map();
  if (needNewUserDetails.length > 0) {
    const plainList = needNewUserDetails.map(() => generateTempPassword(12));
    const hashList = await hashPasswordsBatch(plainList, 10);
    needNewUserDetails.forEach((d, idx) => {
      preGeneratedMap.set(d._id.toString(), {
        plain: plainList[idx],
        hash: hashList[idx],
      });
    });
  }

  const temporaryCredentials = [];
  let newlyApplied = 0;
  let alreadyDone = 0;
  let failedCount = 0;
  const failures = [];

  for (const detail of assignedDetails) {
    if (detail.applyStatus === "applied") {
      alreadyDone += 1;
      continue;
    }

    try {
      const cls = classDocMap.get(detail.assignedClassName);
      if (!cls) {
        throw new Error(`Không tìm thấy lớp '${detail.assignedClassName}' trong cơ sở dữ liệu`);
      }

      // Kiểm tra User đã tồn tại theo userId hoặc userCode (SBD)
      let user = null;
      if (detail.userId) {
        user = await User.findById(detail.userId);
      }
      if (!user) {
        user = existingUsersByCode.get(detail.examCode) || (await User.findOne({ userCode: detail.examCode }));
      }

      // Kiểm tra sĩ số lớp trước khi gán nếu user chưa ở lớp này
      const alreadyInClass =
        user && user.classRef && user.classRef.toString() === cls._id.toString();
      if (!alreadyInClass) {
        const currentInDb = await User.countDocuments({
          role: "student",
          isDeleted: { $ne: true },
          classRef: cls._id,
        });
        if (currentInDb >= cls.capacity) {
          throw new Error(`Lớp '${cls.name}' đã đạt sĩ số tối đa (${cls.capacity})`);
        }
      }

      let plainTempPassword = null;
      if (!user) {
        const pre = preGeneratedMap.get(detail._id.toString());
        plainTempPassword = pre ? pre.plain : generateTempPassword(12);
        const passwordHash = pre ? pre.hash : await hashPassword(plainTempPassword);
        const safeCode = detail.examCode.toLowerCase().replace(/[^a-z0-9._-]/g, "");
        const emailToUse =
          detail.email || `${safeCode || "hs"}@student.edulms.local`;

        user = await User.create({
          fullName: detail.fullName,
          email: emailToUse,
          password: passwordHash,
          userCode: detail.examCode,
          role: "student",
          classRef: cls._id,
          className: cls.name,
          phone: detail.phone || null,
          isActivated: false,
          mustChangePassword: true,
        });
      } else {
        user.classRef = cls._id;
        user.className = cls.name;
        await user.save();
      }

      // Ghi ClassHistory ASSIGN nếu chưa ghi cho đợt/lớp này
      const existingHistory = await ClassHistory.exists({
        student: user._id,
        toClass: cls._id,
        action: "ASSIGN",
        academicYear: batch.academicYear,
      });
      if (!existingHistory) {
        await ClassHistory.create({
          student: user._id,
          action: "ASSIGN",
          fromClass: null,
          toClass: cls._id,
          academicYear: batch.academicYear,
          note: `Xếp lớp từ đợt: ${batch.name}`,
          changedBy: adminUserId,
          changedAt: new Date(),
        });
      }

      detail.applyStatus = "applied";
      detail.applyError = "";
      detail.userId = user._id;
      await detail.save();

      newlyApplied += 1;
      if (plainTempPassword) {
        temporaryCredentials.push({
          examCode: detail.examCode,
          fullName: detail.fullName,
          className: cls.name,
          email: user.email,
          temporaryPassword: plainTempPassword,
        });
      }
    } catch (err) {
      detail.applyStatus = "failed";
      detail.applyError = String(err.message || "Lỗi áp dụng học sinh").slice(0, 500);
      await detail.save();
      failedCount += 1;
      failures.push({
        detailId: detail._id,
        examCode: detail.examCode,
        fullName: detail.fullName,
        error: detail.applyError,
      });
    }
  }

  // 4. Đối soát sĩ số thực tế cho tất cả lớp trong đợt
  for (const cls of classDocMap.values()) {
    const actualCount = await User.countDocuments({
      role: "student",
      isDeleted: { $ne: true },
      classRef: cls._id,
    });
    if (cls.currentStudents !== actualCount) {
      cls.currentStudents = actualCount;
      await cls.save();
    }
  }

  // 5. Nếu tất cả mục đã áp dụng xong (0 lỗi) -> khóa đợt sang applied & gửi thông báo GVCN
  let notifiedTeachers = 0;
  if (failedCount === 0) {
    batch.status = "applied";
    batch.appliedBy = adminUserId;
    batch.appliedAt = new Date();
    await batch.save();

    for (const cls of classDocMap.values()) {
      if (!cls.homeroomTeacher) continue;
      try {
        await notificationService.createNotification(
          {
            recipient: cls.homeroomTeacher,
            sender: adminUserId,
            type: "general",
            title: `Hoàn tất xếp lớp ${cls.name} (${batch.academicYear})`,
            content: `Đợt xếp lớp "${batch.name}" đã được áp dụng chính thức. Lớp ${cls.name} hiện có ${cls.currentStudents}/${cls.capacity} học sinh.`,
            link: "/teacher/classes",
            metadata: {
              batchId: batch._id.toString(),
              classId: cls._id.toString(),
              className: cls.name,
            },
          },
          { user: { userId: adminUserId, role: "admin" } }
        );
        notifiedTeachers += 1;
      } catch {
        // Không làm fail giao dịch áp dụng nếu gửi thông báo gặp lỗi
      }
    }
  }

  return {
    alreadyApplied: false,
    batchStatus: batch.status,
    totalAssigned: assignedDetails.length,
    newlyApplied,
    alreadyDone,
    failedCount,
    unassignedSkipped: unassigned.length,
    failures,
    temporaryCredentials,
    notifiedTeachers,
  };
};

/**
 * Xuất Excel kết quả xếp lớp (Tổng hợp, mỗi lớp 1 sheet, Chưa xếp; nhãn BẢN NHÁP nếu chưa applied)
 */
const exportBatchToExcel = async (batchId) => {
  const { batch, details, stats } = await getBatchDetail(batchId);
  const isDraft = batch.status !== "applied";
  const statusLabel = isDraft ? "BẢN NHÁP" : "CHÍNH THỨC";

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Edu-LMS";

  // Sheet 1: Tổng hợp
  const summarySheet = workbook.addWorksheet("TongHop");
  summarySheet.addRow([`BÁO CÁO ĐỢT XẾP LỚP — ${statusLabel}`]);
  summarySheet.getRow(1).font = { bold: true, size: 14 };
  summarySheet.addRow([`Tên đợt: ${batch.name}`]);
  summarySheet.addRow([
    `Năm học: ${batch.academicYear} | Khối: ${batch.gradeLevel} | Trạng thái: ${statusLabel} | Seed: ${batch.seed}`,
  ]);
  summarySheet.addRow([
    `Tổng học sinh: ${stats.totalStudents} | Đã xếp: ${stats.assignedCount} | Chưa xếp: ${stats.unassignedCount}`,
  ]);
  summarySheet.addRow([]);

  const headerRow = summarySheet.addRow([
    "Lớp",
    "Tổ hợp",
    "Sĩ số",
    "Tối đa",
    "Điểm TB",
    "Thấp nhất",
    "Cao nhất",
    "Nam",
    "Nữ",
    "NV1",
    "NV2",
    "NV3",
  ]);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };

  stats.classStats.forEach((c) => {
    summarySheet.addRow([
      c.className,
      c.combination,
      c.count,
      c.capacity,
      c.avgScore,
      c.minScore,
      c.maxScore,
      c.maleCount,
      c.femaleCount,
      c.wish1Count,
      c.wish2Count,
      c.wish3Count,
    ]);
  });
  summarySheet.columns.forEach((col) => {
    col.width = 14;
  });

  const formatGender = (g) => (g === "male" ? "Nam" : g === "female" ? "Nữ" : "Khác");
  const formatDob = (dt) => {
    if (!dt) return "";
    const d = new Date(dt);
    if (Number.isNaN(d.getTime())) return "";
    return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(
      2,
      "0"
    )}/${d.getUTCFullYear()}`;
  };

  // Sheet riêng cho từng lớp
  for (const planned of batch.plannedClasses) {
    const safeSheetName = planned.name.replace(/[\\/*?:[\]]/g, "_").slice(0, 31);
    const sheet = workbook.addWorksheet(safeSheetName);
    sheet.addRow([`DANH SÁCH LỚP ${planned.name} (${planned.combination}) — ${statusLabel}`]);
    sheet.getRow(1).font = { bold: true, size: 12 };
    const cols = sheet.addRow([
      "STT",
      "Số báo danh",
      "Họ và tên",
      "Ngày sinh",
      "Giới tính",
      "Tổng điểm",
      "NV khớp",
      "Nguồn",
      "Khóa",
      "Ghi chú",
    ]);
    cols.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cols.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E40AF" } };

    const classStudents = details
      .filter((d) => d.assignedClassName === planned.name)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "vi"));

    classStudents.forEach((s, idx) => {
      sheet.addRow([
        idx + 1,
        s.examCode,
        s.fullName,
        formatDob(s.dateOfBirth),
        formatGender(s.gender),
        s.totalScore,
        s.matchedWish ? `NV${s.matchedWish}` : "Thủ công",
        s.assignmentSource === "manual" ? "Thủ công" : "Tự động",
        s.isLocked ? "Có" : "",
        s.note || "",
      ]);
    });
    sheet.columns = [
      { width: 6 },
      { width: 16 },
      { width: 28 },
      { width: 14 },
      { width: 10 },
      { width: 12 },
      { width: 12 },
      { width: 12 },
      { width: 8 },
      { width: 26 },
    ];
  }

  // Sheet Chưa xếp
  const unassignedSheet = workbook.addWorksheet("ChuaXep");
  unassignedSheet.addRow([`DANH SÁCH HỌC SINH CHƯA XẾP LỚP — ${statusLabel}`]);
  unassignedSheet.getRow(1).font = { bold: true, size: 12 };
  const uCols = unassignedSheet.addRow([
    "STT",
    "Số báo danh",
    "Họ và tên",
    "Giới tính",
    "Tổng điểm",
    "NV1",
    "NV2",
    "NV3",
    "Lý do chưa xếp",
  ]);
  uCols.font = { bold: true, color: { argb: "FFFFFFFF" } };
  uCols.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB91C1C" } };

  details
    .filter((d) => !d.assignedClassName)
    .forEach((s, idx) => {
      unassignedSheet.addRow([
        idx + 1,
        s.examCode,
        s.fullName,
        formatGender(s.gender),
        s.totalScore,
        s.wish1,
        s.wish2,
        s.wish3,
        s.unassignedReason || "",
      ]);
    });
  unassignedSheet.columns = [
    { width: 6 },
    { width: 16 },
    { width: 28 },
    { width: 10 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 42 },
  ];

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const fileName = `xep_lop_${batch.academicYear}_khoi_${batch.gradeLevel}_${
    isDraft ? "ban_nhap" : "chinh_thuc"
  }.xlsx`;

  return { buffer, fileName, isDraft };
};

module.exports = {
  listBatches,
  createBatch,
  getBatchDetail,
  updateBatch,
  deleteBatch,
  previewImportFile,
  importStudentsToBatch,
  arrangeBatch,
  updatePlacementDetail,
  applyBatch,
  exportBatchToExcel,
  generatePlacementTemplate,
};

