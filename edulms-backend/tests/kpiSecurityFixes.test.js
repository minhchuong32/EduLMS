const express = require("express");
const request = require("supertest");
const { hashPasswordsBatch, comparePassword } = require("../src/utils/password");
const { validateRow } = require("../src/services/import.service");
const {
  isLoadTestMode,
  loginIpLimiter,
  apiLimiter,
} = require("../src/middlewares/rateLimit.middleware");

describe("KPI & Security Fixes (K1, Phone Validation, Pagination, IP Rate Limit, LOAD_TEST_MODE)", () => {
  describe("K1 — hashPasswordsBatch with worker_threads (bcrypt cost >= 10)", () => {
    it("băm hàng loạt >= 6 mật khẩu giữ đúng thứ tự và bcrypt cost >= 10", async () => {
      const inputs = ["pwA1", "pwB2", "pwC3", "pwD4", "pwE5", "pwF6"];
      const hashes = await hashPasswordsBatch(inputs, 10);

      expect(hashes).toHaveLength(inputs.length);
      const matches = await Promise.all(
        inputs.map((pw, i) => comparePassword(pw, hashes[i]))
      );
      for (let i = 0; i < inputs.length; i++) {
        expect(hashes[i]).toMatch(/^\$2[aby]\$1[0-9]\$/);
        expect(matches[i]).toBe(true);
      }
    }, 15000);

    it("tự ép cost tối thiểu >= 10 ngay cả khi truyền saltRounds nhỏ hơn 10", async () => {
      const [hash] = await hashPasswordsBatch(["secret123"], 4);
      expect(hash).toMatch(/^\$2[aby]\$10\$/);
      expect(await comparePassword("secret123", hash)).toBe(true);
    });
  });

  describe("Import — Validate số điện thoại từng dòng", () => {
    it("từ chối số điện thoại học sinh không hợp lệ kèm lý do rõ ràng", () => {
      const res = validateRow(
        {
          "Họ và Tên": "Nguyễn Văn A",
          "Mã Học Sinh": "HS901",
          Email: "hs901@edulms.test",
          Lớp: "10A1",
          "Số điện thoại": "12345abc",
        },
        "student"
      );
      expect(res.isValid).toBe(false);
      expect(res.errors.some((e) => e.includes("Số điện thoại"))).toBe(true);
    });

    it("từ chối số điện thoại phụ huynh sai định dạng trong dòng import học sinh", () => {
      const res = validateRow(
        {
          "Họ và Tên": "Trần Thị B",
          "Mã Học Sinh": "HS902",
          Email: "hs902@edulms.test",
          Lớp: "10A1",
          "Email Phụ huynh": "ph902@edulms.test",
          "Số điện thoại PH": "0123",
        },
        "student"
      );
      expect(res.isValid).toBe(false);
      expect(res.errors.some((e) => e.includes("Số điện thoại Phụ huynh"))).toBe(true);
    });

    it("chấp nhận số điện thoại Việt Nam hợp lệ (09x, +849x, có khoảng trắng)", () => {
      const res1 = validateRow(
        {
          "Họ và Tên": "Lê Văn C",
          "Mã Giáo Viên": "GV901",
          Email: "gv901@edulms.test",
          "Số điện thoại": "090 123 4567",
        },
        "teacher"
      );
      const res2 = validateRow(
        {
          "Họ và Tên": "Phạm Thị D",
          "Mã Giáo Viên": "GV902",
          Email: "gv902@edulms.test",
          "Số điện thoại": "+84987654321",
        },
        "teacher"
      );
      expect(res1.isValid).toBe(true);
      expect(res2.isValid).toBe(true);
    });
  });

  describe("N1 — LOAD_TEST_MODE mặc định tắt và bị bỏ qua khi NODE_ENV=production", () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalLoadTest = process.env.LOAD_TEST_MODE;

    afterEach(() => {
      process.env.NODE_ENV = originalNodeEnv;
      if (originalLoadTest === undefined) {
        delete process.env.LOAD_TEST_MODE;
      } else {
        process.env.LOAD_TEST_MODE = originalLoadTest;
      }
    });

    it("mặc định tắt khi chưa thiết lập LOAD_TEST_MODE", () => {
      delete process.env.LOAD_TEST_MODE;
      process.env.NODE_ENV = "test";
      expect(isLoadTestMode()).toBe(false);
    });

    it("bật khi LOAD_TEST_MODE=true ở môi trường phi production", () => {
      process.env.LOAD_TEST_MODE = "true";
      process.env.NODE_ENV = "development";
      expect(isLoadTestMode()).toBe(true);
    });

    it("luôn bị bỏ qua (false) khi NODE_ENV=production dù LOAD_TEST_MODE=true", () => {
      process.env.LOAD_TEST_MODE = "true";
      process.env.NODE_ENV = "production";
      expect(isLoadTestMode()).toBe(false);
    });
  });

  describe("N2 — loginIpLimiter chặn nhiều email khác nhau từ cùng 1 IP (chỉ đếm lần sai)", () => {
    it("trả 429 ở lần đăng nhập thất bại thứ 11 dù đổi email mỗi lần; lần thành công không bị tính", async () => {
      const testApp = express();
      testApp.use(express.json());
      testApp.post("/login-test", loginIpLimiter, (req, res) => {
        if (req.body.ok) {
          return res.status(200).json({ success: true });
        }
        return res.status(401).json({ success: false, message: "Sai mật khẩu" });
      });

      // 3 lần đăng nhập thành công -> không cộng vào bộ đếm lỗi
      for (let i = 0; i < 3; i++) {
        const okRes = await request(testApp)
          .post("/login-test")
          .send({ email: `ok${i}@edulms.test`, ok: true });
        expect(okRes.status).toBe(200);
      }

      // 10 lần đăng nhập thất bại với 10 email khác nhau từ cùng 1 IP -> đều trả 401
      for (let i = 1; i <= 10; i++) {
        const failRes = await request(testApp)
          .post("/login-test")
          .send({ email: `victim${i}@edulms.test`, ok: false });
        expect(failRes.status).toBe(401);
      }

      // Lần thất bại thứ 11 với email mới -> bị chặn 429 theo IP
      const blockedRes = await request(testApp)
        .post("/login-test")
        .send({ email: "victim11@edulms.test", ok: false });
      expect(blockedRes.status).toBe(429);
      expect(blockedRes.body.success).toBe(false);
    });

    it("apiLimiter tôn trọng LOAD_TEST_MODE trong môi trường test", async () => {
      const prev = process.env.LOAD_TEST_MODE;
      process.env.LOAD_TEST_MODE = "true";
      try {
        const testApp = express();
        testApp.get("/ping", apiLimiter, (_req, res) => res.json({ ok: true }));
        const res = await request(testApp).get("/ping");
        expect(res.status).toBe(200);
      } finally {
        if (prev === undefined) delete process.env.LOAD_TEST_MODE;
        else process.env.LOAD_TEST_MODE = prev;
      }
    });
  });
});
