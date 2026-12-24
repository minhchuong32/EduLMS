const express = require("express");
const timetableController = require("../controllers/timetable.controller");
const { protect, authorize } = require("../middlewares");

const router = express.Router();

// Yêu cầu xác thực tài khoản cho toàn bộ API thời khóa biểu
router.use(protect);

/**
 * @openapi
 * /timetables/my-schedule:
 *   get:
 *     tags: [Timetables]
 *     summary: Lấy thời khóa biểu cá nhân (Học sinh hoặc Giáo viên)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Lịch học / lịch dạy cá nhân
 * /timetables:
 *   get:
 *     tags: [Timetables]
 *     summary: Lấy danh sách Thời khóa biểu
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách tiết học
 *   post:
 *     tags: [Timetables]
 *     summary: Tạo tiết Thời khóa biểu mới (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Tạo tiết thời khóa biểu thành công
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 * /timetables/check-conflict:
 *   post:
 *     tags: [Timetables]
 *     summary: Kiểm tra trùng tiết trước khi xếp lịch (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Kết quả kiểm tra xung đột
 */
// Xem thời khóa biểu cá nhân của tài khoản đăng nhập (Học sinh xem lớp mình, Giáo viên xem lịch dạy)
router.get("/my-schedule", timetableController.getMyTimetable);

// Kiểm tra xung đột thời khóa biểu trước khi lưu
router.post("/check-conflict", authorize("admin"), timetableController.checkConflict);

// Thiết lập thời khóa biểu hàng loạt cho một Lớp
router.post("/batch", authorize("admin"), timetableController.batchCreateOrUpdate);

// Hoán đổi vị trí 2 tiết thời khóa biểu (chỉ Admin)
router.post("/swap", authorize("admin"), timetableController.swapTimetable);

// Tự động tạo thời khóa biểu từ phân công giảng dạy (chỉ Admin)
router.post("/auto-generate", authorize("admin"), timetableController.autoGenerateTimetable);

// Xem thời khóa biểu theo Giáo viên (Giáo viên xem lịch của mình, Admin xem tất cả)
router.get("/teacher/:teacherId", timetableController.getTeacherTimetable);

// Xem thời khóa biểu theo Lớp (Học sinh xem lớp mình, Admin và Giáo viên xem tất cả các lớp)
router.get("/class/:classId", timetableController.getClassTimetable);

// CRUD Danh sách thời khóa biểu
router.get("/", timetableController.getTimetables);
router.get("/:id", timetableController.getTimetableById);
router.post("/", authorize("admin"), timetableController.createTimetable);
router.put("/:id", authorize("admin"), timetableController.updateTimetable);
router.delete("/:id", authorize("admin"), timetableController.deleteTimetable);

module.exports = router;
