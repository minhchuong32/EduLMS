const express = require("express");
const { protect, authorize } = require("../middlewares");
const notificationController = require("../controllers/notification.controller");

const router = express.Router();

// Yêu cầu đăng nhập cho toàn bộ các API thông báo
router.use(protect);

/**
 * @openapi
 * /notifications:
 *   get:
 *     tags: [Notifications]
 *     summary: Lấy danh sách thông báo của người dùng hiện tại (hỗ trợ phân trang)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: isRead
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
 *         description: Danh sách thông báo kèm unreadCount
 *   post:
 *     tags: [Notifications]
 *     summary: Tạo thông báo mới (Giáo viên / Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Tạo thông báo thành công
 * /notifications/read-all:
 *   patch:
 *     tags: [Notifications]
 *     summary: Đánh dấu tất cả thông báo là đã đọc
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Đã đánh dấu đọc toàn bộ
 * /notifications/{id}/read:
 *   patch:
 *     tags: [Notifications]
 *     summary: Đánh dấu một thông báo là đã đọc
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
 *         description: Đã đánh dấu đã đọc
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// 1. Tạo thông báo mới cho người dùng (Giáo viên / Quản trị viên)
router.post(
  "/",
  authorize("teacher", "admin"),
  notificationController.createNotification
);

// 2. Lấy danh sách thông báo của người dùng hiện tại
router.get("/", notificationController.getMyNotifications);

// 3. Đánh dấu tất cả thông báo của người dùng hiện tại là đã đọc
router.patch("/read-all", notificationController.markAllNotificationsAsRead);
router.put("/read-all", notificationController.markAllNotificationsAsRead);

// 4. Đánh dấu một thông báo cụ thể của người dùng hiện tại là đã đọc
router.patch("/:id/read", notificationController.markNotificationAsRead);
router.put("/:id/read", notificationController.markNotificationAsRead);

// 5. Quản lý nhật ký gửi Email tự động cho Phụ huynh, Retry lỗi & Job gửi báo cáo học tập định kỳ
router.get(
  "/email-logs",
  authorize("teacher", "admin"),
  notificationController.getEmailLogs
);
router.post(
  "/email-logs/retry",
  authorize("teacher", "admin"),
  notificationController.retryFailedEmails
);
router.post(
  "/email-reports/periodic",
  authorize("teacher", "admin"),
  notificationController.triggerPeriodicAcademicReports
);

module.exports = router;
