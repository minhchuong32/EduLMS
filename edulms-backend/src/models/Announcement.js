const mongoose = require("mongoose");

const announcementAttachmentSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 255 },
    url: { type: String, trim: true, required: true, maxlength: 1000 },
    publicId: { type: String, trim: true, default: "" },
    format: { type: String, trim: true, default: "" },
    fileType: { type: String, trim: true, default: "document" },
    fileSize: { type: Number, default: 0 },
  },
  { _id: false }
);

const announcementSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Người gửi thông báo là bắt buộc"],
    },
    senderRole: {
      type: String,
      enum: ["admin", "teacher"],
      required: [true, "Vai trò người gửi là bắt buộc"],
    },
    title: {
      type: String,
      required: [true, "Tiêu đề thông báo là bắt buộc"],
      trim: true,
      minlength: [2, "Tiêu đề phải có ít nhất 2 ký tự"],
      maxlength: [200, "Tiêu đề không được vượt quá 200 ký tự"],
    },
    content: {
      type: String,
      required: [true, "Nội dung thông báo là bắt buộc"],
      trim: true,
      minlength: [2, "Nội dung phải có ít nhất 2 ký tự"],
      maxlength: [10000, "Nội dung không được vượt quá 10000 ký tự"],
    },
    priority: {
      type: String,
      enum: ["normal", "important"],
      default: "normal",
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ["draft", "scheduled", "sent", "recalled"],
      default: "sent",
    },
    targetScope: {
      type: String,
      enum: [
        "system",
        "roles",
        "grade",
        "class",
        "class_students",
        "class_parents",
        "class_both",
        "individuals",
      ],
      required: [true, "Phạm vi người nhận là bắt buộc"],
    },
    targetRoles: {
      type: [String],
      default: [],
    },
    gradeLevel: {
      type: Number,
      enum: [10, 11, 12, null],
      default: null,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Class",
      default: null,
    },
    targetRecipientIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    attachments: {
      type: [announcementAttachmentSchema],
      default: [],
    },
    scheduledAt: {
      type: Date,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

announcementSchema.index({ sender: 1, status: 1, deletedAt: 1, createdAt: -1 });
announcementSchema.index({ status: 1, scheduledAt: 1, deletedAt: 1 });
announcementSchema.index({ classId: 1, deletedAt: 1 });
announcementSchema.index({ isPinned: -1, sentAt: -1 });

module.exports = mongoose.model("Announcement", announcementSchema);

