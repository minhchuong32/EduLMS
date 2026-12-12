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
const GradeRecord = require("../src/models/GradeRecord");
const Assignment = require("../src/models/Assignment");
const Submission = require("../src/models/Submission");
const { hashPassword } = require("../src/utils/password");

describe("Admin Dashboard Statistics API (/api/v1/academic/admin-dashboard)", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });
  }, 90000);

  afterEach(async () => {
    await Promise.all([
      Submission.deleteMany({}),
      Assignment.deleteMany({}),
      GradeRecord.deleteMany({}),
      TeachingAssignment.deleteMany({}),
      Class.deleteMany({}),
      Subject.deleteMany({}),
      Grade.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect().catch(() => {});
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it("từ chối 401 khi chưa đăng nhập và 403 khi không phải admin", async () => {
    const unauth = await request(app).get("/api/v1/academic/admin-dashboard");
    expect(unauth.status).toBe(401);

    const pw = await hashPassword("StudentPass123");
    await User.create({
      fullName: "HS Test",
      email: "hs.admdash@edulms.test",
      userCode: "HS_ADM_01",
      password: pw,
      role: "student",
      isActivated: true,
    });
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "hs.admdash@edulms.test", password: "StudentPass123" });

    const forbidden = await request(app)
      .get("/api/v1/academic/admin-dashboard")
      .set("Authorization", `Bearer ${loginRes.body.data.accessToken}`);
    expect(forbidden.status).toBe(403);
  });

  it("trả về metric tổng quan, monthlyStats và classRankings theo điểm TB cho Admin", async () => {
    const pw = await hashPassword("AdminDash123");
    await User.create({
      fullName: "Admin Trường",
      email: "admin.dash@edulms.test",
      userCode: "AD_DASH_01",
      password: pw,
      role: "admin",
      isActivated: true,
    });
    const teacher = await User.create({
      fullName: "GVCN A",
      email: "gv.dash@edulms.test",
      userCode: "GV_DASH_01",
      password: pw,
      role: "teacher",
      isActivated: true,
    });
    const student = await User.create({
      fullName: "HS Giỏi",
      email: "hs2.admdash@edulms.test",
      userCode: "HS_ADM_02",
      password: pw,
      role: "student",
      isActivated: true,
    });

    const grade10 = await Grade.create({ level: 10, name: "Khối 10" });
    const subjectMath = await Subject.create({ name: "Toán", code: "TOAN_D" });
    const clsA1 = await Class.create({
      name: "10A1",
      grade: grade10._id,
      academicYear: "2025-2026",
      homeroomTeacher: teacher._id,
      currentStudents: 35,
    });
    const clsA2 = await Class.create({
      name: "10A2",
      grade: grade10._id,
      academicYear: "2025-2026",
      currentStudents: 32,
    });

    const ta1 = await TeachingAssignment.create({
      class: clsA1._id,
      subject: subjectMath._id,
      teacher: teacher._id,
      academicYear: "2025-2026",
    });
    const ta2 = await TeachingAssignment.create({
      class: clsA2._id,
      subject: subjectMath._id,
      teacher: teacher._id,
      academicYear: "2025-2026",
    });

    await GradeRecord.create([
      { student: student._id, teachingAssignment: ta1._id, semester: "HK1", gradeType: "final", value: 9, weight: 3 },
      { student: student._id, teachingAssignment: ta2._id, semester: "HK1", gradeType: "final", value: 7, weight: 3 },
    ]);

    const assign = await Assignment.create({
      teachingAssignment: ta1._id,
      title: "Bài tập tháng",
      dueDate: new Date(Date.now() + 86400000),
    });
    await Submission.create({
      assignment: assign._id,
      student: student._id,
      fileUrl: "https://example.com/sub.pdf",
      isLate: false,
      submittedAt: new Date(),
    });

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin.dash@edulms.test", password: "AdminDash123" });

    const res = await request(app)
      .get("/api/v1/academic/admin-dashboard")
      .set("Authorization", `Bearer ${loginRes.body.data.accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.overview).toMatchObject({
      totalUsers: 3,
      totalTeachers: 1,
      totalStudents: 1,
      activeClasses: 2,
      totalAssignments: 1,
      schoolAverage: 8,
    });
    expect(res.body.data.classRankings).toHaveLength(2);
    expect(res.body.data.classRankings[0]).toMatchObject({
      rank: 1,
      className: "10A1",
      averageScore: 9,
    });
    expect(res.body.data.monthlyStats.length).toBeGreaterThanOrEqual(1);
  }, 15000);
});

