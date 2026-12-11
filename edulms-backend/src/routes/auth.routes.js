const express = require("express");
const {
  verifyActivation,
  activate,
  login,
  refresh,
  logout,
  getMe,
} = require("../controllers/auth.controller");
const { protect } = require("../middlewares");
const {
  loginLimiter,
  activationLimiter,
  refreshLimiter,
} = require("../middlewares/rateLimit.middleware");
const { verifyOriginForCookieAuth } = require("../middlewares/csrfOrigin.middleware");
const { validateBody } = require("../middlewares/validate.middleware");

const router = express.Router();

// Xác thực thông tin trước kích hoạt (Bước 1)
router.post(
  "/verify-activation",
  activationLimiter,
  validateBody({
    email: { required: true, type: "string", maxLength: 254, label: "Email" },
  }),
  verifyActivation
);

// Kích hoạt tài khoản (Bước 2 hoàn tất)
router.post(
  "/activate",
  activationLimiter,
  validateBody({
    email: { required: true, type: "string", maxLength: 254, label: "Email" },
  }),
  activate
);

// Đăng nhập
router.post(
  "/login",
  loginLimiter,
  validateBody({
    email: { required: true, type: "string", maxLength: 254, label: "Email" },
    password: { required: true, type: "string", minLength: 1, maxLength: 128, label: "Mật khẩu" },
  }),
  login
);

// Làm mới Access Token và xoay vòng Refresh Token (hỗ trợ cả /refresh và /refresh-token)
router.post("/refresh", refreshLimiter, verifyOriginForCookieAuth, refresh);
router.post("/refresh-token", refreshLimiter, verifyOriginForCookieAuth, refresh);

// Đăng xuất
router.post("/logout", verifyOriginForCookieAuth, logout);

// Thông tin tài khoản hiện tại
router.get("/me", protect, getMe);

module.exports = router;
