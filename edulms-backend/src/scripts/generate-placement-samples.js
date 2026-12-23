const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");
const { TEMPLATE_HEADERS } = require("../services/placementParser.service");

const OUTPUT_DIR = path.resolve(__dirname, "../../../docs/test/placement-samples");

const LAST_NAMES = [
  "Nguyễn",
  "Trần",
  "Lê",
  "Phạm",
  "Hoàng",
  "Huỳnh",
  "Phan",
  "Vũ",
  "Võ",
  "Đặng",
  "Bùi",
  "Đỗ",
];
const MIDDLE_MALE = ["Văn", "Minh", "Hoàng", "Quốc", "Gia", "Đức"];
const MIDDLE_FEMALE = ["Thị", "Ngọc", "Thanh", "Phương", "Khánh", "Thu"];
const FIRST_MALE = ["An", "Bình", "Cường", "Dũng", "Huy", "Khang", "Long", "Nam", "Phúc", "Quân"];
const FIRST_FEMALE = ["Anh", "Châu", "Hà", "Hương", "Lan", "Linh", "Mai", "Ngân", "Trang", "Vy"];

const styleSheet = (sheet) => {
  sheet.columns = TEMPLATE_HEADERS.map((h) => ({
    header: h,
    key: h,
    width: h === "Họ và tên" || h === "Ghi chú" || h === "Email" ? 28 : 18,
  }));
  sheet.getColumn(1).numFmt = "@";
  sheet.getColumn(12).numFmt = "@";
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
  header.alignment = { vertical: "middle", horizontal: "center" };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
};

/**
 * Sinh file mau-chuan-120.xlsx: 120 học sinh hợp lệ (giả lập tuyển sinh lớp 10)
 */
const buildStandard120Workbook = () => {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Edu-LMS";
  const ws = wb.addWorksheet("DanhSachThiSinh");
  styleSheet(ws);

  const combos = [
    ["KHTN", "KHXH", "CN"],
    ["KHTN", "CN", "KHXH"],
    ["KHXH", "KHTN", "CN"],
    ["CN", "KHTN", "KHXH"],
  ];

  for (let i = 1; i <= 120; i += 1) {
    const sbd = String(10000 + i).padStart(6, "0");
    const isMale = i % 2 === 1;
    const lastName = LAST_NAMES[i % LAST_NAMES.length];
    const mid = isMale
      ? MIDDLE_MALE[i % MIDDLE_MALE.length]
      : MIDDLE_FEMALE[i % MIDDLE_FEMALE.length];
    const first = isMale
      ? FIRST_MALE[i % FIRST_MALE.length]
      : FIRST_FEMALE[i % FIRST_FEMALE.length];
    const fullName = `${lastName} ${mid} ${first}`;

    const day = String((i % 28) + 1).padStart(2, "0");
    const month = String((i % 12) + 1).padStart(2, "0");
    const dob = `${day}/${month}/2011`;

    const score = Number((29 + ((i * 7) % 19) + (i % 4) * 0.25).toFixed(2));
    const [nv1, nv2, nv3] = combos[i % combos.length];
    const phone = `09${String(10000000 + i * 137).slice(0, 8)}`;

    ws.addRow([
      sbd,
      fullName,
      dob,
      isMale ? "Nam" : "Nữ",
      score,
      nv1,
      nv2,
      nv3,
      "",
      i <= 3 ? "Học sinh đạt giải cấp quận" : "",
      `hs${sbd}@student.edulms.local`,
      phone,
    ]);
  }

  return wb;
};

/**
 * Sinh file mau-loi-va-bien.xlsx:
 * - Đủ các loại lỗi mục 3: thiếu SBD, thiếu tên, trùng SBD trong file, điểm ngoài khoảng,
 *   tổ hợp không khớp, ngày sinh sai, giới tính sai, email/SĐT sai
 * - Kèm ca biên hợp lệ: dấu phẩy thập phân (42,5), ngày sinh dd-MM-yyyy, giới tính M/F/1/0,
 *   và đủ dòng hợp lệ để test ca vượt sức chứa (Chưa xếp)
 */
