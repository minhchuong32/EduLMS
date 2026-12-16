# Edu-LMS Backlog — Hệ thống Quản lý Học tập cho Trường THPT
### (MERN Stack + Vite — Jira-importable Work Breakdown Structure)

## Tổng quan dự án
- **Độ dài Sprint:** 2 tuần (6 Sprint / 12 tuần)
- **Quy mô đội:** 2 lập trình viên (Member A: Backend/DevOps Lead, Member B: Frontend/UI-UX Lead)
- **Phương pháp ước lượng:** Story Points (thang Fibonacci: 1, 2, 3, 5, 8, 13) và giờ công.
- **Khác biệt cốt lõi so với mô hình LMS mở (Udemy/Coursera-style):**
  - Không có trang **Đăng ký công khai** — tài khoản do Admin tạo/import từ danh sách nhà trường.
  - Không có "Enroll" tự do — học sinh thuộc lớp theo phân công của Admin.
  - Không có thanh toán/giá khóa học.
  - Bổ sung các nghiệp vụ đặc thù THPT: **Thời khóa biểu, Sổ điểm theo hệ số, Ngân hàng câu hỏi & Kiểm tra trực tuyến, Cổng Phụ huynh, Cảnh báo điểm thấp qua Email**. *(Ghi chú: Nghiệp vụ Điểm danh đã được loại khỏi phạm vi thực hiện của đồ án).*

---

# Epic 1: Khởi tạo Dự án & Hạ tầng
**Mô tả:** Thiết lập codebase, cấu trúc thư mục, linting, formatting, môi trường DB cục bộ và cấu hình Docker cho Frontend/Backend.

## User Story 1.1: Thiết lập dự án & Pipeline DevOps
Là một lập trình viên, tôi muốn có môi trường phát triển local chuẩn hóa, containerized, để code luôn nhất quán và chạy được trên mọi máy.

- **Story Point:** 5 | **Priority:** Highest | **Sprint:** 1 | **Assignee:** Member A

**Acceptance Criteria:** Cả hai thư mục `edulms-frontend` và `edulms-backend` trong monorepo `Edu-LMS` được khởi tạo; Backend hot-reload qua `nodemon`; Frontend hot-reload qua `Vite`; Docker Compose khởi động MongoDB local; ESLint/Prettier enforce khi kiểm tra.

**Definition of Done:** Lint sạch, 2 ứng dụng build thành công, `README.md` có hướng dẫn setup, merge vào `dev` qua PR.

### Tasks
**Task 1.1.1 — Khởi tạo Backend Node.js/Express MVC** | Member A | 8h | Highest | `backend, database`
Khởi tạo project (Node.js ≥ 24, Express 5, Mongoose 9), cài dotenv/cors, cấu hình ESLint/Prettier, dựng cấu trúc `src/config, controllers, models, routes, services, middlewares`.
- Subtasks: `npm init` cấu hình cơ bản · cài dependencies · viết logic kết nối DB · dựng folder structure & index router (`/api/v1`).

**Task 1.1.2 — Khởi tạo Frontend React/Vite/Tailwind** | Member B | 8h | Highest | `frontend, ui`
Scaffold React 19 bằng Vite, cấu hình Tailwind CSS v4, cài React Router v7 + Axios, dựng cấu trúc `src/api, components, context, features, routes, layouts`.
- Subtasks: scaffold Vite React · cấu hình Tailwind · cài Axios/Router · dựng cấu trúc thư mục.

**Task 1.1.3 — Cấu hình Docker Compose cho MongoDB** | Member A | 6h | High | `deployment, docker`
Dependency: chặn bởi 1.1.1.
- Subtasks: tạo `docker-compose.yml` · thêm service MongoDB + volume đặt tên · thêm service backend với volume mapping hot-reload.

---

# Epic 2: Quản lý Danh tính & Truy cập — KHÔNG tự đăng ký
**Mô tả:** Xây dựng cơ chế cấp tài khoản do Admin quản lý (import hàng loạt từ danh sách nhà trường), kích hoạt lần đầu, đăng nhập JWT, và phân quyền theo 4 vai trò: **Student, Teacher, Admin, Parent**.

## User Story 2.1: Admin cấp tài khoản & Import hàng loạt
Là Admin, tôi muốn import danh sách học sinh/giáo viên từ file Excel theo lớp, để không phải tạo tay từng tài khoản.

- **Story Point:** 8 | **Priority:** Highest | **Sprint:** 1 | **Assignee:** Member A

**Acceptance Criteria:** Admin upload file Excel theo mẫu (Họ tên, Mã HS/GV, Email, Lớp); hệ thống validate, tạo tài khoản với mật khẩu tạm, báo lỗi dòng dữ liệu sai định dạng mà không chặn toàn bộ file.

**Definition of Done:** Import 100+ dòng không lỗi timeout; báo cáo kết quả (số tạo thành công/thất bại) hiển thị rõ ràng.

### Tasks
**Task 2.1.1 — Thiết kế User Schema đa vai trò & mã hóa mật khẩu** | Member A | 6h | Highest | `database, security, backend`
Dependency: chặn bởi 1.1.1. Schema `User`: role enum (`student, teacher, admin, parent`), studentCode/teacherCode, classRef (student), childrenRefs (parent), password hash (bcryptjs), trạng thái `isActivated`.
- Subtasks: thiết kế field · pre-save hook hash password · method compare password.

