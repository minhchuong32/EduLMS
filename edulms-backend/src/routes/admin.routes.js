const express = require("express");
const { protect, authorize } = require("../middlewares");
const adminUserController = require("../controllers/adminUser.controller");
const adminReportController = require("../controllers/adminReport.controller");

const router = express.Router();

router.use(protect, authorize("admin"));

/**
 * @openapi
 * /admin/users:
 *   get:
 *     tags: [Admin Users]
 *     summary: Lấy danh sách người dùng (lọc theo role, trạng thái kích hoạt, tìm kiếm & phân trang)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách người dùng và thống kê tóm tắt
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *   post:
 *     tags: [Admin Users]
 *     summary: Tạo tài khoản người dùng mới
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Tạo người dùng thành công kèm mật khẩu tạm
 */
router.get("/users", adminUserController.getUsers);
router.post("/users", adminUserController.createUser);
router.put("/users/:id", adminUserController.updateUser);
router.post("/users/:id/reset-password", adminUserController.resetUserPassword);
router.delete("/users/:id", adminUserController.deleteUser);

/**
 * @openapi
 * /admin/reports:
 *   get:
 *     tags: [Admin Reports]
 *     summary: Báo cáo tổng hợp học vụ toàn trường (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dữ liệu báo cáo theo khối, môn học và lớp học
 */
router.get("/reports", adminReportController.getAdminReports);

/**
 * @openapi
 * /admin/reports/export:
 *   get:
 *     tags: [Admin Reports]
 *     summary: Xuất báo cáo học vụ ra file CSV
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: File CSV báo cáo lớp học
 */
router.get("/reports/export", adminReportController.exportAdminReportsCsv);

module.exports = router;

