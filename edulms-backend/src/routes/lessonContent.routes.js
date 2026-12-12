const express = require("express");
const {
  protect,
  canCreateLesson,
  canModifyLesson,
  canStudentAccessClassLessons,
  canViewLessonDetail,
} = require("../middlewares");
const lessonContentController = require("../controllers/lessonContent.controller");

const router = express.Router();

// Tất cả các route quản lý bài giảng đều yêu cầu người dùng đăng nhập (401 nếu thiếu token)
router.use(protect);

/**
 * @openapi
 * /lessons:
 *   get:
 *     tags: [Lessons]
 *     summary: Lấy danh sách nội dung bài giảng
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách bài giảng
 *   post:
 *     tags: [Lessons]
 *     summary: Tạo nội dung bài giảng mới (Giáo viên phụ trách / Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Tạo bài giảng thành công
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 * /lessons/by-class-subject:
 *   get:
 *     tags: [Lessons]
 *     summary: Lấy danh sách bài giảng theo Lớp và Môn học
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: classId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: subjectId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Danh sách bài giảng của lớp – môn
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 1. Lấy danh sách nội dung bài giảng chung
router.get("/", lessonContentController.getLessonContents);

// 2. Lấy danh sách nội dung bài giảng theo Lớp và Môn học (Kiểm tra quyền lớp học của Học sinh)
router.get(
  "/by-class-subject",
  canStudentAccessClassLessons,
  lessonContentController.getLessonsByClassAndSubject
);
router.get(
  "/class/:classId/subject/:subjectId",
  canStudentAccessClassLessons,
  lessonContentController.getLessonsByClassAndSubject
);

// 3. Lấy chi tiết một nội dung bài giảng (Kiểm tra quyền bài giảng thuộc lớp của Học sinh)
router.get(
  "/:id",
  canViewLessonDetail,
  lessonContentController.getLessonContentById
);

// 4. Tạo mới bài giảng (Chỉ Admin hoặc Giáo viên phụ trách phân công đó)
router.post("/", canCreateLesson, lessonContentController.createLessonContent);

// 5. Cập nhật bài giảng (Chỉ Admin hoặc Giáo viên phụ trách phân công đó)
router.put(
  "/:id",
  canModifyLesson,
  lessonContentController.updateLessonContent
);

router.patch(
  "/:id",
  canModifyLesson,
  lessonContentController.updateLessonContent
);

// 6. Xóa bài giảng (Chỉ Admin hoặc Giáo viên phụ trách phân công đó)
router.delete(
  "/:id",
  canModifyLesson,
  lessonContentController.deleteLessonContent
);

// 7. Quản lý từng tệp đính kèm riêng lẻ trong bài giảng
router.post(
  "/:id/files",
  canModifyLesson,
  lessonContentController.addLessonFile
);

router.put(
  "/:id/files/:fileId",
  canModifyLesson,
  lessonContentController.replaceLessonFile
);

router.delete(
  "/:id/files/:fileId",
  canModifyLesson,
  lessonContentController.deleteLessonFile
);

module.exports = router;