**Task 2.1.2 — API Import Excel hàng loạt (Student/Teacher/Parent)** | Member A | 10h | Highest | `backend, api`
Dependency: chặn bởi 2.1.1. Dùng `exceljs` + `multer` (giới hạn `.xlsx`, ≤ 5MB) để parse file, validate từng dòng, sinh mật khẩu tạm ngẫu nhiên, trả về báo cáo lỗi theo dòng.
- Subtasks: viết parser `exceljs` (hỗ trợ ô hyperlink/richText) · validate schema từng dòng · bulk insert + sinh báo cáo kết quả.

**Task 2.1.3 — Giao diện Admin Import Excel** | Member B | 10h | Highest | `frontend, ui, ux`
Dependency: chặn bởi 1.1.2. Upload file kéo-thả, preview bảng dữ liệu trước khi xác nhận import, hiển thị bảng kết quả (dòng lỗi tô đỏ kèm lý do).
- Subtasks: component upload + preview table · gọi API import · hiển thị báo cáo kết quả kèm export lỗi.

## User Story 2.2: Kích hoạt tài khoản lần đầu & Đăng nhập
Là người dùng được cấp tài khoản, tôi muốn kích hoạt bằng mã định danh + email để tự đặt mật khẩu, sau đó đăng nhập bình thường.

- **Story Point:** 13 | **Priority:** Highest | **Sprint:** 1 | **Assignee:** Member A

**Acceptance Criteria:** Trang kích hoạt yêu cầu Mã HS/GV + Email khớp với bản ghi Admin tạo mới cho đặt mật khẩu; Login trả Access Token (15p) + Refresh Token httpOnly cookie (7 ngày) tự rotate; Logout xóa cookie.

**Definition of Done:** Toàn bộ route auth có validate; test API pass; form có validate client-side.

### Tasks
**Task 2.2.1 — API JWT Auth (Login/Refresh/Logout, không có Register)** | Member A | 10h | Highest | `backend, api, security`
Dependency: chặn bởi 2.1.1.
- Subtasks: controller login/logout/refresh · set cookie httpOnly · logic rotate refresh token trong DB.

**Task 2.2.2 — API Kích hoạt tài khoản lần đầu** | Member A | 8h | Highest | `backend, api, security`
Dependency: chặn bởi 2.1.2. Endpoint `POST /api/auth/activate` kiểm tra mã định danh + email khớp bản ghi Admin tạo, cho phép đặt mật khẩu, đánh dấu `isActivated=true`.
- Subtasks: kiểm tra trùng khớp bản ghi · set mật khẩu mới + hash · chặn kích hoạt lại nếu đã activated.

**Task 2.2.3 — Giao diện Đăng nhập & Kích hoạt tài khoản** | Member B | 10h | Highest | `frontend, ui, ux`
Dependency: chặn bởi 1.1.2. Trang Login chuẩn (email/mật khẩu). Trang Kích hoạt riêng: nhập Mã HS/GV + Email → xác thực → form đặt mật khẩu mới + xác nhận.
- Subtasks: layout Login Page · layout Activation Page (2 bước) · validate React Hook Form · trạng thái lỗi rõ ràng.

**Task 2.2.4 — AuthContext & Axios Interceptors** | Member B | 8h | Highest | `frontend, authentication, api`
Dependency: chặn bởi 2.2.3.
- Subtasks: dựng AuthContext Provider · cấu hình Axios instance · interceptor gắn Bearer token · interceptor retry khi 401 kèm refresh token.

## User Story 2.3: Phân quyền & Khung giao diện theo vai trò
Là Admin, tôi muốn giới hạn truy cập theo 4 vai trò để mỗi người chỉ thấy đúng chức năng của mình.

- **Story Point:** 5 | **Priority:** High | **Sprint:** 1 | **Assignee:** Member B

**Acceptance Criteria:** Middleware `authorize(...roles)` chặn API theo role; Sidebar hiển thị menu khác nhau cho Admin/Teacher/Student/Parent; Parent chỉ có quyền xem (read-only).

**Definition of Done:** Truy cập trái quyền trả 403; route guard chặn render phía FE.

### Tasks
**Task 2.3.1 — Middleware Phân quyền theo vai trò (4 role)** | Member A | 6h | High | `backend, authorization`
Dependency: chặn bởi 2.2.1.
- Subtasks: middleware `protect` verify JWT · middleware `authorize(...roles)` · middleware kiểm tra scope theo lớp/phân công (giáo viên chỉ thao tác lớp mình dạy, phụ huynh chỉ xem con đã liên kết).

**Task 2.3.2 — PrivateRoute & RoleRoute Guards** | Member B | 6h | High | `frontend, authorization`
Dependency: chặn bởi 2.2.4.
- Subtasks: PrivateRoute · RoleRoute theo mảng role cho phép · gắn wrapper vào AppRoutes.

**Task 2.3.3 — Shell Layout responsive với Sidebar 4 vai trò** | Member B | 8h | High | `frontend, ui, ux`
Dependency: chặn bởi 2.3.2. Sidebar động: Admin (Tổng quan hệ thống, Cơ cấu học vụ, Xếp lớp học sinh, Thời khóa biểu, Quản lý người dùng, Import tài khoản, Báo cáo), Teacher (Trang tổng quan, Lớp giảng dạy, Thời khóa biểu, Bài giảng, Bài tập, Ngân hàng câu hỏi/Kiểm tra, Sổ điểm), Student (Trang tổng quan, Thời khóa biểu, Bài giảng, Bài tập, Kiểm tra trực tuyến, Xem điểm), Parent (Trang tổng quan, Điểm số của con).
- Subtasks: sidebar responsive Tailwind · hamburger drawer mobile · mapping menu theo role · avatar + logout header.

---

