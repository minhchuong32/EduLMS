const express = require("express");
const multer = require("multer");
const path = require("path");
const { protect, authorize } = require("../middlewares");
const {
  validateBody,
  validateObjectIdParams,
} = require("../middlewares/validate.middleware");
const {
  placementUploadLimiter,
  placementApplyLimiter,
} = require("../middlewares/rateLimit.middleware");
const placementController = require("../controllers/placement.controller");

const router = express.Router();

// Upload file Excel (.xlsx) hoặc CSV (.csv) tối đa 5MB
const placementUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if ([".xlsx", ".csv"].includes(ext)) {
      return cb(null, true);
    }
    const err = new Error("Chỉ hỗ trợ file Excel (.xlsx) hoặc CSV (.csv)!");
    err.statusCode = 400;
    return cb(err, false);
  },
});

// Toàn bộ API Đợt xếp lớp chỉ dành cho Admin
router.use(protect, authorize("admin"));

/**
 * @openapi
 * /placements/template:
 *   get:
 *     tags: [Placements]
 *     summary: Tải file Excel (.xlsx) mẫu chuẩn cho Đợt xếp lớp (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: File Excel mẫu (.xlsx)
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
router.get("/template", placementController.downloadTemplate);

/**
 * @openapi
 * /placements:
 *   get:
 *     tags: [Placements]
 *     summary: Lấy danh sách các đợt xếp lớp (phân trang tối đa 50, chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, arranged, applied]
 *       - in: query
 *         name: academicYear
 *         schema:
 *           type: string
 *       - in: query
 *         name: gradeLevel
 *         schema:
 *           type: integer
 *           enum: [10, 11, 12]
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Danh sách đợt xếp lớp kèm phân trang
 *   post:
 *     tags: [Placements]
 *     summary: Tạo mới một đợt xếp lớp ở trạng thái draft (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, academicYear]
 *             properties:
 *               name:
 *                 type: string
 *               academicYear:
 *                 type: string
 *               gradeLevel:
 *                 type: integer
 *                 enum: [10, 11, 12]
 *               seed:
 *                 type: integer
 *               plannedClasses:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       201:
 *         description: Tạo đợt xếp lớp thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 */
router.get("/", placementController.listBatches);
router.post(
  "/",
  validateBody({
    name: { required: true, type: "string", minLength: 2, maxLength: 200, label: "Tên đợt xếp lớp" },
    academicYear: { required: true, type: "string", minLength: 4, maxLength: 30, label: "Năm học" },
    gradeLevel: { type: "number", enum: [10, 11, 12], label: "Khối học" },
    seed: { type: "number", label: "Seed" },
    plannedClasses: { type: "array", label: "Danh sách lớp dự kiến" },
  }),
  placementController.createBatch
);

/**
 * @openapi
 * /placements/{id}:
 *   get:
 *     tags: [Placements]
 *     summary: Xem chi tiết đợt xếp lớp, danh sách học sinh và thống kê (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Chi tiết đợt xếp lớp
 *       404:
 *         $ref: '#/components/responses/NotFound404'
 *   patch:
 *     tags: [Placements]
 *     summary: Cập nhật thông tin đợt xếp lớp và lớp dự kiến khi chưa applied (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cập nhật thành công
 *   delete:
 *     tags: [Placements]
 *     summary: Xóa mềm đợt xếp lớp khi chưa applied (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Xóa thành công
 */
router.get("/:id", validateObjectIdParams("id"), placementController.getBatchDetail);
router.patch(
  "/:id",
  validateObjectIdParams("id"),
  validateBody({
    name: { type: "string", minLength: 2, maxLength: 200, label: "Tên đợt xếp lớp" },
    academicYear: { type: "string", minLength: 4, maxLength: 30, label: "Năm học" },
    gradeLevel: { type: "number", enum: [10, 11, 12], label: "Khối học" },
    seed: { type: "number", label: "Seed" },
    plannedClasses: { type: "array", label: "Danh sách lớp dự kiến" },
  }),
  placementController.updateBatch
);
router.delete("/:id", validateObjectIdParams("id"), placementController.deleteBatch);

/**
 * @openapi
 * /placements/{id}/preview-import:
 *   post:
 *     tags: [Placements]
 *     summary: Đọc xem trước Sheet 1 file .xlsx/.csv (header, 5 dòng mẫu, gợi ý ánh xạ cột)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Kết quả xem trước và gợi ý ánh xạ cột
 */
router.post(
  "/:id/preview-import",
  placementUploadLimiter,
  validateObjectIdParams("id"),
  placementUpload.single("file"),
  placementController.previewImport
);

/**
 * @openapi
 * /placements/{id}/import:
 *   post:
 *     tags: [Placements]
 *     summary: Nhập dữ liệu học sinh từ file .xlsx/.csv theo ánh xạ cột và trả báo cáo lỗi
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Báo cáo dòng hợp lệ, cảnh báo và lỗi theo từng dòng
 */
router.post(
  "/:id/import",
  placementUploadLimiter,
  validateObjectIdParams("id"),
  placementUpload.single("file"),
  placementController.importStudents
);

/**
 * @openapi
 * /placements/{id}/arrange:
 *   post:
 *     tags: [Placements]
 *     summary: Chạy hoặc chạy lại thuật toán xếp lớp tất định (giữ nguyên học sinh đã khóa)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Kết quả xếp lớp và thống kê chi tiết theo từng lớp
 */
router.post(
  "/:id/arrange",
  placementApplyLimiter,
  validateObjectIdParams("id"),
  placementController.arrangeBatch
);

/**
 * @openapi
 * /placements/{id}/details/{detailId}:
 *   patch:
 *     tags: [Placements]
 *     summary: Chỉnh tay lớp, bật/tắt khóa (isLocked) và ghi chú cho 1 học sinh
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: detailId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cập nhật học sinh và thống kê mới
 */
router.patch(
  "/:id/details/:detailId",
  validateObjectIdParams("id", "detailId"),
  validateBody({
    isLocked: { type: "boolean", label: "Khóa lớp" },
    note: { type: "string", maxLength: 300, label: "Ghi chú" },
  }),
  placementController.updateDetail
);

/**
 * @openapi
 * /placements/{id}/apply:
 *   post:
 *     tags: [Placements]
 *     summary: Áp dụng chính thức đợt xếp lớp (idempotent, tạo User/Class/ClassHistory và gửi thông báo GVCN)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Báo cáo áp dụng kèm mật khẩu tạm (chỉ trả 1 lần ở response này)
 */
router.post(
  "/:id/apply",
  placementApplyLimiter,
  validateObjectIdParams("id"),
  placementController.applyBatch
);

/**
 * @openapi
 * /placements/{id}/export:
 *   get:
 *     tags: [Placements]
 *     summary: Xuất file Excel kết quả xếp lớp (gắn nhãn BẢN NHÁP nếu chưa applied)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: File Excel (.xlsx) gồm sheet Tổng hợp, từng lớp và Chưa xếp
 */
router.get("/:id/export", validateObjectIdParams("id"), placementController.exportBatch);

module.exports = router;

