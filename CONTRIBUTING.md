# Hướng dẫn Đóng góp & Quy chuẩn Coding Convention — Edu-LMS

Tài liệu này quy định các chuẩn mực kỹ thuật, quy tắc đặt tên, quy trình Git/Pull Request và hướng dẫn kiểm thử đang áp dụng thực tế trong monorepo **Edu-LMS** (`edulms-backend` và `edulms-frontend`).

---

## 1. Tổng quan & Yêu cầu môi trường

### Công cụ & Phiên bản bắt buộc
- **Node.js**: `>= 24` (khớp với `engines.node` trong `edulms-backend/package.json`, `edulms-frontend/package.json` và `NODE_VERSION: 24` trong `.github/workflows/ci.yml`).
- **MongoDB**: `>= 6.0` (chạy cục bộ qua Docker Compose `mongo:6.0` hoặc MongoDB Atlas; CI sử dụng `mongo:7`).
- **Docker & Docker Compose** (khuyến nghị khi phát triển cục bộ đồng bộ).

### Cài đặt & Cấu hình ban đầu
1. Cài đặt dependencies cho từng ứng dụng:
   ```bash
   cd edulms-backend && npm install
   cd ../edulms-frontend && npm install
   ```
2. Tạo tệp `.env` từ tệp mẫu tương ứng (**tuyệt đối không commit tệp `.env` thật**):
   - Root (cho Docker Compose): `.env.example` → `.env`
   - Backend: `edulms-backend/.env.example` → `edulms-backend/.env` (`MONGO_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET` ≥ 32 ký tự và khác nhau, `CLIENT_URL`, cấu hình `CLOUDINARY_*`, `SMTP_*`...)
   - Frontend: `edulms-frontend/.env.example` → `edulms-frontend/.env` (`VITE_API_URL`)
3. Khởi chạy phát triển cục bộ:
   - **Backend**: `cd edulms-backend && npm run dev` (`nodemon src/server.js`, cổng `5000`).
   - **Frontend**: `cd edulms-frontend && npm run dev` (`vite`, cổng `5173`).
   - **Hoặc dùng Docker**: `docker compose up --build -d` (xem chi tiết tại `README.md`).

---

## 2. Quy chuẩn Code Style & Linting (Coding Convention)

Dự án sử dụng **ESLint Flat Config** cho cả Backend và Frontend, và **Prettier** cho Backend.

### Quy tắc ESLint Backend (`edulms-backend/eslint.config.js`)
- Hệ module: **CommonJS** (`"type": "commonjs"`, `require` / `module.exports`).
- Kế thừa bộ quy tắc `@eslint/js` (`js.configs.recommended`), hỗ trợ Node globals và Jest globals (`tests/**/*.js`).
- `no-unused-vars`: **error** — ngoại trừ tham số hàm bắt đầu bằng dấu gạch dưới (`argsIgnorePattern: "^_"`, ví dụ `_req`, `_next`) và biến lỗi trong khối `catch` (`caughtErrors: "none"`).
- `no-console`: `"off"` (cho phép `console.log`/`console.error` ở server/script, nhưng không được in secret, mật khẩu hoặc `MONGO_URI`).
- Bỏ qua thư mục: `node_modules/**`, `dist/**`, `coverage/**`.

### Quy tắc Prettier Backend (`edulms-backend/.prettierrc`)
- `semi`: `true` (bắt buộc có dấu chấm phẩy `;` cuối câu lệnh).
- `singleQuote`: `false` (dùng dấu nháy kép `"` cho chuỗi).
- `trailingComma`: `"es5"` (dấu phẩy cuối ở object/array nhiều dòng).
- `printWidth`: `80` (giới hạn độ rộng dòng khuyến nghị 80 ký tự).

### Quy tắc ESLint Frontend (`edulms-frontend/eslint.config.js`)
- Hệ module: **ES Modules** (`"type": "module"`, `import` / `export`).
- Kế thừa `@eslint/js` (`js.configs.recommended`), `eslint-plugin-react-hooks` (`reactHooks.configs.flat.recommended`) và `eslint-plugin-react-refresh` (`reactRefresh.configs.vite`).
- Bật JSX (`ecmaFeatures.jsx: true`), hỗ trợ Browser và Node globals.
- *(Lưu ý: `edulms-frontend` hiện chưa có tệp `.prettierrc` riêng; khuyến nghị giữ nhất quán thụt lề 2 dấu cách, dấu nháy đơn `'` và tuân thủ sạch cảnh báo `eslint-plugin-react-hooks`).*

