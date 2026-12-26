const mongoose = require("mongoose");
const Announcement = require("../models/Announcement");
const AnnouncementRecipient = require("../models/AnnouncementRecipient");
const Notification = require("../models/Notification");
const User = require("../models/User");
const Class = require("../models/Class");
const Grade = require("../models/Grade");
const TeachingAssignment = require("../models/TeachingAssignment");

const ADMIN_SCOPES = ["system", "roles", "grade", "class"];
const TEACHER_SCOPES = ["class_students", "class_parents", "class_both", "individuals"];
const VALID_TARGET_ROLES = ["teacher", "student", "parent"];

const createAppError = (message, statusCode = 400) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/**
 * Làm sạch nội dung văn bản/HTML cơ bản để chống XSS (xóa thẻ script/iframe/style, event handlers và javascript: URI)
 */
const sanitizeText = (raw) => {
  if (raw === null || raw === undefined) return "";
  return String(raw)
    .replace(/<\s*(script|iframe|object|embed|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed|style)[^>]*\/?\s*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .trim();
};

const sanitizeAttachments = (attachments = []) => {
  if (!Array.isArray(attachments)) return [];
  return attachments
    .filter((item) => item && typeof item === "object" && item.url && item.name)
    .slice(0, 5)
    .map((item) => {
      const cleanUrl = String(item.url).trim();
      if (!/^(https?:\/\/|\/uploads\/)/i.test(cleanUrl)) {
        throw createAppError("Đường dẫn tệp đính kèm không hợp lệ!", 400);
      }
      return {
        name: sanitizeText(item.name).slice(0, 255),
        url: cleanUrl.slice(0, 1000),
        publicId: sanitizeText(item.publicId || "").slice(0, 255),
        format: sanitizeText(item.format || "").slice(0, 20),
        fileType: sanitizeText(item.fileType || "document").slice(0, 50),
        fileSize: Math.max(0, Number(item.fileSize) || 0),
      };
    });
};

/**
 * Lấy danh sách ID các lớp mà Giáo viên được phép gửi thông báo (GVCN hoặc có TeachingAssignment)
 */
const getTeacherAuthorizedClassIds = async (teacherId) => {
  const [homeroomClasses, assignments] = await Promise.all([
    Class.find({ homeroomTeacher: teacherId, isDeleted: false }).select("_id").lean(),
    TeachingAssignment.find({ teacher: teacherId, isDeleted: false }).select("class").lean(),
  ]);

  const set = new Set();
  homeroomClasses.forEach((c) => set.add(c._id.toString()));
  assignments.forEach((a) => {
    if (a.class) set.add(a.class.toString());
  });
  return Array.from(set);
};

/**
 * Lấy danh sách học sinh và phụ huynh thuộc 1 lớp cụ thể
 */
const getClassStudentsAndParents = async (classId) => {
  const students = await User.find({
    role: "student",
    isDeleted: { $ne: true },
    classRef: classId,
  })
    .select("_id fullName userCode email role")
    .lean();

  const studentIds = students.map((s) => s._id);
  const parents =
    studentIds.length > 0
      ? await User.find({
          role: "parent",
          isDeleted: { $ne: true },
          childrenRefs: { $in: studentIds },
        })
          .select("_id fullName userCode email role childrenRefs")
          .lean()
      : [];

  return { students, parents };
};

/**
 * Kiểm tra quyền phạm vi & tính danh sách recipientId hợp lệ theo vai trò người gửi
 */
const resolveRecipientsByScope = async ({
  senderId,
  senderRole,
  targetScope,
  targetRoles = [],
  gradeLevel = null,
  classId = null,
  targetRecipientIds = [],
}) => {
  if (senderRole === "admin") {
    if (!ADMIN_SCOPES.includes(targetScope)) {
      throw createAppError(
        `Phạm vi '${targetScope}' không hợp lệ cho Admin (hỗ trợ: ${ADMIN_SCOPES.join(", ")})!`,
        400
      );
    }

    if (targetScope === "system") {
      const users = await User.find({
        isDeleted: { $ne: true },
        _id: { $ne: senderId },
      })
        .select("_id")
        .lean();
      return users.map((u) => u._id);
    }

    if (targetScope === "roles") {
      const roles = (Array.isArray(targetRoles) ? targetRoles : [])
        .map((r) => String(r).trim().toLowerCase())
        .filter((r) => VALID_TARGET_ROLES.includes(r));
      if (roles.length === 0) {
        throw createAppError("Vui lòng chọn ít nhất 1 vai trò người nhận (teacher, student, parent)!", 400);
      }
      const users = await User.find({
        role: { $in: roles },
        isDeleted: { $ne: true },
      })
        .select("_id")
        .lean();
      return users.map((u) => u._id);
    }

    if (targetScope === "grade") {
      const lvl = Number(gradeLevel);
      if (![10, 11, 12].includes(lvl)) {
        throw createAppError("Vui lòng chọn khối học hợp lệ (10, 11 hoặc 12)!", 400);
      }
      const gradeDoc = await Grade.findOne({ level: lvl, isDeleted: false }).select("_id").lean();
      if (!gradeDoc) return [];
      const classes = await Class.find({ grade: gradeDoc._id, isDeleted: false }).select("_id").lean();
      const classIds = classes.map((c) => c._id);
      if (classIds.length === 0) return [];
      const students = await User.find({
        role: "student",
        isDeleted: { $ne: true },
        classRef: { $in: classIds },
      })
        .select("_id")
        .lean();
      const studentIds = students.map((s) => s._id);
      const parents =
        studentIds.length > 0
          ? await User.find({
              role: "parent",
              isDeleted: { $ne: true },
              childrenRefs: { $in: studentIds },
            })
              .select("_id")
              .lean()
          : [];
      return [...studentIds, ...parents.map((p) => p._id)];
    }

    // targetScope === "class"
    if (!classId || !mongoose.Types.ObjectId.isValid(classId)) {
      throw createAppError("Vui lòng chọn lớp học hợp lệ!", 400);
    }
    const cls = await Class.findOne({ _id: classId, isDeleted: false }).select("_id").lean();
    if (!cls) {
      throw createAppError("Lớp học không tồn tại hoặc đã bị xóa!", 404);
    }
    const { students, parents } = await getClassStudentsAndParents(cls._id);
    return [...students.map((s) => s._id), ...parents.map((p) => p._id)];
  }

  // senderRole === "teacher"
  if (!TEACHER_SCOPES.includes(targetScope)) {
    throw createAppError(
      `Giáo viên chỉ được gửi trong phạm vi lớp phụ trách (${TEACHER_SCOPES.join(", ")})!`,
      403
    );
  }

  if (!classId || !mongoose.Types.ObjectId.isValid(classId)) {
    throw createAppError("Giáo viên bắt buộc phải chọn lớp học hợp lệ!", 400);
  }

  const authorizedClassIds = await getTeacherAuthorizedClassIds(senderId);
  if (!authorizedClassIds.includes(String(classId))) {
    throw createAppError(
      "Bạn không được phân công giảng dạy hoặc chủ nhiệm lớp học này, không có quyền gửi thông báo!",
      403
    );
  }

  const { students, parents } = await getClassStudentsAndParents(classId);

  if (targetScope === "class_students") {
    return students.map((s) => s._id);
  }
  if (targetScope === "class_parents") {
    return parents.map((p) => p._id);
  }
  if (targetScope === "class_both") {
    return [...students.map((s) => s._id), ...parents.map((p) => p._id)];
  }

  // targetScope === "individuals": kiểm tra chặt mọi recipientId phải thuộc học sinh/phụ huynh của lớp này
  const allowedIds = new Set([
    ...students.map((s) => s._id.toString()),
    ...parents.map((p) => p._id.toString()),
  ]);
  const requested = Array.isArray(targetRecipientIds)
    ? targetRecipientIds.map((id) => String(id).trim()).filter(Boolean)
    : [];

  if (requested.length === 0) {
    throw createAppError("Vui lòng chọn ít nhất 1 cá nhân thuộc lớp để gửi thông báo!", 400);
  }

  for (const rId of requested) {
    if (!mongoose.Types.ObjectId.isValid(rId) || !allowedIds.has(rId)) {
      throw createAppError(
        "Danh sách người nhận chứa tài khoản không thuộc lớp học bạn phụ trách!",
        403
      );
    }
  }

  return requested.map((id) => new mongoose.Types.ObjectId(id));
};

/**
 * Phát hành 1 thông báo sang trạng thái `sent` và tạo bản ghi `AnnouncementRecipient` (idempotent)
 */
const dispatchAnnouncementDoc = async (announcement) => {
  const recipientIds = await resolveRecipientsByScope({
    senderId: announcement.sender,
    senderRole: announcement.senderRole,
    targetScope: announcement.targetScope,
    targetRoles: announcement.targetRoles,
    gradeLevel: announcement.gradeLevel,
    classId: announcement.classId,
    targetRecipientIds: announcement.targetRecipientIds,
  });

  const uniqueIds = Array.from(new Set(recipientIds.map((id) => id.toString())));
  if (uniqueIds.length > 0) {
    const ops = uniqueIds.map((rId) => ({
      updateOne: {
        filter: { announcementId: announcement._id, recipientId: rId },
        update: { $setOnInsert: { announcementId: announcement._id, recipientId: rId, readAt: null } },
        upsert: true,
      },
    }));
    await AnnouncementRecipient.bulkWrite(ops, { ordered: false });

    // Đồng thời tạo Notification cho từng người nhận để hiện badge chuông & dropdown trên Header
    const recipientUsers = await User.find({ _id: { $in: uniqueIds } })
      .select("_id role")
      .lean();
    if (recipientUsers.length > 0) {
      const snippet = String(announcement.content || "").slice(0, 2000);
      const notifOps = recipientUsers.map((u) => {
        const userRole = u.role || "student";
        return {
          updateOne: {
            filter: {
              recipient: u._id,
              "metadata.announcementId": announcement._id,
            },
            update: {
              $setOnInsert: {
                recipient: u._id,
                sender: announcement.sender,
                type: "announcement",
                title: String(announcement.title || "Thông báo mới").slice(0, 250),
                content: snippet,
                message: snippet,
                link: `/${userRole}/announcements?tab=inbox&announcementId=${announcement._id}`,
                metadata: {
                  announcementId: announcement._id,
                  priority: announcement.priority || "normal",
                  targetScope: announcement.targetScope || "system",
                },
                isRead: false,
                readAt: null,
                isDeleted: false,
              },
            },
            upsert: true,
          },
        };
      });
      await Notification.bulkWrite(notifOps, { ordered: false });
    }
  }

  announcement.status = "sent";
  announcement.sentAt = new Date();
  await announcement.save();

  return { recipientCount: uniqueIds.length };
};

/**
 * Xử lý các thông báo hẹn giờ (`scheduled`) đã đến thời điểm gửi
 */
const processDueScheduledAnnouncements = async () => {
  const now = new Date();
  const dueList = await Announcement.find({
    status: "scheduled",
    deletedAt: null,
    scheduledAt: { $lte: now },
  });

  let dispatchedCount = 0;
  for (const ann of dueList) {
    try {
      await dispatchAnnouncementDoc(ann);
      dispatchedCount += 1;
    } catch {
      // Bỏ qua nếu 1 thông báo gặp lỗi, không chặn các thông báo khác
    }
  }
  return { checked: dueList.length, dispatchedCount };
};

/**
 * Tạo mới thông báo (gửi ngay | lưu nháp | hẹn giờ gửi)
 */
const createAnnouncement = async (payload = {}, user) => {
  if (!user || !["admin", "teacher"].includes(user.role)) {
    throw createAppError("Chỉ Quản trị viên và Giáo viên mới có quyền tạo thông báo!", 403);
  }

  const title = sanitizeText(payload.title);
  const content = sanitizeText(payload.content);
  if (title.length < 2) {
    throw createAppError("Tiêu đề thông báo phải có ít nhất 2 ký tự!", 400);
  }
  if (content.length < 2) {
    throw createAppError("Nội dung thông báo phải có ít nhất 2 ký tự!", 400);
  }

  const mode = ["draft", "scheduled", "sent"].includes(payload.status) ? payload.status : "sent";
  const priority = payload.priority === "important" ? "important" : "normal";
  const isPinned = Boolean(payload.isPinned);
  const targetScope = String(payload.targetScope || "").trim();
  const targetRoles = Array.isArray(payload.targetRoles) ? payload.targetRoles : [];
  const gradeLevel = payload.gradeLevel ? Number(payload.gradeLevel) : null;
  const classId = payload.classId || null;
  const targetRecipientIds = Array.isArray(payload.targetRecipientIds)
    ? payload.targetRecipientIds
    : [];
  const attachments = sanitizeAttachments(payload.attachments);

  let scheduledAt = null;
  if (mode === "scheduled") {
    const dt = new Date(payload.scheduledAt);
    if (!payload.scheduledAt || Number.isNaN(dt.getTime())) {
      throw createAppError("Vui lòng chọn thời gian hẹn gửi hợp lệ!", 400);
    }
    scheduledAt = dt;
  }

  // Luôn kiểm tra quyền & phạm vi ngay lúc tạo (kể cả khi lưu nháp hay hẹn giờ)
  await resolveRecipientsByScope({
    senderId: user.userId,
    senderRole: user.role,
    targetScope,
    targetRoles,
    gradeLevel,
    classId,
    targetRecipientIds,
  });

  const announcement = await Announcement.create({
    sender: user.userId,
    senderRole: user.role,
    title,
    content,
    priority,
    isPinned,
    status: mode === "sent" ? "draft" : mode,
    targetScope,
    targetRoles,
    gradeLevel,
    classId,
    targetRecipientIds,
    attachments,
    scheduledAt,
    sentAt: null,
  });

  let recipientCount = 0;
  if (mode === "sent") {
    const res = await dispatchAnnouncementDoc(announcement);
    recipientCount = res.recipientCount;
  }

  const populated = await Announcement.findById(announcement._id)
    .populate("sender", "fullName userCode role")
    .populate("classId", "name academicYear")
    .lean();

  return { ...populated, recipientCount };
};

/**
 * Cập nhật thông báo (nếu sửa thông báo đã gửi -> tự động cập nhật editedAt)
 */
const updateAnnouncement = async (id, payload = {}, user) => {
  const ann = await Announcement.findOne({ _id: id, deletedAt: null });
  if (!ann) {
    throw createAppError("Thông báo không tồn tại hoặc đã bị xóa!", 404);
  }
  if (ann.status === "recalled") {
    throw createAppError("Thông báo đã bị thu hồi, không thể chỉnh sửa!", 400);
  }

  const isOwner = ann.sender.toString() === user.userId.toString();
  if (user.role !== "admin" && !isOwner) {
    throw createAppError("Bạn chỉ có quyền chỉnh sửa thông báo do chính mình tạo!", 403);
  }

  if (payload.title !== undefined) {
    const cleanTitle = sanitizeText(payload.title);
    if (cleanTitle.length < 2) {
      throw createAppError("Tiêu đề thông báo phải có ít nhất 2 ký tự!", 400);
    }
    ann.title = cleanTitle;
  }
  if (payload.content !== undefined) {
    const cleanContent = sanitizeText(payload.content);
    if (cleanContent.length < 2) {
      throw createAppError("Nội dung thông báo phải có ít nhất 2 ký tự!", 400);
    }
    ann.content = cleanContent;
  }
  if (payload.priority !== undefined) {
    ann.priority = payload.priority === "important" ? "important" : "normal";
  }
  if (payload.isPinned !== undefined) {
    ann.isPinned = Boolean(payload.isPinned);
  }
  if (payload.attachments !== undefined) {
    ann.attachments = sanitizeAttachments(payload.attachments);
  }

  // Cho phép đổi phạm vi / hẹn giờ / phát hành khi chưa gửi
  if (ann.status !== "sent") {
    if (payload.targetScope !== undefined) ann.targetScope = payload.targetScope;
    if (payload.targetRoles !== undefined) ann.targetRoles = payload.targetRoles;
    if (payload.gradeLevel !== undefined) ann.gradeLevel = payload.gradeLevel || null;
    if (payload.classId !== undefined) ann.classId = payload.classId || null;
    if (payload.targetRecipientIds !== undefined) {
      ann.targetRecipientIds = payload.targetRecipientIds;
    }
    if (payload.scheduledAt !== undefined) {
      ann.scheduledAt = payload.scheduledAt ? new Date(payload.scheduledAt) : null;
    }

    await resolveRecipientsByScope({
      senderId: ann.sender,
      senderRole: ann.senderRole,
      targetScope: ann.targetScope,
      targetRoles: ann.targetRoles,
      gradeLevel: ann.gradeLevel,
      classId: ann.classId,
      targetRecipientIds: ann.targetRecipientIds,
    });

    if (payload.status === "sent") {
      await dispatchAnnouncementDoc(ann);
    } else {
      if (payload.status === "draft" || payload.status === "scheduled") {
        ann.status = payload.status;
      }
      await ann.save();
    }
  } else {
    // Sửa thông báo đã gửi -> đánh dấu editedAt
    ann.editedAt = new Date();
    await ann.save();
  }

  return Announcement.findById(ann._id)
    .populate("sender", "fullName userCode role")
    .populate("classId", "name academicYear")
    .lean();
};

/**
 * Thu hồi / xóa mềm thông báo
 */
const recallAnnouncement = async (id, user) => {
  const ann = await Announcement.findOne({ _id: id, deletedAt: null });
  if (!ann) {
    throw createAppError("Thông báo không tồn tại hoặc đã bị xóa!", 404);
  }
  const isOwner = ann.sender.toString() === user.userId.toString();
  if (user.role !== "admin" && !isOwner) {
    throw createAppError("Bạn không có quyền thu hồi thông báo này!", 403);
  }

  ann.status = "recalled";
  ann.deletedAt = new Date();
  await ann.save();

  // Thu hồi (xóa mềm) thông báo tương ứng trên chuông Header của người nhận
  await Notification.updateMany(
    { "metadata.announcementId": ann._id, isDeleted: false },
    { $set: { isDeleted: true } }
  );

  return { id: ann._id, status: "recalled", deletedAt: ann.deletedAt };
};

/**
 * Danh sách thông báo đã gửi (phân trang tối đa 50, kèm thống kê readCount / totalRecipients)
 */
const getSentAnnouncements = async (query = {}, user) => {
  if (!["admin", "teacher"].includes(user.role)) {
    throw createAppError("Bạn không có quyền xem danh sách thông báo đã gửi!", 403);
  }

  await processDueScheduledAnnouncements();

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
  const filter = { deletedAt: null };

  if (user.role === "teacher") {
    filter.sender = user.userId;
  } else if (query.senderRole && ["admin", "teacher"].includes(query.senderRole)) {
    filter.senderRole = query.senderRole;
  }

  if (query.status && ["draft", "scheduled", "sent"].includes(query.status)) {
    filter.status = query.status;
  }
  if (query.priority && ["normal", "important"].includes(query.priority)) {
    filter.priority = query.priority;
  }
  if (query.classId && mongoose.Types.ObjectId.isValid(query.classId)) {
    filter.classId = query.classId;
  }
  if (query.search && String(query.search).trim()) {
    const escaped = String(query.search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ title: regex }, { content: regex }];
  }

  const [items, total] = await Promise.all([
    Announcement.find(filter)
      .populate("sender", "fullName userCode role")
      .populate("classId", "name academicYear")
      .sort({ isPinned: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Announcement.countDocuments(filter),
  ]);

  const ids = items.map((a) => a._id);
  const statsAgg =
    ids.length > 0
      ? await AnnouncementRecipient.aggregate([
          { $match: { announcementId: { $in: ids } } },
          {
            $group: {
              _id: "$announcementId",
              totalRecipients: { $sum: 1 },
              readCount: {
                $sum: { $cond: [{ $ne: ["$readAt", null] }, 1, 0] },
              },
            },
          },
        ])
      : [];

  const statsMap = new Map(statsAgg.map((s) => [s._id.toString(), s]));
  const announcements = items.map((item) => {
    const st = statsMap.get(item._id.toString());
    return {
      ...item,
      totalRecipients: st?.totalRecipients || 0,
      readCount: st?.readCount || 0,
    };
  });

  return {
    announcements,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

/**
 * Hộp thư thông báo đã nhận cho người dùng hiện tại (lọc all | unread | important, ưu tiên ghim)
 */
const getInboxAnnouncements = async (query = {}, user) => {
  await processDueScheduledAnnouncements();

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
  const filterMode = String(query.filter || "all").toLowerCase();

  const recFilter = { recipientId: user.userId };
  if (filterMode === "unread") {
    recFilter.readAt = null;
  }

  const allRecipientRows = await AnnouncementRecipient.find(recFilter)
    .select("announcementId readAt createdAt")
    .lean();

  if (allRecipientRows.length === 0) {
    return {
      announcements: [],
      pagination: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const readMap = new Map(
    allRecipientRows.map((r) => [r.announcementId.toString(), r.readAt])
  );
  const annFilter = {
    _id: { $in: allRecipientRows.map((r) => r.announcementId) },
    status: "sent",
    deletedAt: null,
  };

  if (filterMode === "important") {
    annFilter.priority = "important";
  }
  if (query.search && String(query.search).trim()) {
    const escaped = String(query.search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    annFilter.$or = [{ title: regex }, { content: regex }];
  }

  const [items, total] = await Promise.all([
    Announcement.find(annFilter)
      .populate("sender", "fullName userCode role")
      .populate("classId", "name academicYear")
      .sort({ isPinned: -1, sentAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Announcement.countDocuments(annFilter),
  ]);

  const announcements = items.map((item) => {
    const readAt = readMap.get(item._id.toString()) || null;
    return {
      ...item,
      readAt,
      isRead: Boolean(readAt),
    };
  });

  return {
    announcements,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

/**
 * Chi tiết 1 thông báo (kiểm tra quyền xem: người gửi, Admin hoặc người nhận)
 */
const getAnnouncementDetail = async (id, user) => {
  const ann = await Announcement.findOne({ _id: id, deletedAt: null })
    .populate("sender", "fullName userCode role")
    .populate("classId", "name academicYear")
    .lean();

  if (!ann) {
    throw createAppError("Thông báo không tồn tại hoặc đã bị thu hồi!", 404);
  }

  const isSender = ann.sender?._id?.toString() === user.userId.toString();
  const isAdmin = user.role === "admin";
  const recRow = await AnnouncementRecipient.findOne({
    announcementId: ann._id,
    recipientId: user.userId,
  });

  if (!isAdmin && !isSender && !recRow) {
    throw createAppError("Bạn không có quyền xem thông báo này!", 403);
  }

  // Nếu người nhận mở xem và chưa đọc -> tự động đánh dấu đã đọc
  let readAt = recRow?.readAt || null;
  if (recRow && !recRow.readAt && ann.status === "sent") {
    recRow.readAt = new Date();
    await recRow.save();
    readAt = recRow.readAt;
    await Notification.updateMany(
      { recipient: user.userId, "metadata.announcementId": ann._id, isRead: false },
      { $set: { isRead: true, readAt } }
    );
  }

  let readStats = null;
  if (isAdmin || isSender) {
    const [totalRecipients, readCount] = await Promise.all([
      AnnouncementRecipient.countDocuments({ announcementId: ann._id }),
      AnnouncementRecipient.countDocuments({
        announcementId: ann._id,
        readAt: { $ne: null },
      }),
    ]);
    readStats = { totalRecipients, readCount };
  }

  return {
    ...ann,
    readAt,
    isRead: Boolean(readAt),
    readStats,
  };
};

/**
 * Đánh dấu đã đọc 1 thông báo cho người nhận hiện tại
 */
const markAnnouncementAsRead = async (id, user) => {
  const rec = await AnnouncementRecipient.findOne({
    announcementId: id,
    recipientId: user.userId,
  });
  if (!rec) {
    throw createAppError("Bạn không nằm trong danh sách người nhận thông báo này!", 404);
  }
  if (!rec.readAt) {
    rec.readAt = new Date();
    await rec.save();
    await Notification.updateMany(
      { recipient: user.userId, "metadata.announcementId": rec.announcementId, isRead: false },
      { $set: { isRead: true, readAt: rec.readAt } }
    );
  }
  return { announcementId: id, readAt: rec.readAt, isRead: true };
};

/**
 * Danh sách chi tiết người đã đọc / chưa đọc (dành cho người gửi hoặc Admin, có phân trang)
 */
const getAnnouncementRecipients = async (id, query = {}, user) => {
  const ann = await Announcement.findOne({ _id: id, deletedAt: null }).lean();
  if (!ann) {
    throw createAppError("Thông báo không tồn tại hoặc đã bị xóa!", 404);
  }
  const isSender = ann.sender.toString() === user.userId.toString();
  if (user.role !== "admin" && !isSender) {
    throw createAppError("Bạn không có quyền xem danh sách người nhận thông báo này!", 403);
  }

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
  const statusFilter = String(query.status || "all").toLowerCase();

  const filter = { announcementId: ann._id };
  if (statusFilter === "read") filter.readAt = { $ne: null };
  else if (statusFilter === "unread") filter.readAt = null;

  const [rows, total, totalAll, readAll] = await Promise.all([
    AnnouncementRecipient.find(filter)
      .populate("recipientId", "fullName userCode email role className")
      .sort({ readAt: -1, createdAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AnnouncementRecipient.countDocuments(filter),
    AnnouncementRecipient.countDocuments({ announcementId: ann._id }),
    AnnouncementRecipient.countDocuments({
      announcementId: ann._id,
      readAt: { $ne: null },
    }),
  ]);

  return {
    recipients: rows.map((r) => ({
      _id: r._id,
      recipient: r.recipientId,
      readAt: r.readAt,
      isRead: Boolean(r.readAt),
    })),
    summary: {
      totalRecipients: totalAll,
      readCount: readAll,
      unreadCount: Math.max(0, totalAll - readAll),
    },
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

/**
 * Đếm số lượng thông báo chưa đọc (badge chuông thông báo)
 */
const getUnreadAnnouncementCount = async (user) => {
  await processDueScheduledAnnouncements();

  const unreadRows = await AnnouncementRecipient.find({
    recipientId: user.userId,
    readAt: null,
  })
    .select("announcementId")
    .lean();

  if (unreadRows.length === 0) {
    return { unreadCount: 0 };
  }

  const unreadCount = await Announcement.countDocuments({
    _id: { $in: unreadRows.map((r) => r.announcementId) },
    status: "sent",
    deletedAt: null,
  });

  return { unreadCount };
};

/**
 * Lấy danh sách lớp / học sinh / phụ huynh trong phạm vi được phép để đổ vào form soạn
 */
const getAudienceOptions = async (query = {}, user) => {
  if (!["admin", "teacher"].includes(user.role)) {
    throw createAppError("Không có quyền truy cập danh sách đối tượng nhận!", 403);
  }

  let classes;
  if (user.role === "admin") {
    classes = await Class.find({ isDeleted: false })
      .populate("grade", "level name")
      .select("_id name academicYear grade")
      .sort({ academicYear: -1, name: 1 })
      .lean();
  } else {
    const classIds = await getTeacherAuthorizedClassIds(user.userId);
    classes =
      classIds.length > 0
        ? await Class.find({ _id: { $in: classIds }, isDeleted: false })
            .populate("grade", "level name")
            .select("_id name academicYear grade")
            .sort({ academicYear: -1, name: 1 })
            .lean()
        : [];
  }

  let classMembers = null;
  if (query.classId && mongoose.Types.ObjectId.isValid(query.classId)) {
    const allowed = classes.some((c) => c._id.toString() === String(query.classId));
    if (!allowed) {
      throw createAppError("Bạn không có quyền truy cập danh sách thành viên lớp này!", 403);
    }
    classMembers = await getClassStudentsAndParents(query.classId);
  }

  return { classes, classMembers };
};

module.exports = {
  sanitizeText,
  createAnnouncement,
  updateAnnouncement,
  recallAnnouncement,
  getSentAnnouncements,
  getInboxAnnouncements,
  getAnnouncementDetail,
  markAnnouncementAsRead,
  getAnnouncementRecipients,
  getUnreadAnnouncementCount,
  processDueScheduledAnnouncements,
  getAudienceOptions,
};
