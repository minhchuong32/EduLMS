const express = require("express");
const { protect, authorize } = require("../middlewares");
const gradeLockController = require("../controllers/gradeLock.controller");

const router = express.Router();

router.use(protect);

// Admin & Giáo viên xem trạng thái khóa nhập điểm
router.get("/effective", authorize("admin", "teacher"), gradeLockController.getEffectiveGradeLocks);
router.get("/", authorize("admin", "teacher"), gradeLockController.getGradeLocks);

// Chỉ Admin được phép cấu hình thời gian khóa/mở khóa nhập điểm
router.put("/", authorize("admin"), gradeLockController.upsertGradeLock);
router.post("/", authorize("admin"), gradeLockController.upsertGradeLock);

module.exports = router;
