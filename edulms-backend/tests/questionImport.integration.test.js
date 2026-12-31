const os = require("os");
const request = require("supertest");
const mongoose = require("mongoose");
const ExcelJS = require("exceljs");
const { MongoMemoryServer } = require("mongodb-memory-server");

const app = require("../src/app");
const User = require("../src/models/User");
const Grade = require("../src/models/Grade");
const Class = require("../src/models/Class");
const Subject = require("../src/models/Subject");
const TeachingAssignment = require("../src/models/TeachingAssignment");
const Question = require("../src/models/Question");
const { hashPassword } = require("../src/utils/password");
const {
  validateQuestionRow,
  parseCorrectAnswer,
  TEMPLATE_HEADERS,
} = require("../src/services/questionImport.service");

/** Tạo buffer .xlsx từ mảng dòng (dòng đầu tiên là tiêu đề) */
const buildXlsx = async (rows) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("CauHoi");
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
};

const row = (chapter, difficulty, content, options, answer, explanation = "") => {
  const opts = [...options];
  while (opts.length < 6) opts.push("");
  return ["single_choice", 1, chapter, difficulty, content, ...opts, answer, explanation];
};

describe("Question Import - validateQuestionRow (unit)", () => {
  const toObj = (values) =>
    TEMPLATE_HEADERS.reduce((acc, h, i) => ({ ...acc, [h]: values[i] ?? "" }), {});

  it("parseCorrectAnswer chấp nhận A–F và 1–6, từ chối giá trị khác", () => {
    expect(parseCorrectAnswer("a")).toBe(0);
    expect(parseCorrectAnswer("D")).toBe(3);
    expect(parseCorrectAnswer("6")).toBe(5);
    expect(parseCorrectAnswer("G")).toBeNull();
    expect(parseCorrectAnswer("0")).toBeNull();
    expect(parseCorrectAnswer("")).toBeNull();
  });

  it("dòng hợp lệ: ánh xạ độ khó tiếng Việt và đáp án chữ cái", () => {
    const { errors, parsed } = validateQuestionRow(
      toObj(row("Chương 1", "Vận dụng cao", "Câu hỏi mẫu hợp lệ?", ["x", "y", "z"], "C", "Lời giải"))
    );
    expect(errors).toEqual([]);
    expect(parsed).toMatchObject({
      chapter: "Chương 1",
      difficulty: "van_dung_cao",
      options: ["x", "y", "z"],
      correctIndex: 2,
      explanation: "Lời giải",
    });
  });

  it("báo lỗi khi đáp án trỏ tới phương án trống, độ khó sai và phương án bị bỏ trống ở giữa", () => {
    const outOfRange = validateQuestionRow(toObj(row("C1", "Dễ", "Câu hỏi?", ["a", "b"], "D")));
    expect(outOfRange.errors.join(" ")).toMatch(/không tương ứng/);

    const badDiff = validateQuestionRow(toObj(row("C1", "Siêu khó", "Câu hỏi?", ["a", "b"], "A")));
    expect(badDiff.errors.join(" ")).toMatch(/Độ khó/);

    const gap = validateQuestionRow(toObj(row("C1", "Dễ", "Câu hỏi?", ["a", "", "c"], "A")));
    expect(gap.errors.join(" ")).toMatch(/Phương án B bị bỏ trống/);
  });
});

