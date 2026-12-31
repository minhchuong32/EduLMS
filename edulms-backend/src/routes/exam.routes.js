const express = require("express");
const {
  protect,
  canCreateExam,
  canModifyExam,
  canViewExamDetail,
} = require("../middlewares");
const examController = require("../controllers/exam.controller");
const gradeLockController = require("../controllers/gradeLock.controller");

const router = express.Router();
const { authorize } = require("../middlewares");
const review = require("../services/examReview.service");
const { successResponse } = require("../utils/apiResponse");
const respond = fn => async (req, res, next) => {
  try { return successResponse(res, await fn(req)); } catch (error) { next(error); }
};

// Tất cả các route quản lý và xem đề kiểm tra đều yêu cầu đăng nhập
router.use(protect);

router.get("/review-policy", authorize("admin", "teacher", "student"), respond(() => review.getPolicy()));
router.put("/review-policy", authorize("admin"), respond(req => review.savePolicy(req.body)));
router.get("/review-appeals", authorize("admin"), respond(() =>
  require("../models/ExamAttempt").find({ "appeal.status": { $in: ["pending", "reviewing"] }, isDeleted: false })
    .populate("student", "fullName").populate("exam", "title").sort({ "appeal.requestedAt": 1 })));
router.get("/:id/attempts/:attemptId", canModifyExam, respond(async req => {
  const result = await review.detail(req.params.id, req.params.attemptId);
  if (!result) throw Object.assign(new Error("Không tìm thấy lượt thi."), { statusCode: 404 });
  return result;
}));
router.put("/:id/attempts/:attemptId/grade", canModifyExam, respond(req =>
  review.grade(req.params.id, req.params.attemptId, req.body, req.user)));
router.post("/:id/attempts/:attemptId/appeal", authorize("student"), canViewExamDetail, respond(req =>
  review.requestAppeal(req.params.id, req.params.attemptId, req.body.reason, req.user)));
router.get("/:id/my-attempts", authorize("student"), canViewExamDetail, respond(req =>
  require("../models/ExamAttempt").find({ exam: req.params.id, student: req.user.userId, isDeleted: false })
    .select("score scoreWeight status submittedAt appeal").sort({ submittedAt: -1 })));
router.put("/:id/attempts/:attemptId/appeal", canModifyExam, respond(req =>
  review.resolveAppeal(req.params.id, req.params.attemptId, req.body, req.user)));

/**
 * @openapi
 * /exams:
 *   get:
 *     tags: [Exams]
 *     summary: Lấy danh sách đề kiểm tra
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách đề kiểm tra
 *   post:
 *     tags: [Exams]
 *     summary: Tạo đề kiểm tra (thủ công hoặc ngẫu nhiên)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Tạo đề kiểm tra thành công
 * /exams/{id}/submit:
 *   post:
 *     tags: [Exams]
 *     summary: Học sinh nộp bài kiểm tra và chấm điểm tự động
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
 *         description: Kết quả bài làm và điểm số
 * /exams/{id}/publish:
 *   patch:
 *     tags: [Exams]
 *     summary: Phát hành đề kiểm tra cho học sinh (Giáo viên / Admin)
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
 *         description: Phát hành thành công
 */
// 1. Tạo danh sách câu hỏi ngẫu nhiên xem trước (preview)
router.post(
  "/preview-random",
  canCreateExam,
  examController.previewRandomQuestions
);
router.post(
  "/random-preview",
  canCreateExam,
  examController.previewRandomQuestions
);

// 2. Tạo đề kiểm tra ngẫu nhiên theo tiêu chí (số lượng, chương, độ khó)
router.post("/random", canCreateExam, examController.createRandomExam);

// 3. Tạo đề kiểm tra thủ công (chọn câu hỏi từ ngân hàng)
router.post("/manual", canCreateExam, examController.createManualExam);

// Tuyến đường POST mặc định: nếu có questionIds thì tạo thủ công, nếu có criteria/totalQuestions thì tạo random
router.post("/", canCreateExam, (req, res, next) => {
  if (
    (!req.body.questionIds || req.body.questionIds.length === 0) &&
    (req.body.criteria || req.body.totalQuestions)
  ) {
    return examController.createRandomExam(req, res, next);
  }
  return examController.createManualExam(req, res, next);
});

// 4. Lấy danh sách đề kiểm tra (giáo viên xem đề của mình/phân công; học sinh chỉ xem đề đã phát hành của lớp)
router.get("/", examController.getExams);

// 4.1. Đồng bộ thời gian máy chủ cho đồng hồ đếm ngược
router.get("/server-time", (_req, res) => {
  return res.status(200).json({
    success: true,
    message: "Lấy thời gian máy chủ thành công",
    data: { serverTime: Date.now() },
  });
});

// 5. Lấy chi tiết đề kiểm tra (học sinh không nhận correctIndex và explanation)
router.get("/:id", canViewExamDetail, examController.getExamById);

// 5.1. Học sinh nộp bài kiểm tra & Hệ thống tự động chấm điểm
router.post("/:id/submit", canViewExamDetail, examController.submitExam);

// 5.2. Lấy kết quả bài làm chi tiết (học sinh xem lại bài đã nộp kèm đáp án đúng)
router.get("/:id/result", canViewExamDetail, examController.getExamAttempt);
router.get("/:id/attempt", canViewExamDetail, examController.getExamAttempt);

// 5.3. Giáo viên / Quản trị viên xem toàn bộ danh sách kết quả nộp bài của học sinh
router.get("/:id/attempts", canModifyExam, examController.getExamAttempts);

// 5.4. Giáo viên / Quản trị viên đồng bộ điểm từ kết quả thi trực tuyến sang sổ điểm
router.post("/:id/sync-grades", canModifyExam, gradeLockController.syncExamGrades);

// 6. Chỉnh sửa đề kiểm tra (chỉ được sửa danh sách câu hỏi khi đề chưa phát hành)
router.put("/:id", canModifyExam, examController.updateExam);
router.patch("/:id", canModifyExam, examController.updateExam);

// 7. Phát hành đề kiểm tra cho học sinh trong lớp (Publish)
router.patch("/:id/publish", canModifyExam, examController.publishExam);
router.post("/:id/publish", canModifyExam, examController.publishExam);

// 8. Xóa đề kiểm tra (soft delete)
router.delete("/:id", canModifyExam, examController.deleteExam);

module.exports = router;
