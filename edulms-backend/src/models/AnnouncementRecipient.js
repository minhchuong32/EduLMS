const mongoose = require("mongoose");

const announcementRecipientSchema = new mongoose.Schema(
  {
    announcementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Announcement",
      required: [true, "Mã thông báo là bắt buộc"],
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Mã người nhận là bắt buộc"],
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

announcementRecipientSchema.index(
  { announcementId: 1, recipientId: 1 },
  { unique: true }
);
announcementRecipientSchema.index({ recipientId: 1, readAt: 1 });
announcementRecipientSchema.index({ announcementId: 1, readAt: 1 });

module.exports = mongoose.model(
  "AnnouncementRecipient",
  announcementRecipientSchema
);

