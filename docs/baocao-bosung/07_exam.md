# Báo cáo kiểm thử và sửa lỗi chức năng Làm bài kiểm tra trực tuyến (US 7.2)

- **Ngày thực hiện**: `16/12/2026`
- **Nhánh cục bộ**: `fix/exam-taking` *(chưa push)*
- **Commit**:
  - `ff14057` — `fix(exam): sửa đọc response unwrap từ axiosClient và bổ sung route /exams/server-time`
  - `0e49f86` — `test(exam): thêm test hồi quy cho ExamTakingPage và /api/v1/exams/server-time`

---

## 1. Nguyên nhân gốc

1. **Frontend đọc sai cấu trúc response đã unwrap bởi `axiosClient`**:
   - `edulms-frontend/src/api/axiosClient.js:55` trả trực tiếp `response.data` (`{ success, message, data }`).
   - `edulms-frontend/src/features/student/exam/ExamTakingPage.jsx:87` đọc `res?.data?.data` → luôn `undefined`, khiến `exam` giữ giá trị `null` (nên không hiện tên đề, `questions = []` thành `0/0 câu`, `hasSubmitted` bị bỏ qua và đồng hồ hiển thị `00:00`).
   - Lỗi tương tự tại `edulms-frontend/src/hooks/useExamSession.js:73` (`res?.data?.data?.serverTime`) và `useExamSession.js:142` (`res?.data?.data` làm mất kết quả trả về sau khi nộp).
   - Đồng thời `ExamTakingPage.jsx` thiếu guard khi `!exam || questions.length === 0`, nên vẫn render giao diện trống kèm đồng hồ `00:00` và nút `"Nộp bài"` bấm được, và màn hình lỗi thiếu nút `"Thử lại"`.
2. **Backend thiếu route `GET /api/v1/exams/server-time`**:
   - Frontend gọi `GET /api/v1/exams/server-time` để đồng bộ đồng hồ, nhưng `edulms-backend/src/routes/exam.routes.js` chưa khai báo route `/server-time`, nên Express khớp nhầm vào `router.get("/:id", ...)` với `:id = "server-time"` và trả HTTP `400 ("Mã đề kiểm tra không hợp lệ!")`.
3. **Đồng hồ `00:00` có tự nộp bài rỗng không?**
   - **Không tự nộp**, vì `useExamSession.js:159` có guard `if (!startedAt || !exam) return` nên `setInterval` không chạy; tuy nhiên học sinh vẫn có thể bấm nút `"Nộp bài"` bằng tay trước khi có guard `!exam || questions.length === 0`.

---

## 2. Kết quả kiểm thử đầu cuối (11 ca bắt buộc)

> Lưu ý: Kết quả chạy tự động bên dưới **không** điền vào cột kiểm thử thủ công `TC-MAN-19` và `TC-MAN-20`.

| STT | Ca kiểm thử | Kết quả | Bằng chứng thực tế | Kiểm thử thủ công (`TC-MAN-19` / `TC-MAN-20`) |
|---:|---|---|---|---|
| 1 | Mở đề lần đầu | **Đạt** | Hiển thị đủ tên đề `"Kiểm tra 15 phút – Toán 10 (E2E)"`, 4 câu hỏi, đồng hồ đếm ngược từ `15:00` (`14:59` khi chụp `07-exam-taking.png`). | `[ĐỂ TRỐNG]` |
| 2 | Response lấy đề | **Đạt** | `GET /api/v1/exams/:id` trả HTTP `200`, `questions.length === 4`, không có `correctIndex` hay `explanation` (`leaked=false`). | `[ĐỂ TRỐNG]` |
| 3 | Chọn đáp án, chuyển câu | **Đạt** | Chọn đáp án câu 1, chuyển câu 2 chọn đáp án → bảng điều hướng hiển thị `Đã làm: 2/4 câu`; quay lại câu 1 và sau F5 vẫn giữ đủ 2 lựa chọn (lưu trong `localStorage` và chấm đúng 2 câu khi nộp). *(Ghi chú: UI dùng `<button>` cho đáp án chứ không dùng `<input type="radio">`).* | `[ĐỂ TRỐNG]` |
| 4 | F5 khi đang làm | **Đạt** | Trước F5: `14:59`; sau khi chờ ~2,5s và F5: `14:53`, không chạy lại từ `15:00`, giữ nguyên `2/4` câu đã chọn. | `[ĐỂ TRỐNG]` |
| 5 | Nộp bài | **Đạt** | `POST /api/v1/exams/:id/submit` trả HTTP `201` trong `369ms` (`≤ 3000ms`), điểm hiển thị `5.00 / 10` khớp chấm tay `2/4` câu (`07-exam-result.png`). | `[ĐỂ TRỐNG]` |
| 6 | Hết giờ | **Đạt** | Thiết lập `startedAt` còn 2 giây trên `localStorage`, chờ hết giờ: hệ thống tự gọi `POST /submit` **đúng 1 lần** và chuyển sang màn hình kết quả. | `[ĐỂ TRỐNG]` |
| 7 | Nộp lại, gọi API lần hai | **Đạt** | Gọi lại `POST /api/v1/exams/:id/submit` bằng JWT `student1` → bị từ chối với HTTP `400` (`"Bạn đã nộp bài kiểm tra này rồi! Hệ thống không cho phép nộp lại hoặc chỉnh sửa kết quả."`). | `[ĐỂ TRỐNG]` |
| 8 | Nộp sau khi quá thời lượng (gọi API trực tiếp) | **Đạt (ghi nhận hành vi server)** | Gọi API trực tiếp với `startedAt` 10 phút trước cho đề 1 phút: server trả HTTP `201`, ghi nhận `durationSpent = 10s` theo payload vì đề không đặt `endTime` (chưa chặn quá thời lượng `duration` ở backend). | `[ĐỂ TRỐNG]` |
| 9 | Xem lại sau khi nộp | **Đạt** | Hiển thị đúng/sai/chưa làm cho từng câu kèm đáp án đúng và lời giải chi tiết (`07-exam-review.png`: `Đúng (2)`, `Chưa làm (2)`). | `[ĐỂ TRỐNG]` |
| 10 | Đề của lớp khác | **Đạt** | Học sinh lớp `10A2` (`student3@edulms.test`) gọi `GET /api/v1/exams/:id` của lớp `10A1` → bị chặn HTTP `403` (`"Học sinh không thuộc lớp học của đề kiểm tra này!"`). | `[ĐỂ TRỐNG]` |
| 11 | API lỗi hoặc mất mạng | **Đạt** | Chặn request mạng `GET /exams/:id` → hiển thị thông báo lỗi + nút `"Thử lại"` (không hiện `00:00` hay nút `"Nộp bài"`); bỏ chặn mạng và bấm `"Thử lại"` → tải đề thành công. | `[ĐỂ TRỐNG]` |

