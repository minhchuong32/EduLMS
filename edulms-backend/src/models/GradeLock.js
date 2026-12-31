const mongoose = require("mongoose");

const gradeLockSchema = new mongoose.Schema(
  {
    academicYear: {
      type: String,
      default: null,
      match: [/^\d{4}-\d{4}$/, "Năm học phải theo định dạng YYYY-YYYY"],
    },
    scope: {
      type: String,
      enum: ["school", "grade", "class"],
      default: "school",
      lowercase: true,
      trim: true,
    },
    gradeLevel: {
      type: Number,
      default: null,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Class",
      default: null,
    },
    semester: {
      type: String,
      required: [true, "Học kỳ (semester) là bắt buộc"],
      enum: {
        values: ["HK1", "HK2", "CaNam"],
        message: "Học kỳ '{VALUE}' không hợp lệ. Hỗ trợ: HK1, HK2, CaNam",
      },
      trim: true,
    },
    gradeType: {
      type: String,
      enum: {
        values: ["all", "oral", "15min", "regular", "45min", "midterm", "final"],
        message: "Loại điểm '{VALUE}' không hợp lệ",
      },
      default: "all",
      lowercase: true,
      trim: true,
    },
    isLocked: {
      type: Boolean,
      default: false,
    },
    lockAt: {
      type: Date,
      default: null,
    },
    unlockAt: {
      type: Date,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      default: "",
      maxlength: [500, "Ghi chú không được vượt quá 500 ký tự"],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    history: {
      type: [
        {
          action: { type: String, trim: true },
          isLocked: { type: Boolean },
          lockAt: { type: Date, default: null },
          unlockAt: { type: Date, default: null },
          note: { type: String, trim: true, default: "" },
          updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
          },
          updatedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
  }
);

gradeLockSchema.index(
  { academicYear: 1, scope: 1, gradeLevel: 1, classId: 1, semester: 1, gradeType: 1 },
  { unique: true }
);

/**
 * Kiểm tra xem tại thời điểm hiện tại (hoặc now) việc nhập/đồng bộ điểm có đang bị khóa hay không.
 */
gradeLockSchema.methods.isCurrentlyLocked = function (now = new Date()) {
  if (this.isLocked) {
    if (this.unlockAt && now >= this.unlockAt) {
      return false;
    }
    return true;
  }
  if (this.lockAt && now >= this.lockAt) {
    if (this.unlockAt && now >= this.unlockAt) {
      return false;
    }
    return true;
  }
  return false;
};

gradeLockSchema.virtual("effectiveStatus").get(function () {
  if (this.isCurrentlyLocked()) return "locked";
  if (this.lockAt && this.lockAt > new Date()) return "scheduled";
  if (this.unlockAt && this.unlockAt <= new Date()) return "expired";
  return "open";
});

module.exports = mongoose.model("GradeLock", gradeLockSchema);
