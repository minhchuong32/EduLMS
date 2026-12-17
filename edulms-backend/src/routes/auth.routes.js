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
  loginIpLimiter,
  loginLimiter,
  activationLimiter,
  refreshLimiter,
} = require("../middlewares/rateLimit.middleware");
const { verifyOriginForCookieAuth } = require("../middlewares/csrfOrigin.middleware");
const { validateBody } = require("../middlewares/validate.middleware");

const router = express.Router();

/**
 * @openapi
 * /auth/verify-activation:
 *   post:
 *     tags: [Auth]
 *     summary: Bước 1 kích hoạt tài khoản – kiểm tra mã định danh và email
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userCode, email]
 *             properties:
 *               userCode:
 *                 type: string
 *                 example: HS001
 *               email:
 *                 type: string
 *                 format: email
 *                 example: hs001@edulms.test
 *     responses:
 *       200:
 *         description: Xác thực thông tin tài khoản thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       429:
 *         $ref: '#/components/responses/RateLimited429'
 */
// Xác thực thông tin trước kích hoạt (Bước 1)
router.post(
  "/verify-activation",
  activationLimiter,
  validateBody({
    email: { required: true, type: "string", maxLength: 254, label: "Email" },
  }),
  verifyActivation
);

/**
 * @openapi
 * /auth/activate:
 *   post:
 *     tags: [Auth]
 *     summary: Bước 2 kích hoạt tài khoản và đặt mật khẩu mới
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ActivateRequest'
 *     responses:
 *       200:
 *         description: Kích hoạt tài khoản thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       429:
 *         $ref: '#/components/responses/RateLimited429'
 */
// Kích hoạt tài khoản (Bước 2 hoàn tất)
router.post(
  "/activate",
  activationLimiter,
  validateBody({
    email: { required: true, type: "string", maxLength: 254, label: "Email" },
  }),
  activate
);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Đăng nhập hệ thống (trả Access Token và HttpOnly Cookie Refresh Token)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       200:
 *         description: Đăng nhập thành công
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *       429:
 *         $ref: '#/components/responses/RateLimited429'
 */
// Đăng nhập
router.post(
  "/login",
  loginIpLimiter,
  loginLimiter,
  validateBody({
    email: { required: true, type: "string", maxLength: 254, label: "Email" },
    password: { required: true, type: "string", minLength: 1, maxLength: 128, label: "Mật khẩu" },
  }),
  login
);

/**
 * @openapi
 * /auth/refresh:
 *   post:
 *     tags: [Auth]
 *     summary: Làm mới Access Token và xoay vòng Refresh Token (đọc từ HttpOnly Cookie)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Làm mới phiên đăng nhập thành công
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 *       429:
 *         $ref: '#/components/responses/RateLimited429'
 */
// Làm mới Access Token và xoay vòng Refresh Token (hỗ trợ cả /refresh và /refresh-token)
router.post("/refresh", refreshLimiter, verifyOriginForCookieAuth, refresh);
router.post("/refresh-token", refreshLimiter, verifyOriginForCookieAuth, refresh);

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Đăng xuất, vô hiệu hóa Refresh Token và xóa HttpOnly Cookie
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Đăng xuất thành công
 *       403:
 *         $ref: '#/components/responses/Forbidden403'
 */
// Đăng xuất
router.post("/logout", verifyOriginForCookieAuth, logout);

/**
 * @openapi
 * /auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Lấy thông tin người dùng đang đăng nhập
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Thông tin tài khoản hiện tại
 *       401:
 *         $ref: '#/components/responses/Unauthorized401'
 */
// Thông tin tài khoản hiện tại
router.get("/me", protect, getMe);

module.exports = router;
