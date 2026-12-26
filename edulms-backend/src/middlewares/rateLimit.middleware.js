const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const buildRateLimitHandler = (message) => (_req, res) => {
  return res.status(429).json({
    success: false,
    message,
  });
};

/**
 * Chỉ cho phép bỏ qua giới hạn apiLimiter khi chạy kiểm thử tải ở môi trường phi production.
 * Mặc định tắt và luôn bị bỏ qua khi NODE_ENV === "production".
 */
const isLoadTestMode = () =>
  process.env.LOAD_TEST_MODE === "true" && process.env.NODE_ENV !== "production";

const isDevEnvironment = () => process.env.NODE_ENV === "development";

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => (isDevEnvironment() ? 2000 : 300),
  skip: () => isLoadTestMode(),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: buildRateLimitHandler(
    "Quá nhiều yêu cầu từ địa chỉ IP này, vui lòng thử lại sau 15 phút."
  ),
});

const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || "unknown"),
  handler: buildRateLimitHandler(
    "Quá nhiều lần đăng nhập thất bại từ địa chỉ IP này, vui lòng thử lại sau 15 phút."
  ),
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const ip = ipKeyGenerator(req.ip || "unknown");
    const rawEmail = req.body && typeof req.body.email === "string" ? req.body.email : "";
    return `${ip}:${rawEmail.trim().toLowerCase()}`;
  },
  handler: buildRateLimitHandler(
    "Quá nhiều lần đăng nhập thất bại, vui lòng thử lại sau 15 phút."
  ),
});

const activationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: buildRateLimitHandler(
    "Quá nhiều yêu cầu kích hoạt tài khoản, vui lòng thử lại sau 1 giờ."
  ),
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: buildRateLimitHandler(
    "Quá nhiều yêu cầu làm mới phiên, vui lòng thử lại sau 15 phút."
  ),
});

const placementUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => (isDevEnvironment() ? 200 : 30),
  skip: () => isLoadTestMode(),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: buildRateLimitHandler(
    "Quá nhiều yêu cầu tải file xếp lớp, vui lòng thử lại sau 15 phút."
  ),
});

const placementApplyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => (isDevEnvironment() ? 200 : 30),
  skip: () => isLoadTestMode(),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: buildRateLimitHandler(
    "Quá nhiều yêu cầu xử lý đợt xếp lớp, vui lòng thử lại sau 15 phút."
  ),
});

module.exports = {
  isLoadTestMode,
  apiLimiter,
  loginIpLimiter,
  loginLimiter,
  activationLimiter,
  refreshLimiter,
  placementUploadLimiter,
  placementApplyLimiter,
};

