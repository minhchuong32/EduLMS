const mongoose = require("mongoose");

const hasDangerousMongoKey = (value, seen = new Set()) => {
  if (!value || typeof value !== "object") return false;
  if (seen.has(value)) return false;
  seen.add(value);

  if (Array.isArray(value)) {
    return value.some((item) => hasDangerousMongoKey(item, seen));
  }

  for (const key of Object.keys(value)) {
    if (key.startsWith("$") || key.includes(".")) {
      return true;
    }
    if (hasDangerousMongoKey(value[key], seen)) {
      return true;
    }
  }
  return false;
};

/**
 * Chặn NoSQL injection (toán tử $ hoặc key chứa dấu .) trong body/query trước khi vào controller
 */
const rejectMongoOperators = (req, res, next) => {
  if (hasDangerousMongoKey(req.body) || hasDangerousMongoKey(req.query)) {
    return res.status(400).json({
      success: false,
      message: "Dữ liệu đầu vào chứa toán tử hoặc định dạng không hợp lệ!",
    });
  }
  return next();
};

/**
 * Kiểm tra định dạng MongoDB ObjectId cho các route params
 */
const validateObjectIdParams = (...paramNames) => {
  return (req, res, next) => {
    for (const name of paramNames) {
      const value = req.params?.[name];
      if (value !== undefined && !mongoose.Types.ObjectId.isValid(value)) {
        return res.status(400).json({
          success: false,
          message: `Tham số '${name}' không đúng định dạng ID hợp lệ!`,
        });
      }
    }
    return next();
  };
};

/**
 * Validate req.body theo schema đơn giản:
 * { field: { required, type: 'string'|'number'|'boolean'|'array'|'objectId', minLength, maxLength, min, max, enum, label } }
 */
const validateBody = (schema = {}) => {
  return (req, res, next) => {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({
        success: false,
        message: "Dữ liệu gửi lên (body) phải là một JSON object hợp lệ!",
      });
    }

    for (const [field, rules] of Object.entries(schema)) {
      const val = body[field];
      const label = rules.label || field;

      if (rules.required && (val === undefined || val === null || val === "")) {
        return res.status(400).json({
          success: false,
          message: `Trường '${label}' là bắt buộc!`,
        });
      }

      if (val === undefined || val === null) {
        continue;
      }

      if (rules.type === "string") {
        if (typeof val !== "string") {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' phải là chuỗi ký tự!`,
          });
        }
        const trimmed = val.trim();
        if (rules.required && trimmed.length === 0) {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' không được để trống!`,
          });
        }
        if (rules.minLength !== undefined && trimmed.length < rules.minLength) {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' phải có ít nhất ${rules.minLength} ký tự!`,
          });
        }
        if (rules.maxLength !== undefined && trimmed.length > rules.maxLength) {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' không được vượt quá ${rules.maxLength} ký tự!`,
          });
        }
      } else if (rules.type === "number") {
        if (typeof val !== "number" || !Number.isFinite(val)) {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' phải là số hợp lệ!`,
          });
        }
        if (rules.min !== undefined && val < rules.min) {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' không được nhỏ hơn ${rules.min}!`,
          });
        }
        if (rules.max !== undefined && val > rules.max) {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' không được lớn hơn ${rules.max}!`,
          });
        }
      } else if (rules.type === "boolean") {
        if (typeof val !== "boolean") {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' phải là kiểu boolean!`,
          });
        }
      } else if (rules.type === "array") {
        if (!Array.isArray(val)) {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' phải là một mảng!`,
          });
        }
      } else if (rules.type === "objectId") {
        if (typeof val !== "string" || !mongoose.Types.ObjectId.isValid(val)) {
          return res.status(400).json({
            success: false,
            message: `Trường '${label}' không đúng định dạng ID hợp lệ!`,
          });
        }
      }

      if (Array.isArray(rules.enum) && !rules.enum.includes(val)) {
        return res.status(400).json({
          success: false,
          message: `Giá trị của trường '${label}' không hợp lệ!`,
        });
      }
    }

    return next();
  };
};

module.exports = {
  rejectMongoOperators,
  validateObjectIdParams,
  validateBody,
};

