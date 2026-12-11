const os = require("os");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const GradeRecord = require("../src/models/GradeRecord");
const Question = require("../src/models/Question");
const Assignment = require("../src/models/Assignment");
const Submission = require("../src/models/Submission");
const LessonContent = require("../src/models/LessonContent");

const { getGradeRecords } = require("../src/services/gradebook.service");
const { getSubmissionsByAssignment } = require("../src/services/submission.service");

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
    ]);
  }, 90000);

  afterEach(async () => {
    await Promise.all([
      GradeRecord.deleteMany({}),
      Question.deleteMany({}),
      Assignment.deleteMany({}),
      Submission.deleteMany({}),
      LessonContent.deleteMany({}),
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
});

