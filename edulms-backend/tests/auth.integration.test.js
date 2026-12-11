const os = require("os");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const app = require("../src/app");
const User = require("../src/models/User");
const RefreshToken = require("../src/models/RefreshToken");
const { hashPassword, comparePassword } = require("../src/utils/password");

function extractCookieValue(setCookieHeaders, name) {
  if (!Array.isArray(setCookieHeaders)) return null;
  const target = setCookieHeaders.find((c) => c.startsWith(`${name}=`));
  if (!target) return null;
  return target.split(";")[0].slice(name.length + 1);
}

describe("Auth & RBAC Integration Tests (Supertest + mongodb-memory-server)", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });
    await Promise.all([User.syncIndexes(), RefreshToken.syncIndexes()]);
  }, 90000);

  afterEach(async () => {
    await Promise.all([User.deleteMany({}), RefreshToken.deleteMany({})]);
  });

  afterAll(async () => {
    await mongoose.disconnect().catch(() => {});
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  describe("Kích hoạt tài khoản (/verify-activation & /activate)", () => {
    it("từ chối khi mã định danh hoặc email không khớp", async () => {
      await User.create({
        fullName: "Học sinh A",
        email: "hsa@edulms.test",
        userCode: "HS_ACT_01",
        password: await hashPassword("TempPass@123"),
        role: "student",
        isActivated: false,
      });

      const badVerify = await request(app)
        .post("/api/v1/auth/verify-activation")
        .send({ userCode: "HS_WRONG", email: "hsa@edulms.test" });
      expect(badVerify.status).toBe(400);
      expect(badVerify.body.success).toBe(false);

      const badActivate = await request(app)
        .post("/api/v1/auth/activate")
        .send({
          userCode: "HS_ACT_01",
          email: "wrong@edulms.test",
          password: "NewPassword123",
        });
      expect(badActivate.status).toBe(400);
      expect(badActivate.body.success).toBe(false);
    });

    it("kích hoạt thành công với mã đúng và chặn kích hoạt lại lần hai", async () => {
      await User.create({
        fullName: "Học sinh B",
        email: "hsb@edulms.test",
        userCode: "HS_ACT_02",
        password: await hashPassword("TempPass@123"),
        role: "student",
        className: "10A1",
        isActivated: false,
        mustChangePassword: true,
      });

      const verifyRes = await request(app)
        .post("/api/v1/auth/verify-activation")
        .send({ userCode: "HS_ACT_02", email: "hsb@edulms.test" });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.fullName).toBe("Học sinh B");

      const activateRes = await request(app)
        .post("/api/v1/auth/activate")
        .send({
          userCode: "HS_ACT_02",
          email: "hsb@edulms.test",
          password: "ActivatedPass123",
        });
      expect(activateRes.status).toBe(200);
      expect(activateRes.body.data.isActivated).toBe(true);

      const dbUser = await User.findOne({ userCode: "HS_ACT_02" });
      expect(dbUser.isActivated).toBe(true);
      expect(dbUser.mustChangePassword).toBe(false);
      expect(await comparePassword("ActivatedPass123", dbUser.password)).toBe(true);

      // Kích hoạt lại bị chặn
      const reactivateRes = await request(app)
        .post("/api/v1/auth/activate")
        .send({
          userCode: "HS_ACT_02",
          email: "hsb@edulms.test",
          password: "AnotherPass123",
        });
      expect(reactivateRes.status).toBe(400);
      expect(reactivateRes.body.message).toMatch(/đã được kích hoạt/i);
    });
  });

  describe("Đăng nhập, Rotation Refresh Token & Đăng xuất", () => {
    it("chặn tài khoản chưa kích hoạt (403) và sai mật khẩu (401)", async () => {
      await User.create({
        fullName: "Chưa kích hoạt",
        email: "unactivated@edulms.test",
        userCode: "HS_UNACT",
        password: await hashPassword("ValidPass123"),
        role: "student",
        isActivated: false,
      });

      const unactRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "unactivated@edulms.test", password: "ValidPass123" });
      expect(unactRes.status).toBe(403);

      await User.create({
        fullName: "Đã kích hoạt",
        email: "loginfail@edulms.test",
        userCode: "HS_LOGINFAIL",
        password: await hashPassword("ValidPass123"),
        role: "student",
        isActivated: true,
      });

      const wrongPassRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "loginfail@edulms.test", password: "WrongPassword" });
      expect(wrongPassRes.status).toBe(401);
    });

    it("đăng nhập thành công, xoay vòng refresh token, chặn reuse và đăng xuất sạch", async () => {
      await User.create({
        fullName: "Giáo viên T",
        email: "teacher.flow@edulms.test",
        userCode: "GV_FLOW",
        password: await hashPassword("TeacherPass123"),
        role: "teacher",
        isActivated: true,
      });

      // 1. Đăng nhập
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "teacher.flow@edulms.test", password: "TeacherPass123" });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.data.accessToken).toBeDefined();

      const refreshCookie1 = extractCookieValue(
        loginRes.headers["set-cookie"],
        "refreshToken"
      );
      expect(refreshCookie1).toBeTruthy();

      const storedAfterLogin = await RefreshToken.find({});
      expect(storedAfterLogin).toHaveLength(1);

      // 2. Lấy /auth/me với Access Token
      const meRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${loginRes.body.data.accessToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.email).toBe("teacher.flow@edulms.test");

      // 3. Rotation Refresh Token
      const refreshRes = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", [`refreshToken=${refreshCookie1}`]);
      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.data.accessToken).toBeDefined();

      const refreshCookie2 = extractCookieValue(
        refreshRes.headers["set-cookie"],
        "refreshToken"
      );
      expect(refreshCookie2).toBeTruthy();
      expect(refreshCookie2).not.toBe(refreshCookie1);

      // Token cũ không còn dùng được
      const reuseRes = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", [`refreshToken=${refreshCookie1}`]);
      expect(reuseRes.status).toBe(401);

      // 4. Đăng xuất xóa token trong DB và xóa cookie
      const logoutRes = await request(app)
        .post("/api/v1/auth/logout")
        .set("Authorization", `Bearer ${refreshRes.body.data.accessToken}`)
        .set("Cookie", [`refreshToken=${refreshCookie2}`]);
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.headers["set-cookie"].join(";")).toMatch(/Max-Age=0|expires=/i);

      const storedAfterLogout = await RefreshToken.find({});
      expect(storedAfterLogout).toHaveLength(0);

      const afterLogoutRefresh = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", [`refreshToken=${refreshCookie2}`]);
      expect(afterLogoutRefresh.status).toBe(401);
    });
  });

  describe("Ma trận phân quyền 401 / 403", () => {
    it("kiểm tra ma trận quyền giữa admin, teacher, student, parent", async () => {
      const roles = ["admin", "teacher", "student", "parent"];
      const tokens = {};

      for (const role of roles) {
        const email = `${role}.rbac@edulms.test`;
        await User.create({
          fullName: `User ${role}`,
          email,
          userCode: `RBAC_${role.toUpperCase()}`,
          password: await hashPassword("RbacPass123"),
          role,
          isActivated: true,
        });
        const res = await request(app)
          .post("/api/v1/auth/login")
          .send({ email, password: "RbacPass123" });
        tokens[role] = res.body.data.accessToken;
      }

      // Chưa đăng nhập -> 401
      const unauthRes = await request(app).get("/api/v1/health/details");
      expect(unauthRes.status).toBe(401);

      // Admin route: admin 200; teacher/student/parent -> 403
      const adminOk = await request(app)
        .get("/api/v1/health/details")
        .set("Authorization", `Bearer ${tokens.admin}`);
      expect(adminOk.status).toBe(200);

      for (const nonAdmin of ["teacher", "student", "parent"]) {
        const forbiddenAdminRoute = await request(app)
          .get("/api/v1/admin/import/template/student")
          .set("Authorization", `Bearer ${tokens[nonAdmin]}`);
        expect(forbiddenAdminRoute.status).toBe(403);
      }

      // Parent route: student -> 403; parent -> 200
      const studentOnParent = await request(app)
        .get("/api/v1/parent/children")
        .set("Authorization", `Bearer ${tokens.student}`);
      expect(studentOnParent.status).toBe(403);

      const parentOk = await request(app)
        .get("/api/v1/parent/children")
        .set("Authorization", `Bearer ${tokens.parent}`);
      expect(parentOk.status).toBe(200);
    }, 15000);
  });
});

