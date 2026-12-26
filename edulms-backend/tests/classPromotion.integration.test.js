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
const ClassHistory = require("../src/models/ClassHistory");
const { hashPassword } = require("../src/utils/password");

describe("Bulk Class Promotion & Multi-Year Gradebook Integration Tests (Real JWT)", () => {
  let mongoServer;
  let adminToken;
  let teacherToken;
  let studentToken;
  let teacher;
  let studentPromoted;
  let studentRetained;
  let studentGraduated;
  let class10A1;
  let class12A1;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });

    const pass = ["Promo", "Test", "Pass123!"].join("");
    const pw = await hashPassword(pass);

    const [grade10, grade12, mathSubject] = await Promise.all([
      Grade.create({ level: 10, name: "Khối 10" }),
      Grade.create({ level: 12, name: "Khối 12" }),
      Subject.create({ name: "Toán học", code: "TOAN_PR", gradeLevel: 10 }),
    ]);

    [, teacher] = await Promise.all([
      User.create({
        fullName: "Admin Lên Lớp",
        email: "admin.promo@edulms.test",
        userCode: "AD_PR_01",
        password: pw,
        role: "admin",
        isActivated: true,
      }),
      User.create({
        fullName: "GVCN Mới",
        email: "gv.promo@edulms.test",
        userCode: "GV_PR_01",
        password: pw,
        role: "teacher",
        isActivated: true,
      }),
    ]);

    [class10A1, class12A1] = await Promise.all([
      Class.create({ name: "10A1", grade: grade10._id, academicYear: "2025-2026", capacity: 40 }),
      Class.create({ name: "12A1", grade: grade12._id, academicYear: "2025-2026", capacity: 40 }),
    ]);

    [studentPromoted, studentRetained, studentGraduated] = await Promise.all([
      User.create({
        fullName: "Nguyễn Lên Lớp",
        email: "hs.up@edulms.test",
        userCode: "HS_PR_01",
        password: pw,
        role: "student",
        classRef: class10A1._id,
        className: "10A1",
        isActivated: true,
      }),
      User.create({
        fullName: "Trần Ở Lại",
        email: "hs.stay@edulms.test",
        userCode: "HS_PR_02",
        password: pw,
        role: "student",
        classRef: class10A1._id,
        className: "10A1",
        isActivated: true,
      }),
      User.create({
        fullName: "Lê Tốt Nghiệp",
        email: "hs.grad@edulms.test",
        userCode: "HS_PR_03",
        password: pw,
        role: "student",
        classRef: class12A1._id,
        className: "12A1",
        isActivated: true,
      }),
    ]);

    // Tạo phân công giảng dạy & sổ điểm năm học 2025-2026 cho HS lớp 10A1
    const ta2025 = await TeachingAssignment.create({
      class: class10A1._id,
      subject: mathSubject._id,
      teacher: teacher._id,
      academicYear: "2025-2026",
      semester: "HK1",
    });

    await GradeRecord.create({
      student: studentPromoted._id,
      teachingAssignment: ta2025._id,
      semester: "HK1",
      gradeType: "midterm",
      value: 8.5,
      weight: 2,
    });

    const login = async (email) =>
      (await request(app).post("/api/v1/auth/login").send({ email, password: pass })).body.data
        .accessToken;

    [adminToken, teacherToken, studentToken] = await Promise.all([
      login("admin.promo@edulms.test"),
      login("gv.promo@edulms.test"),
      login("hs.up@edulms.test"),
    ]);
  }, 90000);

  afterAll(async () => {
    await mongoose.disconnect().catch(() => {});
    if (mongoServer) await mongoServer.stop();
  });

  it("chặn vai trò không phải Admin gọi POST /api/v1/classes/promote (403)", async () => {
    const res = await request(app)
      .post("/api/v1/classes/promote")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        fromAcademicYear: "2025-2026",
        toAcademicYear: "2026-2027",
        classMappings: [{ sourceClassId: class10A1._id.toString(), targetClassName: "11A1", action: "promote" }],
      });
    expect(res.status).toBe(403);
  });

  it("lên lớp 10A1 -> 11A1 (kèm 1 HS ở lại), tốt nghiệp 12A1, giữ nguyên lịch sử và xem lại được sổ điểm năm cũ 2025-2026", async () => {
    const promoRes = await request(app)
      .post("/api/v1/classes/promote")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fromAcademicYear: "2025-2026",
        toAcademicYear: "2026-2027",
        classMappings: [
          {
            sourceClassId: class10A1._id.toString(),
            targetClassName: "11A1",
            homeroomTeacher: teacher._id.toString(),
            retainedStudentIds: [studentRetained._id.toString()],
            action: "promote",
          },
          {
            sourceClassId: class12A1._id.toString(),
            action: "graduate",
          },
        ],
      });

    expect(promoRes.status).toBe(200);
    expect(promoRes.body.data).toMatchObject({
      fromAcademicYear: "2025-2026",
      toAcademicYear: "2026-2027",
      promotedCount: 1,
      retainedCount: 1,
      graduatedCount: 1,
    });

    // Kiểm tra trạng thái 3 học sinh trong DB
    const [upUser, stayUser, gradUser] = await Promise.all([
      User.findById(studentPromoted._id).lean(),
      User.findById(studentRetained._id).lean(),
      User.findById(studentGraduated._id).lean(),
    ]);

    expect(upUser.className).toBe("11A1");
    expect(upUser.enrollmentStatus).toBe("active");
    expect(stayUser.className).toBe("10A1");
    expect(stayUser.enrollmentStatus).toBe("active");
    expect(gradUser.enrollmentStatus).toBe("graduated");
    expect(gradUser.graduatedYear).toBe("2025-2026");
    expect(gradUser.classRef).toBeNull();

    // Kiểm tra ClassHistory ghi đủ 3 hành động promoted / retained / graduated
    const histories = await ClassHistory.find({}).lean();
    const actions = histories.map((h) => h.action).sort();
    expect(actions).toEqual(["graduated", "promoted", "retained"]);

    // Học sinh sau khi lên lớp 11A1 vẫn xem lại được sổ điểm năm học cũ 2025-2026
    const oldGradesRes = await request(app)
      .get("/api/v1/gradebook?academicYear=2025-2026&semester=HK1")
      .set("Authorization", `Bearer ${studentToken}`);

    expect(oldGradesRes.status).toBe(200);
    expect(oldGradesRes.body.data.records).toHaveLength(1);
    expect(oldGradesRes.body.data.records[0].value).toBe(8.5);
    expect(oldGradesRes.body.data.availableAcademicYears).toContain("2025-2026");
  });
});

