const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  key: { type: String, default: "default", unique: true },
  enabled: { type: Boolean, default: true },
  days: { type: Number, min: 1, max: 90, default: 7 },
  requireAdminApproval: { type: Boolean, default: true },
}, { timestamps: true });
module.exports = mongoose.model("ExamReviewPolicy", schema);
