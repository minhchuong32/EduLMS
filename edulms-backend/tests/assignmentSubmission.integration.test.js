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
const Assignment = require("../src/models/Assignment");
const Submission = require("../src/models/Submission");
const { hashPassword } = require("../src/utils/password");
const assignmentService = require("../src/services/assignment.service");
const submissionService = require("../src/services/submission.service");

describe("Assignment & Submission Integration Tests (mongodb-memory-server)", () => {
  let mongoServer;
  let teacherToken;
  let otherTeacherToken;
  let studentToken;
  let otherClassStudentToken;
  let teachingAssignmentDoc;

  describe("Submission.calculateIsLate unit tests", () => {
    it("tính đúng isLate theo mốc dueDate", () => {
      const due = new Date("2026-12-15T10:00:00.000Z");
      expect(Submission.calculateIsLate(new Date("2026-12-15T09:59:59.000Z"), due)).toBe(false);
      expect(Submission.calculateIsLate(due, due)).toBe(false);
      expect(Submission.calculateIsLate(new Date("2026-12-15T10:00:00.001Z"), due)).toBe(true);
      expect(Submission.calculateIsLate(new Date(), null)).toBe(false);
      expect(Submission.calculateIsLate(new Date(), "invalid-date")).toBe(false);
    });
  });

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });
    await Promise.all([
      User.syncIndexes(),
      Grade.syncIndexes(),
      Subject.syncIndexes(),
      Class.syncIndexes(),
      TeachingAssignment.syncIndexes(),
      Assignment.syncIndexes(),
      Submission.syncIndexes(),
    ]);
  }, 90000);

  beforeEach(async () => {
    const gradeDoc = await Grade.create({ level: 10, name: "Khối 10" });
    const subjectDoc = await Subject.create({ name: "Vật lý", code: "LY10" });
    const pw = await hashPassword("AssignPass123");

    const teacherUser = await User.create({
      fullName: "GV Lý",
      email: "gv.assign@edulms.test",
      userCode: "GV_AS_01",
      password: pw,
      role: "teacher",
      isActivated: true,
    });
    await User.create({
      fullName: "GV Khác",
      email: "gvother.assign@edulms.test",
      userCode: "GV_AS_02",
      password: pw,
      role: "teacher",
      isActivated: true,
    });
    const classDoc = await Class.create({
      name: "10A1",
      grade: gradeDoc._id,
      academicYear: "2025-2026",
      homeroomTeacher: teacherUser._id,
    });
    const otherClassDoc = await Class.create({
      name: "10A2",
      grade: gradeDoc._id,
      academicYear: "2025-2026",
    });

    await User.create({
      fullName: "HS Lớp 10A1",
      email: "hs1.assign@edulms.test",
      userCode: "HS_AS_01",
      password: pw,
      role: "student",
      classRef: classDoc._id,
      className: classDoc.name,
      isActivated: true,
    });
    await User.create({
      fullName: "HS Lớp 10A2",
      email: "hs2.assign@edulms.test",
      userCode: "HS_AS_02",
      password: pw,
      role: "student",
      classRef: otherClassDoc._id,
      className: otherClassDoc.name,
      isActivated: true,
    });

    teachingAssignmentDoc = await TeachingAssignment.create({
      class: classDoc._id,
      subject: subjectDoc._id,
      teacher: teacherUser._id,
      academicYear: "2025-2026",
    });

    const loginAs = async (email) => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email, password: "AssignPass123" });
      return res.body.data.accessToken;
    };

    teacherToken = await loginAs("gv.assign@edulms.test");
    otherTeacherToken = await loginAs("gvother.assign@edulms.test");
    studentToken = await loginAs("hs1.assign@edulms.test");
    otherClassStudentToken = await loginAs("hs2.assign@edulms.test");
  });

  afterEach(async () => {
    await Promise.all([
      Submission.deleteMany({}),
      Assignment.deleteMany({}),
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

  it("tạo bài tập, tính isLate tự động (đúng hạn & trễ hạn), chặn nộp khi khóa và chỉ GV phụ trách được chấm/sửa điểm", async () => {
    // 1. Giáo viên khác tạo bài tập trên phân công không thuộc mình -> 403
    const forbiddenCreate = await request(app)
      .post("/api/v1/assignments")
      .set("Authorization", `Bearer ${otherTeacherToken}`)
      .send({
        teachingAssignment: teachingAssignmentDoc._id.toString(),
        title: "Bài tập trái phép",
        dueDate: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(forbiddenCreate.status).toBe(403);

    // 2. GV phụ trách tạo bài tập còn hạn -> 201
    const createOnTime = await request(app)
      .post("/api/v1/assignments")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        teachingAssignment: teachingAssignmentDoc._id.toString(),
        title: "Bài tập Chương 1",
        description: "Làm bài 1 đến 5",
        dueDate: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(createOnTime.status).toBe(201);
    const onTimeId = createOnTime.body.data._id;

    // 3. Học sinh lớp khác nộp -> 403
    const otherClassSubmit = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${otherClassStudentToken}`)
      .send({
        assignment: onTimeId,
        fileUrl: "https://res.cloudinary.com/demo/raw/upload/v1/other.pdf",
      });
    expect(otherClassSubmit.status).toBe(403);

    // 4. Học sinh nộp đúng hạn -> isLate = false
    const onTimeSubmit = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({
        assignment: onTimeId,
        fileUrl: "https://res.cloudinary.com/demo/raw/upload/v1/bailam-1.pdf",
        note: "Em nộp bài đúng hạn",
      });
    expect(onTimeSubmit.status).toBe(201);
    expect(onTimeSubmit.body.data.isLate).toBe(false);
    const submissionId = onTimeSubmit.body.data._id;

    // 5. GV khác hoặc Học sinh cố chấm/sửa điểm -> 403
    const forbiddenGradeByOtherTeacher = await request(app)
      .patch(`/api/v1/submissions/${submissionId}/grade`)
      .set("Authorization", `Bearer ${otherTeacherToken}`)
      .send({ score: 9, feedback: "Chấm hộ" });
    expect(forbiddenGradeByOtherTeacher.status).toBe(403);

    const forbiddenGradeByStudent = await request(app)
      .patch(`/api/v1/submissions/${submissionId}/score`)
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ score: 10 });
    expect(forbiddenGradeByStudent.status).toBe(403);

    // 6. Điểm ngoài 0-10 -> 400
    const badScore = await request(app)
      .patch(`/api/v1/submissions/${submissionId}/grade`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ score: 11, feedback: "Điểm lỗi" });
    expect(badScore.status).toBe(400);

    // 7. GV phụ trách chấm & sửa điểm thành công -> 200
    const gradeRes = await request(app)
      .patch(`/api/v1/submissions/${submissionId}/grade`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ score: 8.5, feedback: "Làm bài tốt" });
    expect(gradeRes.status).toBe(200);
    expect(gradeRes.body.data.score).toBe(8.5);

    const updateScoreRes = await request(app)
      .patch(`/api/v1/submissions/${submissionId}/score`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ score: 9 });
    expect(updateScoreRes.status).toBe(200);
    expect(updateScoreRes.body.data.score).toBe(9);

    // 8. GV khóa bài tập -> học sinh bị chặn nộp (403)
    const lockRes = await request(app)
      .patch(`/api/v1/assignments/${onTimeId}/status`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ status: "locked" });
    expect(lockRes.status).toBe(200);

    const lockedSubmit = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({
        assignment: onTimeId,
        fileUrl: "https://res.cloudinary.com/demo/raw/upload/v1/bailam-2.pdf",
      });
    expect(lockedSubmit.status).toBe(403);

    // 9. Bài tập quá hạn -> nộp bài tự động gắn isLate = true
    const createOverdue = await request(app)
      .post("/api/v1/assignments")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        teachingAssignment: teachingAssignmentDoc._id.toString(),
        title: "Bài tập quá hạn",
        dueDate: new Date(Date.now() - 3600 * 1000).toISOString(),
      });
    expect(createOverdue.status).toBe(201);

    const lateSubmit = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({
        assignment: createOverdue.body.data._id,
        fileUrl: "https://res.cloudinary.com/demo/raw/upload/v1/bailam-tre.pdf",
      });
    expect(lateSubmit.status).toBe(201);
    expect(lateSubmit.body.data.isLate).toBe(true);
  }, 20000);

  it("hỗ trợ CRUD bài tập, nộp lại bài (resubmit), xem bài nộp, nhận xét và phân quyền đầy đủ", async () => {
    const createRes = await request(app)
      .post("/api/v1/assignments")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        teachingAssignment: teachingAssignmentDoc._id.toString(),
        title: "Bài tập CRUD",
        description: "Mô tả ban đầu",
        dueDate: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(createRes.status).toBe(201);
    const assignmentId = createRes.body.data._id;

    // GET danh sách & chi tiết bài tập cho GV và HS
    const listTeacher = await request(app)
      .get("/api/v1/assignments")
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(listTeacher.status).toBe(200);
    expect(listTeacher.body.data.length).toBeGreaterThanOrEqual(1);

    const listStudent = await request(app)
      .get("/api/v1/assignments")
      .set("Authorization", `Bearer ${studentToken}`);
    expect(listStudent.status).toBe(200);

    const detailRes = await request(app)
      .get(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.title).toBe("Bài tập CRUD");

    // HS lớp khác xem chi tiết -> 403
    const detailForbidden = await request(app)
      .get(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", `Bearer ${otherClassStudentToken}`);
    expect(detailForbidden.status).toBe(403);

    // GV cập nhật bài tập -> 200; GV khác cập nhật -> 403
    const updateOk = await request(app)
      .put(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ title: "Bài tập CRUD (Updated)" });
    expect(updateOk.status).toBe(200);

    const updateForbidden = await request(app)
      .put(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", `Bearer ${otherTeacherToken}`)
      .send({ title: "Hack" });
    expect(updateForbidden.status).toBe(403);

    // HS nộp bài lần 1 (201) và nộp lại (200)
    const sub1 = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({
        assignment: assignmentId,
        fileUrl: "https://res.cloudinary.com/demo/raw/upload/v1/lan1.pdf",
      });
    expect(sub1.status).toBe(201);
    const subId = sub1.body.data._id;

    const sub2 = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({
        assignment: assignmentId,
        fileUrl: "https://res.cloudinary.com/demo/raw/upload/v1/lan2.pdf",
        note: "Nộp lại bản mới",
      });
    expect(sub2.status).toBe(200);
    expect(sub2.body.data.fileUrl).toContain("lan2.pdf");

    // HS xem bài nộp của mình & chi tiết bài nộp
    const mySub = await request(app)
      .get(`/api/v1/submissions/my/${assignmentId}`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(mySub.status).toBe(200);
    expect(mySub.body.data._id).toBe(subId);

    const subDetail = await request(app)
      .get(`/api/v1/submissions/${subId}`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(subDetail.status).toBe(200);

    // GV xem danh sách bài nộp theo bài tập (có pagination) & cập nhật nhận xét
    const listSubs = await request(app)
      .get(`/api/v1/submissions/assignment/${assignmentId}?page=1&limit=10`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(listSubs.status).toBe(200);
    expect(listSubs.body.data).toHaveLength(1);
    expect(listSubs.body.pagination.total).toBe(1);

    const feedbackRes = await request(app)
      .patch(`/api/v1/submissions/${subId}/feedback`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ feedback: "Trình bày rõ ràng" });
    expect(feedbackRes.status).toBe(200);
    expect(feedbackRes.body.data.feedback).toBe("Trình bày rõ ràng");

    // GV khác xem danh sách bài nộp -> 403
    const listSubsForbidden = await request(app)
      .get(`/api/v1/submissions/assignment/${assignmentId}`)
      .set("Authorization", `Bearer ${otherTeacherToken}`);
    expect(listSubsForbidden.status).toBe(403);

    // GV xóa mềm bài tập -> 200
    const deleteRes = await request(app)
      .delete(`/api/v1/assignments/${assignmentId}`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(deleteRes.status).toBe(200);
  }, 20000);

  it("kiểm tra getAssignmentsByClassAndSubject, lọc isLate/student và các nhánh lỗi validation 400/403/404", async () => {
    const createRes = await request(app)
      .post("/api/v1/assignments")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        teachingAssignment: teachingAssignmentDoc._id.toString(),
        title: "Bài tập lọc nâng cao",
        dueDate: new Date(Date.now() - 3600 * 1000).toISOString(),
      });
    expect(createRes.status).toBe(201);
    const assignmentId = createRes.body.data._id;

    // by-class-subject
    const byClassSub = await request(app)
      .get(
        `/api/v1/assignments/by-class-subject?classId=${teachingAssignmentDoc.class.toString()}&subjectId=${teachingAssignmentDoc.subject.toString()}`
      )
      .set("Authorization", `Bearer ${studentToken}`);
    expect(byClassSub.status).toBe(200);

    // Tạo bài tập lỗi validation (thiếu title) -> 400
    const badAssign = await request(app)
      .post("/api/v1/assignments")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        teachingAssignment: teachingAssignmentDoc._id.toString(),
        title: "A",
        dueDate: "invalid",
      });
    expect(badAssign.status).toBe(400);

    // Bài tập không tồn tại -> 404
    const fakeId = new mongoose.Types.ObjectId().toString();
    const notFoundAssign = await request(app)
      .get(`/api/v1/assignments/${fakeId}`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(notFoundAssign.status).toBe(404);

    // Nộp bài thiếu fileUrl -> 400; sai assignmentId -> 400; không tồn tại -> 404
    const noFile = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ assignment: assignmentId });
    expect(noFile.status).toBe(400);

    const badSubAssign = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ assignment: "bad-id", fileUrl: "https://example.com/a.pdf" });
    expect(badSubAssign.status).toBe(400);

    const notFoundSubAssign = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ assignment: fakeId, fileUrl: "https://example.com/a.pdf" });
    expect(notFoundSubAssign.status).toBe(404);

    // Nộp bài trễ hạn -> lọc isLate=true -> 1 kết quả
    const lateSub = await request(app)
      .post("/api/v1/submissions")
      .set("Authorization", `Bearer ${studentToken}`)
      .send({
        assignment: assignmentId,
        fileUrl: "https://example.com/late.pdf",
      });
    expect(lateSub.status).toBe(201);
    const lateSubId = lateSub.body.data._id;

    const filteredLate = await request(app)
      .get(`/api/v1/submissions/assignment/${assignmentId}?isLate=true`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(filteredLate.status).toBe(200);
    expect(filteredLate.body.data).toHaveLength(1);

    // HS lớp khác xem chi tiết bài nộp -> 403
    const forbiddenDetail = await request(app)
      .get(`/api/v1/submissions/${lateSubId}`)
      .set("Authorization", `Bearer ${otherClassStudentToken}`);
    expect(forbiddenDetail.status).toBe(403);

    // Chấm thiếu cả score và feedback -> 400
    const emptyGrade = await request(app)
      .patch(`/api/v1/submissions/${lateSubId}/grade`)
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({});
    expect(emptyGrade.status).toBe(400);

    // Gọi trực tiếp service (không preload middleware) để kiểm tra logic service
    const teacherDoc = await User.findOne({ email: "gv.assign@edulms.test" });
    const otherTeacherDoc = await User.findOne({ email: "gvother.assign@edulms.test" });
    const studentDoc = await User.findOne({ email: "hs1.assign@edulms.test" });

    const byIdService = await assignmentService.getAssignmentById(assignmentId, {
      user: { userId: teacherDoc._id, role: "teacher" },
    });
    expect(byIdService._id.toString()).toBe(assignmentId);

    await expect(
      assignmentService.getAssignmentById(assignmentId, {
        user: { userId: otherTeacherDoc._id, role: "teacher" },
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    const updatedViaService = await assignmentService.updateAssignment(
      assignmentId,
      { description: "Mô tả mới", status: "open", isActive: true },
      { user: { userId: teacherDoc._id, role: "teacher" } }
    );
    expect(updatedViaService.description).toBe("Mô tả mới");

    const subsViaService = await submissionService.getSubmissionsByAssignment(
      assignmentId,
      { student: studentDoc._id.toString() },
      { user: { userId: teacherDoc._id, role: "teacher" } }
    );
    expect(subsViaService).toHaveLength(1);

    await expect(
      submissionService.getSubmissionsByAssignment(
        assignmentId,
        {},
        { user: { userId: otherTeacherDoc._id, role: "teacher" } }
      )
    ).rejects.toMatchObject({ statusCode: 403 });

    const gradedViaService = await submissionService.gradeSubmission(
      lateSubId,
      { score: 9.5, feedback: "Rất tốt" },
      { user: { userId: teacherDoc._id, role: "teacher" } }
    );
    expect(gradedViaService.score).toBe(9.5);

    await expect(
      submissionService.gradeSubmission(
        lateSubId,
        { score: 10 },
        { user: { userId: otherTeacherDoc._id, role: "teacher" } }
      )
    ).rejects.toMatchObject({ statusCode: 403 });
  }, 20000);
});

