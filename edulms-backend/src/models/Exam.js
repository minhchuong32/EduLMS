const mongoose = require("mongoose");

const SUPPORTED_ASSESSMENT_TYPES = Object.freeze([
  "practice",
  "oral",
  "15min",
  "regular",
  "45min",
  "midterm",
  "final",
]);

const matrixRuleSchema = new mongoose.Schema(
  {
    chapter: {
      type: String,
      trim: true,
      default: "",
    },
    difficulty: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    questionType: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    count: {
      type: Number,
      required: [true, "Số lượng câu hỏi trong ma trận là bắt buộc"],
      min: [1, "Số lượng câu hỏi tối thiểu là 1"],
      max: [200, "Số lượng câu hỏi tối đa là 200"],
    },
    points: {
      type: Number,
      default: 1,
      min: [0.1, "Điểm câu hỏi tối thiểu là 0.1"],
    },
  },
  { _id: false }
);

const antiCheatSchema = new mongoose.Schema(
  {
    enableTabSwitchWarning: {
      type: Boolean,
      default: false,
    },
    maxTabSwitches: {
      type: Number,
      default: 3,
      min: [1, "Số lần chuyển tab tối thiểu là 1"],
      max: [50, "Số lần chuyển tab tối đa là 50"],
    },
    requireFullscreen: {
      type: Boolean,
      default: false,
    },
    autoSubmitOnViolation: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const examSchema = new mongoose.Schema(
  {
    teachingAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeachingAssignment",
      required: [true, "Phân công giảng dạy (teachingAssignment) là bắt buộc"],
    },
    batchId: {
      type: String,
      trim: true,
      default: null,
    },
    title: {
      type: String,
      required: [true, "Tiêu đề đề kiểm tra là bắt buộc"],
      trim: true,
      minlength: [2, "Tiêu đề đề kiểm tra phải có ít nhất 2 ký tự"],
      maxlength: [200, "Tiêu đề đề kiểm tra không được vượt quá 200 ký tự"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [3000, "Mô tả đề kiểm tra không được vượt quá 3000 ký tự"],
    },
    assessmentType: {
      type: String,
      enum: {
        values: SUPPORTED_ASSESSMENT_TYPES,
        message:
          "Hình thức kiểm tra '{VALUE}' không hợp lệ. Hỗ trợ: practice, oral, 15min, regular, 45min, midterm, final",
      },
      default: "regular",
      lowercase: true,
      trim: true,
    },
    semester: {
      type: String,
      enum: {
        values: ["HK1", "HK2", "CaNam"],
        message: "Học kỳ '{VALUE}' không hợp lệ. Hỗ trợ: HK1, HK2, CaNam",
      },
      default: "HK1",
      trim: true,
    },
    examMode: {
      type: String,
      enum: {
        values: ["official", "practice"],
        message: "Chế độ thi '{VALUE}' không hợp lệ. Hỗ trợ: official, practice",
      },
      default: "official",
      lowercase: true,
      trim: true,
    },
    generationMode: {
      type: String,
      enum: {
        values: ["fixed", "matrix"],
        message: "Chế độ sinh đề '{VALUE}' không hợp lệ. Hỗ trợ: fixed, matrix",
      },
      default: "fixed",
      lowercase: true,
      trim: true,
    },
    matrixRules: {
      type: [matrixRuleSchema],
      default: [],
    },
    duration: {
      type: Number,
      required: [true, "Thời gian làm bài (duration - phút) là bắt buộc"],
      min: [1, "Thời gian làm bài tối thiểu là 1 phút"],
      max: [300, "Thời gian làm bài không được vượt quá 300 phút"],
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
    shuffleQuestions: {
      type: Boolean,
      default: false,
    },
    shuffleOptions: {
      type: Boolean,
      default: false,
    },
    maxAttempts: {
      type: Number,
      default: 1,
      min: [1, "Số lần làm bài tối thiểu là 1"],
      max: [20, "Số lần làm bài tối đa là 20"],
    },
    showResultImmediately: {
      type: Boolean,
      default: true,
    },
    showExplanationAfterSubmit: {
      type: Boolean,
      default: true,
    },
    passingScore: {
      type: Number,
      default: 5,
      min: [0, "Điểm đạt tối thiểu là 0"],
      max: [100, "Điểm đạt tối đa là 100"],
    },
    antiCheat: {
      type: antiCheatSchema,
      default: () => ({}),
    },
    scoreWeight: {
      type: Number,
      default: 10,
      min: [0.1, "Thang điểm hoặc hệ số điểm tối thiểu là 0.1"],
      max: [100, "Thang điểm hoặc hệ số điểm tối đa là 100"],
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Giáo viên tạo đề kiểm tra là bắt buộc"],
    },
    status: {
      type: String,
      enum: {
        values: ["draft", "published", "closed"],
        message:
          "Trạng thái '{VALUE}' không hợp lệ. Hỗ trợ: draft, published, closed",
      },
      default: "draft",
      lowercase: true,
      trim: true,
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    startTime: {
      type: Date,
      default: null,
    },
    endTime: {
      type: Date,
      default: null,
    },
    gradeSyncedAt: {
      type: Date,
      default: null,
    },
    gradeSyncedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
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

// Virtual alias 'questions' hỗ trợ truy cập tương thích
examSchema.virtual("questions").get(function () {
  return this.questionIds;
});

// Tự động đồng bộ status và isPublished trước khi validate
examSchema.pre("validate", function () {
  if (this.isPublished && this.status === "draft") {
    this.status = "published";
  }
  if (this.status === "published" && !this.isPublished) {
    this.isPublished = true;
  }
  if (this.isPublished && !this.publishedAt) {
    this.publishedAt = new Date();
  }
});

// Chỉ mục hỗ trợ truy vấn đề thi theo phân công giảng dạy và trạng thái
examSchema.index({
  teachingAssignment: 1,
  status: 1,
  isDeleted: 1,
});

examSchema.index({
  teacher: 1,
  isDeleted: 1,
});

examSchema.index({
  batchId: 1,
  isDeleted: 1,
});

const Exam = mongoose.model("Exam", examSchema);
Exam.SUPPORTED_ASSESSMENT_TYPES = SUPPORTED_ASSESSMENT_TYPES;

module.exports = Exam;
