# Cơ sở dữ liệu MongoDB — Hệ thống Edu-LMS

## 1. Giới thiệu gói dữ liệu nộp bài (thay cho tệp `.sql`)

Hệ thống **Edu-LMS** sử dụng **MongoDB (NoSQL hướng tài liệu — collection/document)** thay vì hệ quản trị CSDL quan hệ SQL. Do đó, gói cơ sở dữ liệu nộp kèm đề tài Tiểu luận Chuyên ngành được xuất ở **2 định dạng tiêu chuẩn của MongoDB** trong thư mục `Database/`:

- **`Database/dump/edulms_local/`**: Bản sao lưu nhị phân chuẩn `mongodump` gồm các tệp `.bson` (dữ liệu document giữ nguyên kiểu `ObjectId`, `Date`, `Number`) và `.metadata.json` (giữ nguyên toàn bộ **chỉ mục / indexes** của 17 Mongoose model), khôi phục trực tiếp bằng `mongorestore`.
- **`Database/json/`**: 17 tệp `<ten_collection>.json` ở định dạng **MongoDB Extended JSON** (mảng JSON có thụt lề dễ đọc/kiểm tra trực tiếp bằng mắt thường), khôi phục trực tiếp bằng `mongoimport --jsonArray`.

> **Ghi chú kỹ thuật:** Toàn bộ dữ liệu mẫu được sinh từ kịch bản chính thức `edulms-backend/src/scripts/seed.js` trên môi trường MongoDB cục bộ (không chứa dữ liệu người dùng thật, không chứa bí mật kết nối). Mật khẩu mặc định của các tài khoản mẫu trong bộ dump đi kèm là `EduLMS@123` (chỉ dùng cho môi trường chạy thử/đánh giá cục bộ).

---

## 2. Thống kê 17 Collection đã xuất

Tổng cộng **17 collection** (khớp 100% với 17 model trong `edulms-backend/src/models/`) và **278 bản ghi mẫu**:

| STT | Tên Collection | Model Mongoose | Mô tả ngắn | Số bản ghi | Số Index |
|---:|---|---|---|---:|---:|
| 1 | `users` | `User` | Tài khoản 4 vai trò (1 Admin, 9 Giáo viên, 10 Học sinh, 4 Phụ huynh) kèm liên kết `childrenRefs` | 24 | 6 |
| 2 | `grades` | `Grade` | Khối học (Khối 10, Khối 11, Khối 12) | 3 | 2 |
| 3 | `subjects` | `Subject` | Danh mục môn học THPT (Toán, Văn, Anh, Lý, Hóa, Sinh, Sử, Địa, Tin...) | 11 | 3 |
| 4 | `classes` | `Class` | Danh sách lớp học (10A1, 10A2, 11A1, 11A2, 12A1...) kèm GVCN và sĩ số tối đa | 7 | 4 |
| 5 | `classhistories` | `ClassHistory` | Lịch sử xếp lớp và chuyển lớp của học sinh (`changedBy`, `fromClass`, `toClass`) | 10 | 5 |
| 6 | `teachingassignments` | `TeachingAssignment` | Phân công giảng dạy (Lớp – Môn – Giáo viên – Học kỳ – Năm học) | 18 | 3 |
| 7 | `timetables` | `Timetable` | Thời khóa biểu tuần theo thứ, tiết (1–10) và phòng học | 45 | 4 |
| 8 | `lessoncontents` | `LessonContent` | Nội dung bài giảng (Video/YouTube, PDF, Slide, Tài liệu, thứ tự `order`) | 14 | 3 |
| 9 | `assignments` | `Assignment` | Bài tập giáo viên giao (còn hạn, quá hạn, đã khóa `locked`) | 6 | 3 |
| 10 | `submissions` | `Submission` | Bài nộp của học sinh (đúng hạn, nộp trễ `isLate: true`, đã chấm, chờ chấm) | 8 | 3 |
| 11 | `questions` | `Question` | Ngân hàng câu hỏi trắc nghiệm theo môn, chương và độ khó | 4 | 4 |
| 12 | `exams` | `Exam` | Đề kiểm tra trực tuyến (`published` / `draft`, thời lượng `duration`) | 1 | 3 |
| 13 | `examattempts` | `ExamAttempt` | Lượt làm bài kiểm tra của học sinh và kết quả chấm tự động | 2 | 3 |
| 14 | `graderecords` | `GradeRecord` | Đầu điểm sổ điểm theo hệ số (`oral`, `15min`, `regular`, `45min`, `midterm`, `final`) | 110 | 4 |
| 15 | `notifications` | `Notification` | Thông báo học tập gửi tới Học sinh, Giáo viên, Phụ huynh (`isRead: true/false`) | 13 | 3 |
| 16 | `emaillogs` | `EmailLog` | Nhật ký gửi email cảnh báo điểm thấp (`< 5.0`) và báo cáo học tập định kỳ cho Phụ huynh | 2 | 4 |
| 17 | `refreshtokens` | `RefreshToken` | Lưu Refresh Token xoay vòng khi đăng nhập *(rỗng `0` bản ghi ở trạng thái khởi tạo sạch vì bảo mật, giữ nguyên 4 index kèm TTL)* | 0 | 4 |
| | **Tổng cộng** | **17 models** | | **278** | **60** |

