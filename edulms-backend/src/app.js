const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const apiRoutes = require("./routes");
const { notFound, errorHandler } = require("./middlewares");
const { apiLimiter } = require("./middlewares/rateLimit.middleware");
const { rejectMongoOperators } = require("./middlewares/validate.middleware");
const { parseAllowedOrigins } = require("./config/env");

const app = express();

app.disable("x-powered-by");

const rawTrustProxy = process.env.TRUST_PROXY;
if (rawTrustProxy === "true") {
  app.set("trust proxy", true);
} else if (rawTrustProxy && !Number.isNaN(Number(rawTrustProxy))) {
  app.set("trust proxy", Number(rawTrustProxy));
} else if (rawTrustProxy && rawTrustProxy !== "false") {
  app.set("trust proxy", rawTrustProxy);
} else {
  app.set("trust proxy", false);
}

app.use(helmet());

const allowedOrigins = parseAllowedOrigins();

app.use(
  cors({
    origin: (requestOrigin, callback) => {
      if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(rejectMongoOperators);

// Hỗ trợ cả /api và /api/v1 kèm rate limiter chung
app.use("/api/v1", apiLimiter, apiRoutes);
app.use("/api", apiLimiter, apiRoutes);

// Xử lý Route 404 & Lỗi tập trung toàn hệ thống
app.use(notFound);
app.use(errorHandler);

module.exports = app;

