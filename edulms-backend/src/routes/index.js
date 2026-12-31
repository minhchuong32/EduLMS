const express = require("express");
const { getHealth, getHealthDetails } = require("../controllers/health.controller");
const {
  importUsers,
  downloadTemplate,
} = require("../controllers/import.controller");
const authRoutes = require("./auth.routes");
const { protect, authorize } = require("../middlewares");
const upload = require("../config/upload");

const router = express.Router();

/**
 * @openapi
 * /health:
 *   get:
 *     tags: [Health]
 *     summary: Kiểm tra trạng thái sống của API (công khai)
 *     responses:
 *       200:
 *         description: Hệ thống và MongoDB hoạt động bình thường
 *       503:
 *         description: Kết nối MongoDB chưa sẵn sàng
 */
router.get("/health", getHealth);

/**
 * @openapi
 * /health/details:
 *   get:
 *     tags: [Health]
 *     summary: Xem chi tiết thông số hệ thống (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Chi tiết Node version, bộ nhớ, uptime và trạng thái DB
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
router.get("/health/details", protect, authorize("admin"), getHealthDetails);

// Xác thực & Kích hoạt tài khoản
router.use("/auth", authRoutes);

/**
 * @openapi
 * /admin/import/template/{role}:
 *   get:
 *     tags: [Admin Import]
 *     summary: Tải file Excel (.xlsx) mẫu theo vai trò
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: role
 *         required: true
 *         schema:
 *           type: string
 *           enum: [student, teacher, parent]
 *     responses:
 *       200:
 *         description: File Excel mẫu (.xlsx)
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// Admin - Tải file Excel mẫu (.xlsx)
router.get(
  "/admin/import/template/:role",
  protect,
  authorize("admin"),
  downloadTemplate
);

/**
 * @openapi
 * /admin/import/{role}:
 *   post:
 *     tags: [Admin Import]
 *     summary: Import danh sách tài khoản người dùng từ file Excel (.xlsx)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: role
 *         required: true
 *         schema:
 *           type: string
 *           enum: [student, teacher, parent]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file]
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Kết quả import kèm danh sách thành công và dòng lỗi
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// Admin - Import Excel hàng loạt
router.post(
  "/admin/import/:role",
  protect,
  authorize("admin"),
  upload.single("file"),
  importUsers
);

// Admin - Quản lý người dùng & Báo cáo
const adminRoutes = require("./admin.routes");
router.use("/admin", adminRoutes);

// Quản lý Khối, Lớp, Môn học & Phân công giảng dạy
const academicRoutes = require("./academic.routes");
router.use("/academic", academicRoutes);

// Lên lớp / Tốt nghiệp hàng loạt theo năm học (chỉ Admin)
const studentAssignmentController = require("../controllers/studentAssignment.controller");
const { validateBody } = require("../middlewares/validate.middleware");
const { placementApplyLimiter } = require("../middlewares/rateLimit.middleware");

/**
 * @openapi
 * /classes/promote:
 *   post:
 *     tags: [Academic]
 *     summary: Chuyển lớp / Lên lớp / Tốt nghiệp hàng loạt theo năm học (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [fromAcademicYear, toAcademicYear, classMappings]
 *             properties:
 *               fromAcademicYear:
 *                 type: string
 *               toAcademicYear:
 *                 type: string
 *               classMappings:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       200:
 *         description: Kết quả lên lớp, ở lại và tốt nghiệp hàng loạt
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
router.post(
  "/classes/promote",
  protect,
  authorize("admin"),
  placementApplyLimiter,
  validateBody({
    fromAcademicYear: { required: true, type: "string", minLength: 4, label: "Năm học nguồn" },
    toAcademicYear: { required: true, type: "string", minLength: 4, label: "Năm học đích" },
    classMappings: { required: true, type: "array", label: "Danh sách ánh xạ lớp" },
  }),
  studentAssignmentController.promoteClasses
);

// Quản lý Đợt xếp lớp học sinh mới (chỉ Admin)
const placementRoutes = require("./placement.routes");
router.use("/placements", placementRoutes);

// Quản lý Thời khóa biểu (Timetables)
const timetableRoutes = require("./timetable.routes");
router.use("/timetables", timetableRoutes);

// Quản lý Nội dung bài giảng (Lesson Contents)
const lessonContentRoutes = require("./lessonContent.routes");
router.use("/lessons", lessonContentRoutes);

// Quản lý Bài tập (Assignments)
const assignmentRoutes = require("./assignment.routes");
router.use("/assignments", assignmentRoutes);

// Quản lý Bài nộp của học sinh (Submissions)
const submissionRoutes = require("./submission.routes");
router.use("/submissions", submissionRoutes);

// Quản lý Thông báo (Notifications)
const notificationRoutes = require("./notification.routes");
router.use("/notifications", notificationRoutes);

// Soạn & Quản lý Thông báo 1 chiều (Announcements)
const announcementRoutes = require("./announcement.routes");
router.use("/announcements", announcementRoutes);

// Quản lý Upload tài liệu & media lên Cloudinary
const uploadRoutes = require("./upload.routes");
router.use("/upload", uploadRoutes);

// Quản lý Ngân hàng câu hỏi (Questions)
const questionRoutes = require("./question.routes");
router.use("/questions", questionRoutes);

// Quản lý Đề kiểm tra (Exams)
const examRoutes = require("./exam.routes");
router.use("/exams", examRoutes);

// Quản lý Sổ điểm & Bản ghi điểm theo hệ số (Gradebook / GradeRecords)
const gradebookRoutes = require("./gradebook.routes");
router.use("/gradebook", gradebookRoutes);
router.use("/grade-records", gradebookRoutes);

// Quản lý khóa nhập điểm do Admin cấu hình
const gradeLockRoutes = require("./gradeLock.routes");
router.use("/grade-locks", gradeLockRoutes);

// Quản lý Cổng thông tin Phụ huynh & Liên kết Phụ huynh - Học sinh (childrenRefs)
const parentRoutes = require("./parent.routes");
const parentController = require("../controllers/parent.controller");
router.use("/parent", parentRoutes);
/**
 * @openapi
 * /admin/parents/{parentId}/children:
 *   put:
 *     tags: [Parent]
 *     summary: Liên kết tài khoản Phụ huynh với danh sách Học sinh (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: parentId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               studentCodes:
 *                 type: array
 *                 items:
 *                   type: string
 *               studentIds:
 *                 type: array
 *                 items:
 *                   type: string
 *               mode:
 *                 type: string
 *                 enum: [replace, append]
 *     responses:
 *       200:
 *         description: Liên kết thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *       404:
 *         $ref: '#/components/responses/NotFound404'
 */
router.put(
  "/admin/parents/:parentId/children",
  protect,
  authorize("admin"),
  parentController.linkParentWithChildren
);
router.post(
  "/admin/parents/:parentId/children",
  protect,
  authorize("admin"),
  parentController.linkParentWithChildren
);

module.exports = router;
