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
const Announcement = require("../src/models/Announcement");
const AnnouncementRecipient = require("../src/models/AnnouncementRecipient");
const { hashPassword } = require("../src/utils/password");

describe("Announcements API Integration Tests (Real JWT)", () => {
  let mongoServer;
  let adminToken;
  let teacherToken;
  let student1Token;
  let parent1Token;
  let classA1;
  let classA2;
  let student1;
  let student2;
  let parent1;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });

    const pass = ["Ann", "Test", "Pass123!"].join("");
    const pw = await hashPassword(pass);

    const [grade10, subject] = await Promise.all([
      Grade.create({ level: 10, name: "Khối 10" }),
      Subject.create({ name: "Toán học", code: "TOAN_ANN", gradeLevel: 10 }),
    ]);

    const [, teacher] = await Promise.all([
      User.create({
        fullName: "Admin Thông Báo",
        email: "admin.ann@edulms.test",
        userCode: "AD_AN_01",
        password: pw,
        role: "admin",
        isActivated: true,
      }),
      User.create({
        fullName: "GV Lớp 10A1",
        email: "gv.ann@edulms.test",
        userCode: "GV_AN_01",
        password: pw,
        role: "teacher",
        isActivated: true,
      }),
    ]);

    [classA1, classA2] = await Promise.all([
      Class.create({
        name: "10A1",
        grade: grade10._id,
        academicYear: "2025-2026",
        homeroomTeacher: teacher._id,
      }),
      Class.create({
        name: "10A2",
        grade: grade10._id,
        academicYear: "2025-2026",
      }),
    ]);

    await TeachingAssignment.create({
      class: classA1._id,
      subject: subject._id,
      teacher: teacher._id,
      academicYear: "2025-2026",
      semester: "HK1",
    });

    [student1, student2] = await Promise.all([
      User.create({
        fullName: "HS Lớp 10A1",
        email: "hs1.ann@edulms.test",
        userCode: "HS_AN_01",
        password: pw,
        role: "student",
        classRef: classA1._id,
        className: "10A1",
        isActivated: true,
      }),
      User.create({
        fullName: "HS Lớp 10A2",
        email: "hs2.ann@edulms.test",
        userCode: "HS_AN_02",
        password: pw,
        role: "student",
        classRef: classA2._id,
        className: "10A2",
        isActivated: true,
      }),
    ]);

    parent1 = await User.create({
      fullName: "PH của HS1",
      email: "ph1.ann@edulms.test",
      userCode: "PH_AN_01",
      password: pw,
      role: "parent",
      childrenRefs: [student1._id],
      isActivated: true,
    });

    const login = async (email) =>
      (await request(app).post("/api/v1/auth/login").send({ email, password: pass })).body.data
        .accessToken;

    [adminToken, teacherToken, student1Token, parent1Token] = await Promise.all([
      login("admin.ann@edulms.test"),
      login("gv.ann@edulms.test"),
      login("hs1.ann@edulms.test"),
      login("ph1.ann@edulms.test"),
    ]);
  }, 90000);

  afterEach(async () => {
    await Promise.all([
      AnnouncementRecipient.deleteMany({}),
      Announcement.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect().catch(() => {});
    if (mongoServer) await mongoServer.stop();
  });

  it("chặn Student/Parent tạo thông báo (403) và chặn Teacher gửi sang lớp không phụ trách hoặc cá nhân ngoài lớp (403)", async () => {
    for (const token of [student1Token, parent1Token]) {
      const res = await request(app)
        .post("/api/v1/announcements")
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "Thử", content: "Nội dung", targetScope: "system" });
      expect(res.status).toBe(403);
    }

    // Teacher cố gửi toàn hệ thống -> 403
    const sysRes = await request(app)
      .post("/api/v1/announcements")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ title: "Toàn trường", content: "Nội dung", targetScope: "system" });
    expect(sysRes.status).toBe(403);

    // Teacher cố gửi sang lớp 10A2 không được phân công -> 403
    const otherClassRes = await request(app)
      .post("/api/v1/announcements")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        title: "Gửi nhầm lớp",
        content: "Nội dung",
        targetScope: "class_students",
        classId: classA2._id.toString(),
      });
    expect(otherClassRes.status).toBe(403);

    // Teacher gửi cá nhân chứa student2 (lớp 10A2) trong lớp 10A1 -> 403
    const outsideIndiv = await request(app)
      .post("/api/v1/announcements")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        title: "Gửi cá nhân ngoài lớp",
        content: "Nội dung",
        targetScope: "individuals",
        classId: classA1._id.toString(),
        targetRecipientIds: [student2._id.toString()],
      });
    expect(outsideIndiv.status).toBe(403);
  });

  it("Admin gửi theo vai trò (lọc XSS), chỉnh sửa gắn editedAt, Student/Parent nhận & đánh dấu đã đọc, và thu hồi thông báo", async () => {
    const createRes = await request(app)
      .post("/api/v1/announcements")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Lịch nghỉ lễ <script>alert(1)</script>",
        content: "Toàn thể học sinh và phụ huynh nghỉ lễ. <iframe src='evil'></iframe>",
        priority: "important",
        isPinned: true,
        status: "sent",
        targetScope: "roles",
        targetRoles: ["student", "parent"],
      });

    expect(createRes.status).toBe(201);
    const annId = createRes.body.data._id;
    expect(createRes.body.data.title).not.toContain("<script>");
    expect(createRes.body.data.content).not.toContain("<iframe");
    expect(createRes.body.data.recipientCount).toBe(3); // student1, student2, parent1

    // Student1 kiểm tra badge chưa đọc = 1 và hộp thư lọc important
    const unreadBefore = await request(app)
      .get("/api/v1/announcements/unread-count")
      .set("Authorization", `Bearer ${student1Token}`);
    expect(unreadBefore.body.data.unreadCount).toBe(1);

    const inboxRes = await request(app)
      .get("/api/v1/announcements/inbox?filter=important&page=1&limit=10")
      .set("Authorization", `Bearer ${student1Token}`);
    expect(inboxRes.status).toBe(200);
    expect(inboxRes.body.data.announcements).toHaveLength(1);
    expect(inboxRes.body.data.announcements[0].isRead).toBe(false);

    // Student1 mở xem chi tiết -> tự động đánh dấu đã đọc
    const detailRes = await request(app)
      .get(`/api/v1/announcements/${annId}`)
      .set("Authorization", `Bearer ${student1Token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.isRead).toBe(true);

    const unreadAfter = await request(app)
      .get("/api/v1/announcements/unread-count")
      .set("Authorization", `Bearer ${student1Token}`);
    expect(unreadAfter.body.data.unreadCount).toBe(0);

    // Admin xem danh sách đã gửi & tỷ lệ đã đọc (1/3) + danh sách người nhận phân trang
    const sentRes = await request(app)
      .get("/api/v1/announcements/sent?page=1&limit=10")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(sentRes.status).toBe(200);
    expect(sentRes.body.data.announcements[0]).toMatchObject({
      readCount: 1,
      totalRecipients: 3,
    });

    const recRes = await request(app)
      .get(`/api/v1/announcements/${annId}/recipients?status=read&page=1&limit=10`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.recipients).toHaveLength(1);
    expect(recRes.body.data.summary).toMatchObject({
      totalRecipients: 3,
      readCount: 1,
      unreadCount: 2,
    });

    // Admin sửa thông báo đã gửi -> tự động gán editedAt
    const editRes = await request(app)
      .patch(`/api/v1/announcements/${annId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "Lịch nghỉ lễ (đã cập nhật)" });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.editedAt).not.toBeNull();

    // Admin thu hồi thông báo -> biến mất khỏi hộp thư phụ huynh
    const recallRes = await request(app)
      .delete(`/api/v1/announcements/${annId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(recallRes.status).toBe(200);

    const parentInbox = await request(app)
      .get("/api/v1/announcements/inbox")
      .set("Authorization", `Bearer ${parent1Token}`);
    expect(parentInbox.body.data.announcements).toHaveLength(0);
  });

  it("Teacher gửi lớp 10A1 cho cả HS & PH và hỗ trợ thông báo hẹn giờ (scheduled -> sent)", async () => {
    const pastTime = new Date(Date.now() - 60000).toISOString();
    const schedRes = await request(app)
      .post("/api/v1/announcements")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        title: "Họp phụ huynh lớp 10A1",
        content: "Kính mời quý phụ huynh và các em học sinh tham dự họp lớp.",
        status: "scheduled",
        scheduledAt: pastTime,
        targetScope: "class_both",
        classId: classA1._id.toString(),
      });

    expect(schedRes.status).toBe(201);
    expect(schedRes.body.data.status).toBe("scheduled");

    // Gọi xử lý thông báo hẹn giờ -> tự động phát hành cho student1 và parent1
    const procRes = await request(app)
      .post("/api/v1/announcements/process-scheduled")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(procRes.status).toBe(200);
    expect(procRes.body.data.dispatchedCount).toBe(1);

    const parentInbox = await request(app)
      .get("/api/v1/announcements/inbox")
      .set("Authorization", `Bearer ${parent1Token}`);
    expect(parentInbox.body.data.announcements).toHaveLength(1);
    expect(parentInbox.body.data.announcements[0].title).toBe("Họp phụ huynh lớp 10A1");
    expect(parentInbox.body.data.announcements[0].sender._id).toBeDefined();
    expect(parent1._id).toBeDefined();
  });
});