### Lệnh kiểm tra & định dạng
```bash
# Backend
cd edulms-backend
npm run lint           # Chạy eslint .
npm run format:check   # Kiểm tra định dạng bằng prettier --check .
npm run format         # Tự động định dạng bằng prettier --write .

# Frontend
cd edulms-frontend
npm run lint           # Chạy eslint .
```

> **Ghi chú về Git Hooks:** Repository hiện **chưa cài đặt** Husky (`.husky/`), `lint-staged` hay `commitlint` cục bộ. Toàn bộ kiểm tra tự động được thực thi qua GitHub Actions (`.github/workflows/ci.yml`). Khuyến nghị lập trình viên tự chạy `npm run lint` trước khi commit (hoặc cân nhắc bổ sung Husky nếu nhóm thống nhất).

---

## 3. Quy ước Đặt tên (Naming Conventions)

### Thư mục & Tệp tin
- **Thư mục**: `lowercase` (`src/controllers`, `src/services`, `src/middlewares`, `src/features/admin`, `src/components/common`).
- **Tệp Backend (`edulms-backend/src/`)**: dùng `camelCase.<layer>.js` theo tầng kiến trúc:
  - Models (`PascalCase`): `User.js`, `GradeRecord.js`, `TeachingAssignment.js`, `ExamAttempt.js`
  - Controllers: `auth.controller.js`, `adminUser.controller.js`, `adminReport.controller.js`
  - Services: `auth.service.js`, `gradebook.service.js`, `submission.service.js`, `import.service.js`
  - Routes: `auth.routes.js`, `admin.routes.js`, `academic.routes.js`, `gradebook.routes.js`
  - Middlewares: `auth.middleware.js`, `rbac.middleware.js`, `validate.middleware.js`, `rateLimit.middleware.js`
  - Scripts: `seed.js`, `create-admin.js`
  - Tests: `<tên-module>.test.js` hoặc `<tên-module>.integration.test.js` (vd: `tests/auth.integration.test.js`, `tests/security/phase1.config.test.js`)
- **Tệp Frontend (`edulms-frontend/src/`)**:
  - React Components / Pages / Layouts: `PascalCase.jsx` (`AdminDashboard.jsx`, `UsersManagementPage.jsx`, `ErrorBoundary.jsx`, `DashboardLayout.jsx`)
  - API clients, Context, Utils, Constants: `camelCase.js` (`axiosClient.js`, `adminApi.js`, `youtubeUtils.js`, `navigation.js`)
  - Tests: `<TênComponent>.test.jsx` hoặc `<tênUtil>.test.js` (`src/test/features/AdminDashboard.test.jsx`, `src/test/utils/gradeCalculator.test.js`)

### Biến, Hàm, Class & API Endpoints
- **Biến & Hàm**: `camelCase` (`getAdminDashboardStats`, `calculateIsLate`, `verifyParentChildAccess`). Tham số không sử dụng đặt tiền tố `_` (`_req`, `_next`).
- **Hằng số toàn cục**: `UPPER_SNAKE_CASE` (`MIN_SECRET_LENGTH`, `VALID_ROLES`, `DEFAULT_GRADE_WEIGHTS`, `ROLE_NAVIGATION_MENU`).
- **API Endpoints**: Danh từ số nhiều, `kebab-case`, đặt dưới tiền tố `/api/v1` (và alias `/api`), ví dụ:
  - `/api/v1/auth/login`, `/api/v1/admin/users`, `/api/v1/admin/reports/export`
  - `/api/v1/academic/admin-dashboard`, `/api/v1/grade-records`, `/api/v1/parent/children/:studentId/grades`

---

## 4. Quy trình làm việc với Git (Git Workflow)

### Quy ước đặt tên nhánh (Branch Naming)
Luôn tách nhánh mới từ nhánh `dev` (không commit/push trực tiếp lên `dev` hoặc `main`).
- **Nhánh tính năng / Epic theo Jira**: `EL-<số>-<mô-tả-ngắn-kebab-case>`
  - Ví dụ thực tế trong repo: `EL-10-hiệu-nang-bảo-mật-kiểm-thử-triển-khai`, `EL-42-student-gradebook-api`
- **Nhánh sửa lỗi độc lập**: `fix/<mô-tả-ngắn-kebab-case>`
  - Ví dụ thực tế trong repo: `fix/audit-all-features`, `fix/resolve-env-example-conflict`

