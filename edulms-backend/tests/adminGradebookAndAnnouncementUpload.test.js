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
const { generateAccessToken } = require("../src/utils/jwt");

jest.setTimeout(30000);

let mongoServer;
let adminToken;
let teacherToken;
let studentToken;
let grade10;
let class2025;
let class2024;
let subjectMath;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });

  const [admin, teacher, student] = await User.create([
    {
      userCode: "AD_GB_01",
      email: "admin.gb@edulms.test",
      password: "Password123!",
      fullName: "Admin Sổ Điểm",
      role: "admin",
      isActivated: true,
    },
    {
      userCode: "GV_GB_01",
      email: "teacher.gb@edulms.test",
      password: "Password123!",
      fullName: "Giáo viên Toán",
      role: "teacher",
      isActivated: true,
    },
    {
      userCode: "HS_GB_01",
      email: "student.gb@edulms.test",
      password: "Password123!",
      fullName: "Nguyễn Văn Minh",
      role: "student",
      isActivated: true,
    },
  ]);

  adminToken = generateAccessToken({ userId: admin._id, role: "admin" });
  teacherToken = generateAccessToken({ userId: teacher._id, role: "teacher" });
  studentToken = generateAccessToken({ userId: student._id, role: "student" });

  grade10 = await Grade.create({ name: "Khối 10", level: 10 });
  subjectMath = await Subject.create({ name: "Toán học", code: "TOAN_GB" });

  class2024 = await Class.create({
    name: "10A1",
    grade: grade10._id,
    academicYear: "2024-2025",
    capacity: 40,
  });
  class2025 = await Class.create({
    name: "11A1",
    grade: grade10._id,
    academicYear: "2025-2026",
    capacity: 40,
  });

  const ta2024 = await TeachingAssignment.create({
    teacher: teacher._id,
    class: class2024._id,
    subject: subjectMath._id,
    academicYear: "2024-2025",
    semester: "HK1",
  });
  const ta2025 = await TeachingAssignment.create({
    teacher: teacher._id,
    class: class2025._id,
    subject: subjectMath._id,
    academicYear: "2025-2026",
    semester: "HK1",
  });

  await GradeRecord.create([
    {
      student: student._id,
      teachingAssignment: ta2024._id,
      semester: "HK1",
      gradeType: "midterm",
      value: 7.0,
      weight: 2,
    },
    {
      student: student._id,
      teachingAssignment: ta2024._id,
      semester: "HK1",
      gradeType: "final",
      value: 8.0,
      weight: 3,
    },
    {
      student: student._id,
      teachingAssignment: ta2025._id,
      semester: "HK1",
      gradeType: "midterm",
      value: 9.0,
      weight: 2,
    },
    {
      student: student._id,
      teachingAssignment: ta2025._id,
      semester: "HK1",
      gradeType: "final",
      value: 10.0,
      weight: 3,
    },
    {
      student: student._id,
      teachingAssignment: ta2025._id,
      semester: "HK2",
      gradeType: "midterm",
      value: 8.0,
      weight: 2,
    },
    {
      student: student._id,
      teachingAssignment: ta2025._id,
      semester: "HK2",
      gradeType: "final",
      value: 9.0,
      weight: 3,
    },
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe("Admin Gradebook by Academic Year & Announcement Upload Validation", () => {
  it("chặn non-admin (403) và chưa đăng nhập (401) gọi GET /api/v1/gradebook/admin/overview", async () => {
    const unauth = await request(app).get("/api/v1/gradebook/admin/overview");
    expect(unauth.status).toBe(401);

    const teacherRes = await request(app)
      .get("/api/v1/gradebook/admin/overview")
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(teacherRes.status).toBe(403);

    const studentRes = await request(app)
      .get("/api/v1/gradebook/admin/overview")
      .set("Authorization", `Bearer ${studentToken}`);
    expect(studentRes.status).toBe(403);
  });

  it("Admin lọc sổ điểm theo từng năm học và trả về ĐTB, điểm thành phần, danh sách năm học", async () => {
    const res2024 = await request(app)
      .get("/api/v1/gradebook/admin/overview?academicYear=2024-2025")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res2024.status).toBe(200);
    expect(res2024.body.success).toBe(true);
    expect(res2024.body.data.availableAcademicYears).toEqual(
      expect.arrayContaining(["2025-2026", "2024-2025"])
    );
    expect(res2024.body.data.rows).toHaveLength(1);
    expect(res2024.body.data.rows[0].academicYear).toBe("2024-2025");
    // (7*2 + 8*3) / 5 = 38 / 5 = 7.6
    expect(res2024.body.data.rows[0].average).toBe(7.6);
    expect(res2024.body.data.rows[0].components.midterm).toEqual([7]);
    expect(res2024.body.data.rows[0].components.final).toEqual([8]);

    const res2025 = await request(app)
      .get(
        `/api/v1/gradebook/admin/overview?academicYear=2025-2026&semester=HK1&gradeId=${grade10._id}&subjectId=${subjectMath._id}`
      )
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res2025.status).toBe(200);
    expect(res2025.body.data.rows).toHaveLength(1);
    // (9*2 + 10*3) / 5 = 48 / 5 = 9.6
    expect(res2025.body.data.rows[0].average).toBe(9.6);
  });

  it("Admin xem danh sách học sinh toàn trường (1 hàng/HS) với điểm cả năm và chi tiết từng môn (RBAC 403 cho non-admin)", async () => {
    const teacherDenied = await request(app)
      .get("/api/v1/gradebook/admin/students")
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(teacherDenied.status).toBe(403);

    // Năm học 2024-2025 chỉ có HK1 -> yearAverage phải là null (không suy diễn)
    const list2024 = await request(app)
      .get("/api/v1/gradebook/admin/students?academicYear=2024-2025")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(list2024.status).toBe(200);
    expect(list2024.body.data.students).toHaveLength(1);
    expect(list2024.body.data.students[0].hk1Average).toBe(7.6);
    expect(list2024.body.data.students[0].hk2Average).toBeNull();
    expect(list2024.body.data.students[0].yearAverage).toBeNull();

    // Năm học 2025-2026 có đủ HK1 (9.6) & HK2 ((8*2+9*3)/5 = 8.6) -> ĐTB cả năm = (9.6 + 2*8.6)/3 = 8.93
    const list2025 = await request(app)
      .get("/api/v1/gradebook/admin/students?academicYear=2025-2026")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(list2025.status).toBe(200);
    expect(list2025.body.data.students).toHaveLength(1);
    const stRow = list2025.body.data.students[0];
    expect(stRow.hk1Average).toBe(9.6);
    expect(stRow.hk2Average).toBe(8.6);
    expect(stRow.yearAverage).toBe(8.93);
    expect(stRow.academicPerformance).toBe("Giỏi");

    // Chi tiết bảng điểm tổng thể của học sinh đó
    const detailRes = await request(app)
      .get(`/api/v1/gradebook/admin/students/${stRow.student._id}?academicYear=2025-2026`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.subjects).toHaveLength(1);
    expect(detailRes.body.data.subjects[0].hk1Average).toBe(9.6);
    expect(detailRes.body.data.subjects[0].hk2Average).toBe(8.6);
    expect(detailRes.body.data.subjects[0].yearAverage).toBe(8.93);
    expect(detailRes.body.data.summary.yearAverage).toBe(8.93);

    // Non-admin không được xem chi tiết bảng điểm học sinh
    const studentDenied = await request(app)
      .get(`/api/v1/gradebook/admin/students/${stRow.student._id}`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(studentDenied.status).toBe(403);
  });

  it("POST /api/v1/upload/announcement chặn Student (403), chặn sai định dạng/giả mạo PDF (415) và chặn tệp >= 10MB (413)", async () => {
    const studentRes = await request(app)
      .post("/api/v1/upload/announcement")
      .set("Authorization", `Bearer ${studentToken}`)
      .attach("file", Buffer.from("%PDF-1.4\nhello"), {
        filename: "test.pdf",
        contentType: "application/pdf",
      });
    expect(studentRes.status).toBe(403);

    // Sai định dạng (.txt không nằm trong .pdf/.doc/.docx)
    const wrongExt = await request(app)
      .post("/api/v1/upload/announcement")
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", Buffer.from("plain text"), {
        filename: "notes.txt",
        contentType: "text/plain",
      });
    expect(wrongExt.status).toBe(415);

    // Giả mạo .pdf bằng nội dung MZ (EXE)
    const spoofedPdf = await request(app)
      .post("/api/v1/upload/announcement")
      .set("Authorization", `Bearer ${teacherToken}`)
      .attach("file", Buffer.from("MZ\x90\x00fake-exe"), {
        filename: "malware.pdf",
        contentType: "application/pdf",
      });
    expect(spoofedPdf.status).toBe(415);

    // Dung lượng đúng 10MB (vi phạm điều kiện < 10MB)
    const exact10Mb = Buffer.alloc(10 * 1024 * 1024);
    Buffer.from("%PDF-1.4\n").copy(exact10Mb);
    const tooLarge = await request(app)
      .post("/api/v1/upload/announcement")
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", exact10Mb, {
        filename: "huge.pdf",
        contentType: "application/pdf",
      });
    expect(tooLarge.status).toBe(413);
  });
});