---

## 3. Hướng dẫn khôi phục dữ liệu (2 cách)

### Cách 1: Khôi phục trực tiếp từ thư mục `Database/`

#### 1A. Dùng `mongorestore` từ `Database/dump/` (Khuyên dùng — giữ nguyên toàn bộ kiểu BSON và Index)

- **Nếu dùng MongoDB cài cục bộ (Windows/macOS/Linux):**
  ```bash
  mongorestore --uri="mongodb://localhost:27017/edulms_local" --drop Database/dump/edulms_local
  ```

- **Nếu dùng Docker Compose (`edulms-mongodb` đang chạy):**
  ```bash
  # Copy thư mục dump vào container MongoDB
  docker cp Database/dump/edulms_local edulms-mongodb:/tmp/edulms_dump

  # Khôi phục vào database trong container (thay <MONGO_USER>, <MONGO_PASS>, <DB_NAME> theo file .env)
  docker exec edulms-mongodb mongorestore \
    --username "<MONGO_USER>" \
    --password "<MONGO_PASS>" \
    --authenticationDatabase admin \
    --db "<DB_NAME>" \
    --drop /tmp/edulms_dump
  ```

- **Nếu muốn tạo lại bản dump từ Docker MongoDB đang chạy:**
  ```bash
  docker exec edulms-mongodb mongodump \
    --username "<MONGO_USER>" \
    --password "<MONGO_PASS>" \
    --authenticationDatabase admin \
    --db "<DB_NAME>" \
    --out /tmp/dump_out
  docker cp edulms-mongodb:/tmp/dump_out/<DB_NAME> Database/dump/edulms_local
  ```

#### 1B. Dùng `mongoimport` từ `Database/json/` (nhập từng collection JSON)

```bash
# Ví dụ nhập collection users (lặp tương tự cho các tệp .json khác trong Database/json/)
mongoimport --uri="mongodb://localhost:27017/edulms_local" --collection=users --file=Database/json/users.json --jsonArray --drop
```

**Nhập nhanh toàn bộ `Database/json/*.json` bằng PowerShell (Windows):**
```powershell
Get-ChildItem Database/json/*.json | ForEach-Object {
  $col = $_.BaseName
  mongoimport --uri="mongodb://localhost:27017/edulms_local" --collection=$col --file=$_.FullName --jsonArray --drop
}
```

---

### Cách 2: Khởi tạo trực tiếp bằng kịch bản `seed.js` (không cần cài `mongorestore`)

Kịch bản `edulms-backend/src/scripts/seed.js` hoạt động theo cơ chế **idempotent upsert** (chạy lại nhiều lần không sinh trùng lặp) và chỉ cho phép chạy ở môi trường phi production với tên DB kết thúc bằng `_local`, `_staging`, `_dev`, `_test`.

- **Chạy thủ công trên máy cục bộ:**
  ```powershell
  cd edulms-backend
  $env:MONGO_URI = "mongodb://localhost:27017/edulms_local"
  $env:SEED_PASSWORD = "<mat_khau_tu_chon>"
  npm run seed
  ```
- **Chạy trong container Docker (`edulms-backend` đang chạy):**
  ```bash
  docker compose exec -e SEED_PASSWORD="<mat_khau_tu_chon>" backend npm run seed
  ```
- **Kiểm tra schema không cần kết nối DB (`--dry-run`):**
  ```bash
  cd edulms-backend && npm run seed:dry-run
  ```