### Quy ước Commit Message
Áp dụng chuẩn **Conventional Commits** (`<type>(<scope>): <mô tả ngắn>`), hoặc kèm mã Jira `EL-<số>` khi gắn trực tiếp với task:
- Các `type` đang dùng trong repo: `feat`, `fix`, `refactor`, `style`, `docs`, `test`, `chore`, `ci`.
- **Ví dụ ĐÚNG**:
  - `feat(backend): thêm API quản lý người dùng và báo cáo học vụ cho Admin`
  - `fix(security): xử lý cảnh báo gitleaks và mở rộng test admin dashboard`
  - `EL-96 API Thống kê toàn trường (Admin)`
- **Ví dụ SAI**:
  - `update code`, `fix bug`, `sua file` (thiếu type/ngữ cảnh rõ ràng).

---

## 5. Quy trình tạo và duyệt Pull Request (PR Process)

1. Đồng bộ nhánh `dev` mới nhất và tách nhánh làm việc:
   ```bash
   git checkout dev
   git pull origin dev
   git checkout -b EL-<số>-<mô-tả-ngắn>
   ```
2. Code và tự kiểm tra (self-review):
   - Không để sót `console.log` debug dư thừa, secret, chuỗi `MONGO_URI` thật hoặc tệp `.env`.
   - Kiểm tra build, lint và test ở cả `edulms-backend` và `edulms-frontend` nếu có thay đổi liên quan.
3. Commit theo từng chủ đề nhỏ, push lên `origin` và mở **Pull Request** vào nhánh `dev` (hoặc `main` khi phát hành).
4. **Checklist bắt buộc trước khi merge** (khớp `.github/workflows/ci.yml`):
   - [ ] Job `quality` (`edulms-backend` & `edulms-frontend`): `npm ci`, `npm run build`, `npm run lint`, `npm run test:ci` đều pass.
   - [ ] Job `semgrep`: không có lỗi bảo mật mức `ERROR` (`p/default`, `p/nodejs`, `p/react`).
   - [ ] Job `gitleaks`: không phát hiện secret/API key rò rỉ trong lịch sử commit của PR.
   - [ ] Job `audit`: `npm audit --omit=dev --audit-level=high` pass ở cả backend và frontend.
   - [ ] Job `docker`: build Docker image thành công cho cả 2 dịch vụ.

---

## 6. Hướng dẫn chạy Kiểm thử (Testing Guide)

### Các tầng kiểm thử hiện có
- **Backend (`edulms-backend/tests/`)**:
  - **Unit & Middleware tests**: kiểm thử controller, RBAC (`rbac.test.js`), validate (`validationMiddleware.test.js`), helper (`youtubeHelper.test.js`, `seedGuard.test.js`).
  - **Integration / API & Security tests**: sử dụng **Jest + Supertest + `mongodb-memory-server`** (`auth.integration.test.js`, `gradebook.integration.test.js`, `assignmentSubmission.integration.test.js`, `adminDashboard.test.js`, `adminUsersAndReports.test.js`, `tests/security/phase1.config.test.js`, `phase2.http.test.js`).
  - Cấu hình tại `edulms-backend/jest.config.js` (xuất báo cáo coverage vào `edulms-backend/coverage/`).
- **Frontend (`edulms-frontend/src/test/`)**:
  - **Unit tests (Utils)**: `formatters.test.js`, `gradeCalculator.test.js`, `youtubeUtils.test.js`.
  - **Component / Feature / Route Guard tests**: sử dụng **Vitest + React Testing Library + jsdom** (`Header.test.jsx`, `ShellLayout.test.jsx`, `RoleRoute.test.jsx`, `AdminDashboard.test.jsx`, `AdminUsersAndReports.test.jsx`...).

### Các câu lệnh chạy test (từ `package.json`)
```bash
# 1. Backend
cd edulms-backend
npm test                                      # Chạy toàn bộ test (jest --runInBand)
npm run test:ci                               # Chạy toàn bộ test + coverage (jest --coverage --runInBand --ci)
npx jest tests/adminUsersAndReports.test.js   # Chạy riêng 1 tệp test

# 2. Frontend
cd edulms-frontend
npm run test:ci                               # Chạy toàn bộ test + coverage (vitest run --coverage)
npx vitest run src/test/features/AdminDashboard.test.jsx   # Chạy riêng 1 tệp test
```

