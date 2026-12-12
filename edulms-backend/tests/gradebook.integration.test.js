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
const { hashPassword } = require("../src/utils/password");
const {
  calculateWeightedAverage,
  calculateSubjectGPA,
  calculateOverallGPA,
  classifyAcademicPerformance,
  validateGradeValue,
  setGradeWeightConfig,
  resetGradeWeightConfig,
} = require("../src/services/gradebook.service");

describe("Gradebook Weighted Average (32+ cases) & Integration Tests", () => {
  describe("Tính điểm trung bình có hệ số (32 test cases bao gồm biên 0 và 10)", () => {
    const weightedCases = [
      // Ca biên 0 & 10
      ["1. Toàn điểm 0 (đủ 4 loại)", [{ gradeType: "oral", value: 0 }, { gradeType: "15min", value: 0 }, { gradeType: "midterm", value: 0 }, { gradeType: "final", value: 0 }], 0],
      ["2. Toàn điểm 10 (đủ 4 loại)", [{ gradeType: "oral", value: 10 }, { gradeType: "15min", value: 10 }, { gradeType: "midterm", value: 10 }, { gradeType: "final", value: 10 }], 10],
      ["3. Một đầu điểm biên 0", [{ gradeType: "final", value: 0 }], 0],
      ["4. Một đầu điểm biên 10", [{ gradeType: "final", value: 10 }], 10],
      ["5. Miệng 0 (hs1) + Cuối kỳ 10 (hs3)", [{ gradeType: "oral", value: 0 }, { gradeType: "final", value: 10 }], 7.5],
      ["6. Miệng 10 (hs1) + Cuối kỳ 0 (hs3)", [{ gradeType: "oral", value: 10 }, { gradeType: "final", value: 0 }], 2.5],
      ["7. Giữa kỳ 0 (hs2) + Cuối kỳ 10 (hs3)", [{ gradeType: "midterm", value: 0 }, { gradeType: "final", value: 10 }], 6],
      ["8. Giữa kỳ 10 (hs2) + Cuối kỳ 0 (hs3)", [{ gradeType: "midterm", value: 10 }, { gradeType: "final", value: 0 }], 4],
      ["9. 15p 0 (hs1) + 45p 10 (hs2)", [{ gradeType: "15min", value: 0 }, { gradeType: "45min", value: 10 }], 6.7],
      ["10. Regular 0 (hs1) + Midterm 5 (hs2) + Final 10 (hs3)", [{ gradeType: "regular", value: 0 }, { gradeType: "midterm", value: 5 }, { gradeType: "final", value: 10 }], 6.7],
      // Tổ hợp chuẩn
      ["11. Miệng 8, 15p 7, GK 8.5, CK 9", [{ gradeType: "oral", value: 8 }, { gradeType: "15min", value: 7 }, { gradeType: "midterm", value: 8.5 }, { gradeType: "final", value: 9 }], 8.4],
      ["12. Nhiều điểm 15p + 1 CK", [{ gradeType: "15min", value: 6 }, { gradeType: "15min", value: 8 }, { gradeType: "final", value: 7 }], 7],
      ["13. Nhiều điểm miệng (7, 9) + GK 8", [{ gradeType: "oral", value: 7 }, { gradeType: "oral", value: 9 }, { gradeType: "midterm", value: 8 }], 8],
      ["14. Đủ 5 loại: oral 8, 15min 9, 45min 7, midterm 8, final 8.5", [{ gradeType: "oral", value: 8 }, { gradeType: "15min", value: 9 }, { gradeType: "45min", value: 7 }, { gradeType: "midterm", value: 8 }, { gradeType: "final", value: 8.5 }], 8.1],
      ["15. Điểm thập phân 7.25 (hs1) + 8.75 (hs2)", [{ gradeType: "oral", value: 7.25 }, { gradeType: "midterm", value: 8.75 }], 8.3],
      ["16. Điểm thập phân 6.5 (hs1) + 6.5 (hs3)", [{ gradeType: "15min", value: 6.5 }, { gradeType: "final", value: 6.5 }], 6.5],
      ["17. Làm tròn xuống 0.04 -> 7.3", [{ gradeType: "oral", value: 7 }, { gradeType: "midterm", value: 7.5 }], 7.3],
      ["18. Làm tròn lên 0.05 -> 7.8", [{ gradeType: "oral", value: 7.5 }, { gradeType: "midterm", value: 8 }], 7.8],
      ["19. Hệ số tùy chỉnh trên record (weight=4)", [{ gradeType: "oral", value: 6, weight: 1 }, { gradeType: "final", value: 10, weight: 4 }], 9.2],
      ["20. Hệ số tùy chỉnh (weight=0.5 & 1.5)", [{ gradeType: "oral", value: 4, weight: 0.5 }, { gradeType: "midterm", value: 8, weight: 1.5 }], 7],
      ["21. Học lực Xuất sắc/Giỏi biên 8.0", [{ gradeType: "oral", value: 8 }, { gradeType: "midterm", value: 8 }, { gradeType: "final", value: 8 }], 8],
      ["22. Học lực Khá biên 6.5", [{ gradeType: "oral", value: 6.5 }, { gradeType: "midterm", value: 6.5 }, { gradeType: "final", value: 6.5 }], 6.5],
      ["23. Học lực Trung bình biên 5.0", [{ gradeType: "oral", value: 5 }, { gradeType: "midterm", value: 5 }, { gradeType: "final", value: 5 }], 5],
      ["24. Học lực Yếu biên 3.5", [{ gradeType: "oral", value: 3.5 }, { gradeType: "midterm", value: 3.5 }, { gradeType: "final", value: 3.5 }], 3.5],
      ["25. Học lực Kém < 3.5", [{ gradeType: "oral", value: 2 }, { gradeType: "midterm", value: 3 }, { gradeType: "final", value: 3 }], 2.8],
      ["26. 6 đầu điểm lẻ hỗn hợp", [{ gradeType: "oral", value: 9.5 }, { gradeType: "15min", value: 8.5 }, { gradeType: "regular", value: 7.5 }, { gradeType: "45min", value: 8 }, { gradeType: "midterm", value: 9 }, { gradeType: "final", value: 9.5 }], 8.8],
      ["27. Toàn bộ điểm 0.5", [{ gradeType: "oral", value: 0.5 }, { gradeType: "midterm", value: 0.5 }, { gradeType: "final", value: 0.5 }], 0.5],
      ["28. Toàn bộ điểm 9.5", [{ gradeType: "oral", value: 9.5 }, { gradeType: "midterm", value: 9.5 }, { gradeType: "final", value: 9.5 }], 9.5],
      ["29. Điểm 0.1 (hs1) + 9.9 (hs3)", [{ gradeType: "oral", value: 0.1 }, { gradeType: "final", value: 9.9 }], 7.5],
      ["30. Chỉ có 2 bài 45 phút (5 và 9)", [{ gradeType: "45min", value: 5 }, { gradeType: "45min", value: 9 }], 7],
      ["31. Mảng rỗng trả null", [], null],
      ["32. Regular 10 (hs1) + Final 6 (hs3)", [{ gradeType: "regular", value: 10 }, { gradeType: "final", value: 6 }], 7],
    ];

    it.each(weightedCases)("%s", (_label, records, expected) => {
      expect(calculateWeightedAverage(records)).toBe(expected);
    });

    it("calculateSubjectGPA, calculateOverallGPA và classifyAcademicPerformance hoạt động đúng", () => {
      const subjectAvg = calculateSubjectGPA([8], [7], [9]);
      expect(subjectAvg).toBe(8.2);
      expect(calculateOverallGPA([{ gpa: 8.8 }, { gpa: 7.2 }, { gpa: null }])).toBe(8);
      expect(calculateOverallGPA([])).toBeNull();

      expect(classifyAcademicPerformance(8.0)).toBe("Giỏi");
      expect(classifyAcademicPerformance(6.5)).toBe("Khá");
      expect(classifyAcademicPerformance(5.0)).toBe("Trung bình");
      expect(classifyAcademicPerformance(3.5)).toBe("Yếu");
      expect(classifyAcademicPerformance(2.0)).toBe("Kém");
      expect(classifyAcademicPerformance(null)).toBe("Chưa xếp loại");
    });

    it("setGradeWeightConfig và resetGradeWeightConfig cập nhật và khôi phục hệ số", () => {
      const updated = setGradeWeightConfig({ oral: 1, final: 4 });
      expect(updated.final).toBe(4);
      const reset = resetGradeWeightConfig();
      expect(reset.final).toBe(3);
    });

    it.each([-0.01, -1, -10, 10.01, 11, 100, "abc", NaN, Infinity, null, undefined])(
      "từ chối giá trị điểm không hợp lệ ngoài [0, 10]: %p",
      (invalidVal) => {
        expect(() => validateGradeValue(invalidVal)).toThrow();
      }
    );

    it.each([0, 0.5, 5, 8.75, 10])("chấp nhận giá trị điểm hợp lệ: %p", (validVal) => {
      expect(validateGradeValue(validVal)).toBe(validVal);
    });
  });

  describe("API Integration (/api/v1/gradebook với mongodb-memory-server)", () => {
    let mongoServer;
    let teacherToken;
    let otherTeacherToken;
    let studentToken;
    let otherStudentToken;
    let parentToken;
    let studentUser;
    let otherStudentUser;
    let teachingAssignmentDoc;

    beforeAll(async () => {
      mongoServer = await MongoMemoryServer.create();
      await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });
      await Promise.all([
        User.syncIndexes(),
        Grade.syncIndexes(),
        Subject.syncIndexes(),
        Class.syncIndexes(),
        TeachingAssignment.syncIndexes(),
        GradeRecord.syncIndexes(),
      ]);
    }, 90000);

    beforeEach(async () => {
      const gradeDoc = await Grade.create({ level: 10, name: "Khối 10" });
      const subjectDoc = await Subject.create({ name: "Toán học", code: "TOAN10" });
      const pw = await hashPassword("GradePass123");

      const teacherUser = await User.create({
        fullName: "GV Toán",
        email: "gv.grade@edulms.test",
        userCode: "GV_GR_01",
        password: pw,
        role: "teacher",
        isActivated: true,
      });
      await User.create({
        fullName: "GV Khác",
        email: "gvother.grade@edulms.test",
        userCode: "GV_GR_02",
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
      studentUser = await User.create({
        fullName: "HS Một",
        email: "hs1.grade@edulms.test",
        userCode: "HS_GR_01",
        password: pw,
        role: "student",
        classRef: classDoc._id,
        className: classDoc.name,
        isActivated: true,
      });
      otherStudentUser = await User.create({
        fullName: "HS Hai",
        email: "hs2.grade@edulms.test",
        userCode: "HS_GR_02",
        password: pw,
        role: "student",
        classRef: classDoc._id,
        className: classDoc.name,
        isActivated: true,
      });
      await User.create({
        fullName: "PH Một",
        email: "ph1.grade@edulms.test",
        userCode: "PH_GR_01",
        password: pw,
        role: "parent",
        childrenRefs: [studentUser._id],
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
          .send({ email, password: "GradePass123" });
        return res.body.data.accessToken;
      };

      teacherToken = await loginAs("gv.grade@edulms.test");
      otherTeacherToken = await loginAs("gvother.grade@edulms.test");
      studentToken = await loginAs("hs1.grade@edulms.test");
      otherStudentToken = await loginAs("hs2.grade@edulms.test");
      parentToken = await loginAs("ph1.grade@edulms.test");
    });

    afterEach(async () => {
      await Promise.all([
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

    it("tạo, cập nhật, xóa điểm; từ chối điểm ngoài 0-10 và chặn giáo viên không phụ trách", async () => {
      // Điểm ngoài 0-10 -> 400
      const invalidRes = await request(app)
        .post("/api/v1/gradebook")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          student: studentUser._id.toString(),
          teachingAssignment: teachingAssignmentDoc._id.toString(),
          semester: "HK1",
          gradeType: "oral",
          value: 10.5,
        });
      expect(invalidRes.status).toBe(400);

      // Giáo viên không phụ trách -> 403
      const forbiddenTeacher = await request(app)
        .post("/api/v1/gradebook")
        .set("Authorization", `Bearer ${otherTeacherToken}`)
        .send({
          student: studentUser._id.toString(),
          teachingAssignment: teachingAssignmentDoc._id.toString(),
          semester: "HK1",
          gradeType: "oral",
          value: 8,
        });
      expect(forbiddenTeacher.status).toBe(403);

      // Tạo thành công với giá trị biên 0
      const createRes = await request(app)
        .post("/api/v1/gradebook")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          student: studentUser._id.toString(),
          teachingAssignment: teachingAssignmentDoc._id.toString(),
          semester: "HK1",
          gradeType: "oral",
          value: 0,
        });
      expect(createRes.status).toBe(201);
      const recordId = createRes.body.data._id;

      // Cập nhật thành công lên giá trị biên 10
      const updateRes = await request(app)
        .put(`/api/v1/gradebook/${recordId}`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ value: 10, note: "Sửa điểm" });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.value).toBe(10);

      // Xóa bản ghi điểm
      const deleteRes = await request(app)
        .delete(`/api/v1/gradebook/${recordId}`)
        .set("Authorization", `Bearer ${teacherToken}`);
      expect(deleteRes.status).toBe(200);
    }, 15000);

    it("bulkSaveGradeRecords và kiểm tra phân quyền xem sổ điểm cho HS và Phụ huynh", async () => {
      const bulkRes = await request(app)
        .post("/api/v1/gradebook/bulk")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          teachingAssignment: teachingAssignmentDoc._id.toString(),
          semester: "HK1",
          records: [
            { student: studentUser._id.toString(), gradeType: "oral", value: 8 },
            { student: studentUser._id.toString(), gradeType: "final", value: 9 },
          ],
        });
      expect(bulkRes.status).toBe(200);
      expect(bulkRes.body.data.records).toHaveLength(2);

      // HS xem điểm của mình -> 200, average = 8.8
      const selfView = await request(app)
        .get("/api/v1/gradebook")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(selfView.status).toBe(200);
      expect(selfView.body.data.average).toBe(8.8);

      // HS2 cố xem điểm của HS1 -> 403
      const idorStudent = await request(app)
        .get(`/api/v1/gradebook?student=${studentUser._id.toString()}`)
        .set("Authorization", `Bearer ${otherStudentToken}`);
      expect(idorStudent.status).toBe(403);

      // Phụ huynh xem điểm của con -> 200; xem điểm HS chưa liên kết -> 403
      const parentOk = await request(app)
        .get(`/api/v1/gradebook?student=${studentUser._id.toString()}`)
        .set("Authorization", `Bearer ${parentToken}`);
      expect(parentOk.status).toBe(200);
      expect(parentOk.body.data.average).toBe(8.8);

      const parentForbidden = await request(app)
        .get(`/api/v1/gradebook?student=${otherStudentUser._id.toString()}`)
        .set("Authorization", `Bearer ${parentToken}`);
      expect(parentForbidden.status).toBe(403);
    }, 15000);
  });
});

