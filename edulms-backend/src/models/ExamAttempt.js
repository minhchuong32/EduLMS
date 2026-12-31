const mongoose = require("mongoose");

const matchingAnswerSchema = new mongoose.Schema(
  {
    left: { type: String, trim: true, default: "" },
    right: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const examAttemptAnswerSchema = new mongoose.Schema(
  {
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Question",
      required: [true, "Mã câu hỏi là bắt buộc"],
    },
    selectedOption: {
      type: Number,
      default: null, // Chỉ số phương án học sinh chọn (single_choice)
    },
    selectedOptions: {
      type: [Number],
      default: [], // Danh sách chỉ số phương án học sinh chọn (multiple_choice)
    },
    trueFalseAnswer: {
      type: Boolean,
      default: null, // Đáp án đúng/sai đơn
    },
    trueFalseAnswers: {
      type: [Boolean],
      default: [], // Danh sách đáp án đúng/sai cho chùm mệnh đề
    },
    textAnswer: {
      type: String,
      default: "", // Trả lời ngắn hoặc tự luận
      maxlength: [20000, "Câu trả lời không được vượt quá 20000 ký tự"],
    },
    matchingAnswers: {
      type: [matchingAnswerSchema],
      default: [], // Câu trả lời nối cặp
    },
    orderingAnswers: {
      type: [String],
      default: [], // Câu trả lời sắp xếp thứ tự
    },
    isCorrect: {
      type: Boolean,
      default: false,
    },
    isGraded: {
      type: Boolean,
      default: true,
    },
    earnedPoints: {
      type: Number,
      default: null,
    },
    maxPoints: {
      type: Number,
      default: 1,
    },
    teacherFeedback: {
      type: String,
      trim: true,
      default: "",
      maxlength: [2000, "Nhận xét không được vượt quá 2000 ký tự"],
    },
  },
  { _id: false }
);

const examAttemptSchema = new mongoose.Schema(
  {
    exam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Exam",
      required: [true, "Đề kiểm tra (exam) là bắt buộc"],
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Học sinh (student) là bắt buộc"],
    },
    questionIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Question",
        },
      ],
      default: [],
    },
    answers: {
      type: [examAttemptAnswerSchema],
      default: [],
    },
    score: {
      type: Number,
      required: [true, "Điểm số là bắt buộc"],
      min: [0, "Điểm số không được nhỏ hơn 0"],
    },
    scoreWeight: {
      type: Number,
      default: 10,
    },
    totalQuestions: {
      type: Number,
      default: 0,
      min: 0,
    },
    correctCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    wrongCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    unansweredCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    durationSpent: {
      type: Number,
      default: 0, // Thời gian làm bài tính theo giây
      min: 0,
    },
    tabSwitchCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    autoSubmittedReason: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: {
        values: ["in_progress", "submitted", "pending_grading", "completed"],
        message:
          "Trạng thái '{VALUE}' không hợp lệ. Hỗ trợ: in_progress, submitted, pending_grading, completed",
      },
      default: "completed",
    },
    gradingHistory: [{
      _id: false,
      actor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      at: { type: Date, default: Date.now },
      reason: String,
      previousScore: Number,
      score: Number,
      previousAnswers: mongoose.Schema.Types.Mixed,
    }],
    appeal: {
      status: { type: String, enum: ["none", "pending", "reviewing", "resolved", "rejected"], default: "none" },
      reason: String,
      requestedAt: Date,
      response: String,
      resolvedAt: Date,
      reviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      proposedScores: mongoose.Schema.Types.Mixed,
      proposalReason: String,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Chỉ mục hỗ trợ tìm kiếm bài làm theo đề thi và học sinh
examAttemptSchema.index(
  {
    exam: 1,
    student: 1,
    isDeleted: 1,
  },
  { unique: false }
);

examAttemptSchema.index({
  student: 1,
  isDeleted: 1,
});

module.exports = mongoose.model("ExamAttempt", examAttemptSchema);
