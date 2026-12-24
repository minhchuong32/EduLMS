const ExcelJS = require("exceljs");
const Question = require("../models/Question");
const { parseExcelBuffer } = require("./import.service");

/**
 * Import ngân hàng câu hỏi trắc nghiệm từ file Excel (.xlsx)
 *
 * Cấu trúc file (dòng 1 là tiêu đề):
 * | Chương | Độ khó | Nội dung câu hỏi | Phương án A | Phương án B | Phương án C | Phương án D | Phương án E | Phương án F | Đáp án đúng | Giải thích |
 * - Phương án E, F không bắt buộc (tối thiểu 2, tối đa 6 phương án).
 * - Đáp án đúng: chữ cái A–F (hoặc số thứ tự 1–6).
 * - Độ khó: easy/medium/hard/nhan_biet/thong_hieu/van_dung/van_dung_cao
 *   hoặc nhãn tiếng Việt: Dễ, Trung bình, Khó, Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao.
 */

const MAX_IMPORT_ROWS = 500;
const MAX_OPTIONS = 6;
const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

const TEMPLATE_HEADERS = [
  "Chương",
  "Độ khó",
  "Nội dung câu hỏi",
  "Phương án A",
  "Phương án B",
  "Phương án C",
  "Phương án D",
  "Phương án E",
  "Phương án F",
  "Đáp án đúng",
  "Giải thích",
];

const DIFFICULTY_ALIASES = {
  easy: "easy",
  medium: "medium",
  hard: "hard",
  nhan_biet: "nhan_biet",
  thong_hieu: "thong_hieu",
  van_dung: "van_dung",
  van_dung_cao: "van_dung_cao",
  "dễ": "easy",
  de: "easy",
  "trung bình": "medium",
  "trung binh": "medium",
  "khó": "hard",
  kho: "hard",
  "nhận biết": "nhan_biet",
  "nhan biet": "nhan_biet",
  "thông hiểu": "thong_hieu",
  "thong hieu": "thong_hieu",
  "vận dụng": "van_dung",
  "van dung": "van_dung",
  "vận dụng cao": "van_dung_cao",
  "van dung cao": "van_dung_cao",
};

