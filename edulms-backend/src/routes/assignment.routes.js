const express = require("express");
const {
  protect,
  canCreateAssignment,
  canModifyAssignment,
  canAccessTeachingAssignment,
  canViewAssignmentDetail,
  canSubmitAssignment,
  canViewSubmissionsByAssignment,
} = require("../middlewares");
const assignmentController = require("../controllers/assignment.controller");
const submissionController = require("../controllers/submission.controller");

const router = express.Router();

// Tất cả các route quản lý bài tập đều yêu cầu người dùng đăng nhập (401 nếu thiếu token)
router.use(protect);

// 0. Các route tích hợp cho Bài nộp (Submissions) dưới /assignments/submissions
router.get(
  "/submissions",
  canViewSubmissionsByAssignment,
  submissionController.getSubmissionsByAssignment
);

router.post(
  "/submissions",
  canSubmitAssignment,
  submissionController.submitAssignment
);

/**
 * @openapi
 * /assignments:
 *   get:
 *     tags: [Assignments]
 *     summary: Lấy danh sách bài tập theo phân công giảng dạy hoặc lớp học sinh
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: teachingAssignment
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [open, locked]
 *     responses:
 *       200:
 *         description: Danh sách bài tập
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *   post:
 *     tags: [Assignments]
 *     summary: Tạo mới bài tập (Giáo viên phụ trách / Admin)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AssignmentRequest'
 *     responses:
 *       201:
 *         description: Tạo bài tập thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 1. Lấy danh sách bài tập (hỗ trợ lọc theo teachingAssignment, status, search)
router.get(
  "/",
  canAccessTeachingAssignment,
  assignmentController.getAssignments
);

// 2. Lấy danh sách bài tập theo Lớp học và Môn học
router.get(
  "/by-class-subject",
  canAccessTeachingAssignment,
  assignmentController.getAssignmentsByClassAndSubject
);

router.get(
  "/class/:classId/subject/:subjectId",
  canAccessTeachingAssignment,
  assignmentController.getAssignmentsByClassAndSubject
);

// 3. Lấy danh sách bài tập theo mã TeachingAssignment trên URL
router.get(
  "/teaching-assignment/:teachingAssignmentId",
  (req, res, next) => {
    req.query.teachingAssignment = req.params.teachingAssignmentId;
    next();
  },
  canAccessTeachingAssignment,
  assignmentController.getAssignments
);

/**
 * @openapi
 * /assignments/{id}:
 *   get:
 *     tags: [Assignments]
 *     summary: Lấy chi tiết bài tập theo ID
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
 *         description: Chi tiết bài tập
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *       404:
 *         $ref: '#/components/responses/NotFound404'
 *   put:
 *     tags: [Assignments]
 *     summary: Cập nhật bài tập theo ID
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
 *         description: Cập nhật bài tập thành công
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *   delete:
 *     tags: [Assignments]
 *     summary: Xóa mềm bài tập theo ID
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
 *         description: Xóa bài tập thành công
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 4. Lấy chi tiết một bài tập theo ID (Kiểm tra quyền theo TeachingAssignment)
router.get(
  "/:id",
  canViewAssignmentDetail,
  assignmentController.getAssignmentById
);

// 5. Tạo mới bài tập (Chỉ giáo viên được phân công trong TeachingAssignment hoặc Admin)
router.post(
  "/",
  canCreateAssignment,
  assignmentController.createAssignment
);

// 6. Cập nhật thông tin bài tập (Chỉ giáo viên được phân công hoặc Admin)
router.put(
  "/:id",
  canModifyAssignment,
  assignmentController.updateAssignment
);

router.patch(
  "/:id",
  canModifyAssignment,
  assignmentController.updateAssignment
);

// 7. Xóa bài tập (Chỉ giáo viên được phân công hoặc Admin)
router.delete(
  "/:id",
  canModifyAssignment,
  assignmentController.deleteAssignment
);

// 8. Mở / Khóa nhận bài tập (status: 'open' | 'locked')
router.patch(
  "/:id/status",
  canModifyAssignment,
  assignmentController.updateAssignmentStatus
);

router.put(
  "/:id/status",
  canModifyAssignment,
  assignmentController.updateAssignmentStatus
);

router.patch(
  "/:id/lock",
  canModifyAssignment,
  assignmentController.lockAssignment
);

router.post(
  "/:id/lock",
  canModifyAssignment,
  assignmentController.lockAssignment
);

router.patch(
  "/:id/open",
  canModifyAssignment,
  assignmentController.openAssignment
);

router.post(
  "/:id/open",
  canModifyAssignment,
  assignmentController.openAssignment
);

router.patch(
  "/:id/unlock",
  canModifyAssignment,
  assignmentController.openAssignment
);

router.post(
  "/:id/unlock",
  canModifyAssignment,
  assignmentController.openAssignment
);

// 9. Nộp bài & Lấy danh sách bài nộp trực tiếp theo bài tập (/assignments/:assignmentId/submissions)
router.get(
  "/:assignmentId/submissions",
  canViewSubmissionsByAssignment,
  submissionController.getSubmissionsByAssignment
);

router.post(
  "/:assignmentId/submissions",
  canSubmitAssignment,
  submissionController.submitAssignment
);

router.post(
  "/:assignmentId/submit",
  canSubmitAssignment,
  submissionController.submitAssignment
);

router.get(
  "/:assignmentId/my-submission",
  submissionController.getMySubmission
);

module.exports = router;

