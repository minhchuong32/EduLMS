const request = require("supertest");
const app = require("../src/app");

describe("Swagger / OpenAPI Documentation", () => {
  it("GET /api-docs.json trả về OpenAPI 3.0.3 spec đầy đủ resource, JWT security và error responses", async () => {
    const res = await request(app).get("/api-docs.json");

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.0.3");
    expect(res.body.info.title).toBe("Edu-LMS Backend API");

    // Kiểm tra Security Schemes (JWT Bearer & HttpOnly Cookie)
    expect(res.body.components.securitySchemes.bearerAuth).toMatchObject({
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
    });
    expect(res.body.components.securitySchemes.cookieAuth).toMatchObject({
      type: "apiKey",
      in: "cookie",
      name: "refreshToken",
    });

    // Kiểm tra chuẩn hóa mã lỗi
    expect(Object.keys(res.body.components.responses)).toEqual(
      expect.arrayContaining([
        "BadRequest400",
        "Unauthorized401",
        "Forbidden403",
        "NotFound404",
        "Conflict409",
        "RateLimited429",
        "ServerError500",
      ])
    );

    // Kiểm tra các endpoint chính đã được tài liệu hóa từ JSDoc
    const paths = Object.keys(res.body.paths || {});
    expect(paths).toEqual(
      expect.arrayContaining([
        "/health",
        "/health/details",
        "/auth/login",
        "/auth/refresh",
        "/auth/logout",
        "/auth/me",
        "/admin/import/{role}",
        "/academic/classes/{id}/students",
        "/timetables/my-schedule",
        "/lessons",
        "/assignments",
        "/submissions",
        "/questions",
        "/exams",
        "/gradebook",
        "/notifications",
        "/parent/children",
        "/upload",
      ])
    );
  });

  it("GET /api-docs/ trả về giao diện Swagger UI (200 OK)", async () => {
    const res = await request(app).get("/api-docs/");
    expect(res.status).toBe(200);
    expect(res.text).toContain("Edu-LMS API Documentation");
    expect(res.text).toContain("swagger-ui");
  });
});

