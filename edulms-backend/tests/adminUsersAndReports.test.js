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

describe("Admin Users & Reports API (/api/v1/admin/users, /api/v1/admin/reports)", () => {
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

  const createAndLogin = async (role, email, userCode) => {
    const pass = ["AdmTest", "Pass", "123"].join("");
    const pw = await hashPassword(pass);
    const user = await User.create({
      fullName: `Test ${role}`,
      email,
      userCode,
      password: pw,
      role,
      isActivated: true,
    });
    const res = await request(app).post("/api/v1/auth/login").send({ email, password: pass });
    return { user, token: res.body.data.accessToken };
  };

  it("chặn 401 khi chưa đăng nhập và 403 với role không phải admin", async () => {
    expect((await request(app).get("/api/v1/admin/users")).status).toBe(401);
    expect((await request(app).get("/api/v1/admin/reports")).status).toBe(401);

    const { token } = await createAndLogin("teacher", "gv.adm@edulms.test", "GV_ADM_T1");
    expect(
      (
        await request(app)
          .get("/api/v1/admin/users")
          .set("Authorization", `Bearer ${token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get("/api/v1/admin/reports")
          .set("Authorization", `Bearer ${token}`)
      ).status
    ).toBe(403);
  });

  it("hỗ trợ CRUD người dùng, tìm kiếm/lọc, đặt lại mật khẩu tạm và chặn tự xóa chính mình", async () => {
    const { user: admin, token } = await createAndLogin(
      "admin",
      "admin.users@edulms.test",
      "AD_USR_01"
    );

    const createRes = await request(app)
      .post("/api/v1/admin/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fullName: "Nguyễn Văn Học",
        email: "nvh@edulms.test",
        userCode: "hs9001",
        role: "student",
        phone: "0912 345 678",
        className: "10A1",
      });

    expect(createRes.status).toBe(201);
    expect(createRes.headers["cache-control"]).toBe("no-store");
    expect(createRes.body.data.temporaryPassword).toHaveLength(12);
    expect(createRes.body.data.user.userCode).toBe("HS9001");
    expect(createRes.body.data.user.phone).toBe("0912345678");
    expect(createRes.body.data.user.password).toBeUndefined();

    const createdId = createRes.body.data.user._id;

    // Email / SĐT sai định dạng khi tạo bị từ chối 400
    const badEmailRes = await request(app)
      .post("/api/v1/admin/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fullName: "Sai Email",
        email: "khong-hop-le",
        userCode: "HS9099",
        role: "student",
      });
    expect(badEmailRes.status).toBe(400);

    const badPhoneRes = await request(app)
      .post("/api/v1/admin/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fullName: "Sai SĐT",
        email: "saisdt@edulms.test",
        userCode: "HS9098",
        role: "student",
        phone: "123abc",
      });
    expect(badPhoneRes.status).toBe(400);

    // Email / SĐT sai định dạng khi cập nhật bị từ chối 400
    const badUpdatePhoneRes = await request(app)
      .put(`/api/v1/admin/users/${createdId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ phone: "0912" });
    expect(badUpdatePhoneRes.status).toBe(400);

    // Trùng email/userCode trả 409
    const dupRes = await request(app)
      .post("/api/v1/admin/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        fullName: "Trùng",
        email: "nvh@edulms.test",
        userCode: "HS9002",
        role: "student",
      });
    expect(dupRes.status).toBe(409);

    // Lọc & tìm kiếm
    const listRes = await request(app)
      .get("/api/v1/admin/users?role=student&search=HS9001")
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.users).toHaveLength(1);
    expect(listRes.body.data.summary.total).toBe(2);

    // Cập nhật
    const updateRes = await request(app)
      .put(`/api/v1/admin/users/${createdId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ fullName: "Nguyễn Văn Học Cập Nhật", isActivated: true });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.user.isActivated).toBe(true);

    // Reset password
    const resetRes = await request(app)
      .post(`/api/v1/admin/users/${createdId}/reset-password`)
      .set("Authorization", `Bearer ${token}`);
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.temporaryPassword).toHaveLength(12);

    // Không thể tự xóa chính mình
    const selfDel = await request(app)
      .delete(`/api/v1/admin/users/${admin._id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(selfDel.status).toBe(400);

    // Xóa mềm
    const delRes = await request(app)
      .delete(`/api/v1/admin/users/${createdId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(delRes.status).toBe(200);
  });

  it("trả về dữ liệu báo cáo tổng hợp và xuất file CSV an toàn cho Admin", async () => {
    const { token } = await createAndLogin("admin", "admin.rep@edulms.test", "AD_REP_01");
    const pass = ["RepTest", "Pass", "123"].join("");
    const pw = await hashPassword(pass);

    const teacher = await User.create({
      fullName: "GVCN Báo Cáo",
      email: "gv.rep@edulms.test",
      userCode: "GV_REP_01",
      password: pw,
      role: "teacher",
      isActivated: true,
    });
    const student = await User.create({
      fullName: "HS Báo Cáo",
      email: "hs.rep@edulms.test",
      userCode: "HS_REP_01",
      password: pw,
      role: "student",
      isActivated: true,
    });

    const grade10 = await Grade.create({ level: 10, name: "Khối 10" });
    const subject = await Subject.create({ name: "Ngữ Văn", code: "VAN10" });
    const cls = await Class.create({
      name: "10A1",
      grade: grade10._id,
      academicYear: "2025-2026",
      homeroomTeacher: teacher._id,
      currentStudents: 40,
    });
    const ta = await TeachingAssignment.create({
      class: cls._id,
      subject: subject._id,
      teacher: teacher._id,
      academicYear: "2025-2026",
    });

    await GradeRecord.create({
      student: student._id,
      teachingAssignment: ta._id,
      semester: "HK1",
      gradeType: "midterm",
      value: 8.5,
      weight: 2,
    });

    const assign = await Assignment.create({
      teachingAssignment: ta._id,
      title: "Bài tập viết",
      dueDate: new Date(Date.now() + 86400000),
    });
    await Submission.create({
      assignment: assign._id,
      student: student._id,
      fileUrl: "https://example.com/bai.pdf",
      isLate: false,
      submittedAt: new Date(),
    });

    const repRes = await request(app)
      .get("/api/v1/admin/reports?academicYear=2025-2026")
      .set("Authorization", `Bearer ${token}`);
    expect(repRes.status).toBe(200);
    expect(repRes.body.data.overview).toMatchObject({
      totalStudents: 1,
      totalTeachers: 1,
      totalClasses: 1,
      totalAssignments: 1,
      totalSubmissions: 1,
      onTimeSubmissionRate: 100,
      schoolAverage: 8.5,
    });
    expect(repRes.body.data.subjectPerformance[0]).toMatchObject({
      subjectName: "Ngữ Văn",
      averageScore: 8.5,
      passRate: 100,
    });
    expect(repRes.body.data.classReports[0]).toMatchObject({
      className: "10A1",
      studentCount: 40,
      averageScore: 8.5,
    });

    const csvRes = await request(app)
      .get("/api/v1/admin/reports/export?academicYear=2025-2026")
      .set("Authorization", `Bearer ${token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.text).toContain("10A1");
    expect(csvRes.text).toContain("GVCN Báo Cáo");
  }, 15000);
});

