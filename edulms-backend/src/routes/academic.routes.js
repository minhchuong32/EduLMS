const express = require("express");
const { protect, authorize } = require("../middlewares");

const gradeController = require("../controllers/grade.controller");
const subjectController = require("../controllers/subject.controller");
const classController = require("../controllers/class.controller");
const assignmentController = require("../controllers/teachingAssignment.controller");
const studentAssignmentController = require("../controllers/studentAssignment.controller");
const teacherDashboardController = require("../controllers/teacherDashboard.controller");
const studentDashboardController = require("../controllers/studentDashboard.controller");
const adminDashboardController = require("../controllers/adminDashboard.controller");
const timetableRoutes = require("./timetable.routes");

const router = express.Router();

// Tất cả các route học vụ đều yêu cầu đăng nhập
router.use(protect);

/**
 * @openapi
 * /academic/admin-dashboard:
 *   get:
 *     tags: [Academic]
 *     summary: Thống kê tổng quan toàn trường dành cho Admin
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Số liệu tổng quan, biểu đồ theo tháng và xếp hạng lớp theo ĐTB
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
router.get(
  "/admin-dashboard",
  authorize("admin"),
  adminDashboardController.getAdminDashboardStats
);

/**
 * @openapi
 * /academic/teacher-dashboard:
 *   get:
 *     tags: [Academic]
 *     summary: Thống kê Dashboard dành cho Giáo viên
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Số liệu thống kê lớp/môn giáo viên phụ trách
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// Thống kê Dashboard dành cho Giáo viên (chỉ trả về dữ liệu trong phạm vi GV phụ trách)
router.get(
  "/teacher-dashboard",
  authorize("teacher", "admin"),
  teacherDashboardController.getTeacherDashboardStats
);

/**
 * @openapi
 * /academic/student-dashboard:
 *   get:
 *     tags: [Academic]
 *     summary: Thống kê Dashboard cá nhân dành cho Học sinh
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tiến độ bài tập, điểm trung bình và lịch kiểm tra
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// Thống kê Dashboard cá nhân dành cho Học sinh (chỉ trả về dữ liệu của học sinh đang đăng nhập)
router.get(
  "/student-dashboard",
  authorize("student"),
  studentDashboardController.getStudentDashboardStats
);

// Danh sách giáo viên hỗ trợ phân công
router.get("/teachers", authorize("admin"), assignmentController.getTeachersList);

/**
 * @openapi
 * /academic/grades:
 *   get:
 *     tags: [Academic]
 *     summary: Lấy danh sách Khối học (10, 11, 12)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách khối học
 *   post:
 *     tags: [Academic]
 *     summary: Tạo Khối học mới (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Tạo khối học thành công
 * /academic/subjects:
 *   get:
 *     tags: [Academic]
 *     summary: Lấy danh sách Môn học
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách môn học
 * /academic/classes:
 *   get:
 *     tags: [Academic]
 *     summary: Lấy danh sách Lớp học
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách lớp học
 * /academic/classes/{id}/students:
 *   get:
 *     tags: [Academic]
 *     summary: Lấy danh sách học sinh trong lớp (hỗ trợ tìm kiếm & phân trang)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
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
 *         description: Danh sách học sinh của lớp
 * /academic/assignments:
 *   get:
 *     tags: [Academic]
 *     summary: Lấy danh sách Phân công giảng dạy
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách phân công giảng dạy
 */
/* ==========================================
   1. QUẢN LÝ KHỐI HỌC (GRADES 10, 11, 12)
========================================== */
router.get("/grades", gradeController.getGrades);
router.get("/grades/:id", gradeController.getGradeById);
router.post("/grades", authorize("admin"), gradeController.createGrade);
router.put("/grades/:id", authorize("admin"), gradeController.updateGrade);
router.delete("/grades/:id", authorize("admin"), gradeController.deleteGrade);

/* ==========================================
   2. QUẢN LÝ MÔN HỌC (SUBJECTS)
========================================== */
router.get("/subjects", subjectController.getSubjects);
router.get("/subjects/:id", subjectController.getSubjectById);
router.post("/subjects", authorize("admin"), subjectController.createSubject);
router.put("/subjects/:id", authorize("admin"), subjectController.updateSubject);
router.delete("/subjects/:id", authorize("admin"), subjectController.deleteSubject);

/* ==========================================
   3. QUẢN LÝ LỚP HỌC (CLASSES)
========================================== */
router.get("/classes", classController.getClasses);
router.get("/classes/:id", classController.getClassById);
router.post("/classes", authorize("admin"), classController.createClass);
router.put("/classes/:id", authorize("admin"), classController.updateClass);
router.patch("/classes/:id/homeroom", authorize("admin"), classController.assignHomeroomTeacher);
router.delete("/classes/:id", authorize("admin"), classController.deleteClass);

/* ==========================================
   4. PHÂN CÔNG GIẢNG DẠY (TEACHING ASSIGNMENTS)
========================================== */
router.get("/assignments", assignmentController.getAssignments);
router.get("/assignments/teacher/:teacherId", assignmentController.getTeacherSchedule);
router.post("/assignments/check-conflict", authorize("admin"), assignmentController.checkConflict);
router.get("/assignments/:id", assignmentController.getAssignmentById);
router.post("/assignments", authorize("admin"), assignmentController.createAssignment);
router.put("/assignments/:id", authorize("admin"), assignmentController.updateAssignment);
router.delete("/assignments/:id", authorize("admin"), assignmentController.deleteAssignment);

/* ==========================================
   5. XẾP LỚP & CHUYỂN LỚP HỌC SINH (STUDENT ASSIGNMENTS)
========================================== */
router.get("/students/unassigned", authorize("admin"), studentAssignmentController.getUnassignedStudents);
router.get("/class-history", authorize("admin"), studentAssignmentController.getClassHistory);
router.get("/classes/:id/students", studentAssignmentController.getStudentsByClass);
router.post("/classes/:id/students", authorize("admin"), studentAssignmentController.addStudentsToClass);
router.delete("/classes/:id/students/:studentId", authorize("admin"), studentAssignmentController.removeStudentFromClass);
router.post("/classes/transfer-student", authorize("admin"), studentAssignmentController.transferStudent);
router.post("/classes/promote", authorize("admin"), studentAssignmentController.promoteClasses);
router.get("/classes/:id/history", authorize("admin"), studentAssignmentController.getClassHistoryByClassId);

/* ==========================================
   6. QUẢN LÝ THỜI KHÓA BIỂU (TIMETABLES)
========================================== */
router.use("/timetables", timetableRoutes);

module.exports = router;
