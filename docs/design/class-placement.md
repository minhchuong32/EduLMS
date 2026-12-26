# Thiết kế tính năng: Đợt xếp lớp học sinh mới (Class Placement Batch)

## 1. Mục tiêu & Phạm vi
- Xây dựng tính năng **Đợt xếp lớp** cho học sinh mới nhập học (ví dụ Khối 10) dành riêng cho vai trò **Admin**.
- Tái sử dụng tối đa hạ tầng hiện có (`exceljs`, `multer`, `bcryptjs`, `chart.js`, `react-chartjs-2`, `notification.service.js`, `validate.middleware.js`, `rateLimit.middleware.js`), không cài thêm thư viện ngoài.
- Không viết lại chức năng chuyển lớp lẻ sau khi áp dụng (liên kết sang `/admin/class-students` hiện có).
- Không có luồng điểm danh hoặc xác nhận từng lớp của GVCN.

## 2. Phân quyền & Bảo mật
- Toàn bộ endpoint `/api/v1/placements/**` và trang `/admin/class-placements` chỉ cho phép `admin` (`protect`, `authorize("admin")`). Vai trò `teacher`, `student`, `parent` nhận `403`.
- Chặn toán tử MongoDB (`rejectMongoOperators` toàn cục) và kiểm tra đầu vào qua `validateBody`, `validateObjectIdParams`.
- Bổ sung rate limiter riêng cho các thao tác nặng (`upload`/`import` và `apply`).
- Sử dụng `req.user.userId` xuyên suốt.
- Mật khẩu tạm của học sinh mới tạo **chỉ trả về một lần** trong response của `POST /api/v1/placements/:id/apply`, tuyệt đối không lưu plaintext trong DB.

## 3. Luồng trạng thái (3 trạng thái)
`draft` → `arranged` → `applied`

- **`draft`**: Tạo/sửa đợt và danh sách lớp dự kiến, nhập file Excel/CSV và kiểm tra dữ liệu theo dòng, xóa mềm đợt.
- **`arranged`**: Đã chạy thuật toán xếp lớp; xem thống kê & biểu đồ phổ điểm; chỉnh tay lớp/ghim (`isLocked`)/ghi chú; chạy lại thuật toán cho phần chưa khóa; xuất Excel bản nháp (có nhãn `"BẢN NHÁP"`).
- **`applied`**: Đã áp dụng chính thức vào hệ thống (`User`, `Class`, `ClassHistory`) và khóa đợt; gửi thông báo cho GVCN các lớp mới; xuất Excel bản chính thức.

## 4. Mô hình dữ liệu (2 collection)
### `PlacementBatch` (`placementbatches`)
| Trường | Kiểu | Mô tả |
| :--- | :--- | :--- |
| `name` | String (required, ≤ 200) | Tên đợt xếp lớp (vd: "Xếp lớp Khối 10 năm học 2026-2027") |
| `academicYear` | String (required) | Năm học (vd: `"2026-2027"`) |
| `gradeLevel` | Number (10 \| 11 \| 12) | Khối học |
| `status` | Enum (`draft` \| `arranged` \| `applied`) | Trạng thái đợt |
| `seed` | Number | Seed tất định cho thuật toán xếp lớp |
| `scoreScale` | `{ min: Number, max: Number }` | Thang điểm kiểm tra (mặc định `0`–`50`) |
| `plannedClasses` | Array | `[{ name, combination, capacity, homeroomTeacher, room }]` |
| `createdBy`, `appliedBy`, `appliedAt` | ObjectId / Date | Người tạo, người áp dụng, thời điểm áp dụng |
| `isDeleted` | Boolean | Xóa mềm |
| `timestamps` | Date | `createdAt`, `updatedAt` |

Index: `{ academicYear: 1, gradeLevel: 1, isDeleted: 1 }`, `{ status: 1, isDeleted: 1 }`, `{ createdAt: -1 }`.

### `PlacementDetail` (`placementdetails`)
| Trường | Kiểu | Mô tả |
| :--- | :--- | :--- |
| `batchId` | ObjectId (ref `PlacementBatch`) | Đợt xếp lớp |
| `examCode` | String (required) | Số báo danh (giữ nguyên số `0` đầu) |
| `fullName` | String (required) | Họ tên chuẩn hóa (hỗ trợ ghép `Họ đệm + Tên`) |
| `dateOfBirth` | Date | Ngày sinh chuẩn hóa |
| `gender` | Enum (`male` \| `female` \| `other`) | Giới tính chuẩn hóa |
| `totalScore` | Number (required) | Tổng điểm xét tuyển |
| `subjectScores` | Object | Điểm từng môn nếu có (Toán, Văn, Anh...) |
| `wish1`, `wish2`, `wish3` | String | Nguyện vọng tổ hợp môn 1 / 2 / 3 |
| `email`, `phone` | String | Thông tin liên hệ tùy chọn |
| `assignedClassName` | String \| null | Tên lớp dự kiến được xếp (`null` nếu chưa xếp) |
| `matchedWish` | 1 \| 2 \| 3 \| null | Nguyện vọng khớp |
| `unassignedReason` | String | Lý do chưa xếp |
| `isLocked` | Boolean | Cờ ghim cố định lớp khi chạy lại |
| `assignmentSource` | Enum (`auto` \| `manual`) | Nguồn xếp lớp |
| `note` | String (≤ 300) | Ghi chú đặc biệt |
| `applyStatus` | Enum (`pending` \| `applied` \| `failed`) | Trạng thái áp dụng idempotent |
| `applyError` | String | Lý do lỗi nếu `failed` |
| `userId` | ObjectId (ref `User`) | Tham chiếu tài khoản `User` đã tạo/gán |

