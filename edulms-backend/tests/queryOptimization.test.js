const os = require("os");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const GradeRecord = require("../src/models/GradeRecord");
const Question = require("../src/models/Question");
const Assignment = require("../src/models/Assignment");
const Submission = require("../src/models/Submission");
const LessonContent = require("../src/models/LessonContent");
const User = require("../src/models/User");
const Class = require("../src/models/Class");
const Grade = require("../src/models/Grade");
const Notification = require("../src/models/Notification");

const { getGradeRecords } = require("../src/services/gradebook.service");
const { getSubmissionsByAssignment } = require("../src/services/submission.service");
const { getStudentsByClass } = require("../src/services/studentAssignment.service");
const { getMyNotifications } = require("../src/services/notification.service");

function collectStages(stageNode) {
  if (!stageNode) return [];
  const stages = [stageNode.stage];
  if (stageNode.inputStage) {
    stages.push(...collectStages(stageNode.inputStage));
  }
  if (Array.isArray(stageNode.inputStages)) {
    for (const child of stageNode.inputStages) {
      stages.push(...collectStages(child));
    }
  }
  return stages;
}

describe("Query Optimization: Indexes, explain() & Pagination", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });
    await Promise.all([
      GradeRecord.syncIndexes(),
      Question.syncIndexes(),
      Assignment.syncIndexes(),
      Submission.syncIndexes(),
      LessonContent.syncIndexes(),
      User.syncIndexes(),
      Class.syncIndexes(),
      Notification.syncIndexes(),
    ]);
  }, 90000);

  afterEach(async () => {
    await Promise.all([
      GradeRecord.deleteMany({}),
      Question.deleteMany({}),
      Assignment.deleteMany({}),
      Submission.deleteMany({}),
      LessonContent.deleteMany({}),
      User.deleteMany({}),
      Class.deleteMany({}),
      Grade.deleteMany({}),
      Notification.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect().catch(() => {});
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it("không còn COLLSCAN trên các truy vấn chính của 5 collection", async () => {
    const taId = new mongoose.Types.ObjectId();
    const studentId = new mongoose.Types.ObjectId();
    const subjectId = new mongoose.Types.ObjectId();
    const teacherId = new mongoose.Types.ObjectId();

    const assignmentDoc = await Assignment.create({
      teachingAssignment: taId,
      title: "Bài tập tối ưu",
      dueDate: new Date(Date.now() + 86400000),
    });

    await GradeRecord.create({
      student: studentId,
      teachingAssignment: taId,
      semester: "HK1",
      gradeType: "15min",
      value: 8.5,
      weight: 1,
    });

    await Question.create({
      subject: subjectId,
      chapter: "Chương 1",
      difficulty: "medium",
      content: "Câu hỏi kiểm tra index",
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      teacher: teacherId,
    });

    await Submission.create({
      assignment: assignmentDoc._id,
      student: studentId,
      fileUrl: "https://example.com/bai-nop.pdf",
    });

    await LessonContent.create({
      title: "Bài giảng 1",
      contentType: "pdf",
      resourceUrl: "https://example.com/bai-giang.pdf",
      order: 1,
      teachingAssignment: taId,
    });

    const plans = await Promise.all([
      GradeRecord.find({
        student: studentId,
        teachingAssignment: taId,
        isDeleted: false,
      }).explain("executionStats"),
      Question.find({
        subject: subjectId,
        chapter: "Chương 1",
        difficulty: "medium",
        isDeleted: false,
      }).explain("executionStats"),
      Assignment.find({
        teachingAssignment: taId,
        isDeleted: false,
      }).explain("executionStats"),
      Submission.find({
        assignment: assignmentDoc._id,
        student: studentId,
        isDeleted: false,
      }).explain("executionStats"),
      LessonContent.find({
        teachingAssignment: taId,
        isDeleted: false,
      })
        .sort({ order: 1 })
        .explain("executionStats"),
    ]);

    for (const plan of plans) {
      const stages = collectStages(plan.executionStats.executionStages);
      expect(stages).toContain("IXSCAN");
      expect(stages).not.toContain("COLLSCAN");
    }
  });

  it("Submission áp dụng unique index (assignment, student) cho bản ghi chưa xóa", async () => {
    const assignmentId = new mongoose.Types.ObjectId();
    const studentId = new mongoose.Types.ObjectId();

    await Submission.create({
      assignment: assignmentId,
      student: studentId,
      fileUrl: "https://example.com/sub-1.pdf",
      isDeleted: false,
    });

    await expect(
      Submission.create({
        assignment: assignmentId,
        student: studentId,
        fileUrl: "https://example.com/sub-2.pdf",
        isDeleted: false,
      })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("hỗ trợ pagination cho sổ điểm (getGradeRecords) và danh sách bài nộp (getSubmissionsByAssignment)", async () => {
    const taId = new mongoose.Types.ObjectId();
    const studentId = new mongoose.Types.ObjectId();
    const assignmentDoc = await Assignment.create({
      teachingAssignment: taId,
      title: "Bài tập phân trang",
      dueDate: new Date(Date.now() + 86400000),
    });

    // Tạo 5 bản ghi điểm và 5 bài nộp
    const gradeTypes = ["oral", "15min", "regular", "45min", "midterm"];
    await GradeRecord.insertMany(
      gradeTypes.map((gt, idx) => ({
        student: studentId,
        teachingAssignment: taId,
        semester: "HK1",
        gradeType: gt,
        value: 7 + (idx % 3),
        weight: 1,
      }))
    );

    const otherStudents = Array.from({ length: 5 }, () => new mongoose.Types.ObjectId());
    await Submission.insertMany(
      otherStudents.map((sid, idx) => ({
        assignment: assignmentDoc._id,
        student: sid,
        fileUrl: `https://example.com/sub-${idx}.pdf`,
        submittedAt: new Date(Date.now() - idx * 60000),
      }))
    );

    const gradePage = await getGradeRecords(
      { student: studentId.toString(), page: "2", limit: "2" },
      {}
    );
    expect(gradePage.records).toHaveLength(2);
    expect(gradePage.pagination).toEqual({
      total: 5,
      page: 2,
      limit: 2,
      totalPages: 3,
    });

    const subPage = await getSubmissionsByAssignment(
      assignmentDoc._id.toString(),
      { page: "2", limit: "2" },
      { targetAssignmentDoc: assignmentDoc }
    );
    expect(subPage.items).toHaveLength(2);
    expect(subPage.pagination).toEqual({
      total: 5,
      page: 2,
      limit: 2,
      totalPages: 3,
    });
  });

  it("không còn COLLSCAN trên User, Class, Notification và hỗ trợ pagination cho roster & notifications", async () => {
    const gradeDoc = await Grade.create({ level: 10, name: "Khối 10" });
    const teacherDoc = await User.create({
      fullName: "Giáo viên Chủ nhiệm",
      email: "gvcn.opt@edulms.test",
      password: "hashed_password_placeholder",
      userCode: "GVOPT01",
      role: "teacher",
    });
    const classDoc = await Class.create({
      name: "10A9",
      grade: gradeDoc._id,
      academicYear: "2025-2026",
      homeroomTeacher: teacherDoc._id,
    });

    const students = await User.insertMany(
      Array.from({ length: 5 }, (_, idx) => ({
        fullName: `Học sinh ${idx + 1}`,
        email: `hsopt${idx + 1}@edulms.test`,
        password: "hashed_password_placeholder",
        userCode: `HSOPT0${idx + 1}`,
        role: "student",
        classRef: classDoc._id,
        className: classDoc.name,
      }))
    );

    await Notification.insertMany(
      Array.from({ length: 5 }, (_, idx) => ({
        recipient: students[0]._id,
        type: "general",
        title: `TB ${idx + 1}`,
        content: `Nội dung ${idx + 1}`,
        isRead: idx === 0,
      }))
    );

    const plans = await Promise.all([
      User.find({
        role: "student",
        $or: [{ classRef: classDoc._id }, { className: classDoc.name }],
      }).explain("executionStats"),
      User.find({ userCode: "HSOPT01" }).explain("executionStats"),
      Class.find({ homeroomTeacher: teacherDoc._id, isDeleted: false }).explain("executionStats"),
      Class.find({
        grade: gradeDoc._id,
        academicYear: "2025-2026",
        isDeleted: false,
      }).explain("executionStats"),
      Notification.find({ recipient: students[0]._id, isDeleted: false })
        .sort({ createdAt: -1 })
        .explain("executionStats"),
    ]);

    for (const plan of plans) {
      const stages = collectStages(plan.executionStats.executionStages);
      expect(stages.some((s) => s === "IXSCAN" || s === "EXPRESS_IXSCAN")).toBe(true);
      expect(stages).not.toContain("COLLSCAN");
    }

    const notifStages = collectStages(plans[4].executionStats.executionStages);
    expect(notifStages).not.toContain("SORT");

    const rosterPage = await getStudentsByClass(classDoc._id.toString(), {
      page: "2",
      limit: "2",
    });
    expect(rosterPage.students).toHaveLength(2);
    expect(rosterPage.pagination).toEqual({
      total: 5,
      page: 2,
      limit: 2,
      totalPages: 3,
    });

    const notifPage = await getMyNotifications(students[0]._id.toString(), {
      page: "2",
      limit: "2",
    });
    expect(notifPage.notifications).toHaveLength(2);
    expect(notifPage.unreadCount).toBe(4);
    expect(notifPage.pagination).toEqual({
      total: 5,
      page: 2,
      limit: 2,
      totalPages: 3,
    });
  });
});