---

## 3. Kết quả chấm 20 bài mẫu (KPI K2)

Mỗi đề gồm 4 câu hỏi, thang điểm `10`, công thức chấm tay: `(Số câu đúng / 4) × 10`. **Kết quả: 20/20 bài khớp 100% giữa điểm API và chấm tay.**

| Mẫu | Tài khoản | Số câu đã trả lời | Số câu đúng | Điểm chấm tay | Điểm API | Khớp |
|---:|---|---:|---:|---:|---:|:---:|
| 1 | `kpi_hs_1@edulms.test` | 4 | 0 | 0.00 | 0 | Đạt |
| 2 | `kpi_hs_2@edulms.test` | 1 | 1 | 2.50 | 2.5 | Đạt |
| 3 | `kpi_hs_3@edulms.test` | 4 | 2 | 5.00 | 5 | Đạt |
| 4 | `kpi_hs_4@edulms.test` | 3 | 3 | 7.50 | 7.5 | Đạt |
| 5 | `kpi_hs_5@edulms.test` | 4 | 4 | 10.00 | 10 | Đạt |
| 6 | `kpi_hs_6@edulms.test` | 0 | 0 | 0.00 | 0 | Đạt |
| 7 | `kpi_hs_7@edulms.test` | 4 | 1 | 2.50 | 2.5 | Đạt |
| 8 | `kpi_hs_8@edulms.test` | 2 | 2 | 5.00 | 5 | Đạt |
| 9 | `kpi_hs_9@edulms.test` | 4 | 3 | 7.50 | 7.5 | Đạt |
| 10 | `kpi_hs_10@edulms.test` | 4 | 4 | 10.00 | 10 | Đạt |
| 11 | `kpi_hs_11@edulms.test` | 4 | 0 | 0.00 | 0 | Đạt |
| 12 | `kpi_hs_12@edulms.test` | 1 | 1 | 2.50 | 2.5 | Đạt |
| 13 | `kpi_hs_13@edulms.test` | 4 | 2 | 5.00 | 5 | Đạt |
| 14 | `kpi_hs_14@edulms.test` | 3 | 3 | 7.50 | 7.5 | Đạt |
| 15 | `kpi_hs_15@edulms.test` | 4 | 4 | 10.00 | 10 | Đạt |
| 16 | `kpi_hs_16@edulms.test` | 0 | 0 | 0.00 | 0 | Đạt |
| 17 | `kpi_hs_17@edulms.test` | 4 | 1 | 2.50 | 2.5 | Đạt |
| 18 | `kpi_hs_18@edulms.test` | 2 | 2 | 5.00 | 5 | Đạt |
| 19 | `kpi_hs_19@edulms.test` | 4 | 3 | 7.50 | 7.5 | Đạt |
| 20 | `kpi_hs_20@edulms.test` | 4 | 4 | 10.00 | 10 | Đạt |

---

## 4. Số lượng test và độ phủ mới (sau khi sửa)

- **Backend (`cd edulms-backend; npm run lint; npm run test:ci`)**:
  - ESLint: **0 lỗi**.
  - Test: **45/45 suite pass**, **633/633 test pass** *(tăng +3 test từ `tests/examTaking.integration.test.js`)*.
  - Coverage (**Lines**): **69,27%** (`68,33%` Stmts, `55,09%` Branch, `78,84%` Funcs).
- **Frontend (`cd edulms-frontend; npm run lint; npm run test:ci`)**:
  - ESLint: **0 lỗi**.
  - Test: **39/39 file pass**, **193/193 test pass** *(tăng +2 test trong `src/test/features/ExamTakingPage.test.jsx`)*.
  - Coverage (**Lines**): **68,56%** (`66,37%` Stmts, `52,50%` Branch, `55,43%` Funcs).

---

## 5. Ảnh chụp màn hình minh chứng

- Màn hình làm bài: [07-exam-taking.png](file:///g:/hcmute/tlcn/code/Edu-LMS/docs/baocao-bosung/07-exam-taking.png)
- Màn hình kết quả: [07-exam-result.png](file:///g:/hcmute/tlcn/code/Edu-LMS/docs/baocao-bosung/07-exam-result.png)
- Màn hình xem lại: [07-exam-review.png](file:///g:/hcmute/tlcn/code/Edu-LMS/docs/baocao-bosung/07-exam-review.png)

