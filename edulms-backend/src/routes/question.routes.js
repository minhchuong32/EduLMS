const express = require("express");
const {
  protect,
  canAccessQuestionBank,
  canCreateQuestion,
  canModifyQuestion,
} = require("../middlewares");
const questionController = require("../controllers/question.controller");
const upload = require("../config/upload");

const router = express.Router();

// Tất cả các route Ngân hàng câu hỏi yêu cầu xác thực người dùng
router.use(protect);

// Kiểm tra quyền: Chỉ giáo viên ('teacher') và admin ('admin') mới được truy cập
router.use(canAccessQuestionBank);

/**
 * @openapi
 * /questions:
 *   get:
 *     tags: [Questions]
 *     summary: Lấy danh sách câu hỏi trong ngân hàng (lọc môn, chương, độ khó, phân trang)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: subject
 *         schema:
 *           type: string
 *       - in: query
 *         name: chapter
 *         schema:
 *           type: string
 *       - in: query
 *         name: difficulty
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
 *         description: Danh sách câu hỏi kèm pagination
 *   post:
 *     tags: [Questions]
 *     summary: Tạo câu hỏi mới vào ngân hàng (Giáo viên / Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Tạo câu hỏi thành công
 * /questions/{id}:
 *   get:
 *     tags: [Questions]
 *     summary: Xem chi tiết câu hỏi theo ID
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
 *         description: Chi tiết câu hỏi
 *   delete:
 *     tags: [Questions]
 *     summary: Xóa mềm câu hỏi theo ID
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
/**
 * @openapi
 * /questions/import/template:
 *   get:
 *     tags: [Questions]
 *     summary: Tải file Excel (.xlsx) mẫu import ngân hàng câu hỏi
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: File Excel mẫu (.xlsx)
 * /questions/import:
 *   post:
 *     tags: [Questions]
 *     summary: Import câu hỏi trắc nghiệm từ file Excel vào ngân hàng của môn học
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file, subject]
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *               subject:
 *                 type: string
 *               dryRun:
 *                 type: string
 *                 enum: ["true", "false"]
 *     responses:
 *       200:
 *         description: Kết quả kiểm tra (dryRun=true), không lưu dữ liệu
 *       201:
 *         description: Import thành công, kèm danh sách dòng lỗi (nếu có)
 *       400:
 *         description: File không hợp lệ hoặc thiếu môn học
 *       403:
 *         description: Giáo viên không được phân công môn học này
 */
// Import Excel ngân hàng câu hỏi (đặt trước "/:id" để không bị nhận nhầm là ID)
router.get("/import/template", questionController.downloadQuestionTemplate);
router.post(
  "/import",
  upload.single("file"),
  canCreateQuestion,
  questionController.importQuestions
);

// Các route tiện ích: Lấy danh sách chương và Thống kê câu hỏi theo môn học
router.get("/chapters", questionController.getChapters);
router.get("/summary", questionController.getSummary);
router.get("/subject/:subjectId/chapters", questionController.getChapters);
router.get("/subject/:subjectId/summary", questionController.getSummary);

// 1. Lấy danh sách câu hỏi (hỗ trợ lọc theo subject, chapter, difficulty, search, phân trang)
router.get("/", questionController.getQuestions);

// 2. Lấy chi tiết một câu hỏi theo ID
router.get("/:id", questionController.getQuestionById);

// 3. Tạo mới câu hỏi (Chỉ giáo viên được phân công giảng dạy môn học đó hoặc Admin)
router.post("/", canCreateQuestion, questionController.createQuestion);

// 4. Cập nhật thông tin câu hỏi (Chỉ người tạo, giáo viên phụ trách môn hoặc Admin)
router.put("/:id", canModifyQuestion, questionController.updateQuestion);
router.patch("/:id", canModifyQuestion, questionController.updateQuestion);

// 5. Xóa câu hỏi (soft delete)
router.delete("/:id", canModifyQuestion, questionController.deleteQuestion);

module.exports = router;
