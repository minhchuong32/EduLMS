const path = require("path");
const swaggerJsdoc = require("swagger-jsdoc");

const swaggerDefinition = {
  openapi: "3.0.3",
  info: {
    title: "Edu-LMS Backend API",
    version: "1.0.0",
    description: [
      "Tài liệu REST API chính thức cho hệ thống quản lý học tập trường THPT **Edu-LMS**.",
      "",
      "### Xác thực JWT & Phiên đăng nhập",
      "- **Access Token**: Gửi qua header `Authorization: Bearer <accessToken>` (hết hạn mặc định `15m`).",
      "- **Refresh Token**: Lưu trong cookie `HttpOnly` (`refreshToken`), tự động gửi kèm với `withCredentials: true` khi gọi `POST /auth/refresh` hoặc `POST /auth/logout`.",
      "- **Phân quyền (RBAC)**: 4 vai trò `admin`, `teacher`, `student`, `parent`.",
      "",
      "### Định dạng phản hồi & Mã lỗi chuẩn",
      "- Thành công: `{ success: true, message: string, data: any, pagination?: object }`",
      "- Lỗi (`400`, `401`, `403`, `404`, `409`, `413`, `415`, `429`, `500`): `{ success: false, message: string }`",
    ].join("\n"),
  },
  servers: [
    { url: "/api/v1", description: "API v1 (Mặc định)" },
    { url: "/api", description: "API alias tương thích" },
  ],
  tags: [
    { name: "Health", description: "Kiểm tra trạng thái hoạt động hệ thống" },
    { name: "Auth", description: "Kích hoạt tài khoản, đăng nhập, làm mới token và đăng xuất" },
    { name: "Admin Import", description: "Import người dùng hàng loạt bằng Excel (.xlsx)" },
    { name: "Academic", description: "Quản lý Khối, Môn học, Lớp học, Phân công giảng dạy & Học sinh" },
    { name: "Timetables", description: "Quản lý Thời khóa biểu và kiểm tra trùng tiết" },
    { name: "Lessons", description: "Quản lý Nội dung bài giảng & tệp đính kèm" },
    { name: "Assignments", description: "Quản lý Bài tập theo lớp – môn" },
    { name: "Submissions", description: "Nộp bài tập, tính trễ hạn và chấm điểm" },
    { name: "Questions", description: "Ngân hàng câu hỏi trắc nghiệm" },
    { name: "Exams", description: "Đề kiểm tra, làm bài và chấm điểm tự động" },
    { name: "Gradebook", description: "Sổ điểm theo hệ số và xếp loại học lực" },
    { name: "Notifications", description: "Thông báo người dùng và đánh dấu đã đọc" },
    { name: "Parent", description: "Cổng thông tin Phụ huynh (chỉ đọc)" },
    { name: "Upload", description: "Tải lên và xóa tệp qua Cloudinary" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Access Token JWT nhận được từ POST /auth/login hoặc POST /auth/refresh",
      },
      cookieAuth: {
        type: "apiKey",
        in: "cookie",
        name: "refreshToken",
        description: "HttpOnly Cookie chứa Refresh Token (7 ngày)",
      },
    },
    schemas: {
      SuccessResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string", example: "Thao tác thành công" },
          data: { nullable: true },
        },
      },
      ErrorResponse: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string", example: "Dữ liệu đầu vào không hợp lệ!" },
          stack: { type: "string", nullable: true, example: null },
        },
      },
      PaginationMeta: {
        type: "object",
        properties: {
          total: { type: "integer", example: 45 },
          page: { type: "integer", example: 1 },
          limit: { type: "integer", example: 20 },
          totalPages: { type: "integer", example: 3 },
        },
      },
      LoginRequest: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email", example: "teacher1@edulms.test" },
          password: { type: "string", format: "password", example: "MatKhau@123" },
        },
      },
      ActivateRequest: {
        type: "object",
        required: ["userCode", "email", "password"],
        properties: {
          userCode: { type: "string", example: "HS001" },
          email: { type: "string", format: "email", example: "hs001@edulms.test" },
          password: { type: "string", minLength: 6, example: "NewPass@2026" },
        },
      },
      GradeRecordRequest: {
        type: "object",
        required: ["student", "teachingAssignment", "semester", "gradeType", "value"],
        properties: {
          student: { type: "string", example: "65f1a2b3c4d5e6f7a8b9c0d1" },
          teachingAssignment: { type: "string", example: "65f1a2b3c4d5e6f7a8b9c0d2" },
          semester: { type: "string", enum: ["HK1", "HK2", "CaNam"], example: "HK1" },
          gradeType: {
            type: "string",
            enum: ["oral", "15min", "regular", "45min", "midterm", "final"],
            example: "midterm",
          },
          value: { type: "number", minimum: 0, maximum: 10, example: 8.5 },
          weight: { type: "number", minimum: 0.1, example: 2 },
          note: { type: "string", example: "Kiểm tra giữa kỳ 1" },
        },
      },
      AssignmentRequest: {
        type: "object",
        required: ["teachingAssignment", "title", "dueDate"],
        properties: {
          teachingAssignment: { type: "string", example: "65f1a2b3c4d5e6f7a8b9c0d2" },
          title: { type: "string", minLength: 2, maxLength: 200, example: "Bài tập Chương 1" },
          description: { type: "string", example: "Hoàn thành bài 1 đến bài 5" },
          dueDate: { type: "string", format: "date-time", example: "2026-12-20T23:59:00.000Z" },
          attachmentUrl: { type: "string", example: "https://res.cloudinary.com/demo/raw/upload/v1/de.pdf" },
          status: { type: "string", enum: ["open", "locked"], example: "open" },
        },
      },
      SubmissionRequest: {
        type: "object",
        required: ["assignment", "fileUrl"],
        properties: {
          assignment: { type: "string", example: "65f1a2b3c4d5e6f7a8b9c0d3" },
          fileUrl: { type: "string", example: "https://res.cloudinary.com/demo/raw/upload/v1/bailam.pdf" },
          note: { type: "string", example: "Em nộp bài đúng hạn" },
        },
      },
    },
    responses: {
      BadRequest400: {
        description: "400 Bad Request – Dữ liệu đầu vào hoặc tham số không hợp lệ",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      Unauthorized401: {
        description: "401 Unauthorized – Thiếu hoặc token JWT không hợp lệ / hết hạn",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      Forbidden403: {
        description: "403 Forbidden – Không đủ quyền truy cập tài nguyên (RBAC / IDOR)",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      NotFound404: {
        description: "404 Not Found – Không tìm thấy tài nguyên",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      Conflict409: {
        description: "409 Conflict – Xung đột dữ liệu hoặc trùng lịch / bản ghi",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      RateLimited429: {
        description: "429 Too Many Requests – Vượt quá giới hạn tần suất gọi API",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      ServerError500: {
        description: "500 Internal Server Error – Lỗi máy chủ nội bộ",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
    },
  },
};

const options = {
  definition: swaggerDefinition,
  apis: [path.join(__dirname, "../routes/*.js").replace(/\\/g, "/")],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
