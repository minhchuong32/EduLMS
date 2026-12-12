const crypto = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const { hashPassword } = require("../utils/password");
const { successResponse, errorResponse } = require("../utils/apiResponse");

const VALID_ROLES = ["admin", "teacher", "student", "parent"];
const TEMP_PASSWORD_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^(0|\+84)[0-9]{8,10}$/;

const parseAndValidatePhone = (phone) => {
  if (phone === undefined || phone === null) {
    return { valid: true, value: null };
  }
  if (typeof phone !== "string") {
    return { valid: false, message: "Số điện thoại phải là chuỗi ký tự" };
  }
  const cleaned = phone.trim().replace(/[\s.-]+/g, "");
  if (!cleaned) {
    return { valid: true, value: null };
  }
  if (!PHONE_REGEX.test(cleaned)) {
    return {
      valid: false,
      message: "Số điện thoại không hợp lệ (bắt đầu bằng 0 hoặc +84, gồm 9-11 chữ số)",
    };
  }
  return { valid: true, value: cleaned };
};

const generateTempPassword = (length = 12) => {
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += TEMP_PASSWORD_CHARSET[crypto.randomInt(0, TEMP_PASSWORD_CHARSET.length)];
  }
  return result;
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * [GET] /api/v1/admin/users
 * Danh sách người dùng có tìm kiếm, lọc role/trạng thái kích hoạt và phân trang
 */
