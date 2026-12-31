const mongoose = require("mongoose");

const SUPPORTED_QUESTION_TYPES = Object.freeze([
  "single_choice",
  "multiple_choice",
  "true_false",
  "short_answer",
  "essay",
  "matching",
  "ordering",
]);

const trueFalseStatementSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: [2000, "Nội dung mệnh đề không được vượt quá 2000 ký tự"],
    },
    isTrue: {
      type: Boolean,
      required: true,
    },
  },
  { _id: false }
);

const matchingPairSchema = new mongoose.Schema(
  {
    left: {
      type: String,
      required: true,
      trim: true,
      maxlength: [1000, "Vế trái không được vượt quá 1000 ký tự"],
    },
    right: {
      type: String,
      required: true,
      trim: true,
      maxlength: [1000, "Vế phải không được vượt quá 1000 ký tự"],
    },
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: {
        values: SUPPORTED_QUESTION_TYPES,
        message:
          "Loại câu hỏi '{VALUE}' không hợp lệ. Hỗ trợ: single_choice, multiple_choice, true_false, short_answer, essay, matching, ordering",
      },
      default: "single_choice",
      lowercase: true,
      trim: true,
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: [true, "Môn học là bắt buộc"],
    },
    chapter: {
      type: String,
      required: [true, "Chương là bắt buộc"],
      trim: true,
      minlength: [1, "Tên chương không được để trống"],
      maxlength: [200, "Tên chương không được vượt quá 200 ký tự"],
    },
    difficulty: {
      type: String,
      required: [true, "Độ khó là bắt buộc"],
      enum: {
        values: [
          "easy",
          "medium",
          "hard",
          "nhan_biet",
          "thong_hieu",
          "van_dung",
          "van_dung_cao",
        ],
        message:
          "Độ khó '{VALUE}' không hợp lệ. Các giá trị hỗ trợ: easy, medium, hard (hoặc nhan_biet, thong_hieu, van_dung, van_dung_cao)",
      },
      default: "medium",
      lowercase: true,
      trim: true,
    },
    content: {
      type: String,
      required: [true, "Nội dung câu hỏi là bắt buộc"],
      trim: true,
      minlength: [3, "Nội dung câu hỏi phải có ít nhất 3 ký tự"],
      maxlength: [10000, "Nội dung câu hỏi không được vượt quá 10000 ký tự"],
    },
    options: {
      type: [String],
      default: [],
      required: function () {
        const qType = this.type || "single_choice";
        return qType === "single_choice" || qType === "multiple_choice";
      },
      validate: [
        {
          validator: function (val) {
            const qType = this.type || "single_choice";
            if (qType !== "single_choice" && qType !== "multiple_choice") {
              return true;
            }
            return Array.isArray(val) && val.length >= 2;
          },
          message: "Câu hỏi trắc nghiệm phải có ít nhất 2 phương án trả lời",
        },
        {
          validator: function (val) {
            const qType = this.type || "single_choice";
            if (qType !== "single_choice" && qType !== "multiple_choice") {
              return true;
            }
            if (!Array.isArray(val)) return false;
            return val.every(
              (opt) => typeof opt === "string" && opt.trim().length > 0
            );
          },
          message: "Các phương án trả lời không được để trống",
        },
      ],
    },
    correctIndex: {
      type: Number,
      default: null,
      required: function () {
        return (this.type || "single_choice") === "single_choice";
      },
      validate: {
        validator: function (val) {
          const qType = this.type || "single_choice";
          if (qType !== "single_choice") return true;
          if (!Number.isInteger(val) || val < 0) return false;
          if (Array.isArray(this.options) && this.options.length > 0) {
            return val < this.options.length;
          }
          return true;
        },
        message:
          "Chỉ số đáp án đúng (correctIndex) không hợp lệ so với số lượng phương án trả lời",
      },
    },
    correctIndices: {
      type: [Number],
      default: [],
      validate: {
        validator: function (val) {
          if ((this.type || "single_choice") !== "multiple_choice") return true;
          if (!Array.isArray(val) || val.length === 0) return false;
          if (!Array.isArray(this.options) || this.options.length === 0) {
            return val.every((idx) => Number.isInteger(idx) && idx >= 0);
          }
          return val.every(
            (idx) =>
              Number.isInteger(idx) && idx >= 0 && idx < this.options.length
          );
        },
        message:
          "Danh sách đáp án đúng (correctIndices) phải có ít nhất 1 chỉ số hợp lệ",
      },
    },
    trueFalseAnswer: {
      type: Boolean,
      default: null,
    },
    trueFalseStatements: {
      type: [trueFalseStatementSchema],
      default: [],
    },
    shortAnswers: {
      type: [String],
      default: [],
    },
    sampleAnswer: {
      type: String,
      trim: true,
      default: "",
      maxlength: [10000, "Đáp án mẫu không được vượt quá 10000 ký tự"],
    },
    matchingPairs: {
      type: [matchingPairSchema],
      default: [],
    },
    orderingItems: {
      type: [String],
      default: [],
    },
    points: {
      type: Number,
      default: 1,
      min: [0.1, "Điểm câu hỏi tối thiểu là 0.1"],
      max: [100, "Điểm câu hỏi tối đa là 100"],
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Giáo viên tạo câu hỏi là bắt buộc"],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    explanation: {
      type: String,
      trim: true,
      default: "",
      maxlength: [5000, "Lời giải thích không được vượt quá 5000 ký tự"],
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
  }
);

// Tự động gán đồng bộ teacher và createdBy trước khi validate
questionSchema.pre("validate", function () {
  if (!this.createdBy && this.teacher) {
    this.createdBy = this.teacher;
  }
  if (!this.teacher && this.createdBy) {
    this.teacher = this.createdBy;
  }
});

// Chỉ mục hỗ trợ lọc ngân hàng câu hỏi theo Môn học, Chương, Độ khó, Loại câu hỏi
questionSchema.index({
  subject: 1,
  chapter: 1,
  difficulty: 1,
  type: 1,
  isDeleted: 1,
});

questionSchema.index({
  subject: 1,
  isDeleted: 1,
});

questionSchema.index({
  teacher: 1,
  isDeleted: 1,
});

const Question = mongoose.model("Question", questionSchema);
Question.SUPPORTED_QUESTION_TYPES = SUPPORTED_QUESTION_TYPES;

module.exports = Question;
