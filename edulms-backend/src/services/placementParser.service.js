const ExcelJS = require("exceljs");

const MAX_PLACEMENT_ROWS = 2000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^(0|\+84)[0-9]{8,10}$/;

const TEMPLATE_HEADERS = [
  "Số báo danh",
  "Họ và tên",
  "Ngày sinh",
  "Giới tính",
  "Tổng điểm xét tuyển",
  "Nguyện vọng 1",
  "Nguyện vọng 2",
  "Nguyện vọng 3",
  "Ghim lớp",
  "Ghi chú",
  "Email",
  "Số điện thoại",
];

/**
 * Bỏ dấu tiếng Việt và chuẩn hóa chuỗi để so khớp tên cột
 */
const normalizeKey = (str) =>
  String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Đọc giá trị ô Excel giữ nguyên chữ số 0 đầu (SBD, SĐT) và hỗ trợ RichText/Hyperlink/Formula/Date
 */
const extractCellText = (cell) => {
  if (!cell) return "";
  const val = cell.value;
  if (val === null || val === undefined) return "";

  if (val instanceof Date) {
    const d = String(val.getUTCDate()).padStart(2, "0");
    const m = String(val.getUTCMonth() + 1).padStart(2, "0");
    const y = val.getUTCFullYear();
    return `${d}/${m}/${y}`;
  }

  if (typeof val === "object") {
    if (val.text !== undefined && val.text !== null) {
      if (typeof val.text === "object" && Array.isArray(val.text.richText)) {
        return val.text.richText.map((r) => r.text || "").join("").trim();
      }
      return String(val.text).trim();
    }
    if (val.hyperlink) {
      return String(val.hyperlink).replace(/^mailto:/i, "").trim();
    }
    if (Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text || "").join("").trim();
    }
    if (val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
  }

  // Giữ số 0 đầu nếu ô có numFmt dạng 000000 (Excel numeric SBD/SĐT)
  if (typeof val === "number" && cell.numFmt && /^0+$/.test(cell.numFmt.trim())) {
    return String(Math.trunc(val)).padStart(cell.numFmt.trim().length, "0");
  }

  return String(val).trim();
};

/**
 * Parse chuỗi CSV chuẩn (hỗ trợ UTF-8 BOM, dấu ngoặc kép, tự phát hiện dấu `,` hoặc `;`)
 */
const parseCsvText = (text) => {
  const cleaned = text.replace(/^\uFEFF/, "");
  const lines = [];
  let currentRow = [];
  let currentField = "";
  let inQuotes = false;

  // Phát hiện delimiter ở dòng đầu tiên
  const firstLine = cleaned.split(/\r?\n/)[0] || "";
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ";" : ",";

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\r" && next === "\n") {
      currentRow.push(currentField.trim());
      lines.push(currentRow);
      currentRow = [];
      currentField = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      currentRow.push(currentField.trim());
      lines.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    lines.push(currentRow);
  }

  const nonEmpty = lines.filter((r) => r.some((cell) => cell !== ""));
  if (nonEmpty.length === 0) return { headers: [], rows: [] };

  const headers = nonEmpty[0].map((h, idx) => h || `Cột ${idx + 1}`);
  const rows = nonEmpty.slice(1).map((vals, idx) => {
    const obj = {};
    headers.forEach((h, cIdx) => {
      obj[h] = vals[cIdx] !== undefined ? String(vals[cIdx]).trim() : "";
    });
    return { rowNumber: idx + 2, data: obj };
  });

  return { headers, rows };
};

/**
 * Đọc buffer file .xlsx hoặc .csv (Sheet 1, dòng 1 là tiêu đề)
 */
const parseSpreadsheetBuffer = async (buffer, originalName = "") => {
  const isCsv = String(originalName).toLowerCase().endsWith(".csv");
  if (isCsv) {
    return parseCsvText(buffer.toString("utf8"));
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    return { headers: [], rows: [] };
  }

  const headerRow = worksheet.getRow(1);
  const headers = [];
  const colCount = Math.max(headerRow.cellCount, headerRow.actualCellCount);
  for (let c = 1; c <= colCount; c += 1) {
    const text = extractCellText(headerRow.getCell(c));
    if (text) {
      headers.push({ colIndex: c, name: text });
    }
  }

  const rows = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj = {};
    let hasData = false;
    headers.forEach(({ colIndex, name }) => {
      const val = extractCellText(row.getCell(colIndex));
      obj[name] = val;
      if (val !== "") hasData = true;
    });
    if (hasData) {
      rows.push({ rowNumber, data: obj });
    }
  });

  return {
    headers: headers.map((h) => h.name),
    rows,
  };
};