# Epic 3: Cơ cấu Học vụ (Khối — Lớp — Môn học — Phân công)
**Mô tả:** Nền tảng dữ liệu thay thế khái niệm "Course" — quản lý cấu trúc Khối/Lớp/Môn học và phân công giảng dạy, sĩ số lớp.

## User Story 3.1: Quản lý Khối, Lớp, Môn học & Phân công giảng dạy
Là Admin, tôi muốn tạo Khối/Lớp/Môn học và phân công giáo viên dạy từng môn-lớp, kể cả giáo viên chủ nhiệm.

- **Story Point:** 8 | **Priority:** Highest | **Sprint:** 2 | **Assignee:** Member A

**Acceptance Criteria:** CRUD đầy đủ Khối (10/11/12), Lớp (VD: 10A1), Môn học; mỗi Lớp có 1 giáo viên chủ nhiệm; mỗi cặp Lớp-Môn có 1 giáo viên bộ môn phụ trách.

**Definition of Done:** Không cho xóa Lớp/Môn đang có dữ liệu học tập liên quan (soft-delete).

### Tasks
**Task 3.1.1 — Schema & CRUD API Khối/Lớp/Môn học** | Member A | 8h | High | `backend, api, database`
Dependency: chặn bởi 2.3.1.
- Subtasks: model Grade/Class/Subject · API CRUD · validate không trùng tên trong cùng năm học.

**Task 3.1.2 — API Phân công giảng dạy (Teaching Assignment)** | Member A | 8h | High | `backend, api, database`
Dependency: chặn bởi 3.1.1. Model `TeachingAssignment` (teacher, class, subject); gán chủ nhiệm vào field `homeroomTeacher` của Class.
- Subtasks: model & API gán/hủy phân công · validate 1 giáo viên không trùng lịch · API gán chủ nhiệm.

**Task 3.1.3 — Giao diện Admin quản lý Cơ cấu Học vụ** | Member B | 10h | High | `frontend, ui, ux`
Dependency: chặn bởi 2.3.3. Màn hình cây Khối→Lớp, bảng Môn học, form phân công dạng chọn Giáo viên + Lớp + Môn (dropdown/autocomplete).
- Subtasks: giao diện cây/bảng quản lý · form phân công giảng dạy · giao diện gán giáo viên chủ nhiệm.

## User Story 3.2: Danh sách Lớp & Xếp học sinh vào lớp
Là Admin, tôi muốn xếp/chuyển học sinh vào lớp (không phải học sinh tự đăng ký), để sĩ số lớp luôn khớp thực tế.

- **Story Point:** 3 | **Priority:** High | **Sprint:** 2 | **Assignee:** Member A

**Acceptance Criteria:** Admin thêm/xóa/chuyển học sinh giữa các lớp; lịch sử chuyển lớp được lưu lại.

**Definition of Done:** Sĩ số lớp cập nhật tức thời sau thao tác.

### Tasks
**Task 3.2.1 — Schema & API Xếp lớp học sinh** | Member A | 6h | High | `backend, api, database`
Dependency: chặn bởi 3.1.1.
- Subtasks: cập nhật field `classRef` trong User · API chuyển lớp · lưu lịch sử chuyển lớp (ClassHistory).

**Task 3.2.2 — Giao diện Quản lý danh sách lớp (Roster)** | Member B | 8h | High | `frontend, ui, ux`
Dependency: chặn bởi 3.1.3.
- Subtasks: bảng danh sách học sinh theo lớp có tìm kiếm · action thêm/xóa/chuyển lớp · modal xác nhận chuyển lớp.

---

# Epic 4: Quản lý Bài giảng & Tài liệu học tập
**Mô tả:** Thay thế "Course Content" bằng nội dung học tập gắn theo cặp Lớp-Môn, cho phép giáo viên đăng bài giảng/tài liệu/video.

## User Story 4.1: Đăng & Xem Nội dung học tập theo Lớp-Môn
Là giáo viên, tôi muốn đăng bài giảng/tài liệu (PDF, video, văn bản) cho lớp mình dạy, để học sinh xem lại bất cứ lúc nào.

- **Story Point:** 13 | **Priority:** High | **Sprint:** 2 | **Assignee:** Member B

**Acceptance Criteria:** Nội dung gắn với TeachingAssignment (Lớp-Môn-Giáo viên); học sinh chỉ thấy nội dung của lớp mình; hỗ trợ upload PDF/video lên Cloudinary.

**Definition of Done:** Học sinh lớp khác không truy cập được nội dung; upload báo lỗi rõ khi vượt dung lượng/sai định dạng.

### Tasks
**Task 4.1.1 — Schema & CRUD API Nội dung học tập** | Member A | 8h | High | `backend, api, database`
Dependency: chặn bởi 3.1.2. Model `LessonContent` (teachingAssignment ref, tiêu đề, mô tả, loại nội dung, attachmentUrl, order).
- Subtasks: model & CRUD controller · check quyền chỉ giáo viên phụ trách được sửa/xóa · API lấy nội dung theo lớp-môn cho học sinh (kèm check cùng lớp).

**Task 4.1.2 — API Upload tài liệu/video (Cloudinary)** | Member A | 8h | High | `backend, api`
Dependency: chặn bởi 4.1.1.
- Subtasks: cấu hình Multer + Cloudinary · giới hạn định dạng/dung lượng (PDF ≤10MB, video ≤30MB) · endpoint upload riêng.

**Task 4.1.3 — Giao diện Giáo viên Quản lý Bài giảng** | Member B | 10h | High | `frontend, ui, ux`
Dependency: chặn bởi 2.3.3. Danh sách bài giảng dạng list có kéo-thả sắp xếp, form thêm/sửa kèm upload progress bar.
- Subtasks: list bài giảng kéo-thả sắp xếp · form thêm/sửa · progress bar upload.

