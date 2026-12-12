const request = require("supertest");
const app = require("../src/app");
const {
  rejectMongoOperators,
  validateObjectIdParams,
  validateBody,
} = require("../src/middlewares/validate.middleware");

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe("Input Validation & NoSQL Injection Middleware", () => {
  it("rejectMongoOperators chặn toán tử $ và key chứa dấu chấm với HTTP 400", () => {
    const next = jest.fn();
    const res1 = createMockRes();
    rejectMongoOperators(
      { body: { email: { $ne: null } }, query: {} },
      res1,
      next
    );
    expect(res1.status).toHaveBeenCalledWith(400);
    expect(next).not.toHaveBeenCalled();

    const res2 = createMockRes();
    rejectMongoOperators(
      { body: {}, query: { "user.role": "admin" } },
      res2,
      next
    );
    expect(res2.status).toHaveBeenCalledWith(400);
    expect(next).not.toHaveBeenCalled();

    const res3 = createMockRes();
    rejectMongoOperators(
      { body: { email: "user@edulms.edu.vn" }, query: { page: "1" } },
      res3,
      next
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("validateObjectIdParams trả về 400 khi param không phải ObjectId hợp lệ", () => {
    const middleware = validateObjectIdParams("id");
    const next = jest.fn();
    const res = createMockRes();

    middleware({ params: { id: "invalid-id" } }, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(next).not.toHaveBeenCalled();

    middleware({ params: { id: "507f1f77bcf86cd799439011" } }, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("validateBody kiểm tra kiểu dữ liệu, bắt buộc, độ dài, khoảng số và enum", () => {
    const schemaMiddleware = validateBody({
      title: { required: true, type: "string", minLength: 2, maxLength: 50, label: "Tiêu đề" },
      score: { type: "number", min: 0, max: 10, label: "Điểm" },
      isActive: { type: "boolean" },
      tags: { type: "array" },
      refId: { type: "objectId" },
      status: { type: "string", enum: ["open", "locked"] },
    });

    const next = jest.fn();

    // Thiếu required
    const resMissing = createMockRes();
    schemaMiddleware({ body: {} }, resMissing, next);
    expect(resMissing.status).toHaveBeenCalledWith(400);

    // Sai kiểu string
    const resBadType = createMockRes();
    schemaMiddleware({ body: { title: 123 } }, resBadType, next);
    expect(resBadType.status).toHaveBeenCalledWith(400);

    // Điểm ngoài khoảng [0, 10]
    const resBadNum = createMockRes();
    schemaMiddleware({ body: { title: "Hợp lệ", score: 11 } }, resBadNum, next);
    expect(resBadNum.status).toHaveBeenCalledWith(400);

    // Sai enum
    const resBadEnum = createMockRes();
    schemaMiddleware({ body: { title: "Hợp lệ", status: "unknown" } }, resBadEnum, next);
    expect(resBadEnum.status).toHaveBeenCalledWith(400);

    // Hợp lệ toàn bộ
    const resOk = createMockRes();
    schemaMiddleware(
      {
        body: {
          title: "Bài tập 1",
          score: 9,
          isActive: true,
          tags: ["toan"],
          refId: "507f1f77bcf86cd799439011",
          status: "open",
        },
      },
      resOk,
      next
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("POST /api/v1/auth/login chặn NoSQL injection và sai kiểu dữ liệu bằng HTTP 400", async () => {
    const nosqlRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: { $ne: null }, password: "x" });
    expect(nosqlRes.status).toBe(400);
    expect(nosqlRes.body.success).toBe(false);

    const arrayEmailRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: ["admin@edulms.edu.vn"], password: "x" });
    expect(arrayEmailRes.status).toBe(400);
    expect(arrayEmailRes.body.success).toBe(false);
  });
});