const getUsers = async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 15));
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const role = typeof req.query.role === "string" ? req.query.role.trim() : "";
    const isActivatedParam =
      typeof req.query.isActivated === "string" ? req.query.isActivated.trim() : "";

    const filter = { isDeleted: { $ne: true } };
    if (role && VALID_ROLES.includes(role)) {
      filter.role = role;
    }
    if (isActivatedParam === "true") {
      filter.isActivated = true;
    } else if (isActivatedParam === "false") {
      filter.isActivated = false;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ fullName: regex }, { email: regex }, { userCode: regex }];
    }

    const [users, total, summaryAgg] = await Promise.all([
      User.find(filter)
        .select("-password -activationCodeHash")
        .populate("classRef", "name academicYear")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
      User.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        {
          $group: {
            _id: "$role",
            count: { $sum: 1 },
            activated: { $sum: { $cond: [{ $eq: ["$isActivated", true] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const summary = {
      total: 0,
      admin: 0,
      teacher: 0,
      student: 0,
      parent: 0,
      activated: 0,
    };
    for (const row of summaryAgg) {
      if (row._id && summary[row._id] !== undefined) {
        summary[row._id] = row.count;
      }
      summary.total += row.count;
      summary.activated += row.activated;
    }

    return successResponse(
      res,
      {
        users,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
        summary,
      },
      "Lấy danh sách người dùng thành công"
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * [POST] /api/v1/admin/users
 * Tạo tài khoản người dùng mới (Admin)
 */
const createUser = async (req, res, next) => {
  try {
    const { fullName, email, userCode, role, phone, className, isActivated } = req.body || {};

    if (
      typeof fullName !== "string" ||
      !fullName.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof userCode !== "string" ||
      !userCode.trim()
    ) {
      return errorResponse(res, "Họ tên, email và mã định danh là bắt buộc", 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
      return errorResponse(res, "Định dạng email không hợp lệ", 400);
    }

    const phoneCheck = parseAndValidatePhone(phone);
    if (!phoneCheck.valid) {
      return errorResponse(res, phoneCheck.message, 400);
    }

    const targetRole = typeof role === "string" && VALID_ROLES.includes(role) ? role : "student";
    const normalizedCode = userCode.trim().toUpperCase();

    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { userCode: normalizedCode }],
      isDeleted: { $ne: true },
    }).lean();
    if (existing) {
      return errorResponse(res, "Email hoặc mã định danh đã tồn tại", 409);
    }

    const temporaryPassword = generateTempPassword(12);
    const hashedPassword = await hashPassword(temporaryPassword);

    const created = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      userCode: normalizedCode,
      password: hashedPassword,
      role: targetRole,
      phone: phoneCheck.value,
      className: typeof className === "string" && className.trim() ? className.trim() : null,
      isActivated: Boolean(isActivated),
      mustChangePassword: true,
    });

    res.set("Cache-Control", "no-store");
    res.set("Pragma", "no-cache");

    const userObj = created.toObject();
    delete userObj.password;
    delete userObj.activationCodeHash;

    return successResponse(
      res,
      {
        user: userObj,
        temporaryPassword,
      },
      "Tạo người dùng thành công",
      201
    );
  } catch (error) {
    if (error?.code === 11000) {
      return errorResponse(res, "Email hoặc mã định danh đã tồn tại", 409);
    }
    return next(error);
  }
};

/**
 * [PUT] /api/v1/admin/users/:id
 * Cập nhật thông tin người dùng
 */
const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse(res, "ID người dùng không hợp lệ", 400);
    }

    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!user) {
      return errorResponse(res, "Không tìm thấy người dùng", 404);
    }

    const { fullName, email, userCode, role, phone, className, isActivated } = req.body || {};

    const currentUserId = (req.user?.userId || req.user?._id || req.user?.id || "").toString();
    if (currentUserId === id) {
      if (role && role !== "admin") {
        return errorResponse(res, "Không thể tự hạ quyền tài khoản đang đăng nhập", 400);
      }
      if (isActivated === false) {
        return errorResponse(res, "Không thể tự khóa tài khoản đang đăng nhập", 400);
      }
    }

    if (typeof fullName === "string" && fullName.trim()) {
      user.fullName = fullName.trim();
    }
    if (email !== undefined) {
      if (typeof email !== "string" || !email.trim()) {
        return errorResponse(res, "Email không được để trống", 400);
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
        return errorResponse(res, "Định dạng email không hợp lệ", 400);
      }
      user.email = normalizedEmail;
    }
    if (typeof userCode === "string" && userCode.trim()) {
      user.userCode = userCode.trim().toUpperCase();
    }
    if (typeof role === "string" && VALID_ROLES.includes(role)) {
      user.role = role;
    }
    if (phone !== undefined) {
      const phoneCheck = parseAndValidatePhone(phone);
      if (!phoneCheck.valid) {
        return errorResponse(res, phoneCheck.message, 400);
      }
      user.phone = phoneCheck.value;
    }
    if (className !== undefined) {
      user.className = typeof className === "string" && className.trim() ? className.trim() : null;
    }
    if (typeof isActivated === "boolean") {
      user.isActivated = isActivated;
    }

    await user.save();

    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.activationCodeHash;

    return successResponse(res, { user: userObj }, "Cập nhật người dùng thành công");
  } catch (error) {
    if (error?.code === 11000) {
      return errorResponse(res, "Email hoặc mã định danh đã tồn tại", 409);
    }
    return next(error);
  }
};

/**
 * [POST] /api/v1/admin/users/:id/reset-password
 * Đặt lại mật khẩu tạm thời cho người dùng
 */
const resetUserPassword = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse(res, "ID người dùng không hợp lệ", 400);
    }

    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!user) {
      return errorResponse(res, "Không tìm thấy người dùng", 404);
    }

    const temporaryPassword = generateTempPassword(12);
    user.password = await hashPassword(temporaryPassword);
    user.mustChangePassword = true;
    await user.save();

    res.set("Cache-Control", "no-store");
    res.set("Pragma", "no-cache");

    return successResponse(
      res,
      {
        userId: user._id,
        userCode: user.userCode,
        email: user.email,
        temporaryPassword,
      },
      "Đặt lại mật khẩu tạm thành công"
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * [DELETE] /api/v1/admin/users/:id
 * Xóa mềm tài khoản người dùng
 */
const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse(res, "ID người dùng không hợp lệ", 400);
    }

    const currentUserId = (req.user?.userId || req.user?._id || req.user?.id || "").toString();
    if (currentUserId === id) {
      return errorResponse(res, "Không thể xóa chính tài khoản đang đăng nhập", 400);
    }

    const user = await User.findOneAndUpdate(
      { _id: id, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, isActivated: false } },
      { returnDocument: "after" }
    );
    if (!user) {
      return errorResponse(res, "Không tìm thấy người dùng", 404);
    }

    return successResponse(res, { id: user._id }, "Đã xóa người dùng thành công");
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getUsers,
  createUser,
  updateUser,
  resetUserPassword,
  deleteUser,
};

