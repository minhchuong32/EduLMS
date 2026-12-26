const express = require("express");
const { protect, authorize } = require("../middlewares");
const {
  validateBody,
  validateObjectIdParams,
} = require("../middlewares/validate.middleware");
const { placementApplyLimiter } = require("../middlewares/rateLimit.middleware");
const announcementController = require("../controllers/announcement.controller");

const router = express.Router();

router.use(protect);

/**
 * @openapi
 * /announcements/unread-count:
 *   get:
 *     tags: [Announcements]
 *     summary: Lấy số lượng thông báo chưa đọc của người dùng hiện tại
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Số lượng thông báo chưa đọc
 */
router.get("/unread-count", announcementController.getUnreadCount);

/**
 * @openapi
 * /announcements/inbox:
 *   get:
 *     tags: [Announcements]
 *     summary: Hộp thư thông báo đã nhận (phân trang, lọc all/unread/important, ưu tiên ghim)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách thông báo đã nhận
 */
router.get("/inbox", announcementController.getInboxAnnouncements);

/**
 * @openapi
 * /announcements/sent:
 *   get:
 *     tags: [Announcements]
 *     summary: Danh sách thông báo đã gửi kèm thống kê đã đọc / tổng người nhận (Admin & Teacher)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách thông báo đã gửi
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
router.get(
  "/sent",
  authorize("admin", "teacher"),
  announcementController.getSentAnnouncements
);

/**
 * @openapi
 * /announcements/audience-options:
 *   get:
 *     tags: [Announcements]
 *     summary: Lấy danh sách lớp và thành viên trong phạm vi được phép gửi (Admin & Teacher)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách lớp và thành viên
 */
router.get(
  "/audience-options",
  authorize("admin", "teacher"),
  announcementController.getAudienceOptions
);

/**
 * @openapi
 * /announcements/process-scheduled:
 *   post:
 *     tags: [Announcements]
 *     summary: Kích hoạt xử lý các thông báo hẹn giờ đã đến hạn (chỉ Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Kết quả xử lý thông báo hẹn giờ
 */
router.post(
  "/process-scheduled",
  authorize("admin"),
  announcementController.processScheduled
);

/**
 * @openapi
 * /announcements:
 *   post:
 *     tags: [Announcements]
 *     summary: Soạn thông báo mới — gửi ngay, lưu nháp hoặc hẹn giờ gửi (Admin & Teacher)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Tạo thông báo thành công
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
router.post(
  "/",
  authorize("admin", "teacher"),
  placementApplyLimiter,
  validateBody({
    title: { required: true, type: "string", minLength: 2, maxLength: 200, label: "Tiêu đề" },
    content: { required: true, type: "string", minLength: 2, maxLength: 10000, label: "Nội dung" },
    targetScope: { required: true, type: "string", label: "Phạm vi người nhận" },
    priority: { type: "string", enum: ["normal", "important"], label: "Mức độ ưu tiên" },
    isPinned: { type: "boolean", label: "Ghim thông báo" },
    status: { type: "string", enum: ["draft", "scheduled", "sent"], label: "Trạng thái" },
  }),
  announcementController.createAnnouncement
);

/**
 * @openapi
 * /announcements/{id}:
 *   get:
 *     tags: [Announcements]
 *     summary: Xem chi tiết thông báo (tự động đánh dấu đã đọc với người nhận)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Chi tiết thông báo
 *   patch:
 *     tags: [Announcements]
 *     summary: Cập nhật thông báo (tự cập nhật editedAt nếu đã gửi)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cập nhật thành công
 *   delete:
 *     tags: [Announcements]
 *     summary: Thu hồi / xóa mềm thông báo (Admin hoặc người gửi)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Thu hồi thành công
 */
router.get("/:id", validateObjectIdParams("id"), announcementController.getAnnouncementDetail);

router.patch(
  "/:id",
  authorize("admin", "teacher"),
  validateObjectIdParams("id"),
  validateBody({
    title: { type: "string", minLength: 2, maxLength: 200, label: "Tiêu đề" },
    content: { type: "string", minLength: 2, maxLength: 10000, label: "Nội dung" },
    priority: { type: "string", enum: ["normal", "important"], label: "Mức độ ưu tiên" },
    isPinned: { type: "boolean", label: "Ghim thông báo" },
    status: { type: "string", enum: ["draft", "scheduled", "sent"], label: "Trạng thái" },
  }),
  announcementController.updateAnnouncement
);

router.delete(
  "/:id",
  authorize("admin", "teacher"),
  validateObjectIdParams("id"),
  announcementController.recallAnnouncement
);

/**
 * @openapi
 * /announcements/{id}/read:
 *   patch:
 *     tags: [Announcements]
 *     summary: Đánh dấu thông báo là đã đọc cho người nhận hiện tại
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Đánh dấu đã đọc thành công
 */
router.patch(
  "/:id/read",
  validateObjectIdParams("id"),
  announcementController.markAsRead
);

/**
 * @openapi
 * /announcements/{id}/recipients:
 *   get:
 *     tags: [Announcements]
 *     summary: Danh sách chi tiết người đã đọc / chưa đọc (phân trang, chỉ người gửi / Admin)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Danh sách người nhận và trạng thái đọc
 */
router.get(
  "/:id/recipients",
  authorize("admin", "teacher"),
  validateObjectIdParams("id"),
  announcementController.getRecipients
);

module.exports = router;

