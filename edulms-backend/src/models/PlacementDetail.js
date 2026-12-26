const mongoose = require("mongoose");

const placementDetailSchema = new mongoose.Schema(
  {
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PlacementBatch",
      required: [true, "Đợt xếp lớp (batchId) là bắt buộc"],
    },
    examCode: {
      type: String,
      required: [true, "Số báo danh là bắt buộc"],
      trim: true,
      maxlength: [50, "Số báo danh không vượt quá 50 ký tự"],
    },
    fullName: {
      type: String,
      required: [true, "Họ và tên học sinh là bắt buộc"],
      trim: true,
      maxlength: [150, "Họ và tên không vượt quá 150 ký tự"],
    },
    dateOfBirth: {
      type: Date,
      default: null,
    },
    gender: {
      type: String,
      enum: {
        values: ["male", "female", "other"],
        message: "Giới tính '{VALUE}' không hợp lệ",
      },
      default: "other",
    },
    totalScore: {
      type: Number,
      required: [true, "Tổng điểm xét tuyển là bắt buộc"],
      min: [0, "Tổng điểm không được âm"],
    },
    subjectScores: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    wish1: {
      type: String,
      required: [true, "Nguyện vọng tổ hợp 1 là bắt buộc"],
      trim: true,
      uppercase: true,
      maxlength: [50, "Nguyện vọng 1 không vượt quá 50 ký tự"],
    },
    wish2: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      maxlength: [50, "Nguyện vọng 2 không vượt quá 50 ký tự"],
    },
    wish3: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      maxlength: [50, "Nguyện vọng 3 không vượt quá 50 ký tự"],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    assignedClassName: {
      type: String,
      trim: true,
      default: null,
    },
    matchedWish: {
      type: Number,
      enum: [1, 2, 3, null],
      default: null,
    },
    unassignedReason: {
      type: String,
      trim: true,
      default: "",
      maxlength: [300, "Lý do chưa xếp không vượt quá 300 ký tự"],
    },
    isLocked: {
      type: Boolean,
      default: false,
    },
    assignmentSource: {
      type: String,
      enum: {
        values: ["auto", "manual"],
        message: "Nguồn xếp lớp '{VALUE}' không hợp lệ",
      },
      default: "auto",
    },
    note: {
      type: String,
      trim: true,
      default: "",
      maxlength: [300, "Ghi chú không vượt quá 300 ký tự"],
    },
    applyStatus: {
      type: String,
      enum: {
        values: ["pending", "applied", "failed"],
        message: "Trạng thái áp dụng '{VALUE}' không hợp lệ",
      },
      default: "pending",
    },
    applyError: {
      type: String,
      trim: true,
      default: "",
      maxlength: [500, "Thông báo lỗi áp dụng không vượt quá 500 ký tự"],
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

placementDetailSchema.index({ batchId: 1, examCode: 1 }, { unique: true });
placementDetailSchema.index({ batchId: 1, assignedClassName: 1 });
placementDetailSchema.index({ batchId: 1, applyStatus: 1 });

module.exports = mongoose.model("PlacementDetail", placementDetailSchema);