/**
 * Tự gợi ý ánh xạ cột từ danh sách header của file (so khớp không dấu)
 */
const FIELD_PATTERNS = {
  examCode: ["so bao danh", "sbd", "ma thi sinh", "ma hs", "ma hoc sinh", "examcode", "exam code"],
  fullName: ["ho va ten", "ho ten", "fullname", "full name", "ten hoc sinh"],
  lastName: ["ho dem", "ho va ten dem", "ho lot", "ho", "lastname", "last name"],
  firstName: ["ten", "firstname", "first name"],
  dateOfBirth: ["ngay sinh", "sinh ngay", "dob", "dateofbirth", "date of birth", "ngaysinh"],
  gender: ["gioi tinh", "phai", "nam nu", "gender", "sex"],
  totalScore: ["tong diem", "diem xet tuyen", "diem trung tuyen", "tong dx", "totalscore", "total score", "diem dau vao"],
  scoreMath: ["diem toan", "toan"],
  scoreLiterature: ["diem van", "ngu van", "van"],
  scoreEnglish: ["diem anh", "ngoai ngu", "tieng anh", "anh"],
  wish1: ["nguyen vong 1", "nv1", "nv 1", "to hop 1", "to hop", "wish1", "wish 1"],
  wish2: ["nguyen vong 2", "nv2", "nv 2", "to hop 2", "wish2", "wish 2"],
  wish3: ["nguyen vong 3", "nv3", "nv 3", "to hop 3", "wish3", "wish 3"],
  pinnedClass: ["ghim lop", "lop ghim", "lop co dinh", "co ghim", "pinned", "assignedclass"],
  note: ["ghi chu", "dac biet", "uu tien", "note"],
  email: ["email", "thu dien tu", "mail"],
  phone: ["so dien thoai", "sdt", "dien thoai", "phone"],
};

const suggestColumnMapping = (headers = []) => {
  const normalized = headers.map((h) => ({ raw: h, norm: normalizeKey(h) }));
  const used = new Set();
  const mapping = {};

  const pickMatch = (patterns) => {
    // Ưu tiên khớp chính xác trước
    for (const p of patterns) {
      const exact = normalized.find((h) => !used.has(h.raw) && h.norm === p);
      if (exact) {
        used.add(exact.raw);
        return exact.raw;
      }
    }
    // Sau đó khớp chứa cụm từ
    for (const p of patterns) {
      if (p.length < 3) continue;
      const partial = normalized.find((h) => !used.has(h.raw) && h.norm.includes(p));
      if (partial) {
        used.add(partial.raw);
        return partial.raw;
      }
    }
    return "";
  };

  for (const [field, patterns] of Object.entries(FIELD_PATTERNS)) {
    mapping[field] = pickMatch(patterns);
  }

  // Nếu đã có fullName thì không bắt buộc tách lastName/firstName
  if (mapping.fullName && mapping.lastName && !mapping.firstName) {
    mapping.lastName = "";
  }

  return mapping;
};

/**
 * Chuẩn hóa số thập phân (chấp nhận cả `,` và `.`)
 */
const parseDecimalNumber = (raw) => {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).trim().replace(/\s+/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
};

/**
 * Chuẩn hóa ngày sinh: dd/MM/yyyy, dd-MM-yyyy, yyyy-MM-dd, Excel serial number
 */
const parseDateOfBirth = (raw) => {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return { valid: true, value: null };
  }
  const str = String(raw).trim();

  // Excel serial number (ví dụ 40544 -> 2011-01-01)
  if (/^\d{4,5}(\.\d+)?$/.test(str)) {
    const serial = Number(str);
    if (serial >= 15000 && serial <= 60000) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      const dt = new Date(utcMs);
      if (!Number.isNaN(dt.getTime())) {
        return { valid: true, value: dt };
      }
    }
    return { valid: false, value: null, error: `Ngày sinh '${str}' không hợp lệ` };
  }

  let day;
  let month;
  let year;
  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const ymdMatch = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);

  if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else if (ymdMatch) {
    year = Number(ymdMatch[1]);
    month = Number(ymdMatch[2]);
    day = Number(ymdMatch[3]);
  } else {
    return { valid: false, value: null, error: `Ngày sinh '${str}' sai định dạng (dùng dd/MM/yyyy)` };
  }

  if (year < 1995 || year > 2025 || month < 1 || month > 12 || day < 1 || day > 31) {
    return { valid: false, value: null, error: `Ngày sinh '${str}' không hợp lệ` };
  }

  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return { valid: false, value: null, error: `Ngày sinh '${str}' không tồn tại` };
  }

  return { valid: true, value: dt };
};

