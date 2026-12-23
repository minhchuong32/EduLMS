const mongoose = require("mongoose");

const plannedClassSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Tên lớp dự kiến là bắt buộc"],
      trim: true,
      maxlength: [50, "Tên lớp dự kiến không vượt quá 50 ký tự"],
    },
    combination: {
      type: String,
      required: [true, "Tổ hợp môn là bắt buộc"],
      trim: true,
      uppercase: true,
      maxlength: [50, "Mã tổ hợp môn không vượt quá 50 ký tự"],
    },
    capacity: {
      type: Number,
      required: [true, "Sĩ số tối đa là bắt buộc"],
      min: [1, "Sĩ số tối đa phải lớn hơn hoặc bằng 1"],
      max: [60, "Sĩ số tối đa không vượt quá 60"],
      default: 40,
    },
    homeroomTeacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    room: {
      type: String,
      trim: true,
      default: "",
      maxlength: [50, "Phòng học không vượt quá 50 ký tự"],
    },
  },
  { _id: true }
);

const placementBatchSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Tên đợt xếp lớp là bắt buộc"],
      trim: true,
      minlength: [2, "Tên đợt xếp lớp phải có ít nhất 2 ký tự"],
      maxlength: [200, "Tên đợt xếp lớp không vượt quá 200 ký tự"],
    },
    academicYear: {
      type: String,
      required: [true, "Năm học là bắt buộc (ví dụ: 2026-2027)"],
      trim: true,
    },
    gradeLevel: {
      type: Number,
      required: [true, "Khối học là bắt buộc (10, 11, 12)"],
      enum: {
        values: [10, 11, 12],
        message: "Khối học chỉ hỗ trợ 10, 11 hoặc 12",
      },
      default: 10,
    },
    status: {
      type: String,
      enum: {
        values: ["draft", "arranged", "applied"],
        message: "Trạng thái '{VALUE}' không hợp lệ (draft, arranged, applied)",
      },
      default: "draft",
    },
    seed: {
      type: Number,
      default: () => Math.floor(Date.now() % 1000000000) || 202601,
    },
    scoreScale: {
      min: { type: Number, default: 0 },
      max: { type: Number, default: 50 },
    },
    plannedClasses: {
      type: [plannedClassSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Người tạo đợt là bắt buộc"],
    },
    appliedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    appliedAt: {
      type: Date,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

placementBatchSchema.index({ academicYear: 1, gradeLevel: 1, isDeleted: 1 });
placementBatchSchema.index({ status: 1, isDeleted: 1 });
placementBatchSchema.index({ createdAt: -1 });

module.exports = mongoose.model("PlacementBatch", placementBatchSchema);

