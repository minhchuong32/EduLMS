const path = require("path");
const crypto = require("crypto");
process.env.NODE_ENV = "test";
process.env.MONGO_URI = "mongodb://localhost:27017/edulms_e2e";
process.env.JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || crypto.randomBytes(32).toString("hex");
process.env.CLIENT_URL = "http://localhost:5173";

const beRoot = path.resolve(__dirname, "../edulms-backend");
const request = require(path.join(beRoot, "node_modules/supertest"));
const mongoose = require(path.join(beRoot, "node_modules/mongoose"));
const { MongoMemoryServer } = require(path.join(beRoot, "node_modules/mongodb-memory-server"));

const app = require(path.join(beRoot, "src/app"));
const User = require(path.join(beRoot, "src/models/User"));
const { hashPassword } = require(path.join(beRoot, "src/utils/password"));

(async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const results = [];
  const logStep = (flow, step, endpoint, res) => {
    results.push({
      flow,
      step,
      endpoint,
      status: res.status,
      pass: res.status >= 200 && res.status < 300,
    });
  };

  try {
    const adminPass = ["E2EAdmin", "Pass", "123"].join("");
    const teacherPass = ["E2ETeach", "Pass", "123"].join("");
    const studentPass = ["E2EStud", "Pass", "123"].join("");
    const parentPass = ["E2EParent", "Pass", "123"].join("");

    await User.create([
      { fullName: "Admin E2E", email: "admin.e2e@edulms.test", userCode: "AD_E2E", password: await hashPassword(adminPass), role: "admin", isActivated: true },
      { fullName: "Teacher E2E", email: "gv.e2e@edulms.test", userCode: "GV_E2E", password: await hashPassword(teacherPass), role: "teacher", isActivated: true },
      { fullName: "Parent E2E", email: "ph.e2e@edulms.test", userCode: "PH_E2E", password: await hashPassword(parentPass), role: "parent", isActivated: true },
    ]);

    const adminLogin = await request(app).post("/api/v1/auth/login").send({ email: "admin.e2e@edulms.test", password: adminPass });
    const adminToken = adminLogin.body.data.accessToken;
    const gvLogin = await request(app).post("/api/v1/auth/login").send({ email: "gv.e2e@edulms.test", password: teacherPass });
    const gvToken = gvLogin.body.data.accessToken;
    const phLogin = await request(app).post("/api/v1/auth/login").send({ email: "ph.e2e@edulms.test", password: parentPass });
    const phToken = phLogin.body.data.accessToken;

    // Flow A: Admin tạo user -> HS kích hoạt -> HS đăng nhập
    const createSt = await request(app).post("/api/v1/admin/users").set("Authorization", `Bearer ${adminToken}`).send({ fullName: "HS E2E", email: "hs.e2e@edulms.test", userCode: "HS_E2E", role: "student" });
    logStep("A", "Admin tạo tài khoản HS", "POST /api/v1/admin/users", createSt);
    const studentId = createSt.body.data.user._id;

    const actSt = await request(app).post("/api/v1/auth/activate").send({ userCode: "HS_E2E", email: "hs.e2e@edulms.test", password: studentPass });
    logStep("A", "HS kích hoạt tài khoản", "POST /api/v1/auth/activate", actSt);

    const hsLogin = await request(app).post("/api/v1/auth/login").send({ email: "hs.e2e@edulms.test", password: studentPass });
    logStep("A", "HS đăng nhập sau kích hoạt", "POST /api/v1/auth/login", hsLogin);
    const hsToken = hsLogin.body.data.accessToken;

    // Flow B: Admin tạo Khối, Môn, Lớp, Xếp lớp, Phân công, TKB
    const gRes = await request(app).post("/api/v1/academic/grades").set("Authorization", `Bearer ${adminToken}`).send({ level: 10, name: "Khối 10" });
    logStep("B", "Tạo Khối 10", "POST /api/v1/academic/grades", gRes);
    const sRes = await request(app).post("/api/v1/academic/subjects").set("Authorization", `Bearer ${adminToken}`).send({ name: "Toán E2E", code: "TOAN_E2E" });
    logStep("B", "Tạo Môn Toán", "POST /api/v1/academic/subjects", sRes);
    const cRes = await request(app).post("/api/v1/academic/classes").set("Authorization", `Bearer ${adminToken}`).send({ name: "10A1", grade: gRes.body.data._id, academicYear: "2025-2026" });
    logStep("B", "Tạo Lớp 10A1", "POST /api/v1/academic/classes", cRes);
    const classId = cRes.body.data._id;

    const addSt = await request(app).post(`/api/v1/academic/classes/${classId}/students`).set("Authorization", `Bearer ${adminToken}`).send({ studentIds: [studentId] });
    logStep("B", "Xếp HS vào lớp", `POST /api/v1/academic/classes/${classId}/students`, addSt);

    const taRes = await request(app).post("/api/v1/academic/assignments").set("Authorization", `Bearer ${adminToken}`).send({ class: classId, subject: sRes.body.data._id, teacher: gvLogin.body.data.user.id, academicYear: "2025-2026" });
    logStep("B", "Phân công giảng dạy", "POST /api/v1/academic/assignments", taRes);
    const taId = taRes.body.data._id;

    const ttRes = await request(app).post("/api/v1/timetables").set("Authorization", `Bearer ${adminToken}`).send({ teachingAssignment: taId, dayOfWeek: 2, period: 1, academicYear: "2025-2026", semester: "HK1" });
    logStep("B", "Lập Thời khóa biểu", "POST /api/v1/timetables", ttRes);

    // Flow C: GV đăng bài giảng -> HS xem
    const lRes = await request(app).post("/api/v1/lessons").set("Authorization", `Bearer ${gvToken}`).send({ teachingAssignment: taId, title: "Bài 1 E2E", contentType: "text", description: "Nội dung bài 1", order: 1 });
    logStep("C", "GV đăng bài giảng", "POST /api/v1/lessons", lRes);
    const lsView = await request(app).get(`/api/v1/lessons?teachingAssignment=${taId}`).set("Authorization", `Bearer ${hsToken}`);
    logStep("C", "HS xem bài giảng", "GET /api/v1/lessons", lsView);

    // Flow D: GV giao bài tập -> HS nộp (isLate) -> GV chấm
    const aRes = await request(app).post("/api/v1/assignments").set("Authorization", `Bearer ${gvToken}`).send({ teachingAssignment: taId, title: "Bài tập E2E", dueDate: new Date(Date.now() + 86400000).toISOString() });
    logStep("D", "GV giao bài tập", "POST /api/v1/assignments", aRes);
    const assignId = aRes.body.data._id;

    const subRes = await request(app).post("/api/v1/submissions").set("Authorization", `Bearer ${hsToken}`).send({ assignment: assignId, fileUrl: "https://example.com/bai.pdf" });
    logStep("D", "HS nộp bài tập", "POST /api/v1/submissions", subRes);
    const subId = subRes.body.data._id;

    const gradeSub = await request(app).patch(`/api/v1/submissions/${subId}/grade`).set("Authorization", `Bearer ${gvToken}`).send({ score: 9, feedback: "Tốt" });
    logStep("D", "GV chấm bài nộp", `PATCH /api/v1/submissions/${subId}/grade`, gradeSub);

    // Flow E: GV tạo câu hỏi + đề -> HS làm bài -> tự chấm
    const qRes = await request(app).post("/api/v1/questions").set("Authorization", `Bearer ${gvToken}`).send({ subject: sRes.body.data._id, chapter: "Chương 1", difficulty: "easy", content: "1+1=?", options: ["1", "2", "3", "4"], correctIndex: 1 });
    logStep("E", "GV tạo câu hỏi", "POST /api/v1/questions", qRes);
    const qId = qRes.body.data._id;

    const exRes = await request(app).post("/api/v1/exams/manual").set("Authorization", `Bearer ${gvToken}`).send({ teachingAssignment: taId, title: "Đề 15p E2E", duration: 15, questionIds: [qId], scoreWeight: 10 });
    logStep("E", "GV tạo đề kiểm tra", "POST /api/v1/exams/manual", exRes);
    const examId = exRes.body.data._id;

    const pubRes = await request(app).patch(`/api/v1/exams/${examId}/publish`).set("Authorization", `Bearer ${gvToken}`);
    logStep("E", "GV phát hành đề", `PATCH /api/v1/exams/${examId}/publish`, pubRes);

    const takeRes = await request(app).post(`/api/v1/exams/${examId}/submit`).set("Authorization", `Bearer ${hsToken}`).send({ answers: [{ questionId: qId, selectedIndex: 1 }], durationSpent: 10 });
    logStep("E", "HS nộp bài & tự chấm", `POST /api/v1/exams/${examId}/submit`, takeRes);

    // Flow F: GV nhập sổ điểm -> Liên kết PH -> HS & PH xem điểm + thông báo
    const grRes = await request(app).post("/api/v1/gradebook").set("Authorization", `Bearer ${gvToken}`).send({ student: studentId, teachingAssignment: taId, semester: "HK1", gradeType: "midterm", value: 8.5, weight: 2 });
    logStep("F", "GV nhập sổ điểm", "POST /api/v1/gradebook", grRes);

    const parentDoc = await User.findOne({ email: "ph.e2e@edulms.test" });
    const linkRes = await request(app).put(`/api/v1/admin/parents/${parentDoc._id}/children`).set("Authorization", `Bearer ${adminToken}`).send({ studentIds: [studentId], mode: "replace" });
    logStep("F", "Admin liên kết PH-HS", `PUT /api/v1/admin/parents/${parentDoc._id}/children`, linkRes);

    const hsGrades = await request(app).get("/api/v1/gradebook").set("Authorization", `Bearer ${hsToken}`);
    logStep("F", "HS xem sổ điểm", "GET /api/v1/gradebook", hsGrades);

    const phGrades = await request(app).get(`/api/v1/parent/children/${studentId}/grades`).set("Authorization", `Bearer ${phToken}`);
    logStep("F", "PH xem điểm con", `GET /api/v1/parent/children/${studentId}/grades`, phGrades);

    const hsNotif = await request(app).get("/api/v1/notifications").set("Authorization", `Bearer ${hsToken}`);
    logStep("F", "HS xem thông báo", "GET /api/v1/notifications", hsNotif);

    const passedCount = results.filter((r) => r.pass).length;
    console.log(JSON.stringify(results));
    console.log(`E2E SUMMARY: ${passedCount}/${results.length} steps passed across 6 flows (A-F)`);
    if (passedCount !== results.length) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect().catch(() => {});
    await mongo.stop();
  }
})();