**Task 4.1.4 — Giao diện Học sinh Xem Bài giảng** | Member B | 8h | High | `frontend, ui, ux`
Dependency: chặn bởi 4.1.3. Layout 2 cột: sidebar danh sách bài giảng theo môn, khung xem chính (video player/PDF viewer).
- Subtasks: layout 2 cột · video player HTML5 · khung xem/tải PDF.

---

# Epic 5: Thời khóa biểu & Lịch học
**Mô tả:** Nghiệp vụ đặc thù trường học — lập thời khóa biểu tuần theo Khối/Lớp/Môn học và kiểm tra trùng tiết tự động. *(Chức năng Điểm danh theo tiết học đã được loại khỏi phạm vi thực hiện).*

## User Story 5.1: Thời khóa biểu
Là Admin, tôi muốn thiết lập thời khóa biểu theo Lớp-Môn-Tiết-Thứ, để giáo viên và học sinh biết lịch học.

- **Story Point:** 3 | **Priority:** Medium | **Sprint:** 3 | **Assignee:** Member A

**Acceptance Criteria:** Mỗi ô thời khóa biểu gắn 1 `TeachingAssignment`; cảnh báo và chặn nếu giáo viên hoặc lớp học bị trùng tiết (`checkTimetableConflict`).

**Definition of Done:** Xem thời khóa biểu theo tuần không lỗi chồng tiết.

### Tasks
**Task 5.1.1 — Schema & API Thời khóa biểu** | Member A | 6h | Medium | `backend, api, database`
Dependency: chặn bởi 3.1.2.
- Subtasks: model `Timetable` (`class`, `subject`, `teacher`, `teachingAssignment`, `dayOfWeek` 2–8, `period` 1–10) · API CRUD · validate trùng tiết giáo viên & lớp.

**Task 5.1.2 — Giao diện Thời khóa biểu tuần** | Member B | 8h | Medium | `frontend, ui, ux`
Dependency: chặn bởi 2.3.3.
- Subtasks: bảng lưới thời khóa biểu 7 ngày x 10 tiết · view riêng cho Admin/Teacher/Student · responsive dạng scroll ngang mobile.

> **Ghi chú phạm vi:** User Story 5.2 (*Điểm danh theo tiết học*, gồm các task 5.2.1–5.2.4) đã được cắt giảm khỏi phạm vi đồ án để tập trung nguồn lực cho Ngân hàng câu hỏi, Kiểm tra trực tuyến, Sổ điểm hệ số và Bảo mật/Kiểm thử.

---

# Epic 6: Bài tập, Nộp bài & Chấm điểm
**Mô tả:** Giáo viên giao bài tập theo Lớp-Môn, học sinh nộp bài, giáo viên chấm điểm và phản hồi.

## User Story 6.1: Giao bài, Nộp bài & Chấm điểm
Là giáo viên, tôi muốn giao bài tập có hạn nộp, nhận bài nộp của học sinh và chấm điểm kèm nhận xét.

- **Story Point:** 13 | **Priority:** High | **Sprint:** 3 | **Assignee:** Member B

**Acceptance Criteria:** Bài tập có hạn nộp rõ ràng; học sinh nộp file trước/sau hạn (đánh dấu trễ hạn); giáo viên chấm điểm + để lại nhận xét; học sinh nhận thông báo khi có điểm.

**Definition of Done:** Không cho nộp bài sau khi giáo viên đã khóa bài tập; điểm chỉ giáo viên phụ trách được sửa.

### Tasks
**Task 6.1.1 — Schema & API Bài tập (Assignment)** | Member A | 8h | High | `backend, api, database`
Dependency: chặn bởi 3.1.2. Model `Assignment` (teachingAssignment ref, tiêu đề, mô tả, hạn nộp, attachmentUrl, trạng thái mở/khóa).
- Subtasks: model & CRUD · API đóng/mở nhận bài · check quyền giáo viên phụ trách.

**Task 6.1.2 — Giao diện Giáo viên Tạo bài tập** | Member B | 10h | High | `frontend, ui, ux`
Dependency: chặn bởi 2.3.3.
- Subtasks: form tạo bài tập kèm date-picker hạn nộp · upload file đính kèm đề bài · danh sách bài tập đã giao.

**Task 6.1.3 — API Nộp bài (Submission)** | Member A | 8h | High | `backend, api, database`
Dependency: chặn bởi 6.1.1. Model `Submission` (assignment, student, fileUrl, submittedAt, isLate tự tính, score, feedback).
- Subtasks: API nộp bài + tính trạng thái trễ hạn · API xem danh sách bài đã nộp theo bài tập · chặn nộp khi đã khóa.

**Task 6.1.4 — Giao diện Học sinh Nộp bài** | Member B | 8h | High | `frontend, ui, ux`
Dependency: chặn bởi 6.1.2. Danh sách bài tập có badge trạng thái (Chưa nộp/Đã nộp/Trễ hạn/Đã chấm), khung upload file nộp bài.
- Subtasks: danh sách bài tập kèm badge trạng thái · khung upload nộp bài · xem điểm & nhận xét sau khi chấm.

**Task 6.1.5 — API Chấm điểm & Phản hồi** | Member A | 6h | High | `backend, api`
Dependency: chặn bởi 6.1.3.
- Subtasks: API cập nhật score/feedback cho từng Submission · trigger tạo thông báo cho học sinh khi chấm xong.