/**
 * Chuẩn hóa giới tính: Nam/M/1 -> male, Nữ/F/0 -> female
 */
const parseGender = (raw) => {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return { valid: true, value: "other" };
  }
  const norm = normalizeKey(raw);
  if (["nam", "m", "male", "1", "trai"].includes(norm)) {
    return { valid: true, value: "male" };
  }
  if (["nu", "f", "female", "0", "gai"].includes(norm)) {
    return { valid: true, value: "female" };
  }
  if (["khac", "other"].includes(norm)) {
    return { valid: true, value: "other" };
  }
  return { valid: false, value: "other", error: `Giới tính '${raw}' không hợp lệ` };
};

/**
 * Chuẩn hóa & kiểm tra 1 dòng dữ liệu học sinh theo ánh xạ cột
 */
const normalizeAndValidatePlacementRow = (
  rowData,
  mapping,
  { validCombinations, plannedClassNames, scoreScale = { min: 0, max: 50 } }
) => {
  const errors = [];
  const warnings = [];
  const getVal = (field) => {
    const col = mapping?.[field];
    if (!col) return "";
    return rowData[col] !== undefined && rowData[col] !== null
      ? String(rowData[col]).trim()
      : "";
  };

  const examCode = getVal("examCode");
  if (!examCode) {
    errors.push("Thiếu Số báo danh");
  }

  let fullName = getVal("fullName");
  if (!fullName) {
    const last = getVal("lastName");
    const first = getVal("firstName");
    fullName = [last, first].filter(Boolean).join(" ").trim();
  }
  if (!fullName || fullName.length < 2) {
    errors.push("Thiếu Họ và tên học sinh");
  }

  const dobRes = parseDateOfBirth(getVal("dateOfBirth"));
  if (!dobRes.valid) {
    errors.push(dobRes.error);
  }

  const genderRes = parseGender(getVal("gender"));
  if (!genderRes.valid) {
    errors.push(genderRes.error);
  }

  // Điểm thành phần & tổng điểm
  const subjectScores = {};
  const mathScore = parseDecimalNumber(getVal("scoreMath"));
  const litScore = parseDecimalNumber(getVal("scoreLiterature"));
  const engScore = parseDecimalNumber(getVal("scoreEnglish"));
  if (mathScore !== null) subjectScores.math = mathScore;
  if (litScore !== null) subjectScores.literature = litScore;
  if (engScore !== null) subjectScores.english = engScore;

  const rawTotal = getVal("totalScore");
  let totalScore = parseDecimalNumber(rawTotal);
  if (totalScore === null && Object.keys(subjectScores).length > 0 && !rawTotal) {
    totalScore = Number(
      Object.values(subjectScores)
        .reduce((sum, v) => sum + v, 0)
        .toFixed(2)
    );
  }

  if (totalScore === null) {
    errors.push("Thiếu hoặc sai định dạng Tổng điểm xét tuyển");
  } else if (totalScore < scoreScale.min || totalScore > scoreScale.max) {
    errors.push(
      `Tổng điểm (${totalScore}) nằm ngoài thang điểm hợp lệ [${scoreScale.min}, ${scoreScale.max}]`
    );
  }

  const wish1 = getVal("wish1").toUpperCase();
  const wish2 = getVal("wish2").toUpperCase();
  const wish3 = getVal("wish3").toUpperCase();

  if (!wish1) {
    errors.push("Thiếu Nguyện vọng tổ hợp 1");
  } else if (validCombinations.size > 0 && !validCombinations.has(wish1)) {
    errors.push(`Tổ hợp NV1 '${wish1}' không khớp lớp nào đã khai báo trong đợt`);
  }

  if (wish2 && validCombinations.size > 0 && !validCombinations.has(wish2)) {
    warnings.push(`Tổ hợp NV2 '${wish2}' không có trong danh sách lớp dự kiến`);
  }
  if (wish3 && validCombinations.size > 0 && !validCombinations.has(wish3)) {
    warnings.push(`Tổ hợp NV3 '${wish3}' không có trong danh sách lớp dự kiến`);
  }

  const email = getVal("email").toLowerCase();
  if (email && !EMAIL_REGEX.test(email)) {
    errors.push(`Email '${email}' không đúng định dạng`);
  }

  const rawPhone = getVal("phone").replace(/[\s.-]+/g, "");
  if (rawPhone && !PHONE_REGEX.test(rawPhone)) {
    errors.push(`Số điện thoại '${getVal("phone")}' không hợp lệ`);
  }

  const note = getVal("note").slice(0, 300);
  const pinnedRaw = getVal("pinnedClass");
  let assignedClassName = null;
  let isLocked = false;
  let assignmentSource = "auto";

  if (pinnedRaw) {
    if (plannedClassNames.has(pinnedRaw)) {
      assignedClassName = pinnedRaw;
      isLocked = true;
      assignmentSource = "manual";
    } else if (["1", "true", "x", "co", "yes"].includes(normalizeKey(pinnedRaw))) {
      isLocked = true;
    } else {
      warnings.push(`Lớp ghim '${pinnedRaw}' không có trong danh sách lớp dự kiến`);
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    parsed: {
      examCode,
      fullName,
      dateOfBirth: dobRes.value,
      gender: genderRes.value,
      totalScore: totalScore ?? 0,
      subjectScores,
      wish1,
      wish2,
      wish3,
      email,
      phone: rawPhone,
      assignedClassName,
      isLocked,
      assignmentSource,
      note,
    },
  };
};

/**
 * Tạo file Excel mẫu chuẩn cho Đợt xếp lớp
 */
const generatePlacementTemplate = async () => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Edu-LMS";
  const sheet = workbook.addWorksheet("DanhSachThiSinh");

  sheet.columns = TEMPLATE_HEADERS.map((h) => ({
    header: h,
    key: h,
    width: h === "Họ và tên" || h === "Ghi chú" || h === "Email" ? 28 : 18,
  }));

  // Đặt cột Số báo danh & SĐT định dạng Text để giữ nguyên số 0 đầu
  sheet.getColumn(1).numFmt = "@";
  sheet.getColumn(12).numFmt = "@";

  sheet.addRow([
    "010001",
    "Nguyễn Văn An",
    "15/05/2011",
    "Nam",
    43.5,
    "KHTN",
    "KHXH",
    "CN",
    "",
    "Học sinh giỏi cấp tỉnh",
    "an.nv010001@student.edulms.local",
    "0912345678",
  ]);
  sheet.addRow([
    "010002",
    "Trần Thị Bình",
    "22/08/2011",
    "Nữ",
    41.25,
    "KHXH",
    "KHTN",
    "",
    "",
    "",
    "",
    "0987654321",
  ]);

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  const guide = workbook.addWorksheet("HuongDan");
  guide.columns = [{ width: 24 }, { width: 85 }];
  [
    ["Cột", "Mô tả & Quy định"],
    ["Số báo danh", "Bắt buộc, duy nhất trong đợt. Giữ nguyên chữ số 0 ở đầu (định dạng Text)."],
    ["Họ và tên", "Bắt buộc (hoặc tách thành 2 cột 'Họ đệm' và 'Tên' khi tải file từ Sở GD&ĐT)."],
    ["Ngày sinh", "Định dạng dd/MM/yyyy, dd-MM-yyyy hoặc ngày Excel."],
    ["Giới tính", "Nam / Nữ (hoặc M/F, 1/0)."],
    ["Tổng điểm xét tuyển", "Bắt buộc (chấp nhận dấu chấm hoặc dấu phẩy, vd: 42.5 hoặc 42,5)."],
    ["Nguyện vọng 1 / 2 / 3", "NV1 bắt buộc, khớp mã tổ hợp môn đã khai báo trong đợt (vd: KHTN, KHXH, CN)."],
    ["Ghim lớp / Ghi chú", "Tùy chọn. Nhập tên lớp dự kiến nếu muốn ghim cứng học sinh vào lớp đó."],
    ["Email / Số điện thoại", "Tùy chọn. Nếu bỏ trống Email, hệ thống tự sinh theo SBD khi áp dụng."],
  ].forEach((r, idx) => {
    const row = guide.addRow(r);
    if (idx === 0) row.font = { bold: true };
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
};

module.exports = {
  MAX_PLACEMENT_ROWS,
  TEMPLATE_HEADERS,
  normalizeKey,
  parseSpreadsheetBuffer,
  parseCsvText,
  suggestColumnMapping,
  parseDecimalNumber,
  parseDateOfBirth,
  parseGender,
  normalizeAndValidatePlacementRow,
  generatePlacementTemplate,
};

