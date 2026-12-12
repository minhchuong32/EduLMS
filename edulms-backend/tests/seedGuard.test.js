const { getDatabaseName } = require("../src/utils/mongoUri");
const {
  assertSeedAllowed,
  assertSeedPasswordValid,
} = require("../src/scripts/seed");

describe("Part 1 - mongoUri & seed.js Environment Guard", () => {
  describe("1.1 getDatabaseName(uri)", () => {
    it("trích xuất đúng tên DB từ mongodb+srv://", () => {
      expect(
        getDatabaseName(
          "mongodb+srv://user:pass@cluster0.abcde.mongodb.net/edulms_staging?retryWrites=true&w=majority"
        )
      ).toBe("edulms_staging");
    });

    it("trích xuất đúng tên DB từ mongodb:// nhiều host", () => {
      expect(
        getDatabaseName(
          "mongodb://user:pass@host1:27017,host2:27017,host3:27017/edulms_local?replicaSet=rs0"
        )
      ).toBe("edulms_local");
    });

    it("trả về null nếu URI không có tên DB", () => {
      expect(getDatabaseName("mongodb://localhost:27017")).toBeNull();
      expect(getDatabaseName("mongodb://localhost:27017/")).toBeNull();
      expect(getDatabaseName("mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true")).toBeNull();
      expect(getDatabaseName("")).toBeNull();
      expect(getDatabaseName(null)).toBeNull();
    });

    it("decodeURIComponent tên DB và không nhầm với chuỗi trong mật khẩu", () => {
      expect(
        getDatabaseName(
          "mongodb+srv://admin:staging_pass@cluster.mongodb.net/edulms_prod?retryWrites=true"
        )
      ).toBe("edulms_prod");
      expect(
        getDatabaseName("mongodb://localhost:27017/edulms%5Fdev?authSource=admin")
      ).toBe("edulms_dev");
    });
  });

  describe("1.2 assertSeedAllowed(uri, env)", () => {
    it("cho phép DB kết thúc bằng _local, _staging, _dev, _test khi không phải production", () => {
      expect(
        assertSeedAllowed("mongodb://localhost:27017/edulms_local", {
          NODE_ENV: "development",
        })
      ).toBe("edulms_local");
      expect(
        assertSeedAllowed("mongodb+srv://u:p@c.mongodb.net/edulms_staging", {
          NODE_ENV: "staging",
        })
      ).toBe("edulms_staging");
      expect(
        assertSeedAllowed("mongodb://localhost:27017/edulms-dev", {
          NODE_ENV: "development",
        })
      ).toBe("edulms-dev");
      expect(
        assertSeedAllowed("mongodb://localhost:27017/edulms_test", {
          NODE_ENV: "test",
        })
      ).toBe("edulms_test");
    });

    it("từ chối khi mật khẩu chứa chữ staging nhưng tên DB là edulms_prod", () => {
      expect(() =>
        assertSeedAllowed(
          "mongodb+srv://user:my_staging_password@cluster.mongodb.net/edulms_prod?retryWrites=true",
          { NODE_ENV: "development" }
        )
      ).toThrow(/edulms_prod/);
    });

    it("từ chối edulms_prod, edulms (không hậu tố), URI không có tên DB và NODE_ENV=production", () => {
      expect(() =>
        assertSeedAllowed("mongodb://localhost:27017/edulms_prod", {
          NODE_ENV: "development",
        })
      ).toThrow();
      expect(() =>
        assertSeedAllowed("mongodb://localhost:27017/edulms", {
          NODE_ENV: "development",
        })
      ).toThrow();
      expect(() =>
        assertSeedAllowed("mongodb://localhost:27017/", {
          NODE_ENV: "development",
        })
      ).toThrow();
      expect(() =>
        assertSeedAllowed("mongodb://localhost:27017/edulms_local", {
          NODE_ENV: "production",
        })
      ).toThrow(/NODE_ENV=production/);
    });

    it("không làm lộ MONGO_URI (chứa user:pass) trong thông báo lỗi", () => {
      const secretUri = "mongodb+srv://secretuser:SuperSecretPass123@cluster.mongodb.net/edulms_prod";
      let errMsg = "";
      try {
        assertSeedAllowed(secretUri, { NODE_ENV: "development" });
      } catch (err) {
        errMsg = err.message;
      }
      expect(errMsg).not.toContain("SuperSecretPass123");
      expect(errMsg).not.toContain("secretuser");
    });
  });

  describe("1.3 assertSeedPasswordValid(password)", () => {
    it("từ chối khi thiếu mật khẩu hoặc chỉ chứa khoảng trắng", () => {
      expect(() => assertSeedPasswordValid("")).toThrow();
      expect(() => assertSeedPasswordValid("   ")).toThrow();
      expect(() => assertSeedPasswordValid(null)).toThrow();
    });

    it("chấp nhận mật khẩu dev/local như 123 hoặc mật khẩu mạnh", () => {
      expect(assertSeedPasswordValid("123")).toBe(true);
      expect(assertSeedPasswordValid("StrongSeedPass#2026!")).toBe(true);
    });
  });
});