**Task 6.1.6 — Giao diện Giáo viên Chấm bài** | Member B | 10h | High | `frontend, ui, ux`
Dependency: chặn bởi 6.1.4. Danh sách bài nộp theo bài tập, xem/tải file học sinh nộp, form nhập điểm + nhận xét ngay trong danh sách.
- Subtasks: bảng danh sách bài nộp · preview/tải file · form chấm điểm inline.

---

# Epic 7: Kiểm tra, Ngân hàng câu hỏi & Sổ điểm
**Mô tả:** Epic lớn nhất — xây dựng ngân hàng câu hỏi trắc nghiệm, bài kiểm tra tự chấm, và sổ điểm tính theo hệ số THPT.

## User Story 7.1: Ngân hàng câu hỏi & Tạo đề kiểm tra
Là giáo viên, tôi muốn xây dựng ngân hàng câu hỏi trắc nghiệm theo môn/chương, rồi tạo đề kiểm tra từ ngân hàng đó.

- **Story Point:** 8 | **Priority:** High | **Sprint:** 4 | **Assignee:** Member B

**Acceptance Criteria:** Câu hỏi gắn Môn học + Chương + Độ khó; tạo đề có thể chọn thủ công hoặc random theo số lượng/độ khó.

**Definition of Done:** Đề kiểm tra không lộ đáp án đúng ở phía học sinh.

### Tasks
**Task 7.1.1 — Schema & API Ngân hàng câu hỏi** | Member A | 10h | High | `backend, api, database`
Dependency: chặn bởi 3.1.1. Model `Question` (subject, chapter, difficulty, content, options[], correctIndex).
- Subtasks: model & CRUD · API lọc câu hỏi theo môn/chương/độ khó · validate ít nhất 1 đáp án đúng.

**Task 7.1.2 — API Tạo đề kiểm tra (thủ công/ngẫu nhiên)** | Member A | 8h | High | `backend, api`
Dependency: chặn bởi 7.1.1. Model `Exam` (teachingAssignment, tiêu đề, thời gian làm bài, danh sách questionIds, hệ số điểm).
- Subtasks: API chọn câu hỏi thủ công · API random theo tiêu chí · API publish đề cho lớp.

**Task 7.1.3 — Giao diện Ngân hàng câu hỏi & Tạo đề** | Member B | 12h | High | `frontend, ui, ux`
Dependency: chặn bởi 4.1.3.
- Subtasks: giao diện quản lý ngân hàng câu hỏi (filter theo chương) · form nhập câu hỏi trắc nghiệm · giao diện tạo đề (chọn tay/random) + xem trước đề.

## User Story 7.2: Làm bài kiểm tra trực tuyến & Tự chấm
Là học sinh, tôi muốn làm bài kiểm tra có đồng hồ đếm ngược và nhận điểm ngay sau khi nộp.

- **Story Point:** 8 | **Priority:** High | **Sprint:** 4 | **Assignee:** Member B

**Acceptance Criteria:** Chấm điểm thực hiện ở backend; hết giờ tự động nộp bài; học sinh xem lại được đáp án đúng/sai sau khi nộp.

**Definition of Done:** Không có cách nào lấy đáp án đúng trước khi nộp bài qua Network tab.

### Tasks
**Task 7.2.1 — API Làm bài & Engine tự chấm** | Member A | 12h | High | `backend, api, security`
Dependency: chặn bởi 7.1.2. Model `ExamAttempt`; endpoint `POST /api/exams/:id/submit` so khớp đáp án, tính điểm theo hệ số, lưu attempt; API lấy đề lọc bỏ trường đáp án đúng.
- Subtasks: API lấy đề (ẩn đáp án) · API nộp bài & chấm điểm bảo mật · lưu attempt log.

**Task 7.2.2 — Giao diện Làm bài kiểm tra có đồng hồ đếm ngược** | Member B | 12h | High | `frontend, ui, ux`
Dependency: chặn bởi 7.2.1.
- Subtasks: bố cục câu hỏi tuần tự · logic đồng hồ đếm ngược đồng bộ server-time · tự nộp bài khi hết giờ.

**Task 7.2.3 — Giao diện Kết quả & Xem lại bài làm** | Member B | 8h | High | `frontend, ui`
Dependency: chặn bởi 7.2.2.
- Subtasks: màn hình điểm số tổng quan · accordion xem từng câu (đúng/sai) · nút quay lại lớp học.

## User Story 7.3: Sổ điểm (tính theo hệ số THPT)
Là giáo viên, tôi muốn nhập điểm miệng/15 phút/1 tiết/thi và hệ thống tự tính điểm trung bình môn theo đúng công thức hệ số của Bộ GD&ĐT.

- **Story Point:** 8 | **Priority:** High | **Sprint:** 4 | **Assignee:** Member A

**Acceptance Criteria:** Hỗ trợ các cột điểm với hệ số khác nhau (miệng x1, 15 phút x1, 1 tiết x2, thi HK x3 — có thể cấu hình); tự tính điểm trung bình môn và điểm trung bình học kỳ.

**Definition of Done:** Công thức tính đúng theo cấu hình hệ số; học sinh/phụ huynh chỉ xem, không sửa được.

### Tasks
**Task 7.3.1 — Schema & API Sổ điểm + Công thức tính điểm** | Member A | 12h | High | `backend, api, database`
Dependency: chặn bởi 3.1.2. Model `GradeRecord` (student, teachingAssignment, loại điểm, giá trị, hệ số); hàm tính điểm trung bình môn theo công thức có trọng số.
- Subtasks: model GradeRecord · API nhập/sửa điểm theo cột · hàm tính điểm trung bình có cấu hình hệ số.

