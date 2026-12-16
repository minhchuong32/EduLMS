const os = require("os");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const app = require("../src/app");
const User = require("../src/models/User");
const Grade = require("../src/models/Grade");
const Class = require("../src/models/Class");
const ClassHistory = require("../src/models/ClassHistory");
const { hashPassword } = require("../src/utils/password");

describe("Student Class Assignment & ClassHistory Regression Tests (Real JWT)", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });
  }, 90000);

  afterEach(async () => {
    await Promise.all([
      ClassHistory.deleteMany({}),
      Class.deleteMany({}),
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

  const setupAdminAndGrade = async () => {
    const adminPass = ["AdmAssign", "Pass", "123"].join("");
    const pw = await hashPassword(adminPass);
    const admin = await User.create({
      fullName: "Admin Xếp Lớp",
      email: "admin.assign@edulms.test",
      userCode: "AD_ASG_01",
      password: pw,
      role: "admin",
      isActivated: true,
    });
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin.assign@edulms.test", password: adminPass });
    const grade = await Grade.create({ level: 10, name: "Khối 10" });
    return { admin, token: loginRes.body.data.accessToken, grade, pw };
  };

  it("POST /academic/classes/:id/students xếp học sinh vào lớp, ghi ClassHistory.changedBy đúng ID Admin và xử lý transfer + remove", async () => {
    const { admin, token, grade, pw } = await setupAdminAndGrade();

    const clsA1 = await Class.create({
      name: "10A1",
      grade: grade._id,
      academicYear: "2025-2026",
      capacity: 40,
    });
    const clsA2 = await Class.create({
      name: "10A2",
      grade: grade._id,
      academicYear: "2025-2026",
      capacity: 40,
    });
    const student = await User.create({
      fullName: "Nguyễn Văn Xếp Lớp",
      email: "hs.assign@edulms.test",
      userCode: "HS_ASG_01",
      password: pw,
      role: "student",
      isActivated: true,
    });

    // 1. Xếp học sinh vào lớp 10A1
    const assignRes = await request(app)
      .post(`/api/v1/academic/classes/${clsA1._id}/students`)
      .set("Authorization", `Bearer ${token}`)
      .send({ studentIds: [student._id.toString()], note: "Xếp đầu năm" });

    expect(assignRes.status).toBe(201);
    expect(assignRes.body.data.addedCount).toBe(1);

    const assignHistory = await ClassHistory.findOne({
      student: student._id,
      action: "ASSIGN",
    }).lean();
    expect(assignHistory).not.toBeNull();
    expect(assignHistory.changedBy.toString()).toBe(admin._id.toString());
    expect(assignHistory.toClass.toString()).toBe(clsA1._id.toString());

    // 2. Chuyển lớp sang 10A2
    const transferRes = await request(app)
      .post("/api/v1/academic/classes/transfer-student")
      .set("Authorization", `Bearer ${token}`)
      .send({
        studentId: student._id.toString(),
        fromClassId: clsA1._id.toString(),
        toClassId: clsA2._id.toString(),
        note: "Chuyển ban",
      });

    expect(transferRes.status).toBe(200);
    const transferHistory = await ClassHistory.findOne({
      student: student._id,
      action: "TRANSFER",
    }).lean();
    expect(transferHistory).not.toBeNull();
    expect(transferHistory.changedBy.toString()).toBe(admin._id.toString());
    expect(transferHistory.fromClass.toString()).toBe(clsA1._id.toString());
    expect(transferHistory.toClass.toString()).toBe(clsA2._id.toString());

    // 3. Xóa học sinh khỏi lớp 10A2
    const removeRes = await request(app)
      .delete(`/api/v1/academic/classes/${clsA2._id}/students/${student._id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ note: "Chuyển trường" });

    expect(removeRes.status).toBe(200);
    const removeHistory = await ClassHistory.findOne({
      student: student._id,
      action: "REMOVE",
    }).lean();
    expect(removeHistory).not.toBeNull();
    expect(removeHistory.changedBy.toString()).toBe(admin._id.toString());
    expect(removeHistory.fromClass.toString()).toBe(clsA2._id.toString());
  }, 15000);

  it("từ chối 400 khi học sinh đã thuộc lớp khác hoặc lớp vượt quá sĩ số tối đa (capacity)", async () => {
    const { token, grade, pw } = await setupAdminAndGrade();

    const clsFull = await Class.create({
      name: "10A3",
      grade: grade._id,
      academicYear: "2025-2026",
      capacity: 1,
    });
    const clsOther = await Class.create({
      name: "10A4",
      grade: grade._id,
      academicYear: "2025-2026",
      capacity: 5,
    });

    const st1 = await User.create({
      fullName: "HS 1",
      email: "hs1.cap@edulms.test",
      userCode: "HS_CAP_01",
      password: pw,
      role: "student",
      isActivated: true,
    });
    const st2 = await User.create({
      fullName: "HS 2",
      email: "hs2.cap@edulms.test",
      userCode: "HS_CAP_02",
      password: pw,
      role: "student",
      isActivated: true,
    });

    const firstAssign = await request(app)
      .post(`/api/v1/academic/classes/${clsFull._id}/students`)
      .set("Authorization", `Bearer ${token}`)
      .send({ studentId: st1._id.toString() });
    expect(firstAssign.status).toBe(201);

    // Học sinh đã thuộc lớp khác -> 400
    const alreadyAssigned = await request(app)
      .post(`/api/v1/academic/classes/${clsOther._id}/students`)
      .set("Authorization", `Bearer ${token}`)
      .send({ studentId: st1._id.toString() });
    expect(alreadyAssigned.status).toBe(400);

    // Lớp vượt quá capacity -> 400
    const overCapacity = await request(app)
      .post(`/api/v1/academic/classes/${clsFull._id}/students`)
      .set("Authorization", `Bearer ${token}`)
      .send({ studentId: st2._id.toString() });
    expect(overCapacity.status).toBe(400);
  }, 15000);
});

