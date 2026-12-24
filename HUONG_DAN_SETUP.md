# Hướng dẫn Cài đặt & Chạy Hệ thống Edu-LMS

Tài liệu hướng dẫn triển khai và kiểm thử nhanh hệ thống **Edu-LMS** (MERN Stack: `edulms-backend`, `edulms-frontend`, `docker-compose.yml`) cho Giảng viên hướng dẫn và Hội đồng đánh giá.

---

## 1. Yêu cầu môi trường

- **Cách A (Khuyên dùng — Docker):**
  - Docker Desktop (đã cài và đang chạy)
  - Git
- **Cách B (Chạy thủ công trên máy cục bộ):**
  - **Node.js `>= 24`** (khớp `engines.node` trong `edulms-backend/package.json`) và **npm**
  - **MongoDB `>= 6.0`** (cài cục bộ tại `localhost:27017` hoặc dùng MongoDB Atlas)

---

## 2. Cách 1 — Chạy nhanh bằng Docker Compose

### Bước 1: Tạo tệp `.env` ở thư mục gốc
```bash
cp .env.example .env          # macOS / Linux / Git Bash
copy .env.example .env        # Windows CMD / PowerShell
```

Điền các biến trong `.env` (tham khảo đúng `.env.example` gốc):

| Biến môi trường | Ý nghĩa | Giá trị mẫu (Local) |
|---|---|---|
| `MONGO_INITDB_ROOT_USERNAME` | Tài khoản root MongoDB Docker | `edulms_admin` |
| `MONGO_INITDB_ROOT_PASSWORD` | Mật khẩu root MongoDB *(chỉ dùng chữ & số, tránh `@ : /`)* | `<changeme_mongo_root_password>` |
| `MONGO_DB_NAME` | Tên database *(nên dùng hậu tố `_local` để chạy được `seed.js`)* | `edulms_local` |
| `JWT_SECRET` | Khóa ký Access Token *(bắt buộc ≥ 32 ký tự)* | `<changeme_min_32_chars>` |
| `JWT_REFRESH_SECRET` | Khóa ký Refresh Token *(≥ 32 ký tự, khác `JWT_SECRET`)* | `<changeme_different_min_32_chars>` |
| `CLIENT_URL` | Origin Frontend được phép gọi CORS | `http://localhost:5173` |
| `VITE_API_URL` | URL API mà trình duyệt Frontend gọi tới | `http://localhost:5000/api/v1` |

*Lệnh sinh nhanh chuỗi bí mật ngẫu nhiên cho `JWT_SECRET` và `JWT_REFRESH_SECRET` (chạy 2 lần):*
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Bước 2: Khởi động toàn bộ dịch vụ
```bash
docker compose up --build -d
docker compose ps
```

### Bước 3: Nạp dữ liệu mẫu
- **Cách 3A (Chạy script seed trong container):**
  ```bash
  docker compose exec -e SEED_PASSWORD="<mat_khau_tai_khoan_mau>" backend npm run seed
  ```
- **Cách 3B (Khôi phục từ gói `Database/dump/`):** Xem hướng dẫn `mongorestore` trong [Database/README_DATABASE.md](Database/README_DATABASE.md).

---

## 3. Cách 2 — Chạy thủ công (Backend + Frontend)

### Bước 1: Cấu hình và chạy Backend (`edulms-backend`)
```bash
cd edulms-backend
cp .env.example .env
npm install
```

Bảng biến môi trường chính trích từ `edulms-backend/.env.example`:

| Biến môi trường | Bắt buộc | Mô tả |
|---|---|---|
| `PORT` | Không (mặc định `5000`) | Cổng lắng nghe Express API |
| `MONGO_URI` | **Có** | Chuỗi kết nối MongoDB (VD local: `mongodb://localhost:27017/edulms_local`, Atlas: `<MONGO_URI>`) |
| `CLIENT_URL` | **Có** | Danh sách origin Frontend cho CORS, cách nhau dấu phẩy (VD: `http://localhost:5173`) |
| `NODE_ENV` | Không | `development` \| `staging` \| `production` \| `test` |
| `TRUST_PROXY` | Không | `false` ở local; `1` hoặc `true` khi chạy sau reverse proxy (Render/Nginx) |
| `COOKIE_SAME_SITE` | Không | `lax` ở local; `none` khi Frontend/Backend chạy khác domain HTTPS |
| `JWT_SECRET` | **Có** | Chuỗi bí mật ký Access Token (≥ 32 ký tự) |
| `JWT_REFRESH_SECRET` | **Có** | Chuỗi bí mật ký Refresh Token (≥ 32 ký tự, khác `JWT_SECRET`) |
| `JWT_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | Không | Thời hạn token (mặc định `15m` / `7d`) |
| `SEED_PASSWORD` | Khi chạy `seed` | Mật khẩu dùng chung cho tài khoản mẫu khi chạy `npm run seed` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Tùy chọn | Khóa Cloudinary để upload tệp bài giảng/bài nộp thực tế |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Tùy chọn | Cấu hình SMTP (Nodemailer) để gửi email cảnh báo điểm thấp |

Nạp dữ liệu mẫu và khởi chạy Backend:
```bash
npm run seed          # hoặc khôi phục từ thư mục Database/
npm run dev           # chạy chế độ dev (nodemon) tại cổng 5000
```

### Bước 2: Cấu hình và chạy Frontend (`edulms-frontend`)
Mở terminal thứ 2:
```bash
cd edulms-frontend
cp .env.example .env  # gồm VITE_API_URL=http://localhost:5000/api/v1
npm install
npm run dev           # chạy Vite tại cổng 5173
```

---

## 4. Các URL kiểm tra nhanh sau khi khởi chạy

| Dịch vụ | URL Local | Kết quả mong đợi |
|---|---|---|
| **Frontend (Giao diện Web)** | `http://localhost:5173` | Hiển thị Cổng thông tin Edu-LMS và nút Đăng nhập (`/login`) |
| **Backend Health Check** | `http://localhost:5000/api/v1/health` | `HTTP 200` — `{"success":true,"status":"healthy",...}` |
| **Tài liệu API (Swagger/OpenAPI)** | `http://localhost:5000/api-docs` | Giao diện Swagger UI liệt kê các nhóm API và xác thực JWT |
| **MongoDB Local / Docker** | `127.0.0.1:27017` | 17 collection thuộc database `edulms_local` |