Index: `{ batchId: 1, examCode: 1 }` (unique), `{ batchId: 1, assignedClassName: 1 }`, `{ batchId: 1, applyStatus: 1 }`.

## 5. Danh sách API (`/api/v1/placements`)
| Phương thức | Đường dẫn | Vai trò | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/placements/template` | Admin | Tải file Excel `.xlsx` mẫu chuẩn |
| `GET` | `/api/v1/placements` | Admin | Danh sách đợt xếp lớp (phân trang tối đa 50) |
| `POST` | `/api/v1/placements` | Admin | Tạo đợt xếp lớp mới (`draft`) |
| `GET` | `/api/v1/placements/:id` | Admin | Chi tiết đợt, danh sách học sinh và thống kê |
| `PATCH` | `/api/v1/placements/:id` | Admin | Cập nhật đợt & lớp dự kiến (khi chưa `applied`) |
| `DELETE` | `/api/v1/placements/:id` | Admin | Xóa mềm đợt (chỉ khi chưa `applied`) |
| `POST` | `/api/v1/placements/:id/preview-import` | Admin | Đọc Sheet 1 `.xlsx`/`.csv`, trả header + 5 dòng mẫu + gợi ý ánh xạ |
| `POST` | `/api/v1/placements/:id/import` | Admin | Nhập học sinh theo ánh xạ, chuẩn hóa & kiểm tra lỗi từng dòng |
| `POST` | `/api/v1/placements/:id/arrange` | Admin | Chạy / chạy lại thuật toán xếp lớp (giữ nguyên `isLocked`) |
| `PATCH` | `/api/v1/placements/:id/details/:detailId` | Admin | Chỉnh tay lớp, bật/tắt khóa (`isLocked`) và ghi chú |
| `POST` | `/api/v1/placements/:id/apply` | Admin | Áp dụng chính thức idempotent (hỗ trợ chạy lại nếu dở dang) |
| `GET` | `/api/v1/placements/:id/export` | Admin | Xuất Excel (Tổng hợp, từng lớp, Chưa xếp; gắn `"BẢN NHÁP"` nếu chưa `applied`) |

## 6. Thuật toán & Áp dụng Idempotent
- **Thuật toán tất định**: dùng PRNG Mulberry32 theo `batch.seed`. Giữ cố định học sinh `isLocked`. Xếp lần lượt theo NV1 → NV2 → NV3; trong từng tổ hợp sắp theo điểm giảm dần và rải kiểu rắn (`snake`) kết hợp cân bằng tỷ lệ nam/nữ giữa các lớp còn chỗ trong cùng dải điểm.
- **Áp dụng Idempotent (không dùng replica-set transaction)**: duyệt từng `PlacementDetail` có `applyStatus !== "applied"`, kiểm tra sĩ số lớp, tạo `User` nếu chưa có (`isActivated: false`, `mustChangePassword: true`), tạo `Class` nếu chưa có, cập nhật `classRef`/`className`, ghi `ClassHistory` (`ASSIGN`), cập nhật `applyStatus = "applied"` hoặc `"failed"`. Khi toàn bộ hoàn tất, đối soát `Class.currentStudents`, chuyển batch sang `applied` và gửi thông báo cho GVCN.

## 7. Các giả định mặc định
- Thang điểm xét tuyển mặc định: `0` – `50` (tổng điểm tuyển sinh lớp 10 gồm Toán×2 + Văn×2 + Anh hoặc 3 môn + ưu tiên; Admin có thể tùy chỉnh `scoreScale.min`/`max` khi tạo đợt).
- Giới hạn file nhập: định dạng `.xlsx` hoặc `.csv`, dung lượng ≤ `5 MB`, số dòng dữ liệu ≤ `2000`.
- Email mặc định nếu file không có cột email: `<sbd_thuong>@student.edulms.local` (từ `examCode` đã làm sạch ký tự đặc biệt).
- Sĩ số tối đa mỗi lớp dự kiến: `1` – `60` (mặc định `40`).
- Ghi chú học sinh: tối đa `300` ký tự.