const createAppError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/** Lấy giá trị theo danh sách tên cột có thể có (không phân biệt hoa thường) */
const pickColumn = (row, names) => {
  const lowerMap = {};
  Object.keys(row).forEach((key) => {
    lowerMap[String(key).trim().toLowerCase()] = row[key];
  });
  for (const name of names) {
    const val = lowerMap[name.toLowerCase()];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  return "";
};

/** Chuẩn hóa nội dung để so trùng (bỏ khoảng trắng thừa, không phân biệt hoa thường) */
const normalizeContentKey = (text) =>
  String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** Chuyển "A".."F" hoặc "1".."6" thành chỉ số 0-based; trả về null nếu không hợp lệ */
const parseCorrectAnswer = (raw) => {
  const value = String(raw || "").trim().toUpperCase();
  if (!value) return null;
  const letterIdx = OPTION_LETTERS.indexOf(value);
  if (letterIdx !== -1) return letterIdx;
  if (/^\d+$/.test(value)) {
    const num = parseInt(value, 10);
    if (num >= 1 && num <= MAX_OPTIONS) return num - 1;
  }
  return null;
};

/**
 * Kiểm tra 1 dòng dữ liệu câu hỏi
 * @returns {{ errors: string[], parsed: object|null }}
 */
const validateQuestionRow = (row) => {
  const errors = [];

  const chapter = pickColumn(row, ["Chương", "chapter"]);
  const rawDifficulty = pickColumn(row, ["Độ khó", "difficulty"]);
  const content = pickColumn(row, ["Nội dung câu hỏi", "Nội dung", "content"]);
  const explanation = pickColumn(row, ["Giải thích", "Lời giải", "explanation"]);
  const rawAnswer = pickColumn(row, ["Đáp án đúng", "Đáp án", "correctAnswer"]);

  // Thu thập phương án theo thứ tự A..F, không cho phép "lỗ hổng" (ví dụ có C nhưng trống B)
  const rawOptions = OPTION_LETTERS.map((letter) =>
    pickColumn(row, [`Phương án ${letter}`, `Phuong an ${letter}`, letter])
  );
  let lastFilled = -1;
  rawOptions.forEach((opt, idx) => {
    if (opt) lastFilled = idx;
  });
  const options = rawOptions.slice(0, lastFilled + 1);
  const gapIndex = options.findIndex((opt) => !opt);

  if (!chapter) {
    errors.push("Thiếu tên chương");
  } else if (chapter.length > 200) {
    errors.push("Tên chương vượt quá 200 ký tự");
  }

  let difficulty = "medium";
  if (rawDifficulty) {
    const mapped = DIFFICULTY_ALIASES[rawDifficulty.toLowerCase()];
    if (!mapped) {
      errors.push(`Độ khó '${rawDifficulty}' không hợp lệ (Dễ, Trung bình, Khó, Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao)`);
    } else {
      difficulty = mapped;
    }
  }

  if (!content) {
    errors.push("Thiếu nội dung câu hỏi");
  } else if (content.length < 3) {
    errors.push("Nội dung câu hỏi phải có ít nhất 3 ký tự");
  } else if (content.length > 10000) {
    errors.push("Nội dung câu hỏi vượt quá 10000 ký tự");
  }

  if (gapIndex !== -1) {
    errors.push(`Phương án ${OPTION_LETTERS[gapIndex]} bị bỏ trống trong khi các phương án sau có dữ liệu`);
  } else if (options.length < 2) {
    errors.push("Cần ít nhất 2 phương án trả lời (Phương án A và B)");
  }

  const correctIndex = parseCorrectAnswer(rawAnswer);
  if (!rawAnswer) {
    errors.push("Thiếu đáp án đúng");
  } else if (correctIndex === null) {
    errors.push(`Đáp án đúng '${rawAnswer}' không hợp lệ (dùng A–F hoặc 1–6)`);
  } else if (gapIndex === -1 && correctIndex >= options.length) {
    errors.push(`Đáp án đúng '${rawAnswer}' không tương ứng với phương án nào có dữ liệu`);
  }

  if (explanation.length > 5000) {
    errors.push("Giải thích vượt quá 5000 ký tự");
  }

  return {
    errors,
    parsed: errors.length
      ? null
      : { chapter, difficulty, content, options, correctIndex, explanation },
  };
};

/**
 * Xử lý import câu hỏi từ buffer Excel
 * @param {Buffer} buffer
 * @param {{ subjectId: string, user: object, dryRun?: boolean }} context
 */
const importQuestionsFromExcel = async (buffer, { subjectId, user, dryRun = false }) => {
  if (!user?.userId) {
    throw createAppError("Chưa xác thực thông tin người dùng!", 401);
  }

  let rows;
  try {
    rows = await parseExcelBuffer(buffer);
  } catch {
    throw createAppError("Không đọc được file Excel. Vui lòng dùng đúng file .xlsx theo mẫu", 400);
  }

  // Bỏ các dòng hoàn toàn trống, giữ số dòng thật trong Excel (dòng 1 là tiêu đề)
  const dataRows = rows
    .map((row, idx) => ({ row, rowNumber: idx + 2 }))
    .filter(({ row }) => Object.values(row).some((v) => String(v || "").trim() !== ""));

  if (dataRows.length === 0) {
    throw createAppError("File Excel không có dòng dữ liệu câu hỏi nào", 400);
  }
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw createAppError(`Mỗi lần chỉ được import tối đa ${MAX_IMPORT_ROWS} câu hỏi (file có ${dataRows.length} dòng)`, 400);
  }

  // Lấy nội dung câu hỏi đã có trong môn để chống trùng
  const existing = await Question.find({ subject: subjectId, isDeleted: false })
    .select("content")
    .lean();
  const existingKeys = new Set(existing.map((q) => normalizeContentKey(q.content)));
  const seenInFile = new Map();

  const validItems = [];
  const errors = [];

  for (const { row, rowNumber } of dataRows) {
    const { errors: rowErrors, parsed } = validateQuestionRow(row);
    const contentPreview = pickColumn(row, ["Nội dung câu hỏi", "Nội dung", "content"]);

    if (parsed) {
      const key = normalizeContentKey(parsed.content);
      if (existingKeys.has(key)) {
        rowErrors.push("Câu hỏi đã tồn tại trong ngân hàng của môn học này");
      } else if (seenInFile.has(key)) {
        rowErrors.push(`Trùng nội dung với dòng ${seenInFile.get(key)} trong file`);
      } else {
        seenInFile.set(key, rowNumber);
      }
    }

    if (rowErrors.length) {
      errors.push({ row: rowNumber, content: contentPreview.slice(0, 120), messages: rowErrors });
    } else {
      validItems.push({ row: rowNumber, ...parsed });
    }
  }

  let createdCount = 0;
  if (!dryRun && validItems.length > 0) {
    const docs = validItems.map(({ row: _row, ...item }) => ({
      ...item,
      subject: subjectId,
      teacher: user.userId,
      createdBy: user.userId,
      isActive: true,
      isDeleted: false,
    }));
    const inserted = await Question.insertMany(docs, { ordered: true });
    createdCount = inserted.length;
  }

  return {
    dryRun: Boolean(dryRun),
    totalRows: dataRows.length,
    validCount: validItems.length,
    errorCount: errors.length,
    successCount: createdCount,
    preview: validItems.slice(0, 50).map((item) => ({
      row: item.row,
      chapter: item.chapter,
      difficulty: item.difficulty,
      content: item.content,
      options: item.options,
      correctIndex: item.correctIndex,
    })),
    errors,
  };
};