---

## 5. Danh sách đầy đủ 24 Tài khoản mẫu (trích từ `edulms-backend/src/scripts/seed.js`)

- **Mật khẩu:**
  - Nếu khôi phục từ gói `Database/dump/` hoặc `Database/json/`: mật khẩu mặc định là **`EduLMS@123`**.
  - Nếu tự chạy `npm run seed`: mật khẩu là giá trị bạn đặt ở biến môi trường `SEED_PASSWORD`.

| Mã | Vai trò | Email đăng nhập | Họ và tên & Dữ liệu nghiệp vụ đi kèm |
|---|---|---|---|
| `AD001` | `admin` | `admin@edulms.test` | Nguyễn Quản Trị Hệ Thống *(Quản trị toàn trường, Dashboard, Users, Import, Báo cáo CSV)* |
| `GV001` | `teacher` | `teacher1@edulms.test` | Thầy Nguyễn Văn Toán *(GVCN 10A1 + Dạy Toán 10A1, 10A2, 11A1 — có đủ bài giảng, bài tập, đề thi, sổ điểm)* |
| `GV002` | `teacher` | `teacher2@edulms.test` | Cô Trần Thị Văn *(GVCN 10A2 + Dạy Ngữ văn 10A1, 10A2)* |
| `GV003` | `teacher` | `teacher3@edulms.test` | Thầy Lê Văn Anh *(GVCN 11A1 + Dạy Tiếng Anh 10A1, 11A1)* |
| `GV004` | `teacher` | `teacher4@edulms.test` | Cô Phạm Thị Lý *(GVCN 12A1 + Dạy Vật lí 10A1, 10A2, 11A1, 12A1)* |
| `GV005` | `teacher` | `teacher5@edulms.test` | Thầy Hoàng Văn Hóa *(Giáo viên Hóa học)* |
| `GV006` | `teacher` | `teacher6@edulms.test` | Cô Vũ Thị Sinh *(Giáo viên Sinh học)* |
| `GV007` | `teacher` | `teacher7@edulms.test` | Thầy Đỗ Văn Sử *(Giáo viên Lịch sử)* |
| `GV008` | `teacher` | `teacher8@edulms.test` | Cô Bùi Thị Địa *(Giáo viên Địa lí)* |
| `GV009` | `teacher` | `teacher9@edulms.test` | Thầy Ngô Văn Tin *(Giáo viên Tin học)* |
| `HS001` | `student` | `student1@edulms.test` | Nguyễn Văn An *(Lớp 10A1 — Học sinh Giỏi ~8.7, đủ bài giảng/bài tập/đề thi/bảng điểm)* |
| `HS002` | `student` | `student2@edulms.test` | Trần Thị Bình *(Lớp 10A1 — Có điểm thấp < 5.0 Toán & Lý để test cảnh báo)* |
| `HS003` | `student` | `student3@edulms.test` | Lê Hoàng Cường *(Lớp 10A2)* |
| `HS004` | `student` | `student4@edulms.test` | Phạm Ngọc Dung *(Lớp 11A1)* |
| `HS005` | `student` | `student5@edulms.test` | Hoàng Minh Đức *(Lớp 11A2)* |
| `HS006` | `student` | `student6@edulms.test` | Vũ Hải Yến *(Lớp 12A1)* |
| `HS007` | `student` | `student7@edulms.test` | Đặng Quốc Bảo *(Lớp 10A1)* |
| `HS008` | `student` | `student8@edulms.test` | Lý Thanh Thảo *(Lớp 10A1 — Có điểm kém < 3.5 Toán)* |
| `HS009` | `student` | `student9@edulms.test` | Phan Minh Khang *(Lớp 10A2)* |
| `HS010` | `student` | `student10@edulms.test` | Trịnh Gia Huy *(Lớp 11A1)* |
| `PH001` | `parent` | `parent1@edulms.test` | Phụ huynh Nguyễn Văn Nam *(Liên kết 3 con: `HS001`, `HS003`, `HS007`)* |
| `PH002` | `parent` | `parent2@edulms.test` | Phụ huynh Trần Thị Lan *(Liên kết 1 con: `HS002` — có cảnh báo điểm thấp)* |
| `PH003` | `parent` | `parent3@edulms.test` | Phụ huynh Phạm Văn Hùng *(Liên kết 2 con: `HS004`, `HS009`)* |
| `PH004` | `parent` | `parent4@edulms.test` | Phụ huynh Vũ Thị Mai *(Liên kết 1 con: `HS006`)* |

---

## 6. Lệnh chạy kiểm thử nhanh (tùy chọn)

```bash
# Backend: Lint, Unit/Integration Test + Coverage, và E2E 6 luồng
cd edulms-backend
npm run lint
npm run test:ci
npm run test:e2e

# Frontend: Lint và Component Test + Coverage
cd edulms-frontend
npm run lint
npm run test:ci
```