**Task 7.3.2 — Giao diện Giáo viên Nhập Sổ điểm** | Member B | 10h | High | `frontend, ui, ux`
Dependency: chặn bởi 4.1.3. Bảng dạng spreadsheet: hàng là học sinh, cột là loại điểm, nhập trực tiếp trên bảng (inline edit).
- Subtasks: bảng điểm dạng spreadsheet inline-edit · validate giá trị điểm (0-10) · lưu hàng loạt.

**Task 7.3.3 — Giao diện Học sinh/Phụ huynh Xem điểm** | Member B | 8h | High | `frontend, ui`
Dependency: chặn bởi 7.3.2. Bảng điểm theo môn/học kỳ, điểm trung bình môn nổi bật, biểu đồ xu hướng điểm theo thời gian.
- Subtasks: bảng điểm theo môn · card điểm trung bình nổi bật · biểu đồ xu hướng đơn giản.

---

# Epic 8: Dashboard, Quản trị Người dùng, Báo cáo & Cổng Phụ huynh
**Mô tả:** Tổng hợp số liệu học tập cho từng vai trò, quản trị người dùng & báo cáo học vụ (Admin), và xây dựng cổng riêng chỉ-xem cho Phụ huynh.

## User Story 8.1: Dashboard theo vai trò, Quản lý người dùng & Báo cáo Admin
Là người dùng hệ thống, tôi muốn có dashboard tổng quan phù hợp với vai trò (Admin toàn trường, Giáo viên theo lớp, Học sinh cá nhân) và công cụ quản lý người dùng/xuất báo cáo cho Admin.

- **Story Point:** 13 | **Priority:** Medium | **Sprint:** 5 | **Assignee:** Member B

**Acceptance Criteria:** Admin thấy số liệu toàn trường (sĩ số theo khối, tỷ lệ nộp bài đúng hạn, điểm trung bình toàn trường, xếp hạng lớp), quản lý người dùng (CRUD, lọc, validate email/SĐT, đặt lại mật khẩu tạm) và xuất báo cáo CSV; Giáo viên thấy số liệu lớp dạy; Học sinh thấy tiến độ cá nhân.

**Definition of Done:** Số liệu tính bằng MongoDB aggregation, không tính tay ở frontend; role khác Admin trả 403.

### Tasks
**Task 8.1.1 — API Thống kê tổng hợp & Báo cáo (Admin/Teacher/Student)** | Member A | 8h | Medium | `backend, api, database`
Dependency: chặn bởi 7.3.1.
- Subtasks: aggregation sĩ số theo khối/lớp, tỷ lệ nộp bài đúng hạn & điểm TB toàn trường (`adminDashboard.controller.js`) · API thống kê lớp cho GV & tiến độ cá nhân HS · API Quản lý người dùng & Báo cáo xuất CSV (`/api/v1/admin/users`, `/api/v1/admin/reports`).

**Task 8.1.2 — Giao diện Dashboard Admin (biểu đồ), Quản lý Người dùng & Báo cáo** | Member B | 10h | Medium | `frontend, ui, ux`
Dependency: chặn bởi 8.1.1.
- Subtasks: metric card tổng quan, biểu đồ Chart.js & bảng xếp hạng lớp · trang Quản lý người dùng (`/admin/users`) có validate email/SĐT · trang Báo cáo học vụ (`/admin/reports`) kèm xuất CSV.

**Task 8.1.3 — Giao diện Dashboard Giáo viên** | Member B | 8h | Medium | `frontend, ui`
Dependency: chặn bởi 8.1.2.
- Subtasks: card tổng quan lớp chủ nhiệm/lớp dạy · danh sách bài tập cần chấm · cảnh báo học sinh có điểm thấp.

**Task 8.1.4 — Giao diện Dashboard Học sinh** | Member B | 8h | High | `frontend, ui`
Dependency: chặn bởi 8.1.3.
- Subtasks: card điểm trung bình hiện tại · tiến độ bài tập (đã nộp/còn hạn) · bài kiểm tra trực tuyến.

## User Story 8.2: Cổng Phụ huynh
Là phụ huynh, tôi muốn xem điểm số và thông báo học tập của con mà không cần thao tác gì thêm.

- **Story Point:** 3 | **Priority:** High | **Sprint:** 5 | **Assignee:** Member A

**Acceptance Criteria:** Tài khoản Phụ huynh liên kết với 1 hoặc nhiều học sinh (`childrenRefs`); chỉ có quyền xem (read-only), không chỉnh sửa được gì.

**Definition of Done:** Phụ huynh không gọi được bất kỳ API ghi dữ liệu nào; truy cập học sinh không liên kết trả 403 (`verifyParentChildAccess`).

### Tasks
**Task 8.2.1 — Schema & API Liên kết Phụ huynh — Học sinh** | Member A | 6h | High | `backend, api, database`
Dependency: chặn bởi 2.1.1. Admin gán `childrenRefs` cho tài khoản Parent khi import/quản lý.
- Subtasks: mở rộng import Excel hỗ trợ liên kết Phụ huynh · API lấy điểm & thông báo con theo tài khoản Parent · middleware kiểm tra quyền sở hữu `verifyParentChildAccess`.

**Task 8.2.2 — Giao diện Cổng Phụ huynh** | Member B | 8h | High | `frontend, ui, ux`
Dependency: chặn bởi 8.2.1. Dropdown chọn con (nếu có nhiều con), hiển thị bảng điểm + thông báo của con đã chọn.
- Subtasks: dropdown chọn học sinh · tab Điểm số / Thông báo · giao diện chỉ-đọc (ẩn mọi nút chỉnh sửa).

