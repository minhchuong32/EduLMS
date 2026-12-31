require("dotenv").config();
const mongoose = require("mongoose");
const Question = require("../models/Question");
const Subject = require("../models/Subject");
const User = require("../models/User");

const SAMPLE_QUESTIONS = [
  {
    type: "single_choice",
    chapter: "Chương 1: Cơ bản",
    difficulty: "nhan_biet",
    points: 1,
    content: "Thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam là gì?",
    options: ["TP. Hồ Chí Minh", "Hà Nội", "Đà Nẵng", "Huế"],
    correctIndex: 1,
    explanation: "Hà Nội là thủ đô của Việt Nam.",
  },
  {
    type: "multiple_choice",
    chapter: "Chương 1: Cơ bản",
    difficulty: "thong_hieu",
    points: 1.5,
    content: "Những số nào sau đây là số nguyên tố?",
    options: ["2", "4", "5", "9", "11"],
    correctIndices: [0, 2, 4],
    explanation: "2, 5, 11 là các số nguyên tố vì chỉ chia hết cho 1 và chính nó.",
  },
  {
    type: "true_false",
    chapter: "Chương 2: Mệnh đề",
    difficulty: "thong_hieu",
    points: 1,
    content: "Xét tính đúng sai của các mệnh đề sau về tam giác:",
    trueFalseStatements: [
      { text: "Tổng ba góc trong một tam giác bằng 180 độ.", isTrue: true },
      { text: "Tam giác đều có ba góc bằng 90 độ.", isTrue: false },
      { text: "Tam giác vuông có một góc bằng 90 độ.", isTrue: true },
      { text: "Mọi tam giác cân đều là tam giác đều.", isTrue: false },
    ],
    explanation: "Tam giác đều có ba góc bằng 60 độ.",
  },
  {
    type: "short_answer",
    chapter: "Chương 2: Mệnh đề",
    difficulty: "van_dung",
    points: 1,
    content: "Giải phương trình 2x + 6 = 0. Nhập giá trị của x:",
    shortAnswers: ["-3", "x = -3", "x=-3"],
    explanation: "2x = -6 => x = -3.",
  },
  {
    type: "essay",
    chapter: "Chương 3: Tự luận",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Trình bày ý nghĩa của việc ứng dụng công nghệ thông tin trong học tập hiện nay.",
    sampleAnswer:
      "Nêu được: tiếp cận tài liệu nhanh, học tập linh hoạt, tăng tính tương tác và cá nhân hóa lộ trình học.",
    explanation: "Chấm theo rubric 3 ý chính.",
  },
  {
    type: "matching",
    chapter: "Chương 3: Tự luận",
    difficulty: "thong_hieu",
    points: 1.5,
    content: "Nối quốc gia với thủ đô tương ứng:",
    matchingPairs: [
      { left: "Việt Nam", right: "Hà Nội" },
      { left: "Nhật Bản", right: "Tokyo" },
      { left: "Pháp", right: "Paris" },
    ],
    explanation: "Việt Nam - Hà Nội, Nhật Bản - Tokyo, Pháp - Paris.",
  },
  {
    type: "ordering",
    chapter: "Chương 4: Quy trình",
    difficulty: "van_dung",
    points: 1,
    content: "Sắp xếp các bước giải bài toán bằng máy tính theo đúng thứ tự:",
    orderingItems: [
      "Xác định bài toán",
      "Tìm thuật toán",
      "Viết chương trình",
      "Kiểm thử và hiệu chỉnh",
    ],
    explanation: "Quy trình chuẩn gồm 4 bước từ xác định bài toán đến kiểm thử.",
  },
];

async function seed() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) {
    console.error("Thiếu MONGODB_URI trong .env");
    process.exit(1);
  }
  await mongoose.connect(uri);
  const teacher = await User.findOne({ role: { $in: ["teacher", "admin"] } });
  const subjects = await Subject.find({ isDeleted: false }).limit(5);

  if (!teacher || subjects.length === 0) {
    console.error("Không tìm thấy teacher/admin hoặc subject trong DB.");
    process.exit(1);
  }

  let inserted = 0;
  for (const subject of subjects) {
    for (const item of SAMPLE_QUESTIONS) {
      const exists = await Question.findOne({
        subject: subject._id,
        content: item.content,
        isDeleted: false,
      });
      if (!exists) {
        await Question.create({
          ...item,
          subject: subject._id,
          teacher: teacher._id,
          createdBy: teacher._id,
        });
        inserted += 1;
      }
    }
  }

  console.log(`Đã thêm ${inserted} câu hỏi đa dạng vào ngân hàng câu hỏi.`);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
