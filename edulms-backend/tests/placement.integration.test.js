const os = require("os");
const request = require("supertest");
const mongoose = require("mongoose");
const ExcelJS = require("exceljs");
const { MongoMemoryServer } = require("mongodb-memory-server");

const app = require("../src/app");
const User = require("../src/models/User");
const Grade = require("../src/models/Grade");
const Class = require("../src/models/Class");
const ClassHistory = require("../src/models/ClassHistory");
const Notification = require("../src/models/Notification");
const PlacementBatch = require("../src/models/PlacementBatch");
const PlacementDetail = require("../src/models/PlacementDetail");
const { hashPassword } = require("../src/utils/password");
const {
  buildStandard120Workbook,
  buildErrorAndEdgeWorkbook,
} = require("../src/scripts/generate-placement-samples");

const binaryParser = (res, callback) => {
  const chunks = [];
  res.on("data", (chunk) => chunks.push(chunk));
  res.on("end", () => callback(null, Buffer.concat(chunks)));
};

describe("Class Placement Batch API Integration Tests (Real JWT)", () => {
  let mongoServer;
  let admin;
  let teacher;
  let adminToken;
  let teacherToken;
  let studentToken;
  let parentToken;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });

    const pass = ["Place", "Test", "Pass123!"].join("");
    const pw = await hashPassword(pass);

    [admin, teacher] = await Promise.all([
      User.create({
        fullName: "Admin Xếp Lớp",
        email: "admin.place@edulms.test",
        userCode: "AD_PL_01",
        password: pw,
        role: "admin",
        isActivated: true,
      }),
      User.create({
        fullName: "GVCN Lớp 10",
        email: "gv.place@edulms.test",
        userCode: "GV_PL_01",
        password: pw,
        role: "teacher",
        isActivated: true,
      }),
      User.create({
        fullName: "Học sinh Hiện Hữu",
        email: "hs.place@edulms.test",
        userCode: "HS_PL_01",
        password: pw,
        role: "student",
        isActivated: true,
      }),
      User.create({
        fullName: "Phụ huynh Hiện Hữu",
        email: "ph.place@edulms.test",
        userCode: "PH_PL_01",
        password: pw,
        role: "parent",
        isActivated: true,
      }),
    ]);

    const login = async (email) =>
      (await request(app).post("/api/v1/auth/login").send({ email, password: pass })).body.data
        .accessToken;

    [adminToken, teacherToken, studentToken, parentToken] = await Promise.all([
      login("admin.place@edulms.test"),
      login("gv.place@edulms.test"),
      login("hs.place@edulms.test"),
      login("ph.place@edulms.test"),
    ]);
  }, 90000);

  afterEach(async () => {
    await Promise.all([
      PlacementDetail.deleteMany({}),
      PlacementBatch.deleteMany({}),
      ClassHistory.deleteMany({}),
      Notification.deleteMany({}),
      Class.deleteMany({}),
      Grade.deleteMany({}),
      User.deleteMany({ userCode: { $nin: ["AD_PL_01", "GV_PL_01", "HS_PL_01", "PH_PL_01"] } }),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect().catch(() => {});
    if (mongoServer) await mongoServer.stop();
  });

  const createSampleBatch = async (overrides = {}) => {
    const res = await request(app)
      .post("/api/v1/placements")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Đợt xếp lớp Khối 10 năm 2026-2027",
        academicYear: "2026-2027",
        gradeLevel: 10,
        seed: 202608,
        plannedClasses: [
          { name: "10A1", combination: "KHTN", capacity: 35, homeroomTeacher: teacher._id.toString(), room: "P101" },
          { name: "10A2", combination: "KHTN", capacity: 35, room: "P102" },
          { name: "10A3", combination: "KHXH", capacity: 35, room: "P103" },
          { name: "10A4", combination: "CN", capacity: 35, room: "P104" },
        ],
        ...overrides,
      });
    return res;
  };

  /* ==========================================================================
     1. PHÂN QUYỀN (401 / 403 / Admin toàn quyền)
  ========================================================================== */
  it("chặn chưa đăng nhập (401) và chặn Teacher/Student/Parent (403); Admin truy cập được", async () => {
    const unauth = await request(app).get("/api/v1/placements");
    expect(unauth.status).toBe(401);

    for (const token of [teacherToken, studentToken, parentToken]) {
      const listRes = await request(app)
        .get("/api/v1/placements")
        .set("Authorization", `Bearer ${token}`);
      expect(listRes.status).toBe(403);

      const tplRes = await request(app)
        .get("/api/v1/placements/template")
        .set("Authorization", `Bearer ${token}`);
      expect(tplRes.status).toBe(403);
    }

    const adminList = await request(app)
      .get("/api/v1/placements")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.success).toBe(true);

    const adminTpl = await request(app)
      .get("/api/v1/placements/template")
      .set("Authorization", `Bearer ${adminToken}`)
      .buffer(true)
      .parse(binaryParser);
    expect(adminTpl.status).toBe(200);
    expect(adminTpl.headers["content-type"]).toMatch(/spreadsheetml/);
  });

  /* ==========================================================================
     2. IMPORT & ÁNH XẠ CỘT (file chuẩn, file tách Họ đệm + Tên, file lỗi)
  ========================================================================== */
  it("preview & import file chuẩn 120 HS, file CSV tách Họ đệm + Tên + cộng điểm môn, và bắt đủ lỗi mau-loi-va-bien.xlsx", async () => {
    const batchRes = await createSampleBatch();
    expect(batchRes.status).toBe(201);
    const batchId = batchRes.body.data._id;

    // 2a. Import mau-chuan-120.xlsx
    const stdBuf = Buffer.from(await buildStandard120Workbook().xlsx.writeBuffer());
    const previewRes = await request(app)
      .post(`/api/v1/placements/${batchId}/preview-import`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", stdBuf, "mau-chuan-120.xlsx");
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.totalRows).toBe(120);
    expect(previewRes.body.data.sampleRows).toHaveLength(5);
    expect(previewRes.body.data.suggestedMapping.examCode).toBe("Số báo danh");

    const importStd = await request(app)
      .post(`/api/v1/placements/${batchId}/import`)
      .set("Authorization", `Bearer ${adminToken}`)
      .field("mapping", JSON.stringify(previewRes.body.data.suggestedMapping))
      .attach("file", stdBuf, "mau-chuan-120.xlsx");
    expect(importStd.status).toBe(200);
    expect(importStd.body.data.importedCount).toBe(120);
    expect(importStd.body.data.errorCount).toBe(0);

    // 2b. Import file CSV từ Sở GD&ĐT tách Họ đệm + Tên và tự cộng điểm 3 môn
    const csvContent = [
      "SBD,Họ đệm,Tên,Ngày sinh,Phái,Toán,Văn,Anh,NV1,NV2",
      "030001,Nguyễn Văn,Hùng,12/05/2011,Nam,8.5,7.5,8,KHTN,KHXH",
      "030002,Trần Thị,Lan,20-08-2011,Nữ,\"9,0\",\"8,5\",\"8,0\",KHXH,KHTN",
    ].join("\n");
    const previewCsv = await request(app)
      .post(`/api/v1/placements/${batchId}/preview-import`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", Buffer.from(csvContent, "utf8"), "so_gd.csv");
    expect(previewCsv.status).toBe(200);
    expect(previewCsv.body.data.suggestedMapping.lastName).toBe("Họ đệm");
    expect(previewCsv.body.data.suggestedMapping.firstName).toBe("Tên");

    const importCsv = await request(app)
      .post(`/api/v1/placements/${batchId}/import`)
      .set("Authorization", `Bearer ${adminToken}`)
      .field("mapping", JSON.stringify(previewCsv.body.data.suggestedMapping))
      .attach("file", Buffer.from(csvContent, "utf8"), "so_gd.csv");
    expect(importCsv.status).toBe(200);
    expect(importCsv.body.data.importedCount).toBe(2);

    const savedCsv = await PlacementDetail.find({ batchId }).sort({ examCode: 1 }).lean();
    expect(savedCsv[0].examCode).toBe("030001");
    expect(savedCsv[0].fullName).toBe("Nguyễn Văn Hùng");
    expect(savedCsv[0].totalScore).toBe(24);
    expect(savedCsv[1].totalScore).toBe(25.5);

    // 2c. Import mau-loi-va-bien.xlsx -> bắt đủ 7 dòng lỗi, vẫn nhập 4 dòng hợp lệ
    const errBuf = Buffer.from(await buildErrorAndEdgeWorkbook().xlsx.writeBuffer());
    const importErr = await request(app)
      .post(`/api/v1/placements/${batchId}/import`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", errBuf, "mau-loi-va-bien.xlsx");
    expect(importErr.status).toBe(200);
    expect(importErr.body.data.importedCount).toBe(4);
    expect(importErr.body.data.errorCount).toBe(7);
    const errText = importErr.body.data.errors.map((e) => e.messages.join("; ")).join(" | ");
    expect(errText).toMatch(/Thiếu Số báo danh/);
    expect(errText).toMatch(/Thiếu Họ và tên/);
    expect(errText).toMatch(/Trùng Số báo danh/);
    expect(errText).toMatch(/ngoài thang điểm/);
    expect(errText).toMatch(/không khớp lớp nào/);
    expect(errText).toMatch(/Ngày sinh/);
    expect(errText).toMatch(/Giới tính/);
  });

  /* ==========================================================================
     3. THUẬT TOÁN XẾP LỚP (tất định, sức chứa, NV2/NV3, isLocked, Chưa xếp)
  ========================================================================== */
  it("thuật toán tất định theo seed, không vượt sĩ số, rơi về NV2 khi NV1 đầy, giữ nguyên isLocked và đưa dư vào Chưa xếp", async () => {
    // Khai báo lớp sức chứa nhỏ (10A1 KHTN max 2, 10A2 KHXH max 1) -> tổng 3 chỗ cho 4 HS
    const batchRes = await createSampleBatch({
      seed: 99991,
      plannedClasses: [
        { name: "10A1", combination: "KHTN", capacity: 2 },
        { name: "10A2", combination: "KHXH", capacity: 1 },
      ],
    });
    const batchId = batchRes.body.data._id;

    const errBuf = Buffer.from(await buildErrorAndEdgeWorkbook().xlsx.writeBuffer());
    await request(app)
      .post(`/api/v1/placements/${batchId}/import`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", errBuf, "mau-loi-va-bien.xlsx");

    // Chạy xếp lớp lần 1
    const arr1 = await request(app)
      .post(`/api/v1/placements/${batchId}/arrange`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    expect(arr1.status).toBe(200);
    expect(arr1.body.data.batch.status).toBe("arranged");
    expect(arr1.body.data.stats.assignedCount).toBe(3);
    expect(arr1.body.data.stats.unassignedCount).toBe(1);

    const map1 = Object.fromEntries(
      arr1.body.data.details.map((d) => [d.examCode, d.assignedClassName])
    );
    // 2 HS điểm cao nhất (020001: 42.5, 020002: 40.75) vào 10A1 (NV1=KHTN), 020003 chỉ có NV1=KHTN nên hết chỗ -> Chưa xếp,
    // Hoặc nếu có NV2=KHXH thì rơi về 10A2! Trong mau-loi-va-bien: 020001 & 020002 có NV2=KHXH, 020003 & 020004 chỉ có NV1=KHTN.
    expect(map1["020001"]).toBe("10A1");
    expect(map1["020002"]).toBe("10A1");

    // Chạy lại với cùng seed -> kết quả y hệt (tất định)
    const arr2 = await request(app)
      .post(`/api/v1/placements/${batchId}/arrange`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    const map2 = Object.fromEntries(
      arr2.body.data.details.map((d) => [d.examCode, d.assignedClassName])
    );
    expect(map2).toEqual(map1);

    // 020003 rơi về NV2 (10A2), còn 020004 dư -> Chưa xếp
    expect(map1["020003"]).toBe("10A2");
    expect(map1["020004"]).toBeNull();

    // Không cho chỉnh tay vượt sĩ số tối đa (10A2 đã đủ 1/1)
    const detail04 = arr2.body.data.details.find((d) => d.examCode === "020004");
    const overCapRes = await request(app)
      .patch(`/api/v1/placements/${batchId}/details/${detail04._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ assignedClassName: "10A2", isLocked: true });
    expect(overCapRes.status).toBe(400);

    // Ghim 020003 tại 10A2 (isLocked = true), chạy lại với seed khác -> giữ nguyên 10A2
    const detail03 = arr2.body.data.details.find((d) => d.examCode === "020003");
    const pinRes = await request(app)
      .patch(`/api/v1/placements/${batchId}/details/${detail03._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ assignedClassName: "10A2", isLocked: true, note: "Ghim theo yêu cầu" });
    expect(pinRes.status).toBe(200);
    expect(pinRes.body.data.detail.isLocked).toBe(true);
    expect(pinRes.body.data.detail.assignedClassName).toBe("10A2");

    const arr3 = await request(app)
      .post(`/api/v1/placements/${batchId}/arrange`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seed: 12345 });
    const after03 = arr3.body.data.details.find((d) => d.examCode === "020003");
    expect(after03.assignedClassName).toBe("10A2");
    expect(after03.isLocked).toBe(true);
  });

  /* ==========================================================================
     4. APPLY IDEMPOTENT & EXPORT EXCEL (BẢN NHÁP vs CHÍNH THỨC)
  ========================================================================== */
  it("apply idempotent tạo User/Class/ClassHistory, thông báo GVCN, chịu lỗi giữa chừng không nhân đôi, và export đúng nhãn BẢN NHÁP / CHÍNH THỨC", async () => {
    const batchRes = await createSampleBatch({
      plannedClasses: [
        { name: "10A1", combination: "KHTN", capacity: 3, homeroomTeacher: teacher._id.toString() },
        { name: "10A2", combination: "KHXH", capacity: 3 },
      ],
    });
    const batchId = batchRes.body.data._id;

    const csv = [
      "Số báo danh,Họ và tên,Ngày sinh,Giới tính,Tổng điểm xét tuyển,Nguyện vọng 1,Nguyện vọng 2",
      "040001,Nguyễn An,01/01/2011,Nam,44,KHTN,KHXH",
      "040002,Trần Bình,02/02/2011,Nữ,42,KHTN,KHXH",
      "040003,Lê Châu,03/03/2011,Nữ,41,KHXH,KHTN",
    ].join("\n");

    await request(app)
      .post(`/api/v1/placements/${batchId}/import`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", Buffer.from(csv, "utf8"), "apply.csv");

    await request(app)
      .post(`/api/v1/placements/${batchId}/arrange`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});

    // Chưa apply -> DB chính chưa có User mới hay Class mới
    expect(await User.countDocuments({ userCode: /^0400/ })).toBe(0);
    expect(await Class.countDocuments({ academicYear: "2026-2027" })).toBe(0);

    // Export ở trạng thái arranged -> phải có đủ sheet và nhãn "BẢN NHÁP"
    const draftExport = await request(app)
      .get(`/api/v1/placements/${batchId}/export`)
      .set("Authorization", `Bearer ${adminToken}`)
      .buffer(true)
      .parse(binaryParser);
    expect(draftExport.status).toBe(200);
    const draftWb = new ExcelJS.Workbook();
    await draftWb.xlsx.load(draftExport.body);
    expect(draftWb.worksheets.map((s) => s.name)).toEqual(["TongHop", "10A1", "10A2", "ChuaXep"]);
    expect(String(draftWb.getWorksheet("TongHop").getCell("A1").value)).toContain("BẢN NHÁP");

    // Mô phỏng lỗi giữa chừng: đặt 1 học sinh vào lớp không tồn tại rồi gọi apply
    const d3 = await PlacementDetail.findOne({ batchId, examCode: "040003" });
    d3.assignedClassName = "LOP_KHONG_TON_TAI";
    await d3.save();

    const partialApply = await request(app)
      .post(`/api/v1/placements/${batchId}/apply`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    expect(partialApply.status).toBe(200);
    expect(partialApply.body.data.newlyApplied).toBe(2);
    expect(partialApply.body.data.failedCount).toBe(1);
    expect(partialApply.body.data.batchStatus).toBe("arranged");
    expect(partialApply.body.data.temporaryCredentials).toHaveLength(2);

    // Sửa lại lớp hợp lệ cho d3 và gọi apply lần 2 -> chỉ xử lý 1 mục failed, không nhân đôi 2 mục đã applied
    d3.assignedClassName = "10A2";
    await d3.save();

    const retryApply = await request(app)
      .post(`/api/v1/placements/${batchId}/apply`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    expect(retryApply.status).toBe(200);
    expect(retryApply.body.data.newlyApplied).toBe(1);
    expect(retryApply.body.data.alreadyDone).toBe(2);
    expect(retryApply.body.data.failedCount).toBe(0);
    expect(retryApply.body.data.batchStatus).toBe("applied");
    expect(retryApply.body.data.notifiedTeachers).toBe(1);
    expect(retryApply.body.data.temporaryCredentials).toHaveLength(1);

    // Xác minh DB: 3 User mới, không lưu mật khẩu rõ, ClassHistory.changedBy = admin._id, Notification cho GVCN
    const createdUsers = await User.find({ userCode: /^0400/ }).lean();
    expect(createdUsers).toHaveLength(3);
    const plainPw = retryApply.body.data.temporaryCredentials[0].temporaryPassword;
    expect(plainPw.length).toBeGreaterThanOrEqual(8);
    createdUsers.forEach((u) => {
      expect(u.isActivated).toBe(false);
      expect(u.password).not.toBe(plainPw);
      expect(u.password).toMatch(/^\$2[aby]\$/);
    });

    const histories = await ClassHistory.find({ academicYear: "2026-2027", action: "ASSIGN" }).lean();
    expect(histories).toHaveLength(3);
    histories.forEach((h) => expect(h.changedBy.toString()).toBe(admin._id.toString()));

    const notifs = await Notification.find({ recipient: teacher._id }).lean();
    expect(notifs).toHaveLength(1);
    expect(notifs[0].title).toContain("10A1");

    // Không cho xóa đợt đã applied
    const delApplied = await request(app)
      .delete(`/api/v1/placements/${batchId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delApplied.status).toBe(400);

    // Export sau khi applied -> nhãn "CHÍNH THỨC"
    const finalExport = await request(app)
      .get(`/api/v1/placements/${batchId}/export`)
      .set("Authorization", `Bearer ${adminToken}`)
      .buffer(true)
      .parse(binaryParser);
    const finalWb = new ExcelJS.Workbook();
    await finalWb.xlsx.load(finalExport.body);
    expect(String(finalWb.getWorksheet("TongHop").getCell("A1").value)).toContain("CHÍNH THỨC");
  });
});