---

# Epic 9: Thông báo & Liên lạc
**Mô tả:** Hệ thống thông báo trong ứng dụng và qua email cho các sự kiện quan trọng (bài tập mới, có điểm mới, cảnh báo điểm thấp).

## User Story 9.1: Thông báo trong ứng dụng & Email
Là người dùng, tôi muốn nhận thông báo khi có bài tập mới, điểm mới, hoặc cảnh báo điểm thấp của học sinh, để không bỏ lỡ thông tin quan trọng.

- **Story Point:** 5 | **Priority:** Medium | **Sprint:** 5 | **Assignee:** Member A

**Acceptance Criteria:** Thông báo trong app hiển thị badge số lượng chưa đọc; email tự động gửi qua Nodemailer và ghi `EmailLog` (chống gửi trùng theo `eventKey`) khi có điểm thấp hoặc thông báo kết quả học tập.

**Definition of Done:** Không gửi trùng email cho cùng một sự kiện.

### Tasks
**Task 9.1.1 — Schema & API Thông báo** | Member A | 6h | Medium | `backend, api, database`
Dependency: chặn bởi 2.3.1. Model `Notification` (`recipient`, `type`, `content`, `isRead`, `link`).
- Subtasks: model & API tạo thông báo · API lấy danh sách + đánh dấu đã đọc · trigger tạo thông báo từ các module (bài tập, chấm bài, kiểm tra, sổ điểm).

**Task 9.1.2 — Giao diện Chuông thông báo** | Member B | 6h | Medium | `frontend, ui`
Dependency: chặn bởi 2.3.3.
- Subtasks: icon chuông + badge số lượng · dropdown danh sách thông báo · đánh dấu đã đọc khi click.

**Task 9.1.3 — Tích hợp Email cảnh báo (Nodemailer)** | Member A | 6h | Medium | `backend, api`
Dependency: chặn bởi 7.3.1. Model `EmailLog`; gửi email tự động cho Phụ huynh/Học sinh khi điểm dưới ngưỡng (`low_grade_alert`) hoặc thông báo kết quả điểm (`grade_result_notification`).
- Subtasks: cấu hình Nodemailer/SMTP · template email cảnh báo điểm thấp · cơ chế retry & chống gửi trùng `eventKey`.

---

# Epic 10: Hiệu năng, Bảo mật, Kiểm thử & Triển khai
**Mô tả:** Tối ưu hóa truy vấn, kiểm thử, bảo mật hóa API, và đưa hệ thống lên môi trường production.

## User Story 10.1: Tối ưu hóa & Kiểm thử
Là lập trình viên, tôi muốn truy vấn được tối ưu và có test coverage, để tránh nghẽn cổ chai và phát hiện lỗi sớm.

- **Story Point:** 8 | **Priority:** Medium | **Sprint:** 6 | **Assignee:** Member A

**Acceptance Criteria:** Index áp dụng cho các trường tra cứu thường xuyên (`classRef`, `teachingAssignment`, `student`, `recipient`, `isRead`); test bao phủ Auth, Sổ điểm, Bài tập, Kiểm tra, Quản lý người dùng & Báo cáo.

**Definition of Done:** Không còn COLLSCAN trên các truy vấn chính; test chạy pass từ terminal.

### Tasks
**Task 10.1.1 — Tối ưu Index MongoDB & Pagination** | Member A | 8h | High | `database, backend`
Dependency: chặn bởi 8.1.1.
- Subtasks: phân tích execution plan (`explain()`) · khai báo index cho `User`, `Class`, `Notification`, `GradeRecord`, `Question`, `Assignment`, `Submission`, `LessonContent` · thêm pagination cho danh sách lớn.

**Task 10.1.2 — Unit & Integration Test Backend (Auth, Sổ điểm, Bài tập, Bảo mật)** | Member A | 8h | Medium | `testing, backend`
Dependency: chặn bởi 10.1.1.
- Subtasks: cài Jest + Supertest + `mongodb-memory-server` · viết test cho Auth, Sổ điểm, Bài tập/Nộp bài, Đề thi, Admin Users/Reports và Security (`tests/security/`).

**Task 10.1.3 — Unit Test Frontend (AuthContext, Route Guards, Features)** | Member B | 8h | Medium | `testing, frontend`
Dependency: chặn bởi 8.1.4.
- Subtasks: cài Vitest + React Testing Library · test vòng đời AuthContext · test PrivateRoute/RoleRoute và các trang chức năng chính.

## User Story 10.2: Bảo mật hóa & Sửa lỗi
Là Admin, tôi muốn hệ thống xử lý lỗi API mượt mà và đạt chuẩn bảo mật web cơ bản, để bảo vệ dữ liệu học sinh.

- **Story Point:** 8 | **Priority:** High | **Sprint:** 6 | **Assignee:** Member B

**Acceptance Criteria:** API có Helmet/CORS/Rate Limiter; input được validate trước khi vào controller (`validate.middleware.js`); UI hiển thị toast và xử lý trạng thái loading rõ ràng.

**Definition of Done:** Không còn console error/React key warning; scan bảo mật (`npm audit`, Gitleaks, Semgrep) sạch.

### Tasks
**Task 10.2.1 — Bảo mật hóa API (CORS, Rate Limit, Helmet, Validation)** | Member A | 8h | High | `security, backend`
Dependency: chặn bởi 10.1.2.
- Subtasks: cài `express-rate-limit` / `helmet` · validator tập trung `validate.middleware.js` cho auth/gradebook/submission · giới hạn rate cho `/api/v1/auth/login` và toàn bộ `/api`.