const buildErrorAndEdgeWorkbook = () => {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Edu-LMS";
  const ws = wb.addWorksheet("DanhSachLoiVaBien");
  styleSheet(ws);

  const rows = [
    // 1-4: Ca hợp lệ & ca biên chuẩn hóa (dấu phẩy, M/F/1/0, dd-MM-yyyy, Excel serial)
    ["020001", "Nguyễn Minh Khôi", "15/03/2011", "M", "42,5", "KHTN", "KHXH", "", "", "Dấu phẩy thập phân", "", "0912000001"],
    ["020002", "Trần Thảo Vy", "20-07-2011", "F", 40.75, "KHTN", "KHXH", "", "", "Ngày sinh gạch ngang", "", "0912000002"],
    ["020003", "Lê Hoàng Phúc", 40617, "1", 39.5, "KHTN", "KHXH", "", "", "Excel serial DOB, rơi về NV2 khi KHTN đầy", "", "0912000003"],
    ["020004", "Phạm Bảo Ngọc", "05/11/2011", "0", 38.0, "KHTN", "", "", "", "Sẽ vượt sức chứa khi lớp max=2", "", "0912000004"],
    // 5: Thiếu SBD
    ["", "Vũ Thiếu SBD", "10/01/2011", "Nam", 36.0, "KHTN", "", "", "", "", "", ""],
    // 6: Thiếu họ tên
    ["020006", "", "10/01/2011", "Nữ", 36.0, "KHTN", "", "", "", "", "", ""],
    // 7: Trùng SBD với dòng 2 (020001)
    ["020001", "Đặng Trùng SBD", "12/04/2011", "Nam", 37.5, "KHTN", "", "", "", "", "", ""],
    // 8: Điểm ngoài khoảng thang 0-50
    ["020008", "Bùi Điểm Vượt Khung", "18/06/2011", "Nam", 55.5, "KHTN", "", "", "", "", "", ""],
    // 9: Tổ hợp NV1 không khớp lớp khai báo
    ["020009", "Đỗ Sai Tổ Hợp", "19/08/2011", "Nữ", 39.0, "TO_HOP_LA", "", "", "", "", "", ""],
    // 10: Ngày sinh không tồn tại (31/02)
    ["020010", "Phan Sai Ngày Sinh", "31/02/2011", "Nam", 35.0, "KHTN", "", "", "", "", "", ""],
    // 11: Giới tính không hợp lệ + Email sai + SĐT sai
    ["020011", "Huỳnh Sai Thông Tin", "14/09/2011", "UnknownX", 34.0, "KHTN", "", "", "", "", "email-sai", "12345"],
  ];

  rows.forEach((r) => ws.addRow(r));
  return wb;
};

const generateAllPlacementSamples = async (targetDir = OUTPUT_DIR) => {
  fs.mkdirSync(targetDir, { recursive: true });
  const stdPath = path.join(targetDir, "mau-chuan-120.xlsx");
  const errPath = path.join(targetDir, "mau-loi-va-bien.xlsx");

  await buildStandard120Workbook().xlsx.writeFile(stdPath);
  await buildErrorAndEdgeWorkbook().xlsx.writeFile(errPath);

  return { stdPath, errPath };
};

if (require.main === module) {
  generateAllPlacementSamples()
    .then(({ stdPath, errPath }) => {
      console.log("Đã sinh 2 file mẫu kiểm thử Đợt xếp lớp:");
      console.log(" -", stdPath);
      console.log(" -", errPath);
    })
    .catch((err) => {
      console.error("Lỗi sinh file mẫu:", err);
      process.exit(1);
    });
}

module.exports = {
  OUTPUT_DIR,
  buildStandard120Workbook,
  buildErrorAndEdgeWorkbook,
  generateAllPlacementSamples,
};
