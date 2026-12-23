# 🎓 EduLMS – Hệ thống Quản lý Học tập

![CI](https://github.com/minhchuong32/Edu-LMS/actions/workflows/ci.yml/badge.svg?branch=dev)

![React](https://img.shields.io/badge/React-19.0-blue)
![Node.js](https://img.shields.io/badge/Node.js-Express-green)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-green)
![JWT](https://img.shields.io/badge/Auth-JWT-orange)
![TailwindCSS](https://img.shields.io/badge/Styling-TailwindCSS-38B2AC)
![License](https://img.shields.io/badge/License-MIT-success)

EduLMS là hệ thống quản lý học tập (LMS) hiện đại, được thiết kế dành cho các trường trung học phổ thông (THPT), nhằm số hóa công tác quản lý học vụ, giảng dạy, học tập, điểm danh, đánh giá kết quả học tập và kết nối giữa nhà trường, phụ huynh với học sinh trên một nền tảng thống nhất.

Ứng dụng sử dụng **kiến trúc Client–Server tách biệt**, trong đó giao diện người dùng (`edulms-frontend`) và máy chủ xử lý nghiệp vụ (`edulms-backend`) được triển khai thành các dịch vụ độc lập. Hệ thống cung cấp cơ chế xác thực an toàn, phân quyền truy cập theo vai trò (RBAC), thông báo theo thời gian thực, theo dõi hạnh kiểm và chuyên cần, nộp bài tập trực tuyến, tự động tính điểm trung bình cùng các công cụ quản trị toàn diện.

---

# ✨ Chức năng theo vai trò

## 👨‍💼 Quản trị viên

- **Quản lý cơ cấu học vụ**: Quản lý khối lớp (10, 11, 12), lớp học, môn học và năm học.
- **Quản lý người dùng và vai trò**: Tạo, cấp tài khoản cho giáo viên, học sinh và phụ huynh theo cơ chế phân quyền RBAC.
- **Phân công giáo viên chủ nhiệm**: Gán giáo viên chủ nhiệm (GVCN) cho từng lớp và quản lý danh sách học sinh.
- **Đợt xếp lớp học sinh mới (`/admin/class-placements`)**: Tạo đợt xếp lớp theo năm học/khối/lớp dự kiến, nhập danh sách trúng tuyển từ Excel/CSV (hỗ trợ ánh xạ cột nhanh & chuẩn hóa dữ liệu), chạy thuật toán xếp lớp tất định theo nguyện vọng – phổ điểm – cân bằng nam/nữ, chỉnh tay/ghim học sinh, áp dụng chính thức idempotent (tự tạo tài khoản, lớp, lịch sử xếp lớp, gửi thông báo GVCN) và xuất Excel bản nháp/chính thức.
- **Phân công giảng dạy**: Phân công giáo viên bộ môn phụ trách các lớp và học kỳ cụ thể.
- **Cấu hình hệ thống và bảng điều khiển**: Theo dõi các chỉ số tổng quan, số liệu thống kê và nhật ký hệ thống.

---

## 👨‍🏫 Giáo viên

- **Cổng thông tin môn học và lớp học**: Truy cập các lớp được phân công, tài liệu bài giảng và đề cương môn học.
- **Sổ điểm điện tử**: Nhập và tính điểm theo quy định hệ số: hệ số 1 đối với điểm miệng/15 phút, hệ số 2 đối với bài kiểm tra một tiết, hệ số 3 đối với bài thi học kỳ.
- **Quản lý điểm danh và hạnh kiểm**: Điểm danh theo từng tiết học (tiết 1–10), ghi nhận hạnh kiểm và điểm rèn luyện/kỷ luật của học sinh.
- **Quản lý bài tập và bài kiểm tra**: Tạo bài tập, nhận tệp PDF/tệp tải lên và chấm bài học sinh nộp.
- **Danh sách lớp và tiến độ học tập**: Theo dõi danh sách học sinh, hồ sơ học tập và tổng kết học kỳ.

---

## 👨‍🎓 Học sinh

- **Không gian học tập cá nhân**: Xem tổng quan các môn học, thời khóa biểu và kết quả học tập.
- **Nộp bài tập**: Xem bài tập cần hoàn thành, nộp tệp/ghi chú và kiểm tra nhận xét của giáo viên.
- **Bảng điểm cá nhân**: Theo dõi điểm trung bình, điểm từng môn và xếp hạng học kỳ theo thời gian thực.
- **Thời khóa biểu và tình trạng chuyên cần**: Xem lịch học hằng ngày (tiết 1–10) và lịch sử điểm danh.
- **Cổng thông tin giáo dục và hướng dẫn sử dụng**: Truy cập thông báo chính thức của ngành giáo dục, tin tức và tài liệu hướng dẫn sử dụng.

---

## 👨‍👩‍👧 Phụ huynh

- **Cổng thông tin phụ huynh**: Liên kết tài khoản phụ huynh với hồ sơ học sinh thông qua mã học sinh.
- **Theo dõi theo thời gian thực**: Theo dõi tình hình điểm danh hằng ngày, hạnh kiểm và kết quả kiểm tra của con.
- **Kết nối trực tiếp với nhà trường**: Nhận thông báo chính thức và thông tin từ giáo viên chủ nhiệm.

---

# 🚀 Các tính năng chính

- **Xác thực JWT và làm mới mã thông báo**: Sử dụng Access Token và Refresh Token để bảo vệ phiên đăng nhập.
- **Phân quyền truy cập theo vai trò (RBAC)**: Phân định quyền hạn rõ ràng giữa Quản trị viên, Giáo viên, Học sinh và Phụ huynh.
- **Sổ điểm THPT theo quy định**: Tự động tính điểm trung bình với các hệ số được áp dụng trong chương trình giáo dục Việt Nam.
- **Điểm danh và thời khóa biểu**: Theo dõi chuyên cần theo tiết học (tiết 1–10) và thời khóa biểu hằng tuần.
- **Quản lý danh sách lớp và chuyển lớp**: Quản lý danh sách học sinh và việc chuyển lớp thuận tiện.
- **Cổng thông tin giáo dục và tài liệu công khai**: Cung cấp cổng tin tức liên kết đến các bài viết giáo dục chính thức và tài liệu hướng dẫn dạng PDF.
- **Giao diện hiện đại, tương thích nhiều thiết bị**: Hỗ trợ giao diện sáng/tối, xây dựng bằng React 19, Tailwind CSS và biểu tượng Lucide React.
- **Nhập và xuất dữ liệu Excel**: Nhập/xuất hàng loạt danh sách học sinh và bảng điểm thông qua tệp XLSX.

---

# 🏗️ Kiến trúc hệ thống

```text
       React 19 + Vite + Tailwind CSS (edulms-frontend)
                            │
                            ▼
                     Axios HTTP Client
                            │
                            ▼
             Express.js REST API (edulms-backend)
                            │
      ┌─────────────────────┴─────────────────────┐
      │  • Xác thực JWT và Middleware             │
      │  • Bộ kiểm tra dữ liệu và Controllers     │
      │  • Multer + lưu trữ Cloudinary            │
      │  • Xử lý dữ liệu/Excel (XLSX)             │
      └─────────────────────┬─────────────────────┘
                            ▼
                Cơ sở dữ liệu MongoDB (Mongoose ODM)
```

---

# 🛠️ Công nghệ sử dụng

| Hạng mục                   | Công nghệ                            | Mô tả                                                                            |
| -------------------------- | ------------------------------------ | -------------------------------------------------------------------------------- |
| **Thư viện giao diện**     | React 19, Vite                       | Xây dựng ứng dụng SPA với khả năng cập nhật mô-đun nóng (HMR) nhanh              |
| **Giao diện và kiểu dáng** | Tailwind CSS, Lucide React           | Thiết kế hiện đại, tương thích nhiều kích thước màn hình và bộ biểu tượng vector |
| **Điều hướng và biểu mẫu** | React Router DOM v7, React Hook Form | Khai báo tuyến đường và xây dựng biểu mẫu có cấu trúc                            |
| **Nền tảng máy chủ**       | Node.js, Express 5                   | Máy chủ REST API hiệu năng cao                                                   |
| **Cơ sở dữ liệu**          | MongoDB, Mongoose ODM                | Cơ sở dữ liệu hướng tài liệu và mô hình hóa lược đồ                              |
| **Xác thực**               | JWT (`jsonwebtoken`), `bcryptjs`     | Băm mật khẩu an toàn và xác thực mã thông báo                                    |
| **Lưu trữ tệp**            | Multer, Cloudinary                   | Tải lên và lưu trữ hình ảnh, video, tài liệu                                     |
| **Nhập/xuất dữ liệu**      | SheetJS (XLSX)                       | Đọc, xử lý tệp Excel và tạo báo cáo                                              |
| **Giao tiếp HTTP**         | Axios                                | Xử lý yêu cầu API thông qua interceptor                                          |
| **Triển khai**             | Docker, Docker Compose               | Đóng gói và triển khai ứng dụng bằng container                                   |

---

# 📂 Cấu trúc dự án

```text
Edu-LMS
│
├── edulms-backend/               # Máy chủ Express REST API
│   ├── src/
│   │   ├── config/               # Cấu hình cơ sở dữ liệu và Cloudinary
│   │   ├── controllers/          # Bộ điều khiển xử lý nghiệp vụ
│   │   ├── middleware/           # Middleware xác thực, RBAC và xử lý lỗi
│   │   ├── models/               # Mongoose schema (User, Class, Grade, Subject, Gradebook...)
│   │   ├── routes/               # Khai báo các tuyến API
│   │   ├── services/             # Xử lý logic dịch vụ cốt lõi
│   │   └── server.js             # Điểm khởi chạy ứng dụng Express
│   ├── scripts/                  # Các tập lệnh khởi tạo dữ liệu
│   ├── package.json
│   └── .env.example
│
├── edulms-frontend/              # Ứng dụng giao diện React 19 + Vite
│   ├── src/
│   │   ├── components/           # Thành phần giao diện dùng chung (Header, Footer, Button, Modal...)
│   │   ├── context/              # React Context (AuthContext...)
│   │   ├── features/             # Các mô-đun chức năng (Admin, Teacher, Student, Auth...)
│   │   ├── pages/                # Trang công khai và trang cần đăng nhập (EduPortal, SystemGuide, Terms...)
│   │   ├── router/               # Bộ định tuyến và các thành phần bảo vệ tuyến
│   │   ├── services/             # Các dịch vụ gọi API bằng Axios
│   │   ├── main.jsx
│   │   └── index.css
│   ├── package.json
│   └── vite.config.js
│
├── docker-compose.yml            # Cấu hình điều phối các container bằng Docker
└── README.md                     # Tài liệu dự án
```

---

# 🔐 Xác thực và phân quyền

EduLMS triển khai cơ chế xác thực an toàn bằng JSON Web Token (JWT).

- **Xác thực bằng Access Token**: Mã thông báo có thời hạn ngắn, được gửi kèm trong tiêu đề `Authorization`.
- **Hỗ trợ Refresh Token**: Cơ chế làm mới mã thông báo để duy trì phiên đăng nhập an toàn.
- **Phân quyền truy cập theo vai trò**: Các API được bảo vệ và chỉ cho phép những vai trò phù hợp truy cập.
- **Axios Interceptors**: Tự động thêm mã thông báo vào yêu cầu và xử lý khi phiên đăng nhập hết hạn.

### Các vai trò người dùng được hỗ trợ

1. **Quản trị viên** (`admin`): Toàn quyền quản lý hệ thống và cấu hình học vụ.
2. **Giáo viên** (`teacher`): Quản lý giảng dạy bộ môn, điểm số, điểm danh và công tác chủ nhiệm.
3. **Học sinh** (`student`): Theo dõi môn học, nộp bài tập và xem điểm.
4. **Phụ huynh** (`parent`): Theo dõi tình hình học tập và trao đổi thông tin với nhà trường.

---

# 📚 Các mô-đun chính

## 1. Mô-đun người dùng và xác thực

- Đăng nhập, đăng ký và quản lý mật khẩu.
- Hồ sơ người dùng và tùy chỉnh ảnh đại diện.
- Quy trình kích hoạt tài khoản bằng mã học sinh.

## 2. Mô-đun cơ cấu học vụ và quản lý lớp

- Quản lý khối lớp 10, 11, 12 và cấu trúc lớp học.
- Phân công giáo viên chủ nhiệm (GVCN).
- Quản lý danh sách học sinh và chuyển lớp.

## 3. Mô-đun sổ điểm điện tử và đánh giá

- Tự động tính điểm trung bình.
- Quy tắc hệ số: hệ số 1 (điểm miệng/15 phút), hệ số 2 (bài kiểm tra một tiết), hệ số 3 (bài thi học kỳ).
- Đánh giá hạnh kiểm và tình hình chuyên cần của học sinh.

## 4. Mô-đun bài tập và tài liệu học tập

- Giáo viên tải lên bài giảng, tài liệu PDF và video.
- Tạo bài tập về nhà và theo dõi bài nộp.
- Chấm bài trực tuyến và gửi nhận xét cho học sinh.

## 5. Cổng thông tin giáo dục công khai và tài liệu hướng dẫn

- Thông báo chính thức từ cơ quan quản lý giáo dục.
- Liên kết trực tiếp đến các bài viết tin tức giáo dục đáng tin cậy.
- Tài liệu hướng dẫn sử dụng hệ thống có nội dung tương tác theo vai trò.
- Chính sách quyền riêng tư và điều khoản sử dụng dành cho môi trường triển khai thực tế.

---

# ⚙️ Cài đặt và thiết lập

## Yêu cầu môi trường

- **Node.js**: phiên bản `v18.0.0` trở lên.
- **MongoDB**: phiên bản `v6.0` trở lên (cài đặt trên máy hoặc sử dụng MongoDB Atlas).
- **npm**: phiên bản `v9.0` trở lên.

---

## 1. Sao chép kho mã nguồn

```bash
git clone https://github.com/minhchuong32/Edu-LMS.git
cd Edu-LMS
```

---

## 2. Thiết lập Backend

```bash
cd edulms-backend
npm install
```

Tạo tệp `.env` bên trong thư mục `edulms-backend`:

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/edulms
JWT_SECRET=your_super_secret_jwt_key
JWT_REFRESH_SECRET=your_super_secret_refresh_key
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

Khởi tạo dữ liệu ban đầu cho cơ sở dữ liệu (không bắt buộc):

```bash
npm run seed
```

Khởi chạy máy chủ Backend ở chế độ phát triển:

```bash
npm run dev
```

Máy chủ API Backend sẽ chạy tại:

```text
http://localhost:5000
```

---

## 3. Thiết lập Frontend

```bash
cd ../edulms-frontend
npm install
```

Tạo tệp `.env` bên trong thư mục `edulms-frontend`:

```env
VITE_API_URL=http://localhost:5000/api
```

> **Lưu ý bảo mật:** Các biến `VITE_*` được nhúng vào bundle trong lúc build và có thể được đọc từ trình duyệt. Chỉ sử dụng chúng cho cấu hình công khai như URL API; không đặt mật khẩu, JWT secret, API key riêng tư hoặc bất kỳ secret nào trong frontend.

Khởi chạy máy chủ Frontend ở chế độ phát triển:

```bash
npm run dev
```

Ứng dụng Frontend sẽ chạy tại:

```text
http://localhost:5173
```

---

# 🌐 Môi trường Staging

Các URL staging hiện tại:

| Thành phần       | URL staging                                       |
| ---------------- | ------------------------------------------------- |
| **Frontend**     | `https://edu-lms-n34z.vercel.app/`                |
| **Backend API**  | `https://edulms-backend-709y.onrender.com/api/v1` |
| **Health check** | `https://edulms-backend-709y.onrender.com/api/v1/health` |


## Quy trình deploy
1. Tạo nhánh từ `dev`, làm việc, mở PR vào `dev`.
2. Chờ CI xanh rồi merge.
3. Render và Vercel tự deploy lên staging sau vài phút.
4. Không push trực tiếp vào `dev` hoặc `main`.

## 🌱 Hướng dẫn chạy Seed dữ liệu mẫu

Script seed (`edulms-backend/src/scripts/seed.js`) hỗ trợ **idempotent upsert** (chạy lặp lại không trùng dữ liệu) và tự động in báo cáo kiểm chứng sau khi nạp (51 tài khoản, 3 khối, 10 môn, 7 lớp, 84 tiết TKB 0 xung đột, 30 bài giảng, 14 bài tập, 20 bài nộp, 48 câu hỏi, 6 đề thi, 1044 đầu điểm chuẩn Thông tư 22, 28 thông báo, 9 email log).

### 1. Chạy Seed ở môi trường Local / Dev / Staging
*(Bắt buộc `NODE_ENV !== production`, tên database trong `MONGO_URI` kết thúc bằng `_local`, `_staging`, `_dev` hoặc `_test`, và có biến `SEED_PASSWORD`.)*

```bash
cd edulms-backend

# Kiểm tra schema (không ghi DB)
npm run seed:dry-run

# Nạp dữ liệu mẫu (idempotent — giữ dữ liệu cũ, chỉ cập nhật/thêm mới)
npm run seed

# Xóa sạch dữ liệu cũ và nạp lại toàn bộ từ đầu
node src/scripts/seed.js --reset
```

### 2. Chạy Seed trong Docker
```bash
# Nạp mới / cập nhật dữ liệu mẫu
docker compose exec -e SEED_PASSWORD="<mat_khau_tai_khoan_mau>" backend node src/scripts/seed.js

# Xóa sạch dữ liệu cũ và nạp lại từ đầu
docker compose exec -e SEED_PASSWORD="<mat_khau_tai_khoan_mau>" backend node src/scripts/seed.js --reset
```

### 3. Nạp / Cập nhật dữ liệu mẫu lên MongoDB Atlas (Staging / Production Demo)
Sử dụng script riêng `seed-prod-demo.js` với cơ chế bảo vệ **2 lớp xác nhận** (`ALLOW_PROD_DEMO_SEED=YES` và `--confirm-prod-demo`), yêu cầu `SEED_PASSWORD` tối thiểu 8 ký tự và IP máy chạy đã được whitelist trên MongoDB Atlas:

**Windows (PowerShell):**
```powershell
cd edulms-backend
$env:MONGO_URI = "mongodb+srv://<db_user>:<db_password>@<cluster_host>/<db_name>?retryWrites=true&w=majority"
$env:SEED_PASSWORD = "<MatKhauDemoItNhat8KyTu>"
$env:ALLOW_PROD_DEMO_SEED = "YES"

# Nạp/cập nhật không xóa dữ liệu hiện có:
node src/scripts/seed-prod-demo.js --confirm-prod-demo

# Hoặc xóa sạch dữ liệu cũ và nạp lại toàn bộ bộ dữ liệu mới:
node src/scripts/seed-prod-demo.js --confirm-prod-demo --reset --confirm-reset

# Xóa biến môi trường chứa thông tin nhạy cảm sau khi chạy xong
Remove-Item Env:MONGO_URI, Env:SEED_PASSWORD, Env:ALLOW_PROD_DEMO_SEED
```

**Linux / macOS (Bash):**
```bash
cd edulms-backend
export MONGO_URI="mongodb+srv://<db_user>:<db_password>@<cluster_host>/<db_name>?retryWrites=true&w=majority"
export SEED_PASSWORD="<MatKhauDemoItNhat8KyTu>"
export ALLOW_PROD_DEMO_SEED="YES"

node src/scripts/seed-prod-demo.js --confirm-prod-demo --reset --confirm-reset

unset MONGO_URI SEED_PASSWORD ALLOW_PROD_DEMO_SEED
```

### 4. Danh sách tài khoản mẫu nổi bật sau khi Seed
*(Mật khẩu chung lấy theo `SEED_PASSWORD` bạn truyền khi chạy seed)*

| Mã | Vai trò | Email | Mô tả / Kịch bản kiểm thử |
| --- | --- | --- | --- |
| `AD001` | Admin | `admin@edulms.test` | Quản trị toàn trường, Dashboard, Users, Import Excel, Báo cáo |
| `GV001` | Giáo viên | `teacher1@edulms.test` | GVCN 10A1 + dạy Toán 5 lớp, có bài chờ chấm & đề nháp |
| `HS001` | Học sinh | `student1@edulms.test` | Lớp 10A1, học lực Tốt, có 2 đề thi đang mở & 2 bài tập chờ nộp |
| `HS002` | Học sinh | `student2@edulms.test` | Lớp 10A1, có cảnh báo môn `< 5.0` (Toán & Vật lí) |
| `PH001` | Phụ huynh | `parent1@edulms.test` | Liên kết 3 con ở 3 lớp (`HS001`, `HS007`, `HS015`) |
| `PH002` | Phụ huynh | `parent2@edulms.test` | Liên kết `HS002` (có thông báo & EmailLog cảnh báo học lực) |
| `GV011` / `HS031` | GV / HS | `teacher.new@edulms.test` / `student.new@edulms.test` | Tài khoản **chưa kích hoạt** (`isActivated: false`) để demo `/activate` |

---

# 🚀 Triển khai production

> **Lưu ý:** Không chạy `npm run seed` trên môi trường production (script đã chặn `NODE_ENV=production` và chỉ cho phép DB kết thúc bằng `_local`, `_staging`, `_dev`, `_test`). Để tạo tài khoản quản trị viên đầu tiên trên production, sử dụng `npm run create-admin`.

### Tạo tài khoản Admin đầu tiên trên Production

**Windows (PowerShell):**
```powershell
cd edulms-backend
$env:MONGO_URI = "mongodb+srv://<db_user>:<db_password>@<cluster_host>/<prod_db>?retryWrites=true&w=majority"
$env:ADMIN_EMAIL = "admin@school.edu.vn"
$env:ADMIN_FULL_NAME = "Quản trị viên Hệ thống"
$env:ADMIN_USER_CODE = "AD001"
$env:ADMIN_PASSWORD = "<MatKhauManhTu12KyTuTroLen>"
npm run create-admin

# Xóa ngay các biến môi trường chứa thông tin nhạy cảm sau khi chạy xong
Remove-Item Env:ADMIN_PASSWORD, Env:MONGO_URI
```

**Linux / macOS (Bash):**
```bash
cd edulms-backend
export MONGO_URI="mongodb+srv://<db_user>:<db_password>@<cluster_host>/<prod_db>?retryWrites=true&w=majority"
export ADMIN_EMAIL="admin@school.edu.vn"
export ADMIN_FULL_NAME="Quản trị viên Hệ thống"
export ADMIN_USER_CODE="AD001"
export ADMIN_PASSWORD="<MatKhauManhTu12KyTuTroLen>"
npm run create-admin

# Xóa ngay các biến môi trường chứa thông tin nhạy cảm sau khi chạy xong
unset ADMIN_PASSWORD MONGO_URI
```

## 🐳 Chạy dự án bằng Docker

### Yêu cầu
- Docker Desktop đã cài và đang chạy
- Git

### 1. Cấu hình biến môi trường

Copy file mẫu thành `.env` (đặt cùng thư mục với `docker-compose.yml`):

```bash
cp .env.example .env          # macOS / Linux / Git Bash
copy .env.example .env        # Windows CMD
```

Thay các placeholder trong `.env`:

| Biến | Ý nghĩa | Ghi chú |
|---|---|---|
| `MONGO_INITDB_ROOT_USERNAME` | Tài khoản root MongoDB | Mặc định `edulms_admin` |
| `MONGO_INITDB_ROOT_PASSWORD` | Mật khẩu root MongoDB | Chỉ dùng chữ và số (ký tự đặc biệt như `@ : /` làm hỏng `MONGO_URI`) |
| `MONGO_DB_NAME` | Tên database | Mặc định `edulms` |
| `JWT_SECRET` | Khóa ký access token | Tối thiểu 32 ký tự |
| `JWT_REFRESH_SECRET` | Khóa ký refresh token | Tối thiểu 32 ký tự, khác `JWT_SECRET` |
| `CLIENT_URL` | URL frontend (cấu hình CORS) | `http://localhost:5173` |
| `VITE_API_URL` | URL API mà trình duyệt gọi | `http://localhost:5000/api/v1` |

Tạo chuỗi bí mật ngẫu nhiên cho JWT:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Chạy 2 lần để có 2 giá trị khác nhau.

> ⚠️ Không commit file `.env` lên Git. Chỉ commit `.env.example`.

### 2. Chạy lần đầu (kèm dữ liệu mẫu)

```bash
# Build image và khởi động toàn bộ dịch vụ
docker compose up --build -d

# Đợi backend kết nối MongoDB xong (thấy log "connected" thì Ctrl+C để thoát)
docker compose logs -f backend

# Nạp dữ liệu mẫu (dùng --reset để xóa sạch dữ liệu cũ và nạp lại từ đầu)
docker compose exec -e SEED_PASSWORD="<mat_khau_tai_khoan_mau>" backend node src/scripts/seed.js --reset
```

- `SEED_PASSWORD`: mật khẩu dùng cho các tài khoản mẫu, bạn tự chọn.
- `--reset`: xóa dữ liệu cũ rồi tạo lại, **chỉ dùng ở môi trường dev**.

Sau đó truy cập:

| Dịch vụ | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:5000/api/v1 |
| MongoDB | `127.0.0.1:27017` (chỉ truy cập từ máy local) |

### 3. Chạy hằng ngày

```bash
docker compose up -d          # bật
docker compose stop           # tắt (giữ nguyên dữ liệu)
docker compose logs -f        # xem log tất cả dịch vụ
docker compose ps             # kiểm tra trạng thái
```

Mã nguồn được ánh xạ vào container nên sửa code là tự cập nhật (nodemon cho backend, HMR cho frontend), không cần build lại.

### 4. Khi nào cần build lại

| Tình huống | Lệnh |
|---|---|
| Thêm/sửa package trong `package.json` | `docker compose up --build -d` |
| Sửa `Dockerfile` hoặc `docker-compose.yml` | `docker compose up --build -d` |
| Sửa `.env` | `docker compose up -d --force-recreate` |
| Chỉ cần nạp lại dữ liệu mẫu | `docker compose exec -e SEED_PASSWORD="..." backend node src/scripts/seed.js --reset` |

Cài package mới nên chạy trong container:
```bash
docker compose exec backend npm install <ten-package>
docker compose exec frontend npm install <ten-package>
```

### 5. Reset toàn bộ từ đầu

Dùng khi đổi username/password MongoDB, DB bị lỗi, hoặc muốn làm sạch hoàn toàn:

```bash
docker compose down -v              # xóa container, network và volume (MẤT DỮ LIỆU)
docker compose build --no-cache     # build lại image không dùng cache
docker compose up -d
docker compose logs -f backend      # đợi backend kết nối DB
docker compose exec -e SEED_PASSWORD="<mat_khau_tai_khoan_mau>" backend node src/scripts/seed.js --reset
```

### 6. Xử lý sự cố thường gặp

| Triệu chứng | Nguyên nhân / Cách xử lý |
|---|---|
| `Authentication failed` ở backend | Mật khẩu trong `.env` khác với lúc volume được tạo. Chạy `docker compose down -v` rồi `up` lại |
| Backend không khởi động, chờ MongoDB | Xem `docker compose logs mongodb`, kiểm tra healthcheck |
| Cổng 5173 / 5000 / 27017 đã bị chiếm | Tắt tiến trình đang dùng cổng đó hoặc đổi cổng trong compose |
| Frontend không tự reload (Windows) | Bật `usePolling: true` trong `vite.config.js` |
| Frontend gọi API lỗi CORS / sai URL | Kiểm tra `CLIENT_URL`, `VITE_API_URL` rồi `docker compose up -d --force-recreate` |
| Lỗi `timeout of 15000ms exceeded` | Backend chưa chạy hoặc không kết nối được DB, xem `docker compose logs backend` |
| Muốn xem dữ liệu trong DB | `docker compose exec mongodb mongosh -u <user> -p <pass> --authenticationDatabase admin` |


# 📈 Định hướng phát triển trong tương lai

- 📱 Tích hợp ứng dụng di động bằng React Native.
- 🤖 Hỗ trợ chấm bài tự luận bằng AI và phân tích kết quả học tập của học sinh.
- 📹 Tích hợp lớp học trực tuyến và hội nghị truyền hình.
- 🔔 Gửi thông báo đẩy thông qua Firebase Cloud Messaging (FCM).
- 📊 Bổ sung tính năng xuất báo cáo PDF và Excel nâng cao dành cho ban giám hiệu.

---

# 👨‍💻 Tác giả

**Phạm Hàn Minh Chương**
**Nguyễn Nhựt Hào**

- **GitHub**: [minhchuong32](https://github.com/minhchuong32)
- **Email**: chuongminh3225@gmail.com

---

# 📄 Giấy phép

Dự án được phát triển phục vụ mục đích giáo dục và nghiên cứu theo **giấy phép MIT**.
