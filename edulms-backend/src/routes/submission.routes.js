const express = require("express");
const {
  protect,
  canSubmitAssignment,
  canViewSubmissionsByAssignment,
  canGradeSubmission,
  canViewSubmissionDetail,
} = require("../middlewares");
const submissionController = require("../controllers/submission.controller");
const { validateObjectIdParams } = require("../middlewares/validate.middleware");

const router = express.Router();

// Yêu cầu đăng nhập cho tất cả các route bài nộp
router.use(protect);

// 1. Lấy danh sách bài nộp theo bài tập (?assignment=:assignmentId)
router.get(
  "/",
  canViewSubmissionsByAssignment,
  submissionController.getSubmissionsByAssignment
);

/**
 * @openapi
 * /submissions/assignment/{assignmentId}:
 *   get:
 *     tags: [Submissions]
 *     summary: Lấy danh sách bài nộp theo bài tập (hỗ trợ phân trang & lọc isLate)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: assignmentId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: isLate
 *         schema:
 *           type: boolean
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
 *         description: Danh sách bài nộp
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 2. Lấy danh sách bài nộp theo assignmentId trên URL
router.get(
  "/assignment/:assignmentId",
  validateObjectIdParams("assignmentId"),
  canViewSubmissionsByAssignment,
  submissionController.getSubmissionsByAssignment
);

// 3. Lấy bài nộp của học sinh hiện tại cho một bài tập
router.get(
  "/my/:assignmentId",
  validateObjectIdParams("assignmentId"),
  submissionController.getMySubmission
);

// 4. Lấy chi tiết một bài nộp theo ID (Học sinh chỉ xem được bài nộp của mình)
router.get(
  "/:id",
  validateObjectIdParams("id"),
  canViewSubmissionDetail,
  submissionController.getSubmissionById
);

/**
 * @openapi
 * /submissions:
 *   post:
 *     tags: [Submissions]
 *     summary: Học sinh nộp bài hoặc nộp lại bài tập (tự động tính isLate)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/SubmissionRequest'
 *     responses:
 *       201:
 *         description: Nộp bài mới thành công
 *       200:
 *         description: Nộp lại (cập nhật) bài thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 5. Học sinh nộp bài tập (Body: { assignment, fileUrl, attachments, note })
router.post(
  "/",
  canSubmitAssignment,
  submissionController.submitAssignment
);

router.post(
  "/assignment/:assignmentId",
  canSubmitAssignment,
  submissionController.submitAssignment
);

/**
 * @openapi
 * /submissions/{id}/grade:
 *   patch:
 *     tags: [Submissions]
 *     summary: Giáo viên phụ trách chấm điểm và nhận xét bài nộp
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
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
 *               score:
 *                 type: number
 *                 minimum: 0
 *                 maximum: 10
 *               feedback:
 *                 type: string
 *     responses:
 *       200:
 *         description: Chấm điểm thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 6. Giáo viên chấm điểm và gửi nhận xét chung (score + feedback)
router.patch(
  "/:id/grade",
  canGradeSubmission,
  submissionController.gradeSubmission
);

router.put(
  "/:id/grade",
  canGradeSubmission,
  submissionController.gradeSubmission
);

router.post(
  "/:id/grade",
  canGradeSubmission,
  submissionController.gradeSubmission
);

// 7. API chuyên biệt cập nhật điểm số (score)
router.patch(
  "/:id/score",
  canGradeSubmission,
  submissionController.updateSubmissionScore
);

router.put(
  "/:id/score",
  canGradeSubmission,
  submissionController.updateSubmissionScore
);

// 8. API chuyên biệt cập nhật nhận xét của giáo viên (feedback)
router.patch(
  "/:id/feedback",
  canGradeSubmission,
  submissionController.updateSubmissionFeedback
);

router.put(
  "/:id/feedback",
  canGradeSubmission,
  submissionController.updateSubmissionFeedback
);

module.exports = router;