**Task 10.2.2 — Error Boundary & Hệ thống Toast Notification** | Member B | 8h | High | `frontend, ui`
Dependency: chặn bởi 10.1.3.
- Subtasks: `ErrorBoundary` component · `ToastContext` thông báo · gắn toast vào các action ghi dữ liệu quan trọng.

**Task 10.2.3 — Sửa lỗi ưu tiên & Hoàn thiện Responsive** | Member B | 10h | High | `frontend, bug`
Dependency: chặn bởi 10.2.2.
- Subtasks: audit layout trên các kích thước màn hình · sửa lỗi hiển thị/tràn layout · dọn key warning trong danh sách render.

## User Story 10.3: Tài liệu & Triển khai
Là kỹ sư, tôi muốn cả Frontend và Backend được build, tài liệu hóa, và triển khai lên hosting công khai.

- **Story Point:** 8 | **Priority:** High | **Sprint:** 6 | **Assignee:** Member A

**Acceptance Criteria:** Swagger API docs đầy đủ; `README.md` cập nhật; URL live hoạt động qua HTTPS.

**Definition of Done:** Luồng end-to-end (Kích hoạt tài khoản → Đăng nhập → Xem TKB/Bài giảng → Nộp bài / Làm kiểm tra → Xem điểm) chạy được trên môi trường live.

### Tasks
**Task 10.3.1 — Swagger/OpenAPI & Tài liệu Backend** | Member A | 8h | High | `documentation, backend`
Dependency: chặn bởi 10.2.1.
- Subtasks: cài swagger-ui-express/swagger-jsdoc · viết JSDoc cho toàn bộ resource · tài liệu biến môi trường.

**Task 10.3.2 — Hướng dẫn sử dụng & Tài liệu Frontend** | Member B | 6h | Medium | `documentation, frontend`
Dependency: chặn bởi 10.2.3.
- Subtasks: tổng quan cấu trúc component · liệt kê `.env` · tài liệu build command.

**Task 10.3.3 — Deploy Backend (Render/Railway + Atlas)** | Member A | 8h | High | `deployment`
Dependency: chặn bởi 10.3.1.
- Subtasks: setup MongoDB Atlas production · liên kết repo với Render/Railway · cấu hình biến môi trường (JWT keys, SMTP, Cloudinary).

**Task 10.3.4 — Deploy Frontend (Vercel/Netlify) & Kiểm thử E2E** | Member B | 8h | High | `deployment, testing`
Dependency: chặn bởi 10.3.2, 10.3.3.
- Subtasks: tạo project Vercel · trỏ biến môi trường đến backend live · kiểm thử toàn luồng end-to-end trên môi trường thật.

---

## Tổng hợp Phân bổ Nguồn lực & Ước lượng

### Bảng phân bổ theo Sprint

| Sprint | Nội dung chính | Member A (giờ / ~SP) | Member B (giờ / ~SP) | Tổng giờ |
| :--- | :--- | :--- | :--- | :--- |
| **Sprint 1** | Hạ tầng + IAM (không đăng ký công khai) | 54h (~20 SP) | 50h (~18 SP) | 104h |
| **Sprint 2** | Cơ cấu học vụ + Nội dung học tập | 38h (~14 SP) | 36h (~13 SP) | 74h |
| **Sprint 3** | Thời khóa biểu, Bài tập & Nộp bài | 30h (~11 SP) | 38h (~14 SP) | 68h |
| **Sprint 4** | Ngân hàng câu hỏi, Kiểm tra, Sổ điểm | 42h (~15 SP) | 50h (~18 SP) | 92h |
| **Sprint 5** | Dashboard, Quản lý User, Báo cáo, Phụ huynh, Thông báo | 26h (~9 SP) | 40h (~15 SP) | 66h |
| **Sprint 6** | Tối ưu, Bảo mật, Kiểm thử, Triển khai | 40h (~15 SP) | 40h (~15 SP) | 80h |
| **Tổng** | | **230h (~84 SP)** | **254h (~92 SP)** | **484h (~176 SP)** |

### Số liệu Work Breakdown (sau tinh chỉnh phạm vi)
- **Tổng Story Points:** ~176 SP *(đã trừ 8 SP của US 5.2 Điểm danh)*
- **Tổng giờ ước lượng:** 484 giờ *(đã trừ 32h của 4 task Điểm danh)*
- **Số Epic:** 10
- **Số User Story:** 20 *(loại bỏ US 5.2 Điểm danh khỏi phạm vi)*
- **Số Task:** 58 *(loại bỏ 4 task 5.2.1–5.2.4)*
- **Số Sprint:** 6 (12 tuần)

---

## Ghi chú triển khai thực tế
- **Không có Epic "Đăng ký/Enroll"** như bản LMS mở — thay bằng Epic 2 (Import & Kích hoạt) và Epic 3 (Xếp lớp bởi Admin), sát với cách vận hành thật của trường THPT.
- **Epic 7 (Ngân hàng câu hỏi, Kiểm tra trực tuyến & Sổ điểm hệ số)** và **Epic 10 (Bảo mật, Tối ưu MongoDB, Kiểm thử & Triển khai)** là các trọng tâm cốt lõi của hệ thống Edu-LMS.
- **Phạm vi đã cắt giảm:** Nghiệp vụ **Điểm danh (US 5.2)** đã được loại bỏ khỏi đồ án; các phần thông báo Email & Dashboard được chuyển trọng tâm sang **Cảnh báo điểm thấp (`EmailLog`)**, **Tỷ lệ nộp bài đúng hạn** và **Báo cáo học vụ / Xuất CSV**.
