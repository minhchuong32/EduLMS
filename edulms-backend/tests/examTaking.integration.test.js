const os = require("os");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("../src/app");
const User = require("../src/models/User");
const Grade = require("../src/models/Grade");
const Subject = require("../src/models/Subject");
const Class = require("../src/models/Class");
const TeachingAssignment = require("../src/models/TeachingAssignment");
const Question = require("../src/models/Question");
const Exam = require("../src/models/Exam");
const { hashPassword } = require("../src/utils/password");

describe("Exam Taking Regression & Security Integration Tests (US 7.2)", () => {
  let mongoServer;
  let studentToken;
  let otherStudentToken;
  let examId;
  let qId;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });

    const pw = await hashPassword("ExamPass123!");
    const grade = await Grade.create({ level: 10, name: "Khối 10" });
    const subject = await Subject.create({ name: "Toán học", code: "TOAN10" });
    const class10A1 = await Class.create({ name: "10A1", grade: grade._id, academicYear: "2025-2026" });
    const class10A2 = await Class.create({ name: "10A2", grade: grade._id, academicYear: "2025-2026" });

    const teacher = await User.create({
      fullName: "GV Toán",
      email: "gv.exam@edulms.test",
      userCode: "GV_EX01",
      password: pw,
      role: "teacher",
      isActivated: true,
    });
    await User.create({
      fullName: "HS 10A1",
      email: "hs1.exam@edulms.test",
      userCode: "HS_EX01",
      password: pw,
      role: "student",
      classRef: class10A1._id,
      isActivated: true,
    });
    await User.create({
      fullName: "HS 10A2",
      email: "hs2.exam@edulms.test",
      userCode: "HS_EX02",
      password: pw,
      role: "student",
      classRef: class10A2._id,
      isActivated: true,
    });

    const ta = await TeachingAssignment.create({
      class: class10A1._id,
      subject: subject._id,
      teacher: teacher._id,
      academicYear: "2025-2026",
    });

    const q = await Question.create({
      subject: subject._id,
      chapter: "Chương 1",
      difficulty: "easy",
      content: "1 + 1 = ?",
      options: ["1", "2", "3", "4"],
      correctIndex: 1,
      explanation: "1 + 1 = 2",
      createdBy: teacher._id,
    });
    qId = q._id;

    const exam = await Exam.create({
      teachingAssignment: ta._id,
      title: "Kiểm tra 15p US 7.2",
      duration: 15,
      questionIds: [qId],
      scoreWeight: 10,
      teacher: teacher._id,
      status: "published",
      isPublished: true,
    });
    examId = exam._id;

    const l1 = await request(app).post("/api/v1/auth/login").send({ email: "hs1.exam@edulms.test", password: "ExamPass123!" });
    studentToken = l1.body.data.accessToken;
    const l2 = await request(app).post("/api/v1/auth/login").send({ email: "hs2.exam@edulms.test", password: "ExamPass123!" });
    otherStudentToken = l2.body.data.accessToken;
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  }, 30000);

  it("GET /api/v1/exams/server-time trả về 200 kèm serverTime (không bị nhầm với /:id)", async () => {
    const res = await request(app)
      .get("/api/v1/exams/server-time")
      .set("Authorization", `Bearer ${studentToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.data?.serverTime).toBe("number");
  });

  it("GET /api/v1/exams/:id không lộ correctIndex/explanation cho học sinh và trả 403 với học sinh lớp khác", async () => {
    const okRes = await request(app)
      .get(`/api/v1/exams/${examId}`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.questions[0].correctIndex).toBeUndefined();
    expect(okRes.body.data.questions[0].explanation).toBeUndefined();

    const forbiddenRes = await request(app)
      .get(`/api/v1/exams/${examId}`)
      .set("Authorization", `Bearer ${otherStudentToken}`);
    expect(forbiddenRes.status).toBe(403);
  });

  it("POST /api/v1/exams/:id/submit chấm điểm đúng và từ chối nộp lần hai", async () => {
    const submit1 = await request(app)
      .post(`/api/v1/exams/${examId}/submit`)
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ answers: [{ questionId: qId, selectedOption: 1 }], durationSpent: 30 });
    expect(submit1.status).toBe(201);
    expect(submit1.body.data.score).toBe(10);

    const submit2 = await request(app)
      .post(`/api/v1/exams/${examId}/submit`)
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ answers: [{ questionId: qId, selectedOption: 1 }], durationSpent: 35 });
    expect(submit2.status).toBeGreaterThanOrEqual(400);
  });
});