describe("Question Import API (Real JWT, mongodb-memory-server)", () => {
  let mongoServer;
  let teacherToken;
  let otherTeacherToken;
  let teacher;
  let mathSubject;
  let physicsSubject;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });

    const pass = ["QImport", "Pass", "123"].join("");
    const pw = await hashPassword(pass);
    teacher = await User.create({
      fullName: "Giáo viên Toán Import",
      email: "gv.import@edulms.test",
      userCode: "GV_IMP_01",
      password: pw,
      role: "teacher",
      isActivated: true,
    });
    await User.create({
      fullName: "Giáo viên Khác",
      email: "gv.other@edulms.test",
      userCode: "GV_IMP_02",
      password: pw,
      role: "teacher",
      isActivated: true,
    });

    const grade = await Grade.create({ level: 10, name: "Khối 10" });
    const cls = await Class.create({ name: "10A1", grade: grade._id, academicYear: "2025-2026" });
    mathSubject = await Subject.create({ name: "Toán học", code: "TOAN_IMP", gradeLevel: 10 });
    physicsSubject = await Subject.create({ name: "Vật lí", code: "LY_IMP", gradeLevel: 10 });
    await TeachingAssignment.create({
      class: cls._id,
      subject: mathSubject._id,
      teacher: teacher._id,
      academicYear: "2025-2026",
    });

    const login = async (email) =>
      (await request(app).post("/api/v1/auth/login").send({ email, password: pass })).body.data.accessToken;
    teacherToken = await login("gv.import@edulms.test");
    otherTeacherToken = await login("gv.other@edulms.test");
  }, 90000);

  afterEach(async () => {
    await Question.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.disconnect().catch(() => {});
    if (mongoServer) await mongoServer.stop();
  });

  const sampleFile = () =>
    buildXlsx([
      TEMPLATE_HEADERS,
      row("Chương 1", "Dễ", "Câu hỏi số một?", ["1", "2", "3", "4"], "B", "Giải thích 1"),
      row("Chương 1", "medium", "Câu hỏi số hai?", ["Đúng", "Sai"], "1"),
      row("", "Khó", "Thiếu chương?", ["a", "b"], "A"),
      row("Chương 2", "Khó", "Câu hỏi số một?", ["x", "y"], "A"),
      row("Chương 2", "Khó", "Đáp án sai?", ["x", "y"], "E"),
      [],
    ]);

  it("GET /questions/import/template trả file .xlsx có đủ cột tiêu đề", async () => {
    const res = await request(app)
      .get("/api/v1/questions/import/template")
      .set("Authorization", `Bearer ${teacherToken}`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks = [];
        r.on("data", (c) => chunks.push(c));
        r.on("end", () => cb(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/spreadsheetml/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body);
    const headers = wb.worksheets[0].getRow(1).values.slice(1);
    expect(headers).toEqual(TEMPLATE_HEADERS);
  });

  it("dryRun=true chỉ kiểm tra, không ghi DB và trả đúng danh sách lỗi theo dòng", async () => {
    const res = await request(app)
      .post("/api/v1/questions/import")
      .set("Authorization", `Bearer ${teacherToken}`)
      .field("subject", mathSubject._id.toString())
      .field("dryRun", "true")
      .attach("file", await sampleFile(), "cau_hoi.xlsx");

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ dryRun: true, totalRows: 5, validCount: 2, errorCount: 3, successCount: 0 });
    expect(res.body.data.errors.map((e) => e.row)).toEqual([4, 5, 6]);
    expect(res.body.data.errors[1].messages.join(" ")).toMatch(/Trùng nội dung với dòng 2/);
    expect(await Question.countDocuments()).toBe(0);
  });

  it("import thật: lưu dòng hợp lệ với teacher = người import; import lại bị chặn trùng", async () => {
    const first = await request(app)
      .post("/api/v1/questions/import")
      .set("Authorization", `Bearer ${teacherToken}`)
      .field("subject", mathSubject._id.toString())
      .attach("file", await sampleFile(), "cau_hoi.xlsx");

    expect(first.status).toBe(201);
    expect(first.body.data.successCount).toBe(2);
    const saved = await Question.find({ subject: mathSubject._id }).sort({ createdAt: 1 }).lean();
    expect(saved).toHaveLength(2);
    expect(saved[0]).toMatchObject({ difficulty: "easy", correctIndex: 1, chapter: "Chương 1" });
    expect(saved[0].teacher.toString()).toBe(teacher._id.toString());

    const second = await request(app)
      .post("/api/v1/questions/import")
      .set("Authorization", `Bearer ${teacherToken}`)
      .field("subject", mathSubject._id.toString())
      .attach("file", await sampleFile(), "cau_hoi.xlsx");

    expect(second.status).toBe(201);
    expect(second.body.data.successCount).toBe(0);
    expect(second.body.data.errors[0].messages.join(" ")).toMatch(/đã tồn tại/);
    expect(await Question.countDocuments()).toBe(2);
  });

  it("từ chối giáo viên không được phân công môn học (403) và thiếu file (400)", async () => {
    const forbidden = await request(app)
      .post("/api/v1/questions/import")
      .set("Authorization", `Bearer ${otherTeacherToken}`)
      .field("subject", mathSubject._id.toString())
      .attach("file", await sampleFile(), "cau_hoi.xlsx");
    expect(forbidden.status).toBe(403);

    const wrongSubject = await request(app)
      .post("/api/v1/questions/import")
      .set("Authorization", `Bearer ${teacherToken}`)
      .field("subject", physicsSubject._id.toString())
      .attach("file", await sampleFile(), "cau_hoi.xlsx");
    expect(wrongSubject.status).toBe(403);

    const noFile = await request(app)
      .post("/api/v1/questions/import")
      .set("Authorization", `Bearer ${teacherToken}`)
      .field("subject", mathSubject._id.toString());
    expect(noFile.status).toBe(400);
    expect(await Question.countDocuments()).toBe(0);
  });

  it("từ chối file không phải .xlsx (400)", async () => {
    const res = await request(app)
      .post("/api/v1/questions/import")
      .set("Authorization", `Bearer ${teacherToken}`)
      .field("subject", mathSubject._id.toString())
      .attach("file", Buffer.from("a,b,c"), "cau_hoi.csv");
    expect(res.status).toBe(400);
  });
});

