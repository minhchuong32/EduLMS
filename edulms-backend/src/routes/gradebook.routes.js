const express = require("express");
const {
  protect,
  authorize,
  canManageGradeRecord,
  canModifyGradeRecord,
  canViewGradeRecords,
} = require("../middlewares");
const gradebookController = require("../controllers/gradebook.controller");
const { validateObjectIdParams } = require("../middlewares/validate.middleware");

const router = express.Router();

// Yêu cầu đăng nhập cho tất cả các API sổ điểm
router.use(protect);

/**
 * @openapi
 * /gradebook/weights:
 *   get:
 *     tags: [Gradebook]
 *     summary: Lấy cấu hình hệ số điểm hiện tại
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Bảng hệ số theo loại điểm
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *   put:
 *     tags: [Gradebook]
 *     summary: Cập nhật cấu hình hệ số điểm (Admin/Teacher)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cập nhật thành công
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 1. Xem và cập nhật cấu hình hệ số điểm (weightConfig)
router.get("/weights", gradebookController.getGradeWeightConfig);
router.put(
  "/weights",
  authorize("admin", "teacher"),
  gradebookController.updateGradeWeightConfig
);
router.patch(
  "/weights",
  authorize("admin", "teacher"),
  gradebookController.updateGradeWeightConfig
);

/**
 * @openapi
 * /gradebook/admin/overview:
 *   get:
 *     tags: [Gradebook]
 *     summary: Tra cứu sổ điểm toàn trường theo năm học, khối, lớp, môn học và học kỳ (Chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: academicYear
 *         schema:
 *           type: string
 *       - in: query
 *         name: gradeId
 *         schema:
 *           type: string
 *       - in: query
 *         name: classId
 *         schema:
 *           type: string
 *       - in: query
 *         name: subjectId
 *         schema:
 *           type: string
 *       - in: query
 *         name: semester
 *         schema:
 *           type: string
 *           enum: [HK1, HK2, CaNam]
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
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
 *         description: Dữ liệu sổ điểm tổng hợp, điểm thành phần, ĐTB, thống kê và danh sách năm học
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
router.get(
  "/admin/overview",
  authorize("admin"),
  gradebookController.getAdminGradebookOverview
);

/**
 * @openapi
 * /gradebook/admin/students:
 *   get:
 *     tags: [Gradebook]
 *     summary: Danh sách học sinh toàn trường kèm điểm trung bình cả năm theo năm học (Chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: academicYear
 *         schema:
 *           type: string
 *       - in: query
 *         name: gradeId
 *         schema:
 *           type: string
 *       - in: query
 *         name: classId
 *         schema:
 *           type: string
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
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
 *         description: Danh sách học sinh, điểm cả năm, xếp loại và phân trang
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
router.get(
  "/admin/students",
  authorize("admin"),
  gradebookController.getAdminStudentGradebooks
);

/**
 * @openapi
 * /gradebook/admin/students/{studentId}:
 *   get:
 *     tags: [Gradebook]
 *     summary: Chi tiết bảng điểm tổng thể tất cả các môn của 1 học sinh trong năm học (Chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: studentId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: academicYear
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Bảng điểm chi tiết từng môn (thành phần, HK1, HK2, cả năm) của học sinh
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *       404:
 *         description: Không tìm thấy học sinh
 */
router.get(
  "/admin/students/:studentId",
  validateObjectIdParams("studentId"),
  authorize("admin"),
  gradebookController.getAdminStudentGradebookDetail
);

/**
 * @openapi
 * /gradebook:
 *   get:
 *     tags: [Gradebook]
 *     summary: Truy vấn sổ điểm theo học sinh/lớp/môn/học kỳ (hỗ trợ phân trang)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: student
 *         schema:
 *           type: string
 *       - in: query
 *         name: teachingAssignment
 *         schema:
 *           type: string
 *       - in: query
 *         name: semester
 *         schema:
 *           type: string
 *           enum: [HK1, HK2, CaNam]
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
 *         description: Danh sách bản ghi điểm, điểm trung bình và summaries
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *   post:
 *     tags: [Gradebook]
 *     summary: Nhập mới một bản ghi điểm (Giáo viên phụ trách / Admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GradeRecordRequest'
 *     responses:
 *       201:
 *         description: Tạo bản ghi điểm thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 2. Truy vấn danh sách điểm và điểm trung bình theo bộ lọc (student, teachingAssignment, classId, subjectId, semester, gradeType)
router.get("/", canViewGradeRecords, gradebookController.getGradeRecords);

// 3. Các route tiện ích truy vấn điểm theo học sinh / phân công / lớp - môn
router.get(
  "/student/:studentId",
  validateObjectIdParams("studentId"),
  canViewGradeRecords,
  gradebookController.getGradeRecords
);

router.get(
  "/teaching-assignment/:teachingAssignmentId",
  validateObjectIdParams("teachingAssignmentId"),
  canViewGradeRecords,
  gradebookController.getGradeRecords
);

router.get(
  "/class/:classId/subject/:subjectId",
  validateObjectIdParams("classId", "subjectId"),
  canViewGradeRecords,
  gradebookController.getGradeRecords
);

/**
 * @openapi
 * /gradebook/bulk:
 *   post:
 *     tags: [Gradebook]
 *     summary: Lưu hàng loạt nhiều đầu điểm trong một thao tác
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Lưu hàng loạt thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 4. Lưu hàng loạt nhiều đầu điểm trong một lần thao tác (Bulk Save / Upsert)
router.post(
  "/bulk",
  canManageGradeRecord,
  gradebookController.bulkUpsertGradeRecords
);
router.put(
  "/bulk",
  canManageGradeRecord,
  gradebookController.bulkUpsertGradeRecords
);

// 5. Nhập mới bản ghi điểm (Chỉ Giáo viên phụ trách TeachingAssignment hoặc Admin)
router.post("/", canManageGradeRecord, gradebookController.createGradeRecord);

/**
 * @openapi
 * /gradebook/{id}:
 *   put:
 *     tags: [Gradebook]
 *     summary: Cập nhật bản ghi điểm theo ID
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
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *       404:
 *         $ref: '#/components/responses/NotFound404'
 *   delete:
 *     tags: [Gradebook]
 *     summary: Xóa mềm bản ghi điểm theo ID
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
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *       404:
 *         $ref: '#/components/responses/NotFound404'
 */
// 5. Cập nhật bản ghi điểm theo ID (Chỉ Giáo viên phụ trách TeachingAssignment hoặc Admin)
router.put(
  "/:id",
  validateObjectIdParams("id"),
  canModifyGradeRecord,
  gradebookController.updateGradeRecord
);
router.patch(
  "/:id",
  validateObjectIdParams("id"),
  canModifyGradeRecord,
  gradebookController.updateGradeRecord
);

// 6. Xóa mềm bản ghi điểm theo ID (Chỉ Giáo viên phụ trách TeachingAssignment hoặc Admin)
router.delete(
  "/:id",
  validateObjectIdParams("id"),
  canModifyGradeRecord,
  gradebookController.deleteGradeRecord
);

module.exports = router;