/**
 * Sinh file Excel mẫu import ngân hàng câu hỏi
 * @returns {Promise<Buffer>}
 */
const generateQuestionTemplate = async () => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Edu-LMS";
  const sheet = workbook.addWorksheet("CauHoi");

  sheet.columns = TEMPLATE_HEADERS.map((header) => ({
    header,
    key: header,
    width: header === "Nội dung câu hỏi" || header === "Giải thích" ? 50 : header.startsWith("Phương án") ? 22 : 16,
  }));

  sheet.addRow([
    "Chương 1: Mệnh đề và Tập hợp",
    "Dễ",
    "Cho A = {1, 2, 3, 4} và B = {3, 4, 5}. Tập hợp A ∩ B bằng:",
    "{1, 2}",
    "{3, 4}",
    "{5}",
    "{1, 2, 3, 4, 5}",
    "",
    "",
    "B",
    "Giao của A và B gồm các phần tử chung: {3, 4}.",
  ]);
  sheet.addRow([
    "Chương 2: Hàm số bậc hai",
    "Trung bình",
    "Đỉnh của parabol y = x² - 4x + 5 có tọa độ là:",
    "(2; 1)",
    "(-2; 1)",
    "(2; 5)",
    "",
    "",
    "",
    "A",
    "x = -b/(2a) = 2; y = 4 - 8 + 5 = 1.",
  ]);

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  // Ràng buộc nhập liệu cho cột Độ khó và Đáp án đúng (200 dòng đầu)
  for (let r = 2; r <= 201; r += 1) {
    sheet.getCell(`B${r}`).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ['"Dễ,Trung bình,Khó,Nhận biết,Thông hiểu,Vận dụng,Vận dụng cao"'],
    };
    sheet.getCell(`J${r}`).dataValidation = {
      type: "list",
      allowBlank: false,
      formulae: ['"A,B,C,D,E,F"'],
    };
  }

  const guide = workbook.addWorksheet("HuongDan");
  guide.columns = [{ width: 24 }, { width: 90 }];
  [
    ["Cột", "Hướng dẫn"],
    ["Chương", "Bắt buộc. Tên chương/chủ đề (tối đa 200 ký tự)."],
    ["Độ khó", "Không bắt buộc (mặc định Trung bình). Dễ, Trung bình, Khó, Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao."],
    ["Nội dung câu hỏi", "Bắt buộc, ít nhất 3 ký tự. Câu trùng nội dung với ngân hàng môn sẽ bị bỏ qua."],
    ["Phương án A–F", "Bắt buộc ít nhất A và B; tối đa 6 phương án, điền liên tục không bỏ trống ở giữa."],
    ["Đáp án đúng", "Bắt buộc. Chữ cái A–F (hoặc số 1–6) tương ứng phương án đúng."],
    ["Giải thích", "Không bắt buộc. Lời giải hiển thị cho học sinh khi xem lại bài."],
    ["Giới hạn", `Tối đa ${MAX_IMPORT_ROWS} câu hỏi mỗi lần import, file .xlsx tối đa 5MB.`],
  ].forEach((r, i) => {
    const row = guide.addRow(r);
    if (i === 0) row.font = { bold: true };
  });

  return workbook.xlsx.writeBuffer();
};

module.exports = {
  importQuestionsFromExcel,
  generateQuestionTemplate,
  validateQuestionRow,
  parseCorrectAnswer,
  MAX_IMPORT_ROWS,
  TEMPLATE_HEADERS,
};

