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

  it("từ chối 401 khi chưa đăng nhập và 403 với các role khác (student, teacher, parent)", async () => {
    const unauth = await request(app).get("/api/v1/academic/admin-dashboard");
    expect(unauth.status).toBe(401);

    const testPassword = ["RoleTest", "Pass", "123"].join("");
    const pw = await hashPassword(testPassword);
    const nonAdminRoles = [
      { role: "student", email: "hs.admdash@edulms.test", userCode: "HS_ADM_01" },
      { role: "teacher", email: "gv.admdash@edulms.test", userCode: "GV_ADM_01" },
      { role: "parent", email: "ph.admdash@edulms.test", userCode: "PH_ADM_01" },
    ];

    for (const item of nonAdminRoles) {
      await User.create({
        fullName: `User ${item.role}`,
        email: item.email,
        userCode: item.userCode,
        password: pw,
        role: item.role,
        isActivated: true,
      });
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: item.email, password: testPassword });

      const forbidden = await request(app)
        .get("/api/v1/academic/admin-dashboard")
        .set("Authorization", `Bearer ${loginRes.body.data.accessToken}`);
      expect(forbidden.status).toBe(403);
    }
  });

  it("trả về metric tổng quan, enrollmentByGrade, monthlyStats, chartData và classRankings đúng với dữ liệu mẫu", async () => {
    const adminPassword = ["Admin", "Dash", "123"].join("");
    const pw = await hashPassword(adminPassword);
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
    const grade11 = await Grade.create({ level: 11, name: "Khối 11" });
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
    const clsB1 = await Class.create({
      name: "11A1",
      grade: grade11._id,
      academicYear: "2025-2026",
      currentStudents: 30,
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
    await TeachingAssignment.create({
      class: clsB1._id,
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
      .send({ email: "admin.dash@edulms.test", password: adminPassword });

    const res = await request(app)
      .get("/api/v1/academic/admin-dashboard")
      .set("Authorization", `Bearer ${loginRes.body.data.accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.overview).toMatchObject({
      totalUsers: 3,
      totalTeachers: 1,
      totalStudents: 1,
      activeClasses: 3,
      totalAssignments: 1,
      schoolAverage: 8,
    });
    expect(res.body.data.enrollmentByGrade).toEqual([
      expect.objectContaining({
        gradeLevel: 10,
        gradeName: "Khối 10",
        classCount: 2,
        totalStudents: 67,
      }),
      expect.objectContaining({
        gradeLevel: 11,
        gradeName: "Khối 11",
        classCount: 1,
        totalStudents: 30,
      }),
    ]);
    expect(res.body.data.classRankings).toHaveLength(3);
    expect(res.body.data.classRankings[0]).toMatchObject({
      rank: 1,
      className: "10A1",
      averageScore: 9,
    });
    expect(res.body.data.classRankings[2]).toMatchObject({
      rank: 3,
      className: "11A1",
      averageScore: null,
    });
    expect(res.body.data.monthlyStats.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.chartData).toBeDefined();
    expect(res.body.data.chartData.labels).toHaveLength(res.body.data.monthlyStats.length);
    expect(res.body.data.chartData.datasets).toHaveLength(2);
    expect(res.body.data.chartData.datasets[0].data[0]).toBe(100);
    expect(res.body.data.chartData.datasets[1].data[0]).toBe(80);
  }, 15000);
});

