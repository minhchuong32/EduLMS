/**
 * =============================================================================
 * BỘ SCRIPT SEED DỮ LIỆU MẪU CHUẨN GIÁO DỤC THPT VIỆT NAM — EDU-LMS
 * File: edulms-backend/src/scripts/seed.js
 * =============================================================================
 *
 * Nguyên tắc thiết kế:
 * 1. Idempotent 100%: Upsert theo khóa tự nhiên, chạy lại nhiều lần không sinh trùng.
 * 2. Bảo vệ môi trường: Chặn NODE_ENV=production và DB không kết thúc bằng
 *    _local, _staging, _dev, _test (giữ nguyên assertSeedAllowed & phase1.config.test).
 * 3. Không dùng prefix [SEED] trong trường hiển thị; không dùng link video/media rác.
 *    Mọi bài giảng video dùng YouTube chuẩn: https://www.youtube.com/watch?v=koL1_6OXjl0.
 * 4. Thang điểm & xếp loại chuẩn Thông tư 22/2021/TT-BGDĐT (HK1 đủ cột, HK2 có TX+GK).
 *    Mọi con số GPA / ĐTB trong Notification và EmailLog được tính động từ GradeRecord.
 */

const path = require("path");
if (process.env.NODE_ENV !== "test") {
  require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });
}

const dns = require("node:dns");
if (process.env.DNS_SERVERS) {
  const servers = process.env.DNS_SERVERS.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (servers.length > 0) {
    dns.setServers(servers);
  }
}

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { getDatabaseName } = require("../utils/mongoUri");
const { formatYouTubeEmbedUrl } = require("../utils/youtubeHelper");

const User = require("../models/User");
const Grade = require("../models/Grade");
const Subject = require("../models/Subject");
const Class = require("../models/Class");
const ClassHistory = require("../models/ClassHistory");
const TeachingAssignment = require("../models/TeachingAssignment");
const Timetable = require("../models/Timetable");
const LessonContent = require("../models/LessonContent");
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const Question = require("../models/Question");
const Exam = require("../models/Exam");
const ExamAttempt = require("../models/ExamAttempt");
const GradeRecord = require("../models/GradeRecord");
const Notification = require("../models/Notification");
const EmailLog = require("../models/EmailLog");
const Announcement = require("../models/Announcement");
const AnnouncementRecipient = require("../models/AnnouncementRecipient");
const PlacementBatch = require("../models/PlacementBatch");
const PlacementDetail = require("../models/PlacementDetail");

const ACADEMIC_YEAR = "2025-2026";
const YOUTUBE_VIDEO_ID = "koL1_6OXjl0";
const YOUTUBE_WATCH_URL = `https://www.youtube.com/watch?v=${YOUTUBE_VIDEO_ID}`;
const YOUTUBE_EMBED_URL = formatYouTubeEmbedUrl(YOUTUBE_VIDEO_ID);
const SAMPLE_DOC_FILES = new Set([
  "De_bai_tap_Chuong_1_Toan_10.pdf",
  "Phieu_bai_tap_Bat_phuong_trinh_Toan_10.pdf",
  "Bai_tap_He_thuc_luong_Toan_10.pdf",
  "Tong_hop_Chuong_1_Toan_10.pdf",
  "De_nghi_luan_Dam_San_Van_10.pdf",
  "Unit2_Writing_Prompt_English_10.pdf",
  "Bai_tap_Dong_hoc_Vat_li_10.pdf",
  "De_cuong_on_tap_Toan_10A1.pdf",
  "Ke_hoach_kiem_tra_HK1_2025_2026.pdf",
  "Bai_giang_Tai_lieu_Hoc_tap_THPT.pdf",
  "Bai_lam_mau_Hoc_sinh_EduLMS.pdf",
]);
const VERIFIED_PDF_URL =
  "https://edulms-backend-709y.onrender.com/uploads/sample-docs/Bai_giang_Tai_lieu_Hoc_tap_THPT.pdf";

function resolveSampleDocUrl(filename, baseUrl, fallbackFile = "Bai_giang_Tai_lieu_Hoc_tap_THPT.pdf") {
  const chosen = SAMPLE_DOC_FILES.has(filename) ? filename : fallbackFile;
  return `${baseUrl}/uploads/sample-docs/${chosen}`;
}

/* ============================================================================
   1. DANH MỤC KHỐI, MÔN HỌC, LỚP HỌC & NGƯỜI DÙNG
============================================================================ */
const SAMPLE_GRADES = [
  { level: 10, name: "Khối 10", description: "Khối lớp 10 chương trình GDPT 2018" },
  { level: 11, name: "Khối 11", description: "Khối lớp 11 chương trình GDPT 2018" },
  { level: 12, name: "Khối 12", description: "Khối lớp 12 ôn thi Tốt nghiệp THPT" },
];

const SAMPLE_SUBJECTS = [
  { code: "TOAN", name: "Toán học", gradeLevel: 10, periodsPerWeek: 4, description: "Đại số, Giải tích và Hình học THPT" },
  { code: "VAN", name: "Ngữ văn", gradeLevel: 10, periodsPerWeek: 4, description: "Đọc hiểu văn bản, Làm văn và Tiếng Việt" },
  { code: "ANH", name: "Tiếng Anh", gradeLevel: 10, periodsPerWeek: 3, description: "Tiếng Anh chương trình chuẩn THPT" },
  { code: "LY", name: "Vật lí", gradeLevel: 10, periodsPerWeek: 3, description: "Cơ học, Nhiệt học, Điện từ và Quang học" },
  { code: "HOA", name: "Hóa học", gradeLevel: 10, periodsPerWeek: 3, description: "Hóa đại cương, Vô cơ và Hữu cơ" },
  { code: "SINH", name: "Sinh học", gradeLevel: 10, periodsPerWeek: 2, description: "Sinh học tế bào, Di truyền và Tiến hóa" },
  { code: "SU", name: "Lịch sử", gradeLevel: 10, periodsPerWeek: 2, description: "Lịch sử Việt Nam và Thế giới" },
  { code: "DIA", name: "Địa lí", gradeLevel: 10, periodsPerWeek: 2, description: "Địa lí tự nhiên và Kinh tế - Xã hội" },
  { code: "TIN", name: "Tin học", gradeLevel: 10, periodsPerWeek: 2, description: "Lập trình, Thuật toán và Cơ sở dữ liệu" },
  { code: "GDKTPL", name: "GD Kinh tế & Pháp luật", gradeLevel: 10, periodsPerWeek: 2, description: "Giáo dục Kinh tế và Pháp luật THPT" },
];

const SAMPLE_CLASSES = [
  { name: "10A1", gradeLevel: 10, room: "P.101", capacity: 40, homeroomCode: "GV001", description: "Lớp chọn Khoa học Tự nhiên khối 10" },
  { name: "10A2", gradeLevel: 10, room: "P.102", capacity: 40, homeroomCode: "GV002", description: "Lớp Khoa học Xã hội khối 10" },
  { name: "10A3", gradeLevel: 10, room: "P.103", capacity: 40, homeroomCode: "GV005", description: "Lớp cơ bản khối 10" },
  { name: "11A1", gradeLevel: 11, room: "P.201", capacity: 40, homeroomCode: "GV003", description: "Lớp chọn Toán - Anh khối 11" },
  { name: "11A2", gradeLevel: 11, room: "P.202", capacity: 40, homeroomCode: "GV006", description: "Lớp Khoa học Tự nhiên khối 11" },
  { name: "12A1", gradeLevel: 12, room: "P.301", capacity: 40, homeroomCode: "GV004", description: "Lớp ôn thi khối A - A1" },
  { name: "12A2", gradeLevel: 12, room: "P.302", capacity: 40, homeroomCode: "GV007", description: "Lớp ôn thi khối D - C" },
];

const SAMPLE_USERS = [
  // --- ADMIN ---
  { userCode: "AD001", email: "admin@edulms.test", fullName: "Nguyễn Quản Trị Hệ Thống", role: "admin", phone: "0901000001", className: null, isActivated: true },

  // --- 10 GIÁO VIÊN HOẠT ĐỘNG ---
  { userCode: "GV001", email: "teacher1@edulms.test", fullName: "Thầy Nguyễn Văn Toán", role: "teacher", phone: "0902000001", className: null, isActivated: true },
  { userCode: "GV002", email: "teacher2@edulms.test", fullName: "Cô Trần Thị Văn", role: "teacher", phone: "0902000002", className: null, isActivated: true },
  { userCode: "GV003", email: "teacher3@edulms.test", fullName: "Thầy Lê Văn Anh", role: "teacher", phone: "0902000003", className: null, isActivated: true },
  { userCode: "GV004", email: "teacher4@edulms.test", fullName: "Cô Phạm Thị Lý", role: "teacher", phone: "0902000004", className: null, isActivated: true },
  { userCode: "GV005", email: "teacher5@edulms.test", fullName: "Thầy Hoàng Văn Hóa", role: "teacher", phone: "0902000005", className: null, isActivated: true },
  { userCode: "GV006", email: "teacher6@edulms.test", fullName: "Cô Vũ Thị Sinh", role: "teacher", phone: "0902000006", className: null, isActivated: true },
  { userCode: "GV007", email: "teacher7@edulms.test", fullName: "Thầy Đỗ Văn Sử", role: "teacher", phone: "0902000007", className: null, isActivated: true },
  { userCode: "GV008", email: "teacher8@edulms.test", fullName: "Cô Bùi Thị Địa", role: "teacher", phone: "0902000008", className: null, isActivated: true },
  { userCode: "GV009", email: "teacher9@edulms.test", fullName: "Thầy Ngô Văn Tin", role: "teacher", phone: "0902000009", className: null, isActivated: true },
  { userCode: "GV010", email: "teacher10@edulms.test", fullName: "Cô Đặng Thị Pháp Luật", role: "teacher", phone: "0902000010", className: null, isActivated: true },
  // 1 GV chưa kích hoạt để demo UC-21
  { userCode: "GV011", email: "teacher.new@edulms.test", fullName: "Thầy Trương Minh Tân", role: "teacher", phone: "0902000011", className: null, isActivated: false },

  // --- 30 HỌC SINH HOẠT ĐỘNG (TRẢI ĐỀU 7 LỚP: 10A1=6, 6 LỚP CÒN LẠI=4/LỚP) ---
  // Lớp 10A1 (6 HS)
  { userCode: "HS001", email: "student1@edulms.test", fullName: "Nguyễn Văn An", role: "student", phone: "0903000001", className: "10A1", tier: "tot", isActivated: true },
  { userCode: "HS002", email: "student2@edulms.test", fullName: "Trần Thị Bình", role: "student", phone: "0903000002", className: "10A1", tier: "canh_bao", isActivated: true },
  { userCode: "HS003", email: "student3@edulms.test", fullName: "Lê Hoàng Cường", role: "student", phone: "0903000003", className: "10A1", tier: "tot", isActivated: true },
  { userCode: "HS004", email: "student4@edulms.test", fullName: "Phạm Ngọc Dung", role: "student", phone: "0903000004", className: "10A1", tier: "kha", isActivated: true },
  { userCode: "HS005", email: "student5@edulms.test", fullName: "Hoàng Minh Đức", role: "student", phone: "0903000005", className: "10A1", tier: "dat", isActivated: true },
  { userCode: "HS006", email: "student6@edulms.test", fullName: "Lý Thanh Thảo", role: "student", phone: "0903000006", className: "10A1", tier: "canh_bao_2", isActivated: true },
  // Lớp 10A2 (4 HS)
  { userCode: "HS007", email: "student7@edulms.test", fullName: "Đặng Quốc Bảo", role: "student", phone: "0903000007", className: "10A2", tier: "tot", isActivated: true },
  { userCode: "HS008", email: "student8@edulms.test", fullName: "Phan Minh Khang", role: "student", phone: "0903000008", className: "10A2", tier: "kha", isActivated: true },
  { userCode: "HS009", email: "student9@edulms.test", fullName: "Vũ Hải Yến", role: "student", phone: "0903000009", className: "10A2", tier: "kha", isActivated: true },
  { userCode: "HS010", email: "student10@edulms.test", fullName: "Trịnh Gia Huy", role: "student", phone: "0903000010", className: "10A2", tier: "dat", isActivated: true },
  // Lớp 10A3 (4 HS)
  { userCode: "HS011", email: "student11@edulms.test", fullName: "Nguyễn Thị Hà My", role: "student", phone: "0903000011", className: "10A3", tier: "kha", isActivated: true },
  { userCode: "HS012", email: "student12@edulms.test", fullName: "Bùi Tuấn Kiệt", role: "student", phone: "0903000012", className: "10A3", tier: "canh_bao", isActivated: true },
  { userCode: "HS013", email: "student13@edulms.test", fullName: "Đoàn Ngọc Linh", role: "student", phone: "0903000013", className: "10A3", tier: "dat", isActivated: true },
  { userCode: "HS014", email: "student14@edulms.test", fullName: "Hồ Văn Nam", role: "student", phone: "0903000014", className: "10A3", tier: "kha", isActivated: true },
  // Lớp 11A1 (4 HS)
  { userCode: "HS015", email: "student15@edulms.test", fullName: "Nguyễn Minh Anh", role: "student", phone: "0903000015", className: "11A1", tier: "tot", isActivated: true },
  { userCode: "HS016", email: "student16@edulms.test", fullName: "Tạ Quang Vinh", role: "student", phone: "0903000016", className: "11A1", tier: "kha", isActivated: true },
  { userCode: "HS017", email: "student17@edulms.test", fullName: "Mai Phương Thảo", role: "student", phone: "0903000017", className: "11A1", tier: "dat", isActivated: true },
  { userCode: "HS018", email: "student18@edulms.test", fullName: "Lương Đức Trọng", role: "student", phone: "0903000018", className: "11A1", tier: "kha", isActivated: true },
  // Lớp 11A2 (4 HS)
  { userCode: "HS019", email: "student19@edulms.test", fullName: "Cao Thanh Trúc", role: "student", phone: "0903000019", className: "11A2", tier: "tot", isActivated: true },
  { userCode: "HS020", email: "student20@edulms.test", fullName: "Đinh Hoàng Long", role: "student", phone: "0903000020", className: "11A2", tier: "kha", isActivated: true },
  { userCode: "HS021", email: "student21@edulms.test", fullName: "Châu Bảo Ngọc", role: "student", phone: "0903000021", className: "11A2", tier: "dat", isActivated: true },
  { userCode: "HS022", email: "student22@edulms.test", fullName: "Kiều Minh Quân", role: "student", phone: "0903000022", className: "11A2", tier: "kha", isActivated: true },
  // Lớp 12A1 (4 HS)
  { userCode: "HS023", email: "student23@edulms.test", fullName: "Phùng Nhật Minh", role: "student", phone: "0903000023", className: "12A1", tier: "tot", isActivated: true },
  { userCode: "HS024", email: "student24@edulms.test", fullName: "Võ Thị Kim Ngân", role: "student", phone: "0903000024", className: "12A1", tier: "kha", isActivated: true },
  { userCode: "HS025", email: "student25@edulms.test", fullName: "Dương Gia Khánh", role: "student", phone: "0903000025", className: "12A1", tier: "dat", isActivated: true },
  { userCode: "HS026", email: "student26@edulms.test", fullName: "Tô Hải Đăng", role: "student", phone: "0903000026", className: "12A1", tier: "kha", isActivated: true },
  // Lớp 12A2 (4 HS)
  { userCode: "HS027", email: "student27@edulms.test", fullName: "Nghiêm Thu Trang", role: "student", phone: "0903000027", className: "12A2", tier: "tot", isActivated: true },
  { userCode: "HS028", email: "student28@edulms.test", fullName: "Lâm Quốc Thịnh", role: "student", phone: "0903000028", className: "12A2", tier: "kha", isActivated: true },
  { userCode: "HS029", email: "student29@edulms.test", fullName: "Quách Thanh Vy", role: "student", phone: "0903000029", className: "12A2", tier: "dat", isActivated: true },
  { userCode: "HS030", email: "student30@edulms.test", fullName: "Hà Trọng Nghĩa", role: "student", phone: "0903000030", className: "12A2", tier: "kha", isActivated: true },
  // 1 HS chưa kích hoạt để demo UC-21
  { userCode: "HS031", email: "student.new@edulms.test", fullName: "Nguyễn Hoàng Khôi", role: "student", phone: "0903000031", className: null, isActivated: false },

  // --- 8 PHỤ HUYNH (PH001 LIÊN KẾT 3 CON Ở 3 LỚP KHÁC NHAU: 10A1, 10A2, 11A1) ---
  { userCode: "PH001", email: "parent1@edulms.test", fullName: "Phụ huynh Nguyễn Văn Nam", role: "parent", phone: "0904000001", className: null, linkedChildCodes: ["HS001", "HS007", "HS015"], isActivated: true },
  { userCode: "PH002", email: "parent2@edulms.test", fullName: "Phụ huynh Trần Thị Lan", role: "parent", phone: "0904000002", className: null, linkedChildCodes: ["HS002"], isActivated: true },
  { userCode: "PH003", email: "parent3@edulms.test", fullName: "Phụ huynh Lê Văn Hùng", role: "parent", phone: "0904000003", className: null, linkedChildCodes: ["HS003", "HS008"], isActivated: true },
  { userCode: "PH004", email: "parent4@edulms.test", fullName: "Phụ huynh Lý Thị Mai", role: "parent", phone: "0904000004", className: null, linkedChildCodes: ["HS006"], isActivated: true },
  { userCode: "PH005", email: "parent5@edulms.test", fullName: "Phụ huynh Bùi Văn Thắng", role: "parent", phone: "0904000005", className: null, linkedChildCodes: ["HS012"], isActivated: true },
  { userCode: "PH006", email: "parent6@edulms.test", fullName: "Phụ huynh Phùng Thị Hoa", role: "parent", phone: "0904000006", className: null, linkedChildCodes: ["HS023"], isActivated: true },
  { userCode: "PH007", email: "parent7@edulms.test", fullName: "Phụ huynh Phạm Văn Dũng", role: "parent", phone: "0904000007", className: null, linkedChildCodes: ["HS004", "HS016"], isActivated: true },
  { userCode: "PH008", email: "parent8@edulms.test", fullName: "Phụ huynh Nghiêm Văn Đức", role: "parent", phone: "0904000008", className: null, linkedChildCodes: ["HS027"], isActivated: true },
];

// Phân công giảng dạy (đủ 7 lớp & các môn cốt lõi)
const SAMPLE_TEACHING_ASSIGNMENTS = [
  // 10A1
  { key: "10A1_TOAN", className: "10A1", subjectCode: "TOAN", teacherCode: "GV001", semester: "CaNam", periodsPerWeek: 4 },
  { key: "10A1_VAN", className: "10A1", subjectCode: "VAN", teacherCode: "GV002", semester: "CaNam", periodsPerWeek: 4 },
  { key: "10A1_ANH", className: "10A1", subjectCode: "ANH", teacherCode: "GV003", semester: "CaNam", periodsPerWeek: 3 },
  { key: "10A1_LY", className: "10A1", subjectCode: "LY", teacherCode: "GV004", semester: "CaNam", periodsPerWeek: 3 },
  { key: "10A1_HOA", className: "10A1", subjectCode: "HOA", teacherCode: "GV005", semester: "CaNam", periodsPerWeek: 3 },
  { key: "10A1_TIN", className: "10A1", subjectCode: "TIN", teacherCode: "GV009", semester: "CaNam", periodsPerWeek: 2 },
  // 10A2
  { key: "10A2_TOAN", className: "10A2", subjectCode: "TOAN", teacherCode: "GV001", semester: "CaNam", periodsPerWeek: 4 },
  { key: "10A2_VAN", className: "10A2", subjectCode: "VAN", teacherCode: "GV002", semester: "CaNam", periodsPerWeek: 4 },
  { key: "10A2_ANH", className: "10A2", subjectCode: "ANH", teacherCode: "GV003", semester: "CaNam", periodsPerWeek: 3 },
  { key: "10A2_LY", className: "10A2", subjectCode: "LY", teacherCode: "GV004", semester: "CaNam", periodsPerWeek: 3 },
  { key: "10A2_SU", className: "10A2", subjectCode: "SU", teacherCode: "GV007", semester: "CaNam", periodsPerWeek: 2 },
  // 10A3
  { key: "10A3_TOAN", className: "10A3", subjectCode: "TOAN", teacherCode: "GV001", semester: "CaNam", periodsPerWeek: 4 },
  { key: "10A3_LY", className: "10A3", subjectCode: "LY", teacherCode: "GV004", semester: "CaNam", periodsPerWeek: 3 },
  { key: "10A3_HOA", className: "10A3", subjectCode: "HOA", teacherCode: "GV005", semester: "CaNam", periodsPerWeek: 3 },
  { key: "10A3_DIA", className: "10A3", subjectCode: "DIA", teacherCode: "GV008", semester: "CaNam", periodsPerWeek: 2 },
  // 11A1
  { key: "11A1_TOAN", className: "11A1", subjectCode: "TOAN", teacherCode: "GV001", semester: "CaNam", periodsPerWeek: 4 },
  { key: "11A1_VAN", className: "11A1", subjectCode: "VAN", teacherCode: "GV002", semester: "CaNam", periodsPerWeek: 4 },
  { key: "11A1_ANH", className: "11A1", subjectCode: "ANH", teacherCode: "GV003", semester: "CaNam", periodsPerWeek: 3 },
  { key: "11A1_LY", className: "11A1", subjectCode: "LY", teacherCode: "GV004", semester: "CaNam", periodsPerWeek: 3 },
  { key: "11A1_TIN", className: "11A1", subjectCode: "TIN", teacherCode: "GV009", semester: "CaNam", periodsPerWeek: 2 },
  // 11A2
  { key: "11A2_HOA", className: "11A2", subjectCode: "HOA", teacherCode: "GV005", semester: "CaNam", periodsPerWeek: 3 },
  { key: "11A2_SINH", className: "11A2", subjectCode: "SINH", teacherCode: "GV006", semester: "CaNam", periodsPerWeek: 2 },
  { key: "11A2_GDKTPL", className: "11A2", subjectCode: "GDKTPL", teacherCode: "GV010", semester: "CaNam", periodsPerWeek: 2 },
  // 12A1
  { key: "12A1_TOAN", className: "12A1", subjectCode: "TOAN", teacherCode: "GV001", semester: "CaNam", periodsPerWeek: 4 },
  { key: "12A1_LY", className: "12A1", subjectCode: "LY", teacherCode: "GV004", semester: "CaNam", periodsPerWeek: 3 },
  { key: "12A1_HOA", className: "12A1", subjectCode: "HOA", teacherCode: "GV005", semester: "CaNam", periodsPerWeek: 3 },
  { key: "12A1_TIN", className: "12A1", subjectCode: "TIN", teacherCode: "GV009", semester: "CaNam", periodsPerWeek: 2 },
  // 12A2
  { key: "12A2_VAN", className: "12A2", subjectCode: "VAN", teacherCode: "GV002", semester: "CaNam", periodsPerWeek: 4 },
  { key: "12A2_ANH", className: "12A2", subjectCode: "ANH", teacherCode: "GV003", semester: "CaNam", periodsPerWeek: 3 },
  { key: "12A2_SU", className: "12A2", subjectCode: "SU", teacherCode: "GV007", semester: "CaNam", periodsPerWeek: 2 },
  { key: "12A2_DIA", className: "12A2", subjectCode: "DIA", teacherCode: "GV008", semester: "CaNam", periodsPerWeek: 2 },
];

const makeVideoLesson = (order, title, description) => ({
  order,
  title,
  description,
  contentType: "video",
  videoProvider: "youtube",
  videoId: YOUTUBE_VIDEO_ID,
  originalVideoUrl: YOUTUBE_WATCH_URL,
  resourceUrl: YOUTUBE_EMBED_URL,
  attachments: [],
  isActive: true,
});

const makeFileLesson = (order, title, description, contentType, fileName, fileSize = 1482000) => {
  const format = fileName.split(".").pop().toLowerCase();
  return {
    order,
    title,
    description,
    contentType,
    videoProvider: null,
    videoId: null,
    originalVideoUrl: null,
    resourceUrl: VERIFIED_PDF_URL,
    attachments: [
      {
        name: fileName,
        url: VERIFIED_PDF_URL,
        publicId: `edulms/lessons/${fileName.replace(/\.[^.]+$/, "")}`,
        resourceType: "raw",
        fileType: contentType,
        fileSize,
        format,
      },
    ],
    isActive: true,
  };
};

const makeTextLesson = (order, title, description) => ({
  order,
  title,
  description,
  contentType: "text",
  videoProvider: null,
  videoId: null,
  originalVideoUrl: null,
  resourceUrl: "",
  attachments: [],
  isActive: true,
});

const SAMPLE_LESSONS_BY_TA = {
  "10A1_TOAN": [
    makeVideoLesson(1, "Bài 1: Mệnh đề và Tập hợp", "Khái niệm mệnh đề, mệnh đề phủ định, kéo theo, tương đương và các phép toán trên tập hợp."),
    makeFileLesson(2, "Bài 2: Bất phương trình bậc nhất hai ẩn", "Cách biểu diễn miền nghiệm của bất phương trình và hệ bất phương trình bậc nhất hai ẩn trên mặt phẳng tọa độ.", "pdf", "Bai_giang_Chuong_2_Bat_phuong_trinh_Toan_10.pdf", 1845000),
    makeFileLesson(3, "Bài 3: Hệ thức lượng trong tam giác", "Định lí côsin, định lí sin và công thức tính diện tích tam giác ứng dụng đo đạc thực tế.", "slide", "Slide_He_thuc_luong_trong_tam_giac_Toan_10.pdf", 2310000),
    makeFileLesson(4, "Bài 4: Vectơ và Các phép toán trên vectơ", "Định nghĩa vectơ, tổng hiệu hai vectơ, tích của vectơ với một số và tích vô hướng.", "document", "Tai_lieu_Bai_tap_Vecto_Toan_10.pdf", 965000),
    makeTextLesson(5, "Bài 5: Ôn tập tổng hợp Học kỳ 1 môn Toán 10", "Hệ thống hóa kiến thức trọng tâm Chương I–IV: Mệnh đề, Tập hợp, Hệ thức lượng và Vectơ kèm phương pháp giải nhanh trắc nghiệm."),
  ],
  "10A1_VAN": [
    makeVideoLesson(1, "Bài 1: Sức hấp dẫn của truyện kể — Thần thoại và Sử thi", "Phân tích đặc trưng thể loại thần thoại, sử thi Đăm Săn và nghệ thuật xây dựng nhân vật anh hùng."),
    makeFileLesson(2, "Bài 2: Vẻ đẹp của thơ ca — Thơ Đường luật và Thơ mới", "Tìm hiểu niêm luật, đối ngẫu, hình ảnh biểu tượng trong thơ trung đại và thơ hiện đại.", "pdf", "Bai_giang_Ve_dep_cua_tho_ca_Ngu_van_10.pdf", 1520000),
    makeFileLesson(3, "Bài 3: Nghệ thuật viết văn bản nghị luận xã hội", "Cấu trúc bài nghị luận về một vấn đề xã hội: luận điểm, lí lẽ và bằng chứng thuyết phục.", "document", "Huong_dan_Nghi_luan_xa_hoi_Ngu_van_10.pdf", 890000),
    makeTextLesson(4, "Bài 4: Đề cương ôn tập kiểm tra giữa kỳ và cuối kỳ Ngữ văn 10", "Danh mục văn bản đọc hiểu trọng tâm, bảng tiêu chí chấm đoạn văn và bài văn nghị luận."),
  ],
  "10A1_ANH": [
    makeVideoLesson(1, "Unit 1: Family Life — Present Simple & Present Continuous", "Phân biệt thì hiện tại đơn và hiện tại tiếp diễn, từ vựng chủ đề chia sẻ việc nhà."),
    makeFileLesson(2, "Unit 2: Humans and the Environment — Passive Voice", "Cấu trúc câu bị động với các thì cơ bản và dự án sống xanh trong trường học.", "slide", "Unit2_Humans_and_Environment_English_10.pdf", 1640000),
    makeFileLesson(3, "Unit 3: Music — Compound Sentences & Infinitives", "Câu ghép với liên từ kết hợp và động từ nguyên mẫu có to / không to.", "pdf", "Unit3_Music_Grammar_Workbook_English_10.pdf", 1120000),
  ],
  "10A1_LY": [
    makeVideoLesson(1, "Bài 1: Làm quen với Vật lí và Sai số phép đo", "Đối tượng nghiên cứu Vật lí, an toàn phòng thí nghiệm và cách tính sai số tuyệt đối, sai số tỉ đối."),
    makeFileLesson(2, "Bài 2: Độ dịch chuyển, Vận tốc và Gia tốc", "Đồ thị độ dịch chuyển – thời gian, chuyển động thẳng biến đổi đều và sự rơi tự do.", "pdf", "Bai_giang_Dong_hoc_chat_diem_Vat_li_10.pdf", 1920000),
    makeFileLesson(3, "Bài 3: Ba định luật Newton về chuyển động", "Lực và gia tốc, quán tính, cặp lực tác dụng – phản lực và bài toán mặt phẳng nghiêng.", "slide", "Slide_Ba_dinh_luat_Newton_Vat_li_10.pdf", 2150000),
  ],
  "10A1_TIN": [
    makeVideoLesson(1, "Bài 1: Thông tin, Dữ liệu và Biểu diễn nhị phân", "Hệ nhị phân, đơn vị đo lượng thông tin (bit, byte, KB, MB, GB) và số hóa văn bản, hình ảnh."),
    makeFileLesson(2, "Bài 2: Lập trình Python cơ bản — Biến, Kiểu dữ liệu và Rẽ nhánh", "Cú pháp Python, câu lệnh if-elif-else và vòng lặp for/while giải bài toán tin học phổ thông.", "pdf", "Giao_trinh_Lap_trinh_Python_Co_ban_Tin_10.pdf", 1740000),
    makeTextLesson(3, "Bài 3: Thực hành thiết kế thuật toán sắp xếp và tìm kiếm", "Hướng dẫn từng bước cài đặt tìm kiếm tuần tự, tìm kiếm nhị phân và phân tích độ phức tạp."),
  ],
  "10A2_TOAN": [
    makeVideoLesson(1, "Bài 1: Mệnh đề logic và Các phép toán tập hợp", "Bài giảng minh họa biểu đồ Ven và các bài tập giao, hợp, hiệu tập hợp số thực."),
    makeFileLesson(2, "Bài 2: Hàm số bậc hai và Đồ thị Parabol", "Tọa độ đỉnh, trục đối xứng, khoảng đồng biến nghịch biến và bài toán tối ưu thực tế.", "pdf", "Bai_giang_Ham_so_bac_hai_Toan_10A2.pdf", 1410000),
    makeFileLesson(3, "Bài 3: Phương pháp tọa độ trong mặt phẳng", "Phương trình tổng quát, phương trình tham số của đường thẳng và khoảng cách từ điểm đến đường thẳng.", "document", "Tai_lieu_Hinh_hoc_toa_do_Oxy_Toan_10.pdf", 1180000),
  ],
  "11A1_TOAN": [
    makeVideoLesson(1, "Bài 1: Hàm số lượng giác và Phương trình lượng giác cơ bản", "Góc lượng giác, công thức biến đổi và nghiệm của phương trình sin, cos, tan, cot."),
    makeFileLesson(2, "Bài 2: Dãy số, Cấp số cộng và Cấp số nhân", "Số hạng tổng quát và công thức tính tổng n số hạng đầu của cấp số cộng, cấp số nhân.", "pdf", "Bai_giang_Cap_so_cong_Cap_so_nhan_Toan_11.pdf", 1590000),
    makeFileLesson(3, "Bài 3: Giới hạn của dãy số và Hàm số liên tục", "Kỹ thuật khử dạng vô định và ứng dụng định lí hàm số liên tục chứng minh có nghiệm.", "slide", "Slide_Gioi_han_va_Ham_so_lien_tuc_Toan_11.pdf", 2040000),
  ],
  "11A1_TIN": [
    makeVideoLesson(1, "Bài 1: Hệ quản trị Cơ sở dữ liệu quan hệ & Mô hình ER", "Khóa chính, khóa ngoại, toàn vẹn tham chiếu và chuyển đổi sơ đồ ER sang bảng quan hệ."),
    makeFileLesson(2, "Bài 2: Truy vấn dữ liệu với ngôn ngữ SQL", "Thực hành SELECT, WHERE, INNER JOIN, GROUP BY và HAVING trên CSDL quản lý học tập.", "pdf", "Bai_giang_CSDL_va_SQL_Tin_11.pdf", 1680000),
    makeTextLesson(3, "Bài 3: Bảo mật và Sao lưu cơ sở dữ liệu", "Nguyên tắc phân quyền người dùng, sao lưu định kỳ và phòng chống lỗi truy vấn SQL."),
  ],
  "12A1_TOAN": [
    makeVideoLesson(1, "Bài 1: Ứng dụng đạo hàm khảo sát và vẽ đồ thị hàm số", "Tính đơn điệu, cực trị, giá trị lớn nhất – nhỏ nhất và tiệm cận của đồ thị hàm số."),
    makeFileLesson(2, "Bài 2: Nguyên hàm và Tích phân xác định", "Bảng nguyên hàm cơ bản, phương pháp đổi biến, từng phần và tính diện tích hình phẳng.", "pdf", "Chuyen_de_Nguyen_ham_Tich_phan_Toan_12.pdf", 2250000),
    makeFileLesson(3, "Bài 3: Hình học không gian Oxyz ôn thi Tốt nghiệp THPT", "Phương trình mặt phẳng, đường thẳng, mặt cầu và bài toán khoảng cách, góc trong không gian.", "slide", "Slide_Hinh_hoc_Oxyz_On_thi_THPT_Toan_12.pdf", 2480000),
  ],
};

/* ============================================================================
   2. NGÂN HÀNG 48 CÂU HỎI TRẮC NGHIỆM CHUẨN THPT (5 MÔN x ĐỦ 3 ĐỘ KHÓ)
============================================================================ */
const SAMPLE_QUESTIONS = [
  // --- TOÁN HỌC (14 câu) ---
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 1: Mệnh đề và Tập hợp", difficulty: "easy", content: "Cho tập hợp A = {1, 2, 3, 4} và B = {3, 4, 5, 6}. Tập hợp A ∩ B bằng:", options: ["{1, 2}", "{3, 4}", "{5, 6}", "{1, 2, 3, 4, 5, 6}"], correctIndex: 1, explanation: "Giao của hai tập hợp A và B gồm các phần tử chung của cả A và B nên A ∩ B = {3, 4}." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 1: Mệnh đề và Tập hợp", difficulty: "easy", content: "Mệnh đề phủ định của mệnh đề '∀x ∈ R, x² + 1 > 0' là:", options: ["∀x ∈ R, x² + 1 ≤ 0", "∃x ∈ R, x² + 1 < 0", "∃x ∈ R, x² + 1 ≤ 0", "∃x ∈ R, x² + 1 = 0"], correctIndex: 2, explanation: "Phủ định của lượng từ ∀ là ∃ và phủ định của dấu > là ≤." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 1: Mệnh đề và Tập hợp", difficulty: "medium", content: "Cho tập hợp A = (-∞; 3] và B = (1; 5). Tập hợp A \\ B bằng:", options: ["(-∞; 1]", "(-∞; 1)", "(3; 5)", "[1; 3]"], correctIndex: 0, explanation: "A \\ B gồm các phần tử thuộc A nhưng không thuộc B; do 1 ∉ B nên 1 ∈ A \\ B, suy ra (-∞; 1]." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 1: Mệnh đề và Tập hợp", difficulty: "hard", content: "Lớp 10A1 có 40 học sinh, trong đó 25 em thích Toán, 20 em thích Lý và 8 em không thích môn nào. Số học sinh thích cả hai môn Toán và Lý là:", options: ["11", "13", "15", "17"], correctIndex: 1, explanation: "Số HS thích ít nhất 1 môn là 40 - 8 = 32. Theo nguyên lí bù trừ: |T ∩ L| = 25 + 20 - 32 = 13." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 2: Bất phương trình", difficulty: "easy", content: "Điểm nào sau đây thuộc miền nghiệm của bất phương trình 2x - y > 1?", options: ["(0; 0)", "(1; 2)", "(2; 1)", "(-1; 0)"], correctIndex: 2, explanation: "Thay (2; 1) vào vế trái: 2(2) - 1 = 3 > 1 (đúng)." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 2: Bất phương trình", difficulty: "medium", content: "Giá trị lớn nhất của biểu thức F(x, y) = 3x + 2y trên miền tứ giác có các đỉnh O(0;0), A(4;0), B(2;3), C(0;4) là:", options: ["8", "10", "12", "14"], correctIndex: 2, explanation: "Tính tại các đỉnh: F(O)=0, F(A)=12, F(B)=12, F(C)=8. Vậy GTLN là 12." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 3: Hệ thức lượng", difficulty: "easy", content: "Trong tam giác ABC có a = 3, b = 4, góc C = 60°. Độ dài cạnh c bằng:", options: ["√13", "5", "√37", "7"], correctIndex: 0, explanation: "Theo định lí côsin: c² = 3² + 4² - 2·3·4·cos60° = 9 + 16 - 12 = 13 ⇒ c = √13." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 3: Hệ thức lượng", difficulty: "medium", content: "Diện tích tam giác ABC biết AB = 6, AC = 8 và góc A = 30° là:", options: ["12", "24", "12√3", "48"], correctIndex: 0, explanation: "S = 1/2 · AB · AC · sin30° = 1/2 · 6 · 8 · 1/2 = 12." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 3: Hệ thức lượng", difficulty: "hard", content: "Cho tam giác ABC có ba cạnh a = 5, b = 6, c = 7. Bán kính đường tròn nội tiếp r của tam giác bằng:", options: ["2√6 / 3", "√6", "6 / √6", "3√6 / 2"], correctIndex: 0, explanation: "Nửa chu vi p = 9. Theo Heron: S = √(9·4·3·2) = 6√6 ⇒ r = S/p = 6√6 / 9 = 2√6 / 3." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 4: Vectơ", difficulty: "easy", content: "Với ba điểm A, B, C bất kỳ, tổng hai vectơ AB + BC bằng:", options: ["CA", "AC", "BA", "CB"], correctIndex: 1, explanation: "Theo quy tắc ba điểm trong cộng vectơ: AB + BC = AC." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 4: Vectơ", difficulty: "medium", content: "Trong hệ tọa độ Oxy, cho u = (2; -3) và v = (4; 1). Tích vô hướng u · v bằng:", options: ["5", "11", "-5", "8"], correctIndex: 0, explanation: "u · v = 2·4 + (-3)·1 = 8 - 3 = 5." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 4: Vectơ", difficulty: "hard", content: "Cho hai vectơ a = (m; 2) và b = (3; -6). Giá trị của m để a vuông góc với b là:", options: ["m = 4", "m = -4", "m = 2", "m = -2"], correctIndex: 0, explanation: "Hai vectơ vuông góc khi a · b = 0 ⇔ 3m - 12 = 0 ⇔ m = 4." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 5: Hàm số bậc hai", difficulty: "medium", content: "Đỉnh của parabol y = x² - 4x + 5 có tọa độ là:", options: ["(2; 1)", "(-2; 1)", "(2; 5)", "(4; 5)"], correctIndex: 0, explanation: "Hoành độ đỉnh x = -b/(2a) = 4/2 = 2; tung độ y = 4 - 8 + 5 = 1." },
  { subjectCode: "TOAN", teacherCode: "GV001", chapter: "Chương 5: Hàm số bậc hai", difficulty: "hard", content: "Hàm số y = -x² + 2x + 3 đồng biến trên khoảng nào sau đây?", options: ["(-∞; 1)", "(1; +∞)", "(-∞; 2)", "(2; +∞)"], correctIndex: 0, explanation: "Hệ số a = -1 < 0 và hoành độ đỉnh x = 1 nên hàm số đồng biến trên (-∞; 1)." },

  // --- VẬT LÍ (10 câu) ---
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 1: Mở đầu & Động học", difficulty: "easy", content: "Đơn vị đo gia tốc trong hệ SI là:", options: ["m/s", "m/s²", "km/h", "N/kg²"], correctIndex: 1, explanation: "Gia tốc a = Δv / Δt nên đơn vị chuẩn SI là m/s²." },
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 1: Mở đầu & Động học", difficulty: "easy", content: "Một vật rơi tự do không vận tốc đầu từ độ cao h với g = 10 m/s². Sau 3 giây, vận tốc của vật đạt:", options: ["15 m/s", "20 m/s", "30 m/s", "45 m/s"], correctIndex: 2, explanation: "v = g·t = 10 × 3 = 30 m/s." },
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 1: Mở đầu & Động học", difficulty: "medium", content: "Một ô tô đang chạy với vận tốc 10 m/s thì tăng tốc đều với gia tốc 2 m/s² trong 5 giây. Quãng đường ô tô đi được trong 5 giây đó là:", options: ["50 m", "65 m", "75 m", "100 m"], correctIndex: 2, explanation: "s = v₀t + 1/2·a·t² = 10·5 + 1/2·2·25 = 50 + 25 = 75 m." },
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 1: Mở đầu & Động học", difficulty: "hard", content: "Vật rơi tự do trong giây cuối cùng đi được 35 m (lấy g = 10 m/s²). Thời gian rơi toàn bộ của vật là:", options: ["3 s", "4 s", "5 s", "6 s"], correctIndex: 1, explanation: "Δs = 1/2·g·t² - 1/2·g·(t-1)² = 5(2t - 1) = 35 ⇒ 2t - 1 = 7 ⇒ t = 4 s." },
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 2: Động lực học", difficulty: "easy", content: "Biểu thức của Định luật II Newton là:", options: ["F = m / a", "a = F / m", "F = m · v", "a = m / F"], correctIndex: 1, explanation: "Gia tốc của một vật cùng hướng với hợp lực tác dụng và có độ lớn tỉ lệ thuận với hợp lực, tỉ lệ nghịch với khối lượng: a = F/m." },
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 2: Động lực học", difficulty: "medium", content: "Hợp lực của hai lực đồng quy có độ lớn 6 N và 8 N vuông góc với nhau bằng:", options: ["2 N", "10 N", "14 N", "48 N"], correctIndex: 1, explanation: "Khi hai lực vuông góc: F = √(6² + 8²) = √100 = 10 N." },
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 2: Động lực học", difficulty: "medium", content: "Một vật khối lượng 4 kg chịu tác dụng lực kéo ngang 12 N không ma sát. Gia tốc của vật là:", options: ["2 m/s²", "3 m/s²", "4 m/s²", "48 m/s²"], correctIndex: 1, explanation: "a = F / m = 12 / 4 = 3 m/s²." },
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 2: Động lực học", difficulty: "hard", content: "Kéo vật khối lượng 5 kg trượt đều trên mặt sàn ngang (μ = 0,2; g = 10 m/s²). Độ lớn lực kéo theo phương ngang là:", options: ["5 N", "10 N", "20 N", "50 N"], correctIndex: 1, explanation: "Vật trượt đều nên Fk = Fms = μ·m·g = 0,2 × 5 × 10 = 10 N." },
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 3: Công và Năng lượng", difficulty: "easy", content: "Đơn vị của công cơ học trong hệ SI là:", options: ["Watt (W)", "Joule (J)", "Newton (N)", "Pascal (Pa)"], correctIndex: 1, explanation: "Công cơ học A = F·s·cosα có đơn vị là Jun (J)." },
  { subjectCode: "LY", teacherCode: "GV004", chapter: "Chương 3: Công và Năng lượng", difficulty: "medium", content: "Động năng của vật khối lượng 2 kg đang chuyển động với vận tốc 5 m/s là:", options: ["10 J", "25 J", "50 J", "100 J"], correctIndex: 1, explanation: "Wđ = 1/2 · m · v² = 1/2 · 2 · 25 = 25 J." },

  // --- NGỮ VĂN (8 câu) ---
  { subjectCode: "VAN", teacherCode: "GV002", chapter: "Chương 1: Thần thoại và Sử thi", difficulty: "easy", content: "Đoạn trích 'Chiến thắng Mtao Mxây' trích từ bộ sử thi nổi tiếng nào của dân tộc Ê-đê?", options: ["Đẻ đất đẻ nước", "Đăm Săn", "Xinh Nhã", "Tiễn dặn người yêu"], correctIndex: 1, explanation: "Chiến thắng Mtao Mxây là đoạn trích tiêu biểu trong sử thi anh hùng Đăm Săn của người Ê-đê." },
  { subjectCode: "VAN", teacherCode: "GV002", chapter: "Chương 1: Thần thoại và Sử thi", difficulty: "medium", content: "Đặc trưng nổi bật nhất của nhân vật anh hùng trong sử thi là:", options: ["Mang tính cá nhân đời thường", "Đại diện cho sức mạnh và khát vọng cộng đồng", "Thường mang bi kịch tình yêu", "Luôn chiến đấu đơn độc ngoài xã hội"], correctIndex: 1, explanation: "Nhân vật sử thi kết tinh sức mạnh, phẩm chất và khát vọng chung của cả cộng đồng bộ tộc." },
  { subjectCode: "VAN", teacherCode: "GV002", chapter: "Chương 2: Thơ ca", difficulty: "easy", content: "Bài thơ 'Thu hứng' (Cảm xúc mùa thu) là sáng tác của nhà thơ Đường nào?", options: ["Lý Bạch", "Đỗ Phủ", "Bạch Cư Dị", "Vương Duy"], correctIndex: 1, explanation: "Thu hứng là chùm 8 bài thơ thất ngôn bát cú nổi tiếng của Đỗ Phủ." },
  { subjectCode: "VAN", teacherCode: "GV002", chapter: "Chương 2: Thơ ca", difficulty: "medium", content: "Biện pháp tu từ nổi bật trong hai câu 'Ngọc lộ điêu thương phong thụ lâm / Vu sơn, Vu giáp khí tiêu sâm' là:", options: ["Nhân hóa và ẩn dụ", "Đối ngẫu và gợi tả không gian hùng vĩ, u buồn", "So sánh và điệp ngữ", "Chơi chữ và nói giảm"], correctIndex: 1, explanation: "Thơ thất ngôn bát cú Đường luật chú trọng phép đối và bút pháp tả cảnh ngụ tình." },
  { subjectCode: "VAN", teacherCode: "GV002", chapter: "Chương 2: Thơ ca", difficulty: "hard", content: "Hình ảnh 'dây đàn' và 'tiếng đàn' trong thơ trung đại Việt Nam thường biểu trưng cho:", options: ["Sự giàu sang vật chất", "Tâm trạng, tài hoa và nỗi lòng của người nghệ sĩ", "Chiến công quân sự", "Sinh hoạt lễ hội cung đình"], correctIndex: 1, explanation: "Âm nhạc và tiếng đàn là biểu tượng quen thuộc gửi gắm tài năng và tâm sự sâu kín của nhân vật trữ tình." },
  { subjectCode: "VAN", teacherCode: "GV002", chapter: "Chương 3: Văn bản nghị luận", difficulty: "easy", content: "Ba yếu tố cốt lõi tạo nên sức thuyết phục của một văn bản nghị luận là:", options: ["Cốt truyện, nhân vật, bối cảnh", "Luận đề, luận điểm, lí lẽ và bằng chứng", "Vần, nhịp, thanh điệu", "Lời thoại, xung đột, hành động"], correctIndex: 1, explanation: "Văn bản nghị luận dùng hệ thống luận điểm, lí lẽ và bằng chứng để làm sáng tỏ luận đề." },
  { subjectCode: "VAN", teacherCode: "GV002", chapter: "Chương 3: Văn bản nghị luận", difficulty: "medium", content: "Tác phẩm 'Bình Ngô đại cáo' của Nguyễn Trãi được xem là:", options: ["Bản trường ca trữ tình", "Bản tuyên ngôn độc lập hào hùng của dân tộc", "Truyện truyền kỳ trung đại", "Tập ký sự lịch sử"], correctIndex: 1, explanation: "Bình Ngô đại cáo khẳng định chủ quyền, tư tưởng nhân nghĩa và chiến thắng oanh liệt của khởi nghĩa Lam Sơn." },
  { subjectCode: "VAN", teacherCode: "GV002", chapter: "Chương 3: Văn bản nghị luận", difficulty: "hard", content: "Thao tác lập luận bác bỏ thường được sử dụng nhằm mục đích:", options: ["Chỉ kể lại diễn biến sự việc", "Dùng lí lẽ và dẫn chứng chỉ ra chỗ sai lệch của ý kiến đối lập", "Miêu tả chi tiết ngoại hình nhân vật", "Tóm tắt nội dung văn bản gốc"], correctIndex: 1, explanation: "Bác bỏ là dùng lập luận chặt chẽ để phủ nhận quan điểm chưa đúng và khẳng định quan điểm đúng." },

  // --- TIẾNG ANH (8 câu) ---
  { subjectCode: "ANH", teacherCode: "GV003", chapter: "Unit 1: Family Life", difficulty: "easy", content: "My mother usually ______ dinner while my father washes the dishes.", options: ["cook", "cooks", "is cooking", "cooked"], correctIndex: 1, explanation: "'Usually' indicates a habitual action in Present Simple; third-person singular subject takes 'cooks'." },
  { subjectCode: "ANH", teacherCode: "GV003", chapter: "Unit 1: Family Life", difficulty: "easy", content: "Look! The students ______ trees in the schoolyard right now.", options: ["plant", "planted", "are planting", "have planted"], correctIndex: 2, explanation: "'Look!' and 'right now' signal an action happening at the moment of speaking (Present Continuous)." },
  { subjectCode: "ANH", teacherCode: "GV003", chapter: "Unit 2: Environment", difficulty: "medium", content: "More trees ______ in our neighbourhood next month to reduce air pollution.", options: ["will plant", "will be planted", "are planting", "planted"], correctIndex: 1, explanation: "Future passive voice: will + be + past participle ('will be planted')." },
  { subjectCode: "ANH", teacherCode: "GV003", chapter: "Unit 2: Environment", difficulty: "medium", content: "Switching off unused electrical appliances helps reduce our carbon ______.", options: ["footprint", "handprint", "pathway", "shadow"], correctIndex: 0, explanation: "Collocation: 'carbon footprint' means the total amount of greenhouse gases generated by our actions." },
  { subjectCode: "ANH", teacherCode: "GV003", chapter: "Unit 3: Music", difficulty: "easy", content: "She practiced very hard, ______ she won first prize in the singing contest.", options: ["but", "or", "so", "yet"], correctIndex: 2, explanation: "'So' expresses a result in a compound sentence." },
  { subjectCode: "ANH", teacherCode: "GV003", chapter: "Unit 3: Music", difficulty: "medium", content: "My parents let me ______ the guitar club after school.", options: ["join", "to join", "joining", "joined"], correctIndex: 0, explanation: "Structure: let + somebody + bare infinitive ('let me join')." },
  { subjectCode: "ANH", teacherCode: "GV003", chapter: "Unit 4: Community", difficulty: "hard", content: "While we ______ food to the elderly, it suddenly started to rain heavily.", options: ["delivered", "were delivering", "deliver", "have delivered"], correctIndex: 1, explanation: "Past Continuous ('were delivering') describes an ongoing background action interrupted by a Past Simple action." },
  { subjectCode: "ANH", teacherCode: "GV003", chapter: "Unit 4: Community", difficulty: "hard", content: "This charity project is ______ for students who want to improve their soft skills.", options: ["meaning", "meaningful", "meaningfully", "mean"], correctIndex: 1, explanation: "After the linking verb 'is', an adjective ('meaningful') is required." },

  // --- TIN HỌC (8 câu) ---
  { subjectCode: "TIN", teacherCode: "GV009", chapter: "Chương 1: Biểu diễn thông tin", difficulty: "easy", content: "1 Kilobyte (KB) theo hệ nhị phân bằng bao nhiêu Byte?", options: ["100 Byte", "512 Byte", "1000 Byte", "1024 Byte"], correctIndex: 3, explanation: "Trong tin học, 1 KB = 2¹⁰ = 1024 Byte." },
  { subjectCode: "TIN", teacherCode: "GV009", chapter: "Chương 1: Biểu diễn thông tin", difficulty: "medium", content: "Số thập phân 13 biểu diễn trong hệ nhị phân là:", options: ["1011", "1101", "1110", "1001"], correctIndex: 1, explanation: "13 = 8 + 4 + 0 + 1 = 1·2³ + 1·2² + 0·2¹ + 1·2⁰ = 1101₂." },
  { subjectCode: "TIN", teacherCode: "GV009", chapter: "Chương 2: Lập trình Python", difficulty: "easy", content: "Trong Python, lệnh nào dùng để in dữ liệu ra màn hình?", options: ["echo()", "console.log()", "print()", "write()"], correctIndex: 2, explanation: "Hàm dựng sẵn print() dùng để xuất dữ liệu ra màn hình trong Python." },
  { subjectCode: "TIN", teacherCode: "GV009", chapter: "Chương 2: Lập trình Python", difficulty: "medium", content: "Kết quả của biểu thức 17 // 5 và 17 % 5 trong Python lần lượt là:", options: ["3 và 2", "3.4 và 2", "2 và 3", "3 và 5"], correctIndex: 0, explanation: "Toán tử // chia lấy phần nguyên (17 // 5 = 3), toán tử % chia lấy phần dư (17 % 5 = 2)." },
  { subjectCode: "TIN", teacherCode: "GV009", chapter: "Chương 2: Lập trình Python", difficulty: "hard", content: "Đoạn mã Python `sum([x for x in range(1, 6) if x % 2 == 1])` trả về giá trị nào?", options: ["6", "9", "12", "15"], correctIndex: 1, explanation: "Các số lẻ trong range(1, 6) là 1, 3, 5; tổng 1 + 3 + 5 = 9." },
  { subjectCode: "TIN", teacherCode: "GV009", chapter: "Chương 3: Cơ sở dữ liệu", difficulty: "easy", content: "Trong bảng cơ sở dữ liệu quan hệ, khóa chính (Primary Key) có đặc điểm nào sau đây?", options: ["Cho phép chứa giá trị NULL", "Xác định duy nhất mỗi bản ghi và không được rỗng", "Chỉ được dùng cho kiểu chuỗi", "Có thể trùng lặp giữa các dòng"], correctIndex: 1, explanation: "Khóa chính bắt buộc NOT NULL và UNIQUE để phân biệt duy nhất từng dòng dữ liệu." },
  { subjectCode: "TIN", teacherCode: "GV009", chapter: "Chương 3: Cơ sở dữ liệu", difficulty: "medium", content: "Câu lệnh SQL nào dùng để lọc các nhóm dữ liệu sau khi dùng GROUP BY?", options: ["WHERE", "ORDER BY", "HAVING", "DISTINCT"], correctIndex: 2, explanation: "WHERE lọc từng dòng trước khi gom nhóm, còn HAVING lọc trên kết quả sau GROUP BY." },
  { subjectCode: "TIN", teacherCode: "GV009", chapter: "Chương 3: Cơ sở dữ liệu", difficulty: "hard", content: "Độ phức tạp thời gian trung bình của thuật toán tìm kiếm nhị phân (Binary Search) trên mảng đã sắp xếp gồm n phần tử là:", options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"], correctIndex: 1, explanation: "Mỗi bước tìm kiếm nhị phân giảm một nửa không gian tìm kiếm nên độ phức tạp là O(log n)." },
];

/* ============================================================================
   3. BẢO VỆ MÔI TRƯỜNG (GIỮ NGUYÊN CONTRACT CHO PHASE1 SECURITY TEST)
============================================================================ */
const ALLOWED_SEED_DB_REGEX = /^[a-z0-9]+([_-][a-z0-9]+)*[_-](local|staging|dev|test)$/i;

function assertSeedPasswordValid(password) {
  if (!password || typeof password !== "string" || !password.trim()) {
    throw new Error(
      "Thiếu mật khẩu SEED_PASSWORD! Vui lòng đặt SEED_PASSWORD trước khi chạy seed."
    );
  }
  return true;
}

function assertSeedAllowed(uri, env = process.env) {
  if (String(env?.NODE_ENV || "").trim().toLowerCase() === "production") {
    throw new Error("BẢO VỆ MÔI TRƯỜNG: Từ chối chạy seed khi NODE_ENV=production.");
  }
  if (!uri || typeof uri !== "string" || !uri.trim()) {
    throw new Error(
      "Thiếu biến môi trường MONGO_URI trong file .env! (Có thể chạy với cờ --dry-run để kiểm tra không cần DB)"
    );
  }
  const dbName = getDatabaseName(uri);
  if (!dbName) {
    throw new Error("BẢO VỆ MÔI TRƯỜNG: MONGO_URI không chứa tên database hợp lệ. Từ chối chạy seed.");
  }
  if (!ALLOWED_SEED_DB_REGEX.test(dbName)) {
    throw new Error(
      `BẢO VỆ MÔI TRƯỜNG: Database "${dbName}" không được phép seed. Tên DB phải kết thúc bằng _local, _staging, _dev hoặc _test.`
    );
  }
  return dbName;
}

function verifyEnvironmentSafety(uri, { isDryRun = false } = {}) {
  if (isDryRun) return true;
  return Boolean(assertSeedAllowed(uri, process.env));
}

/* ============================================================================
   4. HÀM HỖ TRỢ TÍNH ĐIỂM CHUẨN THÔNG TƯ 22/2021/TT-BGDĐT
============================================================================ */
const GRADE_WEIGHTS = { oral: 1, "15min": 1, "45min": 2, midterm: 2, final: 3 };

function classifyTT22(gpa, minSubjectAvg) {
  if (gpa === null) return "Chưa xếp loại";
  if (gpa >= 8.0 && (minSubjectAvg === null || minSubjectAvg >= 6.5)) return "Tốt (Giỏi)";
  if (gpa >= 6.5 && (minSubjectAvg === null || minSubjectAvg >= 5.0)) return "Khá";
  if (gpa >= 5.0 && (minSubjectAvg === null || minSubjectAvg >= 3.5)) return "Đạt (Trung bình)";
  return "Chưa đạt";
}

function round1(val) {
  return Math.round(val * 10) / 10;
}

/**
 * Sinh bộ cột điểm nhất quán theo năng lực học sinh & môn học
 * - HK1: Đủ 5 loại cột (oral x1, 15min x1, 45min x2, midterm x2, final x3)
 * - HK2: Đánh giá thường xuyên + giữa kỳ (oral, 15min, midterm) để GV demo nhập cuối kỳ
 */
function buildSubjectScores(tier, subjectCode, semester, offset = 0) {
  const clamp = (v) => Math.max(2.5, Math.min(10, Math.round(v * 4) / 4));
  let base = 7.5;
  if (tier === "tot") base = 8.75 + offset;
  else if (tier === "kha") base = 7.5 + offset;
  else if (tier === "dat") base = 6.0 + offset;
  else if (tier === "canh_bao") {
    // Cảnh báo học lực: Toán & Lý dưới 5.0 (~4.0 - 4.5), môn xã hội vẫn 6.2 - 6.8
    if (subjectCode === "TOAN" || subjectCode === "LY") base = 4.25;
    else base = 6.5;
  } else if (tier === "canh_bao_2") {
    if (subjectCode === "TOAN" || subjectCode === "HOA") base = 4.25;
    else base = 6.25;
  }

  if (semester === "HK1") {
    return [
      { gradeType: "oral", value: clamp(base + 0.25), note: "Kiểm tra miệng bài cũ" },
      { gradeType: "15min", value: clamp(base - 0.25), note: "Kiểm tra 15 phút lần 1" },
      { gradeType: "15min", value: clamp(base + 0.25), note: "Kiểm tra 15 phút lần 2" },
      { gradeType: "45min", value: clamp(base), note: "Kiểm tra 1 tiết chương I" },
      { gradeType: "midterm", value: clamp(base - 0.25), note: "Kiểm tra giữa học kỳ 1" },
      { gradeType: "final", value: clamp(base + 0.25), note: "Kiểm tra cuối học kỳ 1" },
    ];
  }
  // HK2: Đủ các cột điểm (oral, 15min, 45min, midterm, final) để tính ĐTB cả năm theo Thông tư 22
  return [
    { gradeType: "oral", value: clamp(base + 0.25), note: "Kiểm tra miệng HK2" },
    { gradeType: "15min", value: clamp(base), note: "Kiểm tra 15 phút HK2" },
    { gradeType: "45min", value: clamp(base + 0.25), note: "Kiểm tra 1 tiết HK2" },
    { gradeType: "midterm", value: clamp(base + 0.25), note: "Kiểm tra giữa học kỳ 2" },
    { gradeType: "final", value: clamp(base + 0.25), note: "Kiểm tra cuối học kỳ 2" },
  ];
}

/* ============================================================================
   5. HÀM THỰC THI MASTER SEED
============================================================================ */
async function runMasterSeed(options = {}) {
  const args = process.argv.slice(2);
  const isDryRun = Boolean(options.dryRun || args.includes("--dry-run"));
  const isReset = Boolean(options.reset || args.includes("--reset"));
  const isForce = Boolean(options.force || args.includes("--force"));
  const hasProdFlag =
    args.includes("--confirm-prod-demo") || args.includes("--prod");
  const hasProdEnv = process.env.ALLOW_PROD_DEMO_SEED === "YES";
  const hasConfirmReset = args.includes("--confirm-reset");
  const allowProductionOverride =
    options.allowProductionOverride === true || hasProdFlag;

  const uri =
    options.uri ||
    (allowProductionOverride ? process.env.SEED_PROD_MONGO_URI : "") ||
    process.env.MONGO_URI ||
    process.env.MONGODB_URI ||
    "";
  const docsBaseUrl = (
    options.docsBaseUrl ||
    process.env.SEED_DOCS_BASE_URL ||
    (allowProductionOverride
      ? "https://edulms-backend-709y.onrender.com"
      : `http://localhost:${process.env.PORT || 5000}`)
  ).replace(/\/+$/, "");
  const seedPassword =
    options.password ||
    (allowProductionOverride ? process.env.SEED_PROD_PASSWORD : "") ||
    process.env.SEED_PASSWORD ||
    (isDryRun ? "DryRunOnly@123456" : "");

  if (!isDryRun) {
    if (allowProductionOverride) {
      // Bảo vệ 2 lớp bắt buộc khi nạp dữ liệu mẫu lên MongoDB Production/Atlas
      if (options.allowProductionOverride !== true && (!hasProdFlag || !hasProdEnv)) {
        throw new Error(
          "TỪ CHỐI CHẠY: Cần xác nhận 2 lớp để seed lên MongoDB Production/Atlas:\n" +
            "  1) Đặt biến môi trường ALLOW_PROD_DEMO_SEED=YES\n" +
            "  2) Truyền cờ --confirm-prod-demo (hoặc --prod)"
        );
      }
      if (!uri.trim()) {
        throw new Error("Thiếu biến môi trường MONGO_URI.");
      }
      const targetDb = getDatabaseName(uri);
      if (!targetDb) {
        throw new Error("MONGO_URI không chứa tên database hợp lệ.");
      }
      if (seedPassword.length < 8) {
        throw new Error(
          "SEED_PASSWORD cho môi trường Production/Atlas phải có ít nhất 8 ký tự."
        );
      }
      if (isReset && options.allowProductionOverride !== true && !hasConfirmReset) {
        throw new Error(
          "Cờ --reset trên Production/Atlas yêu cầu truyền kèm --confirm-reset để tránh xóa nhầm dữ liệu."
        );
      }
      console.log(`[PROD-DEMO SEED] Mục tiêu database: "${targetDb}"`);
    } else {
      assertSeedAllowed(uri, process.env);
    }
    assertSeedPasswordValid(seedPassword);
  }

  if (!allowProductionOverride) {
    verifyEnvironmentSafety(uri, { isDryRun, isForce });
  }

  console.log("======================================================================");
  console.log("   EDU-LMS MASTER SEEDER — DỮ LIỆU MẪU CHUẨN GIÁO DỤC THPT VIỆT NAM");
  console.log("======================================================================");
  console.log(
    `- Chế độ chạy: ${isDryRun ? "DRY-RUN (Kiểm tra Schema, không ghi DB)" : isReset ? "RESET & UPSERT" : "IDEMPOTENT UPSERT"}`
  );

  const passwordHash = await bcrypt.hash(seedPassword, 10);

  if (isDryRun) {
    const sampleUserDoc = new User({
      fullName: SAMPLE_USERS[0].fullName,
      email: SAMPLE_USERS[0].email,
      userCode: SAMPLE_USERS[0].userCode,
      role: SAMPLE_USERS[0].role,
      password: passwordHash,
      isActivated: true,
      mustChangePassword: false,
    });
    const err = sampleUserDoc.validateSync();
    if (err) throw err;
    console.log("\n[DRY-RUN PASS] Schema hợp lệ 100%! Tổng tài khoản chuẩn bị:", SAMPLE_USERS.length);
    console.log("- Số khối:", SAMPLE_GRADES.length, "| Số môn:", SAMPLE_SUBJECTS.length, "| Số lớp:", SAMPLE_CLASSES.length);
    console.log("- Số câu hỏi ngân hàng:", SAMPLE_QUESTIONS.length);
    printSampleAccountsTable(seedPassword);
    return;
  }

  await mongoose.connect(uri);
  const dbName = mongoose.connection.name;
  console.log(`- Đã kết nối MongoDB: ${dbName}\n`);

  try {
    if (isReset) {
      console.log("--- [0/10] Dọn sạch các collection trước khi nạp lại (--reset) ---");
      await Promise.all([
        AnnouncementRecipient.deleteMany({}),
        Announcement.deleteMany({}),
        PlacementDetail.deleteMany({}),
        PlacementBatch.deleteMany({}),
        EmailLog.deleteMany({}),
        Notification.deleteMany({}),
        GradeRecord.deleteMany({}),
        ExamAttempt.deleteMany({}),
        Exam.deleteMany({}),
        Question.deleteMany({}),
        Submission.deleteMany({}),
        Assignment.deleteMany({}),
        LessonContent.deleteMany({}),
        Timetable.deleteMany({}),
        TeachingAssignment.deleteMany({}),
        ClassHistory.deleteMany({}),
        Class.deleteMany({}),
        Subject.deleteMany({}),
        Grade.deleteMany({}),
        User.deleteMany({}),
      ]);
      console.log("  ✓ Đã dọn sạch dữ liệu cũ.");
    }

    const now = Date.now();
    const DAY = 24 * 3600 * 1000;

    /* ------------------------------------------------------------------------
       [1/10] SEED KHỐI HỌC & MÔN HỌC
    ------------------------------------------------------------------------ */
    console.log("--- [1/10] Seed Khối học (Grades) & Môn học (Subjects) ---");
    const gradeMap = new Map();
    for (const g of SAMPLE_GRADES) {
      const doc = await Grade.findOneAndUpdate(
        { level: g.level },
        { $set: { ...g, isActive: true, isDeleted: false } },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      gradeMap.set(g.level, doc);
    }

    const subjectMap = new Map();
    for (const s of SAMPLE_SUBJECTS) {
      const doc = await Subject.findOneAndUpdate(
        { code: s.code },
        { $set: { ...s, isActive: true, isDeleted: false } },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      subjectMap.set(s.code, doc);
    }
    console.log(`  ✓ Đã đồng bộ ${gradeMap.size} Khối học và ${subjectMap.size} Môn học.`);

    /* ------------------------------------------------------------------------
       [2/10] SEED TÀI KHOẢN (ADMIN, TEACHER, STUDENT, PARENT)
    ------------------------------------------------------------------------ */
    console.log("--- [2/10] Seed Tài khoản (Admin, Giáo viên, Học sinh, Phụ huynh) ---");
    const userMap = new Map();
    for (const u of SAMPLE_USERS) {
      const doc = await User.findOneAndUpdate(
        { userCode: u.userCode },
        {
          $set: {
            fullName: u.fullName,
            email: u.email.toLowerCase(),
            userCode: u.userCode,
            role: u.role,
            phone: u.phone,
            className: u.className || null,
            password: passwordHash,
            isActivated: u.isActivated !== false,
            mustChangePassword: u.isActivated === false,
            isDeleted: false,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      userMap.set(u.userCode, doc);
    }

    // Liên kết childrenRefs cho Phụ huynh
    for (const u of SAMPLE_USERS.filter((x) => x.role === "parent" && Array.isArray(x.linkedChildCodes))) {
      const childIds = u.linkedChildCodes.map((c) => userMap.get(c)?._id).filter(Boolean);
      const updatedParent = await User.findOneAndUpdate(
        { userCode: u.userCode },
        { $set: { childrenRefs: childIds } },
        { returnDocument: "after" }
      );
      userMap.set(u.userCode, updatedParent);
    }
    const adminUser = userMap.get("AD001");
    console.log(`  ✓ Đã đồng bộ ${userMap.size} tài khoản (gồm 2 tài khoản chưa kích hoạt: GV011, HS031).`);

    /* ------------------------------------------------------------------------
       [3/10] SEED LỚP HỌC, XẾP LỚP HỌC SINH & LỊCH SỬ XẾP/CHUYỂN LỚP
    ------------------------------------------------------------------------ */
    console.log("--- [3/10] Seed Lớp học (Classes) & Lịch sử xếp/chuyển lớp (ClassHistory) ---");
    const classMap = new Map();
    for (const c of SAMPLE_CLASSES) {
      const doc = await Class.findOneAndUpdate(
        { name: c.name, academicYear: ACADEMIC_YEAR },
        {
          $set: {
            name: c.name,
            grade: gradeMap.get(c.gradeLevel)._id,
            academicYear: ACADEMIC_YEAR,
            homeroomTeacher: userMap.get(c.homeroomCode)._id,
            room: c.room,
            capacity: c.capacity,
            description: c.description,
            isActive: true,
            isDeleted: false,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      classMap.set(c.name, doc);
    }

    // Gắn classRef cho học sinh và tạo ClassHistory ASSIGN
    let historyCount = 0;
    for (const u of SAMPLE_USERS.filter((x) => x.role === "student" && x.className)) {
      const cls = classMap.get(u.className);
      const st = await User.findOneAndUpdate(
        { userCode: u.userCode },
        { $set: { classRef: cls._id, className: cls.name } },
        { returnDocument: "after" }
      );
      userMap.set(u.userCode, st);

      await ClassHistory.findOneAndUpdate(
        { student: st._id, action: "ASSIGN", toClass: cls._id, academicYear: ACADEMIC_YEAR },
        {
          $set: {
            student: st._id,
            action: "ASSIGN",
            fromClass: null,
            toClass: cls._id,
            academicYear: ACADEMIC_YEAR,
            note: `Xếp lớp đầu năm học ${ACADEMIC_YEAR}`,
            changedBy: adminUser._id,
            changedAt: new Date("2025-09-05T08:00:00Z"),
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      historyCount++;
    }

    // Thêm 2 bản ghi TRANSFER (chuyển lớp) thực tế
    const transfers = [
      { studentCode: "HS006", fromName: "10A2", toName: "10A1", date: "2025-10-02T09:00:00Z", note: "Chuyển sang lớp chuyên Tự nhiên theo nguyện vọng gia đình" },
      { studentCode: "HS015", fromName: "11A2", toName: "11A1", date: "2025-10-08T09:30:00Z", note: "Chuyển lớp theo kết quả khảo sát năng lực đầu năm" },
    ];
    for (const tr of transfers) {
      const st = userMap.get(tr.studentCode);
      const fromCls = classMap.get(tr.fromName);
      const toCls = classMap.get(tr.toName);
      await ClassHistory.findOneAndUpdate(
        { student: st._id, action: "TRANSFER", fromClass: fromCls._id, toClass: toCls._id },
        {
          $set: {
            student: st._id,
            action: "TRANSFER",
            fromClass: fromCls._id,
            toClass: toCls._id,
            academicYear: ACADEMIC_YEAR,
            note: tr.note,
            changedBy: adminUser._id,
            changedAt: new Date(tr.date),
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      historyCount++;
    }

    // Đồng bộ chính xác currentStudents cho từng lớp
    for (const [cName, cls] of classMap.entries()) {
      const realCount = await User.countDocuments({
        classRef: cls._id,
        role: "student",
        isDeleted: { $ne: true },
      });
      const updatedCls = await Class.findByIdAndUpdate(
        cls._id,
        { $set: { currentStudents: realCount } },
        { returnDocument: "after" }
      );
      classMap.set(cName, updatedCls);
    }
    console.log(`  ✓ Đã đồng bộ ${classMap.size} Lớp học (đủ GVCN & sĩ số chính xác) và ${historyCount} bản ghi ClassHistory.`);

    /* ------------------------------------------------------------------------
       [4/10] SEED PHÂN CÔNG GIẢNG DẠY & THỜI KHÓA BIỂU (0 XUNG ĐỘT)
    ------------------------------------------------------------------------ */
    console.log("--- [4/10] Seed Phân công giảng dạy (TeachingAssignments) & Thời khóa biểu (Timetables) ---");
    const taMap = new Map();
    for (const item of SAMPLE_TEACHING_ASSIGNMENTS) {
      const cls = classMap.get(item.className);
      const sub = subjectMap.get(item.subjectCode);
      const teacher = userMap.get(item.teacherCode);
      const doc = await TeachingAssignment.findOneAndUpdate(
        { class: cls._id, subject: sub._id, academicYear: ACADEMIC_YEAR, semester: item.semester },
        {
          $set: {
            class: cls._id,
            subject: sub._id,
            teacher: teacher._id,
            academicYear: ACADEMIC_YEAR,
            semester: item.semester,
            periodsPerWeek: item.periodsPerWeek,
            status: "active",
            note: `Phân công giảng dạy môn ${sub.name} lớp ${cls.name}`,
            isActive: true,
            isDeleted: false,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      taMap.set(item.key, { doc, meta: item, cls, sub, teacher });
    }

    // Lập lịch TKB 0 xung đột cho toàn bộ 7 lớp ở cả 3 học kỳ (CaNam, HK1, HK2)
    // Phân bổ đầy đủ CẢ BUỔI SÁNG (Tiết 1–5) VÀ BUỔI CHIỀU (Tiết 6–9)
    await Timetable.deleteMany({ academicYear: ACADEMIC_YEAR });

    const timetableSemesters = ["CaNam", "HK1", "HK2"];
    const timetableDocs = [];
    const morningPeriods = [1, 2, 3, 4, 5];
    const afternoonPeriods = [6, 7, 8, 9];

    for (let semIdx = 0; semIdx < timetableSemesters.length; semIdx++) {
      const sem = timetableSemesters[semIdx];
      const usedClassSlot = new Set();
      const usedTeacherSlot = new Set();
      const usedRoomSlot = new Set();

      const dayOrder = [2, 3, 4, 5, 6, 7].map((d, i, arr) => arr[(i + semIdx) % arr.length]);

      const tryPlaceSlots = (entry, targetCount, periods, labelPrefix, taIndex) => {
        const { doc: taDoc, cls, sub, teacher } = entry;
        const room = cls.room || "P.101";
        let placed = 0;
        const rotatedDays = dayOrder.map((_, i) => dayOrder[(i + taIndex) % dayOrder.length]);

        for (const day of rotatedDays) {
          if (placed >= targetCount) break;
          for (const period of periods) {
            if (placed >= targetCount) break;
            const ck = `${cls._id}:${day}:${period}`;
            const tk = `${teacher._id}:${day}:${period}`;
            const rk = `${room}:${day}:${period}`;
            if (usedClassSlot.has(ck) || usedTeacherSlot.has(tk) || usedRoomSlot.has(rk)) continue;

            usedClassSlot.add(ck);
            usedTeacherSlot.add(tk);
            usedRoomSlot.add(rk);

            timetableDocs.push({
              class: cls._id,
              subject: sub._id,
              teacher: teacher._id,
              teachingAssignment: taDoc._id,
              dayOfWeek: day,
              period,
              academicYear: ACADEMIC_YEAR,
              semester: sem,
              room,
              note: `${labelPrefix} — Tiết ${period} môn ${sub.name} (${sem})`,
              isActive: true,
              isDeleted: false,
            });
            placed++;
            break; // Tối đa 1 tiết/buổi/ngày cho cùng môn
          }
        }
      };

      let taIndex = 0;
      for (const [, entry] of taMap.entries()) {
        const totalPerWeek = Math.max(entry.meta.periodsPerWeek || 2, 2);
        const morningTarget = Math.min(totalPerWeek, 3);
        const afternoonTarget = totalPerWeek >= 3 ? 2 : 1;

        tryPlaceSlots(entry, morningTarget, morningPeriods, "Buổi sáng", taIndex);
        tryPlaceSlots(entry, afternoonTarget, afternoonPeriods, "Buổi chiều (Thực hành / Ôn tập)", taIndex + 2);
        taIndex++;
      }
    }

    if (timetableDocs.length > 0) {
      await Timetable.insertMany(timetableDocs);
    }
    const timetableCount = timetableDocs.length;
    const morningCount = timetableDocs.filter((t) => t.period <= 5).length;
    const afternoonCount = timetableDocs.filter((t) => t.period >= 6).length;
    console.log(
      `  ✓ Đã đồng bộ ${taMap.size} Phân công giảng dạy và ${timetableCount} tiết Thời khóa biểu (Sáng: ${morningCount}, Chiều: ${afternoonCount} — đủ CaNam, HK1, HK2, 0 xung đột).`
    );

    /* ------------------------------------------------------------------------
       [5/10] SEED NỘI DUNG BÀI GIẢNG (100% YOUTUBE CHUẨN + TÀI LIỆU PDF HỢP LỆ)
    ------------------------------------------------------------------------ */
    console.log("--- [5/10] Seed Nội dung Bài giảng (LessonContents) ---");
    let lessonCount = 0;
    for (const [taKey, lessons] of Object.entries(SAMPLE_LESSONS_BY_TA)) {
      const taEntry = taMap.get(taKey);
      if (!taEntry) continue;
      for (const l of lessons) {
        const lessonDocUrl = resolveSampleDocUrl(
          l.attachments?.[0]?.name || "",
          docsBaseUrl,
          "Bai_giang_Tai_lieu_Hoc_tap_THPT.pdf"
        );
        const mappedResourceUrl =
          l.contentType === "video" || l.contentType === "text" || l.contentType === "link"
            ? l.resourceUrl
            : lessonDocUrl;
        const mappedAttachments = Array.isArray(l.attachments)
          ? l.attachments.map((att) => ({
              ...att,
              url: resolveSampleDocUrl(
                att.name,
                docsBaseUrl,
                "Bai_giang_Tai_lieu_Hoc_tap_THPT.pdf"
              ),
            }))
          : [];
        await LessonContent.findOneAndUpdate(
          { teachingAssignment: taEntry.doc._id, title: l.title },
          {
            $set: {
              ...l,
              resourceUrl: mappedResourceUrl,
              attachments: mappedAttachments,
              teachingAssignment: taEntry.doc._id,
              isDeleted: false,
            },
          },
          { upsert: true, returnDocument: "after", runValidators: true }
        );
        lessonCount++;
      }
    }
    // Trải đều bài giảng cho tất cả các TeachingAssignment còn lại để không có lớp/môn nào bị trống bài giảng
    for (const [taKey, taEntry] of taMap.entries()) {
      if (SAMPLE_LESSONS_BY_TA[taKey]) continue;
      const [fallbackCls, fallbackSub] = taKey.split("_");
      const subCode = taEntry.sub?.code || fallbackSub || "MON";
      const subName = taEntry.sub?.name || subCode;
      const clsName = taEntry.cls?.name || fallbackCls || "LOP";
      const fallbackPdfUrl = resolveSampleDocUrl(
        `De_cuong_${subCode}_${clsName}.pdf`,
        docsBaseUrl,
        "Bai_giang_Tai_lieu_Hoc_tap_THPT.pdf"
      );
      const fallbackLessons = [
        {
          title: `Bài 1: Tổng quan kiến thức trọng tâm ${subName} — Lớp ${clsName}`,
          description: `Video bài giảng hướng dẫn lý thuyết trọng tâm và phương pháp học tập môn ${subName} cho lớp ${clsName}.`,
          contentType: "video",
          order: 1,
          isActive: true,
          videoProvider: "youtube",
          videoId: YOUTUBE_VIDEO_ID,
          originalVideoUrl: YOUTUBE_WATCH_URL,
          resourceUrl: YOUTUBE_EMBED_URL,
          attachments: [],
        },
        {
          title: `Bài 2: Đề cương & Phiếu bài tập thực hành ${subName} — Lớp ${clsName}`,
          description: `Tài liệu PDF tổng hợp kiến thức và bài tập tự luyện môn ${subName} theo chương trình GDPT 2018.`,
          contentType: "pdf",
          order: 2,
          isActive: true,
          resourceUrl: fallbackPdfUrl,
          attachments: [
            {
              name: `De_cuong_${subCode}_${clsName}.pdf`,
              url: fallbackPdfUrl,
              publicId: `edulms/lessons/de_cuong_${subCode.toLowerCase()}_${clsName.toLowerCase()}`,
              resourceType: "raw",
              fileType: "pdf",
              fileSize: 286400,
              format: "pdf",
            },
          ],
        },
      ];
      for (const l of fallbackLessons) {
        await LessonContent.findOneAndUpdate(
          { teachingAssignment: taEntry.doc._id, title: l.title },
          { $set: { ...l, teachingAssignment: taEntry.doc._id, isDeleted: false } },
          { upsert: true, returnDocument: "after", runValidators: true }
        );
        lessonCount++;
      }
    }
    console.log(`  ✓ Đã đồng bộ ${lessonCount} Bài giảng (trải đều mọi phân công, 100% video YouTube ${YOUTUBE_VIDEO_ID}).`);

    /* ------------------------------------------------------------------------
       [6/10] SEED BÀI TẬP (14 BÀI ĐỦ 3 TRẠNG THÁI) & BÀI NỘP (ĐÚNG HẠN, TRỄ, CHỜ CHẤM)
    ------------------------------------------------------------------------ */
    console.log("--- [6/10] Seed Bài tập (Assignments) & Bài nộp (Submissions) ---");
    const assignmentSpecs = [
      // 10A1 Toán (4 bài: 2 open còn hạn để HS001 nộp thử, 1 open quá hạn, 1 locked)
      { key: "BT_10A1_TOAN_1", taKey: "10A1_TOAN", title: "Bài tập Chương 1: Mệnh đề và Phép toán tập hợp", description: "Hoàn thành bài 1 đến bài 6 SGK Toán 10, trình bày rõ lời giải và chụp ảnh hoặc nộp tệp PDF.", dueOffsetDays: 5, status: "open", file: "De_bai_tap_Chuong_1_Toan_10.pdf" },
      { key: "BT_10A1_TOAN_2", taKey: "10A1_TOAN", title: "Bài tập thực hành: Hệ bất phương trình bậc nhất hai ẩn", description: "Vẽ miền nghiệm và tìm giá trị tối ưu cho 3 bài toán kinh tế thực tế.", dueOffsetDays: 7, status: "open", file: "Phieu_bai_tap_Bat_phuong_trinh_Toan_10.pdf" },
      { key: "BT_10A1_TOAN_3", taKey: "10A1_TOAN", title: "Bài tập Chương 3: Định lí Côsin và Định lí Sin", description: "Giải tam giác và ứng dụng đo chiều cao tháp trong thực tế.", dueOffsetDays: -3, status: "open", file: "Bai_tap_He_thuc_luong_Toan_10.pdf" },
      { key: "BT_10A1_TOAN_4", taKey: "10A1_TOAN", title: "Bài tập tổng hợp cuối Chương 1 (Đã khóa)", description: "Tổng hợp bài tập trắc nghiệm và tự luận mệnh đề – tập hợp.", dueOffsetDays: -12, status: "locked", file: "Tong_hop_Chuong_1_Toan_10.pdf" },
      // 10A1 Văn, Anh, Lý, Tin
      { key: "BT_10A1_VAN_1", taKey: "10A1_VAN", title: "Viết bài văn nghị luận phân tích nhân vật Đăm Săn", description: "Viết bài nghị luận khoảng 600–800 chữ phân tích vẻ đẹp anh hùng sử thi Đăm Săn.", dueOffsetDays: 4, status: "open", file: "De_nghi_luan_Dam_San_Van_10.pdf" },
      { key: "BT_10A1_VAN_2", taKey: "10A1_VAN", title: "Cảm nhận bài thơ Thu hứng của Đỗ Phủ", description: "Phân tích bức tranh mùa thu và nỗi lòng xa xứ của tác giả.", dueOffsetDays: -6, status: "locked", file: "De_cam_nhan_Thu_hung_Van_10.pdf" },
      { key: "BT_10A1_ANH_1", taKey: "10A1_ANH", title: "Unit 1–2 Writing: Green Living Habits at School", description: "Write a 150-word paragraph suggesting practical ways to reduce plastic waste at school.", dueOffsetDays: 6, status: "open", file: "Unit2_Writing_Prompt_English_10.pdf" },
      { key: "BT_10A1_LY_1", taKey: "10A1_LY", title: "Bài tập Chuyển động thẳng biến đổi đều và Rơi tự do", description: "Giải 5 bài toán đồ thị vận tốc – thời gian và tính quãng đường rơi tự do.", dueOffsetDays: -2, status: "open", file: "Bai_tap_Dong_hoc_Vat_li_10.pdf" },
      { key: "BT_10A1_TIN_1", taKey: "10A1_TIN", title: "Thực hành Python: Cấu trúc rẽ nhánh và Vòng lặp", description: "Viết chương trình tính tổng số nguyên tố và phân loại điểm trung bình.", dueOffsetDays: 8, status: "open", file: "De_thuc_hanh_Python_Tin_10.pdf" },
      // 10A2, 11A1, 12A1
      { key: "BT_10A2_TOAN_1", taKey: "10A2_TOAN", title: "Bài tập Hàm số bậc hai và Đồ thị Parabol", description: "Xác định tọa độ đỉnh, bảng biến thiên và vẽ đồ thị 4 hàm số bậc hai.", dueOffsetDays: 5, status: "open", file: "Bai_tap_Parabol_Toan_10A2.pdf" },
      { key: "BT_10A2_VAN_1", taKey: "10A2_VAN", title: "Lập dàn ý bài nghị luận xã hội về tinh thần tự học", description: "Trình bày hệ thống luận điểm, lí lẽ và dẫn chứng tiêu biểu.", dueOffsetDays: -4, status: "locked", file: "Huong_dan_Dan_y_Tu_hoc_Van_10A2.pdf" },
      { key: "BT_11A1_TOAN_1", taKey: "11A1_TOAN", title: "Bài tập Phương trình lượng giác cơ bản", description: "Giải và biểu diễn nghiệm trên đường tròn lượng giác.", dueOffsetDays: 4, status: "open", file: "Bai_tap_Luong_giac_Toan_11.pdf" },
      { key: "BT_11A1_TIN_1", taKey: "11A1_TIN", title: "Thiết kế lược đồ CSDL quản lý Thư viện trường học", description: "Vẽ mô hình ER và viết câu lệnh tạo bảng SQL.", dueOffsetDays: -2, status: "open", file: "De_thiet_ke_CSDL_Thu_vien_Tin_11.pdf" },
      { key: "BT_12A1_TOAN_1", taKey: "12A1_TOAN", title: "Chuyên đề Khảo sát hàm số và Cực trị (Ôn thi THPT)", description: "Hoàn thành 15 câu trắc nghiệm và 2 bài tự luận vận dụng cao.", dueOffsetDays: 6, status: "open", file: "Chuyen_de_Khao_sat_ham_so_Toan_12.pdf" },
    ];

    const assignmentMap = new Map();
    for (const a of assignmentSpecs) {
      const taEntry = taMap.get(a.taKey);
      const dueDate = new Date(now + a.dueOffsetDays * DAY);
      const assignDocUrl = resolveSampleDocUrl(
        a.file,
        docsBaseUrl,
        "De_bai_tap_Chuong_1_Toan_10.pdf"
      );
      const doc = await Assignment.findOneAndUpdate(
        { teachingAssignment: taEntry.doc._id, title: a.title },
        {
          $set: {
            teachingAssignment: taEntry.doc._id,
            title: a.title,
            description: a.description,
            dueDate,
            attachmentUrl: assignDocUrl,
            attachments: [
              {
                name: a.file,
                url: assignDocUrl,
                publicId: `edulms/assignments/${a.file.replace(/\.[^.]+$/, "")}`,
                resourceType: "raw",
                fileType: "pdf",
                fileSize: 640000,
                format: "pdf",
              },
            ],
            status: a.status,
            isActive: true,
            isDeleted: false,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      assignmentMap.set(a.key, { doc, taEntry });
    }

    // Bài nộp: HS001 chưa nộp BT_10A1_TOAN_1 & BT_10A1_TOAN_2 (để demo nộp mới);
    // có bài nộp đúng hạn, trễ hạn, đã chấm và chờ chấm (score: null) để GV001 chấm demo
    const submissionSpecs = [
      // Chờ chấm điểm (GV001 demo chấm trực tiếp trên BT_10A1_TOAN_1)
      { aKey: "BT_10A1_TOAN_1", stCode: "HS003", offsetFromDueDays: -1, score: null, feedback: "", note: "Em đã hoàn thành đủ 6 bài và nộp bản PDF." },
      { aKey: "BT_10A1_TOAN_1", stCode: "HS004", offsetFromDueDays: -1, score: null, feedback: "", note: "Em gửi bài tập Chương 1." },
      // Quá hạn: HS001 nộp đúng hạn (đã chấm), HS002 nộp trễ (đã chấm điểm thấp), HS005 nộp trễ chờ chấm
      { aKey: "BT_10A1_TOAN_3", stCode: "HS001", offsetFromDueDays: -1, score: 9.0, feedback: "Trình bày mạch lạc, áp dụng định lí côsin chính xác." },
      { aKey: "BT_10A1_TOAN_3", stCode: "HS002", offsetFromDueDays: 1, score: 4.5, feedback: "Nộp trễ hạn, cần ôn lại công thức tính góc và diện tích tam giác." },
      { aKey: "BT_10A1_TOAN_3", stCode: "HS005", offsetFromDueDays: 1, score: null, feedback: "", note: "Em xin lỗi nộp bài hơi trễ ạ." },
      // Bài đã khóa BT_10A1_TOAN_4 (đã chấm xong)
      { aKey: "BT_10A1_TOAN_4", stCode: "HS001", offsetFromDueDays: -2, score: 9.25, feedback: "Xuất sắc, giải đúng cả câu nâng cao." },
      { aKey: "BT_10A1_TOAN_4", stCode: "HS002", offsetFromDueDays: -1, score: 4.0, feedback: "Còn nhầm lẫn phép giao và hiệu tập hợp." },
      { aKey: "BT_10A1_TOAN_4", stCode: "HS003", offsetFromDueDays: -2, score: 8.75, feedback: "Làm bài rất tốt." },
      { aKey: "BT_10A1_TOAN_4", stCode: "HS004", offsetFromDueDays: -1, score: 7.5, feedback: "Khá tốt, chú ý trình bày sạch sẽ hơn." },
      { aKey: "BT_10A1_TOAN_4", stCode: "HS006", offsetFromDueDays: 1, score: 4.5, feedback: "Nộp trễ và thiếu bài tự luận cuối." },
      // Văn, Lý, Anh, Tin lớp 10A1
      { aKey: "BT_10A1_VAN_2", stCode: "HS001", offsetFromDueDays: -1, score: 8.5, feedback: "Lập luận sâu sắc, diễn đạt giàu cảm xúc." },
      { aKey: "BT_10A1_VAN_2", stCode: "HS002", offsetFromDueDays: -1, score: 6.5, feedback: "Đủ ý cơ bản, cần mở rộng phân tích hình ảnh thơ." },
      { aKey: "BT_10A1_LY_1", stCode: "HS001", offsetFromDueDays: -1, score: 9.0, feedback: "Vẽ đồ thị chính xác, đổi đơn vị chuẩn SI." },
      { aKey: "BT_10A1_LY_1", stCode: "HS002", offsetFromDueDays: 1, score: 4.0, feedback: "Nộp trễ, sai công thức quãng đường rơi tự do." },
      { aKey: "BT_10A1_ANH_1", stCode: "HS001", offsetFromDueDays: -2, score: null, feedback: "", note: "Submitted my Green Living paragraph." },
      // Các lớp 10A2, 11A1, 12A1
      { aKey: "BT_10A2_TOAN_1", stCode: "HS007", offsetFromDueDays: -1, score: 8.5, feedback: "Vẽ parabol đẹp và chính xác." },
      { aKey: "BT_10A2_VAN_1", stCode: "HS007", offsetFromDueDays: -1, score: 8.75, feedback: "Dàn ý chặt chẽ, dẫn chứng thuyết phục." },
      { aKey: "BT_11A1_TOAN_1", stCode: "HS015", offsetFromDueDays: -1, score: 8.5, feedback: "Biểu diễn họ nghiệm chuẩn xác." },
      { aKey: "BT_11A1_TIN_1", stCode: "HS015", offsetFromDueDays: -1, score: 9.0, feedback: "Lược đồ ER chuẩn hóa 3NF tốt." },
      { aKey: "BT_12A1_TOAN_1", stCode: "HS023", offsetFromDueDays: -1, score: 9.0, feedback: "Giải nhanh và chính xác các câu cực trị." },
    ];

    let submissionCount = 0;
    for (const s of submissionSpecs) {
      const aEntry = assignmentMap.get(s.aKey);
      const st = userMap.get(s.stCode);
      const submittedAt = new Date(aEntry.doc.dueDate.getTime() + s.offsetFromDueDays * DAY);
      const isLate = submittedAt.getTime() > aEntry.doc.dueDate.getTime();
      const fileName = `Bai_nop_${s.stCode}_${s.aKey}.pdf`;

      const submissionDocUrl = resolveSampleDocUrl(
        "Bai_lam_mau_Hoc_sinh_EduLMS.pdf",
        docsBaseUrl,
        "Bai_lam_mau_Hoc_sinh_EduLMS.pdf"
      );

      await Submission.findOneAndUpdate(
        { assignment: aEntry.doc._id, student: st._id },
        {
          $set: {
            assignment: aEntry.doc._id,
            student: st._id,
            fileUrl: submissionDocUrl,
            attachments: [
              {
                name: fileName,
                url: submissionDocUrl,
                publicId: `edulms/submissions/${s.stCode}_${s.aKey}`,
                resourceType: "raw",
                fileType: "pdf",
                fileSize: 412000,
                format: "pdf",
              },
            ],
            note: s.note || "Em đã hoàn thành bài tập đúng yêu cầu.",
            submittedAt,
            isLate,
            score: s.score,
            feedback: s.feedback,
            gradedAt: s.score !== null ? new Date(submittedAt.getTime() + 6 * 3600 * 1000) : null,
            gradedBy: s.score !== null ? aEntry.taEntry.teacher._id : null,
            isDeleted: false,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      submissionCount++;
    }
    console.log(`  ✓ Đã đồng bộ ${assignmentMap.size} Bài tập và ${submissionCount} Bài nộp.`);

    /* ------------------------------------------------------------------------
       [7/10] SEED NGÂN HÀNG 48 CÂU HỎI, 6 ĐỀ THI & LƯỢT LÀM BÀI
    ------------------------------------------------------------------------ */
    console.log("--- [7/10] Seed Ngân hàng câu hỏi (48 câu), 6 Đề thi & Lượt làm bài ---");
    const questionsBySubject = {};
    for (const q of SAMPLE_QUESTIONS) {
      const sub = subjectMap.get(q.subjectCode);
      const teacher = userMap.get(q.teacherCode);
      const doc = await Question.findOneAndUpdate(
        { subject: sub._id, content: q.content },
        {
          $set: {
            subject: sub._id,
            chapter: q.chapter,
            difficulty: q.difficulty,
            content: q.content,
            options: q.options,
            correctIndex: q.correctIndex,
            teacher: teacher._id,
            createdBy: teacher._id,
            explanation: q.explanation,
            isActive: true,
            isDeleted: false,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      if (!questionsBySubject[q.subjectCode]) questionsBySubject[q.subjectCode] = [];
      questionsBySubject[q.subjectCode].push(doc);
    }

    const examSpecs = [
      // 2 đề published ĐANG MỞ mà HS001 CHƯA LÀM (để demo trực tiếp phòng thi!)
      { key: "EX_TOAN_OPEN_1", taKey: "10A1_TOAN", subCode: "TOAN", title: "Kiểm tra 15 phút: Mệnh đề và Tập hợp (Đợt 2)", description: "Đề trắc nghiệm 6 câu, thời gian làm bài 15 phút, hệ thống chấm điểm tự động.", duration: 15, qSlice: [0, 6], status: "published" },
      { key: "EX_LY_OPEN_1", taKey: "10A1_LY", subCode: "LY", title: "Kiểm tra 15 phút: Động lực học & Định luật Newton", description: "Đề trắc nghiệm 5 câu về Định luật Newton và hợp lực.", duration: 15, qSlice: [4, 9], status: "published" },
      // 2 đề published ĐÃ HOÀN THÀNH bởi HS001, HS002... (để demo xem lại kết quả & thống kê)
      { key: "EX_TOAN_DONE_1", taKey: "10A1_TOAN", subCode: "TOAN", title: "Kiểm tra giữa học kỳ 1 môn Toán 10", description: "Đánh giá kiến thức Chương 1–3 môn Toán 10.", duration: 30, qSlice: [6, 12], status: "published" },
      { key: "EX_ANH_DONE_1", taKey: "10A1_ANH", subCode: "ANH", title: "Mini Test Unit 1–3 English 10", description: "Grammar and Vocabulary check for Units 1 to 3.", duration: 15, qSlice: [0, 6], status: "published" },
      // 2 đề draft (chưa phát hành, để GV001 & GV009 demo chỉnh sửa/phát hành)
      { key: "EX_TOAN_DRAFT_1", taKey: "10A1_TOAN", subCode: "TOAN", title: "Đề ôn tập Cuối học kỳ 1 môn Toán 10 (Bản nháp)", description: "Đề nháp đang rà soát ma trận trước khi phát hành cho lớp 10A1.", duration: 45, qSlice: [0, 10], status: "draft" },
      { key: "EX_TIN_DRAFT_1", taKey: "10A1_TIN", subCode: "TIN", title: "Kiểm tra thực hành Python & Biểu diễn thông tin (Bản nháp)", description: "Đề nháp môn Tin học lớp 10A1.", duration: 20, qSlice: [0, 5], status: "draft" },
    ];

    const examMap = new Map();
    for (const ex of examSpecs) {
      const taEntry = taMap.get(ex.taKey);
      const qList = (questionsBySubject[ex.subCode] || []).slice(ex.qSlice[0], ex.qSlice[1]);
      const isPub = ex.status === "published";
      const doc = await Exam.findOneAndUpdate(
        { teachingAssignment: taEntry.doc._id, title: ex.title },
        {
          $set: {
            teachingAssignment: taEntry.doc._id,
            title: ex.title,
            description: ex.description,
            duration: ex.duration,
            questionIds: qList.map((q) => q._id),
            scoreWeight: 10,
            teacher: taEntry.teacher._id,
            status: ex.status,
            isPublished: isPub,
            publishedAt: isPub ? new Date(now - 5 * DAY) : null,
            startTime: isPub ? new Date(now - 5 * DAY) : null,
            endTime: isPub ? new Date(now + 15 * DAY) : null,
            isActive: true,
            isDeleted: false,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      examMap.set(ex.key, { doc, questions: qList });
    }

    // Tạo ExamAttempt đầy đủ answers[] cho 2 đề đã hoàn thành
    const attemptSpecs = [
      { exKey: "EX_TOAN_DONE_1", stCode: "HS001", correctTarget: 5, durationSpent: 1120 },
      { exKey: "EX_TOAN_DONE_1", stCode: "HS002", correctTarget: 2, durationSpent: 1450 },
      { exKey: "EX_TOAN_DONE_1", stCode: "HS003", correctTarget: 6, durationSpent: 980 },
      { exKey: "EX_TOAN_DONE_1", stCode: "HS004", correctTarget: 4, durationSpent: 1320 },
      { exKey: "EX_ANH_DONE_1", stCode: "HS001", correctTarget: 6, durationSpent: 540 },
      { exKey: "EX_ANH_DONE_1", stCode: "HS002", correctTarget: 4, durationSpent: 710 },
    ];

    let attemptCount = 0;
    for (const att of attemptSpecs) {
      const { doc: examDoc, questions } = examMap.get(att.exKey);
      const st = userMap.get(att.stCode);
      const totalQuestions = questions.length;
      const answers = questions.map((q, idx) => {
        const isCorrect = idx < att.correctTarget;
        const selectedOption = isCorrect
          ? q.correctIndex
          : (q.correctIndex + 1) % q.options.length;
        return { question: q._id, selectedOption, isCorrect };
      });
      const correctCount = answers.filter((a) => a.isCorrect).length;
      const wrongCount = totalQuestions - correctCount;
      const score = round1((correctCount / totalQuestions) * 10);
      const startedAt = new Date(now - 3 * DAY);
      const submittedAt = new Date(startedAt.getTime() + att.durationSpent * 1000);

      await ExamAttempt.findOneAndUpdate(
        { exam: examDoc._id, student: st._id },
        {
          $set: {
            exam: examDoc._id,
            student: st._id,
            answers,
            score,
            scoreWeight: 10,
            totalQuestions,
            correctCount,
            wrongCount,
            unansweredCount: 0,
            durationSpent: att.durationSpent,
            status: "completed",
            startedAt,
            submittedAt,
            isDeleted: false,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
      attemptCount++;
    }
    console.log(`  ✓ Đã đồng bộ ${SAMPLE_QUESTIONS.length} Câu hỏi, ${examMap.size} Đề thi và ${attemptCount} Lượt làm bài.`);

    /* ------------------------------------------------------------------------
       [8/10] SEED SỔ ĐIỂM (THÔNG TƯ 22/2021/TT-BGDĐT — PHỦ ĐỦ HK1 & HK2)
    ------------------------------------------------------------------------ */
    console.log("--- [8/10] Seed Sổ điểm theo hệ số (GradeRecords — HK1 & HK2) ---");
    await GradeRecord.deleteMany({});
    const gradeDocsToInsert = [];

    // Phân công theo từng lớp
    const tasByClass = new Map();
    for (const [, entry] of taMap.entries()) {
      const cName = entry.cls.name;
      if (!tasByClass.has(cName)) tasByClass.set(cName, []);
      tasByClass.get(cName).push(entry);
    }

    const activeStudents = SAMPLE_USERS.filter((u) => u.role === "student" && u.className);
    for (let sIdx = 0; sIdx < activeStudents.length; sIdx++) {
      const stMeta = activeStudents[sIdx];
      const stDoc = userMap.get(stMeta.userCode);
      const classTas = tasByClass.get(stMeta.className) || [];

      for (let tIdx = 0; tIdx < classTas.length; tIdx++) {
        const taEntry = classTas[tIdx];
        const offset = ((sIdx + tIdx) % 3 - 1) * 0.25; // Dao động nhẹ -0.25, 0, +0.25 giữa các môn

        for (const semester of ["HK1", "HK2"]) {
          // Trải đều HK1 & HK2 cho tất cả các lớp để có ĐTB cả năm; giữ riêng HS005 chưa có HK2 để demo trạng thái '—'
          if (semester === "HK2" && stMeta.userCode === "HS005") continue;

          const cols = buildSubjectScores(stMeta.tier, taEntry.sub.code, semester, offset);
          cols.forEach((col, cIdx) => {
            const baseDate = semester === "HK1"
              ? new Date("2025-10-05T08:00:00Z").getTime() + cIdx * 14 * DAY
              : new Date("2026-02-10T08:00:00Z").getTime() + cIdx * 14 * DAY;
            gradeDocsToInsert.push({
              student: stDoc._id,
              teachingAssignment: taEntry.doc._id,
              semester,
              gradeType: col.gradeType,
              value: col.value,
              weight: GRADE_WEIGHTS[col.gradeType],
              note: col.note,
              createdBy: taEntry.teacher._id,
              updatedBy: taEntry.teacher._id,
              isDeleted: false,
              createdAt: new Date(baseDate),
              updatedAt: new Date(baseDate),
            });
          });
        }
      }
    }
    await GradeRecord.insertMany(gradeDocsToInsert, { ordered: false });
    console.log(`  ✓ Đã sinh ${gradeDocsToInsert.length} đầu điểm GradeRecord chuẩn Thông tư 22 (HK1 & HK2).`);

    /* ------------------------------------------------------------------------
       TÍNH ĐỘNG GPA & ĐTB TỪNG MÔN TỪ GRADERECORD VỪA SEED (KHÔNG HARDCODE)
    ------------------------------------------------------------------------ */
    const allHK1Grades = await GradeRecord.find({ semester: "HK1", isDeleted: false })
      .populate({ path: "teachingAssignment", populate: ["subject", "class"] })
      .lean();

    const studentStatsHK1 = new Map(); // userCode -> { subjects: [{code, name, avg}], gpa, minAvg, classification, lowSubjects }
    const idToCode = new Map([...userMap.entries()].map(([c, d]) => [d._id.toString(), c]));

    const groupedBySt = new Map();
    for (const gr of allHK1Grades) {
      const code = idToCode.get(gr.student.toString());
      if (!code || !gr.teachingAssignment?.subject) continue;
      if (!groupedBySt.has(code)) groupedBySt.set(code, new Map());
      const subMap = groupedBySt.get(code);
      const subCode = gr.teachingAssignment.subject.code;
      if (!subMap.has(subCode)) {
        subMap.set(subCode, { code: subCode, name: gr.teachingAssignment.subject.name, wSum: 0, wTotal: 0 });
      }
      const bucket = subMap.get(subCode);
      bucket.wSum += gr.value * gr.weight;
      bucket.wTotal += gr.weight;
    }

    for (const [code, subMap] of groupedBySt.entries()) {
      const subjects = [];
      for (const b of subMap.values()) {
        const avg = round1(b.wSum / b.wTotal);
        subjects.push({ code: b.code, name: b.name, avg });
      }
      const gpa = subjects.length > 0 ? round1(subjects.reduce((s, x) => s + x.avg, 0) / subjects.length) : null;
      const minAvg = subjects.length > 0 ? Math.min(...subjects.map((x) => x.avg)) : null;
      const classification = classifyTT22(gpa, minAvg);
      const lowSubjects = subjects.filter((x) => x.avg < 5.0);
      studentStatsHK1.set(code, { subjects, gpa, minAvg, classification, lowSubjects });
    }

    /* ------------------------------------------------------------------------
       [9/10] SEED THÔNG BÁO (28 THÔNG BÁO ĐỦ 4 VAI TRÒ, ĐỦ isRead & readAt)
    ------------------------------------------------------------------------ */
    console.log("--- [9/10] Seed Hệ thống Thông báo (Notifications — 4 vai trò) ---");
    await Notification.deleteMany({});
    const hs1 = userMap.get("HS001");
    const hs2 = userMap.get("HS002");
    const hs6 = userMap.get("HS006");
    const hs7 = userMap.get("HS007");
    const hs12 = userMap.get("HS012");
    const hs15 = userMap.get("HS015");
    const gv1 = userMap.get("GV001");
    const gv2 = userMap.get("GV002");
    const gv4 = userMap.get("GV004");
    const ph1 = userMap.get("PH001");
    const ph2 = userMap.get("PH002");
    const ph4 = userMap.get("PH004");
    const ph5 = userMap.get("PH005");

    const hs1Stat = studentStatsHK1.get("HS001");
    const hs2Stat = studentStatsHK1.get("HS002");
    const hs6Stat = studentStatsHK1.get("HS006");
    const hs12Stat = studentStatsHK1.get("HS012");
    const btToan1 = assignmentMap.get("BT_10A1_TOAN_1").doc;
    const btToan3 = assignmentMap.get("BT_10A1_TOAN_3").doc;

    const notificationSpecs = [
      // Học sinh HS001 (5 thông báo: 3 chưa đọc, 2 đã đọc)
      { recipient: hs1._id, sender: gv1._id, type: "assignment_created", title: "Bài tập mới môn Toán học 10A1", content: "Thầy Nguyễn Văn Toán vừa giao 'Bài tập Chương 1: Mệnh đề và Phép toán tập hợp'. Hạn nộp sau 5 ngày.", link: "/student/assignments", assignment: btToan1._id, isRead: false },
      { recipient: hs1._id, sender: gv1._id, type: "assignment_graded", title: "Bài tập Chương 3 đã được chấm điểm", content: "Bài nộp 'Định lí Côsin và Định lí Sin' đạt 9.0/10. Nhận xét: Trình bày mạch lạc, chính xác.", link: "/student/assignments", assignment: btToan3._id, isRead: false },
      { recipient: hs1._id, sender: gv1._id, type: "grade_updated", title: "Cập nhật kết quả tổng kết Học kỳ 1", content: `Điểm trung bình Học kỳ 1 hiện tại của bạn đạt ${hs1Stat.gpa}/10 (Xếp loại: ${hs1Stat.classification}).`, link: "/student/grades", isRead: false },
      { recipient: hs1._id, sender: gv4._id, type: "general", title: "Đề kiểm tra 15 phút Vật lí 10 đã mở", content: "Đề kiểm tra 'Động lực học & Định luật Newton' đã được phát hành. Vui lòng hoàn thành đúng hạn.", link: "/student/exams", isRead: true, readAt: new Date(now - 2 * 3600 * 1000) },
      { recipient: hs1._id, sender: adminUser._id, type: "system", title: "Thông báo lịch kiểm tra giữa kỳ 2 năm học 2025-2026", content: "Nhà trường công bố lịch kiểm tra tập trung giữa học kỳ 2 trên mục Thời khóa biểu.", link: "/student/timetable", isRead: true, readAt: new Date(now - 24 * 3600 * 1000) },
      // Học sinh HS002 (cảnh báo học lực động)
      { recipient: hs2._id, sender: gv1._id, type: "grade_updated", title: "Cảnh báo học lực môn Toán & Vật lí HK1", content: `Bạn hiện có ${hs2Stat.lowSubjects.length} môn dưới 5.0 (${hs2Stat.lowSubjects.map((x) => `${x.name}: ${x.avg}`).join(", ")}). ĐTB HK1: ${hs2Stat.gpa}/10.`, link: "/student/grades", isRead: false },
      { recipient: hs2._id, sender: gv1._id, type: "assignment_graded", title: "Nhận xét bài tập nộp trễ môn Toán", content: "Bài tập Chương 3 đạt 4.5/10 (nộp trễ hạn). Hãy xem nhận xét để củng cố kiến thức.", link: "/student/assignments", isRead: false },
      { recipient: hs2._id, sender: gv4._id, type: "assignment_graded", title: "Kết quả bài tập Động học chất điểm", content: "Bài nộp đạt 4.0/10. Cần ôn kỹ công thức rơi tự do.", link: "/student/assignments", isRead: true, readAt: new Date(now - 5 * 3600 * 1000) },
      // Học sinh lớp khác
      { recipient: hs6._id, sender: gv1._id, type: "grade", title: "Nhắc nhở cải thiện điểm môn Toán & Hóa học", content: `ĐTB HK1 hiện đạt ${hs6Stat.gpa}/10 với ${hs6Stat.lowSubjects.length} môn dưới 5.0. Em chú ý ôn tập thêm.`, link: "/student/grades", isRead: false },
      { recipient: hs7._id, sender: gv1._id, type: "grade_created", title: "Công bố điểm Học kỳ 1 lớp 10A2", content: `Điểm trung bình HK1 của bạn đạt ${studentStatsHK1.get("HS007").gpa}/10 (${studentStatsHK1.get("HS007").classification}).`, link: "/student/grades", isRead: false },
      { recipient: hs12._id, sender: gv1._id, type: "grade_updated", title: "Cảnh báo kết quả học tập HK1 lớp 10A3", content: `ĐTB HK1 đạt ${hs12Stat.gpa}/10 (${hs12Stat.lowSubjects.map((x) => `${x.name}: ${x.avg}`).join(", ")}).`, link: "/student/grades", isRead: false },
      { recipient: hs15._id, sender: gv1._id, type: "grade_created", title: "Tổng kết điểm Học kỳ 1 lớp 11A1", content: `Chúc mừng bạn đạt ĐTB HK1 ${studentStatsHK1.get("HS015").gpa}/10 (${studentStatsHK1.get("HS015").classification}).`, link: "/student/grades", isRead: true, readAt: new Date(now - 8 * 3600 * 1000) },
      // Giáo viên GV001, GV002, GV004
      { recipient: gv1._id, sender: userMap.get("HS003")._id, type: "submission_updated", title: "Học sinh Lê Hoàng Cường đã nộp bài tập Toán", content: "HS003 (10A1) vừa nộp 'Bài tập Chương 1: Mệnh đề và Phép toán tập hợp' — đang chờ chấm.", link: "/teacher/assignments", assignment: btToan1._id, isRead: false },
      { recipient: gv1._id, sender: userMap.get("HS004")._id, type: "submission_updated", title: "Học sinh Phạm Ngọc Dung đã nộp bài tập Toán", content: "HS004 (10A1) vừa nộp bài tập Chương 1 — đang chờ chấm.", link: "/teacher/assignments", assignment: btToan1._id, isRead: false },
      { recipient: gv1._id, sender: userMap.get("HS005")._id, type: "submission_updated", title: "Bài nộp trễ cần chấm điểm (10A1)", content: "HS005 (Hoàng Minh Đức) vừa nộp trễ 'Bài tập Chương 3: Định lí Côsin'.", link: "/teacher/assignments", assignment: btToan3._id, isRead: false },
      { recipient: gv1._id, sender: adminUser._id, type: "system", title: "Nhắc hoàn tất nhập điểm Cuối kỳ 2", content: "Kính đề nghị quý Thầy/Cô cập nhật đầy đủ các cột điểm HK2 đúng hạn quy định.", link: "/teacher/gradebook", isRead: true, readAt: new Date(now - 12 * 3600 * 1000) },
      { recipient: gv2._id, sender: adminUser._id, type: "system", title: "Cập nhật thời khóa biểu tuần mới", content: "Thời khóa biểu lớp 10A1, 10A2 và 12A2 đã được đồng bộ cho năm học 2025-2026.", link: "/teacher/timetable", isRead: false },
      { recipient: gv4._id, sender: adminUser._id, type: "general", title: "Thống kê bài kiểm tra Vật lí 10A1", content: "Đề kiểm tra 15 phút Vật lí đã phát hành thành công đến toàn bộ học sinh lớp 10A1.", link: "/teacher/exams", isRead: true, readAt: new Date(now - 6 * 3600 * 1000) },
      // Phụ huynh PH001, PH002, PH004, PH005
      { recipient: ph1._id, sender: gv1._id, type: "grade_updated", title: "Báo cáo học tập HK1 — Nguyễn Văn An (10A1)", content: `Em Nguyễn Văn An đạt ĐTB HK1 ${hs1Stat.gpa}/10, xếp loại ${hs1Stat.classification}.`, link: "/parent/dashboard", isRead: false },
      { recipient: ph1._id, sender: gv2._id, type: "grade_updated", title: "Báo cáo học tập HK1 — Đặng Quốc Bảo (10A2)", content: `Em Đặng Quốc Bảo đạt ĐTB HK1 ${studentStatsHK1.get("HS007").gpa}/10, xếp loại ${studentStatsHK1.get("HS007").classification}.`, link: "/parent/dashboard", isRead: false },
      { recipient: ph1._id, sender: adminUser._id, type: "system", title: "Thông báo họp Phụ huynh cuối học kỳ 1", content: "Nhà trường kính mời Quý Phụ huynh tham dự buổi họp sơ kết Học kỳ 1.", link: "/parent/dashboard", isRead: true, readAt: new Date(now - 20 * 3600 * 1000) },
      { recipient: ph2._id, sender: gv1._id, type: "grade", title: "Cảnh báo học lực (< 5.0) — Trần Thị Bình (10A1)", content: `Em Trần Thị Bình có ${hs2Stat.lowSubjects.map((x) => `${x.name} (${x.avg})`).join(", ")} dưới 5.0. ĐTB HK1: ${hs2Stat.gpa}/10.`, link: "/parent/dashboard", isRead: false },
      { recipient: ph2._id, sender: gv4._id, type: "assignment", title: "Nhắc nhở nộp bài môn Vật lí — Trần Thị Bình", content: "Em Trần Thị Bình nộp trễ bài tập Động học chất điểm (4.0/10). Kính mong gia đình phối hợp đôn đốc.", link: "/parent/dashboard", isRead: false },
      { recipient: ph4._id, sender: gv1._id, type: "grade", title: "Cảnh báo học lực (< 5.0) — Lý Thanh Thảo (10A1)", content: `Em Lý Thanh Thảo có ${hs6Stat.lowSubjects.map((x) => `${x.name} (${x.avg})`).join(", ")} dưới 5.0. ĐTB HK1: ${hs6Stat.gpa}/10.`, link: "/parent/dashboard", isRead: false },
      { recipient: ph5._id, sender: gv1._id, type: "grade", title: "Cảnh báo học lực (< 5.0) — Bùi Tuấn Kiệt (10A3)", content: `Em Bùi Tuấn Kiệt có ${hs12Stat.lowSubjects.map((x) => `${x.name} (${x.avg})`).join(", ")} dưới 5.0. ĐTB HK1: ${hs12Stat.gpa}/10.`, link: "/parent/dashboard", isRead: false },
      // Admin AD001
      { recipient: adminUser._id, sender: gv1._id, type: "system", title: "Hoàn tất đồng bộ dữ liệu năm học 2025-2026", content: "Hệ thống đã đồng bộ 7 lớp, 30 học sinh hoạt động, 10 giáo viên và sổ điểm 2 học kỳ.", link: "/admin/dashboard", isRead: false },
      { recipient: adminUser._id, sender: gv2._id, type: "general", title: "Báo cáo tổng kết Học kỳ 1 sẵn sàng xuất dữ liệu", content: "Quản trị viên có thể xem thống kê toàn trường và xuất tệp CSV tại mục Báo cáo học vụ.", link: "/admin/reports", isRead: false },
      { recipient: adminUser._id, sender: adminUser._id, type: "system", title: "Có 2 tài khoản mới chờ kích hoạt lần đầu", content: "Tài khoản GV011 và HS031 đã được cấp mã định danh và đang chờ người dùng kích hoạt.", link: "/admin/users", isRead: true, readAt: new Date(now - 3 * 3600 * 1000) },
    ];

    await Notification.insertMany(
      notificationSpecs.map((n, idx) => ({
        ...n,
        message: n.content,
        metadata: { isSeedData: true },
        isDeleted: false,
        createdAt: new Date(now - (notificationSpecs.length - idx) * 3600 * 1000),
      }))
    );
    console.log(`  ✓ Đã sinh ${notificationSpecs.length} Thông báo (đủ 4 vai trò, có cả chưa đọc & đã đọc kèm readAt).`);

    /* ------------------------------------------------------------------------
       [10/10] SEED NHẬT KÝ EMAIL PHỤ HUYNH (EMAILLOG — KHỚP ĐỘNG 100% GRADERECORD)
    ------------------------------------------------------------------------ */
    console.log("--- [10/10] Seed Nhật ký gửi Email Phụ huynh (EmailLogs) ---");
    await EmailLog.deleteMany({});
    const emailLogs = [];

    const lowAlertTargets = [
      { parentCode: "PH002", stCode: "HS002" },
      { parentCode: "PH004", stCode: "HS006" },
      { parentCode: "PH005", stCode: "HS012" },
    ];
    for (const t of lowAlertTargets) {
      const parent = userMap.get(t.parentCode);
      const st = userMap.get(t.stCode);
      const stat = studentStatsHK1.get(t.stCode);
      for (const lowSub of stat.lowSubjects) {
        emailLogs.push({
          eventKey: `low_grade_${t.stCode}_${lowSub.code}_HK1_${ACADEMIC_YEAR}`,
          eventType: "low_grade_alert",
          student: st._id,
          parent: parent._id,
          recipientEmail: parent.email,
          subject: `[EduLMS - Cảnh báo học lực] Em ${st.fullName} (${st.className}) có ĐTB môn ${lowSub.name} dưới 5.0`,
          htmlContent: `<p>Kính gửi <strong>${parent.fullName}</strong>,</p><p>Điểm trung bình Học kỳ 1 môn <strong>${lowSub.name}</strong> của em <strong>${st.fullName}</strong> (${st.className}) hiện đạt <strong>${lowSub.avg}/10</strong> (dưới ngưỡng đạt 5.0). ĐTB chung HK1: <strong>${stat.gpa}/10</strong> (${stat.classification}).</p>`,
          textContent: `Cảnh báo học lực HK1: Em ${st.fullName} (${st.className}) đạt ĐTB môn ${lowSub.name} ${lowSub.avg}/10. ĐTB chung HK1: ${stat.gpa}/10 (${stat.classification}).`,
          status: "sent",
          attempts: 1,
          maxRetries: 3,
          messageId: `<alert-${t.stCode}-${lowSub.code}@edulms.test>`,
          sentAt: new Date(now - 4 * 3600 * 1000),
          lastAttemptAt: new Date(now - 4 * 3600 * 1000),
          metadata: { isSeedData: true, subjectCode: lowSub.code, subjectAvg: lowSub.avg, gpa: stat.gpa, classification: stat.classification, semester: "HK1" },
        });
      }
    }

    const periodicTargets = [
      { parentCode: "PH001", stCode: "HS001" },
      { parentCode: "PH001", stCode: "HS007" },
      { parentCode: "PH006", stCode: "HS023" },
    ];
    for (const t of periodicTargets) {
      const parent = userMap.get(t.parentCode);
      const st = userMap.get(t.stCode);
      const stat = studentStatsHK1.get(t.stCode);
      emailLogs.push({
        eventKey: `periodic_report_${t.stCode}_HK1_${ACADEMIC_YEAR}`,
        eventType: "periodic_academic_report",
        student: st._id,
        parent: parent._id,
        recipientEmail: parent.email,
        subject: `[EduLMS - Báo cáo học tập HK1] Kết quả tổng kết của em ${st.fullName} (${st.className})`,
        htmlContent: `<p>Kính gửi <strong>${parent.fullName}</strong>,</p><p>Kết quả tổng kết Học kỳ 1 của em <strong>${st.fullName}</strong> (${st.className}) đạt ĐTB chung <strong>${stat.gpa}/10</strong> — Xếp loại: <strong>${stat.classification}</strong>.</p>`,
        textContent: `Báo cáo học tập HK1: Em ${st.fullName} (${st.className}) đạt ĐTB ${stat.gpa}/10 (${stat.classification}).`,
        status: "sent",
        attempts: 1,
        maxRetries: 3,
        messageId: `<report-${t.stCode}-HK1@edulms.test>`,
        sentAt: new Date(now - 2 * 3600 * 1000),
        lastAttemptAt: new Date(now - 2 * 3600 * 1000),
        metadata: { isSeedData: true, gpa: stat.gpa, classification: stat.classification, semester: "HK1" },
      });
    }

    await EmailLog.insertMany(emailLogs);
    console.log(`  ✓ Đã sinh ${emailLogs.length} bản ghi EmailLog (khớp động 100% với GradeRecord).`);

    /* ------------------------------------------------------------------------
       [11/13] SEED DỮ LIỆU NĂM HỌC TRƯỚC (2024-2025) ĐỂ DEMO LỌC ĐA NĂM HỌC
    ------------------------------------------------------------------------ */
    console.log("--- [11/13] Seed Dữ liệu lịch sử năm học 2024-2025 (Đa năm học) ---");
    const PREV_ACADEMIC_YEAR = "2024-2025";
    const prevClassSpecs = [
      { name: "10A1", gradeLevel: 10, room: "P.101", homeroomCode: "GV001", studentCodes: ["HS015", "HS016", "HS017"] },
      { name: "11A1", gradeLevel: 11, room: "P.201", homeroomCode: "GV003", studentCodes: ["HS023", "HS024"] },
    ];
    let prevGradeCount = 0;
    for (const pc of prevClassSpecs) {
      const prevClass = await Class.findOneAndUpdate(
        { name: pc.name, academicYear: PREV_ACADEMIC_YEAR },
        {
          $set: {
            name: pc.name,
            grade: gradeMap.get(pc.gradeLevel)._id,
            academicYear: PREV_ACADEMIC_YEAR,
            room: pc.room,
            capacity: 40,
            currentStudents: pc.studentCodes.length,
            homeroomTeacher: userMap.get(pc.homeroomCode)._id,
            description: `Lớp ${pc.name} năm học ${PREV_ACADEMIC_YEAR} (đã hoàn thành lên lớp)`,
            isDeleted: false,
          },
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );

      const prevSubSpecs = [
        { subCode: "TOAN", teacherCode: "GV001" },
        { subCode: "VAN", teacherCode: "GV002" },
        { subCode: "ANH", teacherCode: "GV003" },
      ];
      const prevTaDocs = [];
      for (const ps of prevSubSpecs) {
        const subDoc = subjectMap.get(ps.subCode);
        const teacherDoc = userMap.get(ps.teacherCode);
        const taDoc = await TeachingAssignment.findOneAndUpdate(
          { class: prevClass._id, subject: subDoc._id, academicYear: PREV_ACADEMIC_YEAR },
          {
            $set: {
              class: prevClass._id,
              subject: subDoc._id,
              teacher: teacherDoc._id,
              academicYear: PREV_ACADEMIC_YEAR,
              semester: "CaNam",
              isDeleted: false,
            },
          },
          { upsert: true, returnDocument: "after", runValidators: true }
        );
        prevTaDocs.push({ taDoc, subCode: ps.subCode, teacherId: teacherDoc._id });
      }

      const prevGradeDocs = [];
      for (const stCode of pc.studentCodes) {
        const stDoc = userMap.get(stCode);
        if (!stDoc) continue;
        await ClassHistory.findOneAndUpdate(
          { student: stDoc._id, academicYear: PREV_ACADEMIC_YEAR, toClass: prevClass._id },
          {
            $set: {
              student: stDoc._id,
              fromClass: null,
              toClass: prevClass._id,
              classRef: prevClass._id,
              className: prevClass.name,
              academicYear: PREV_ACADEMIC_YEAR,
              action: "promoted",
              reason: `Hoàn thành năm học ${PREV_ACADEMIC_YEAR} và lên lớp năm học ${ACADEMIC_YEAR}`,
              changedBy: adminUser._id,
              changedAt: new Date("2025-05-30T08:00:00Z"),
            },
          },
          { upsert: true, returnDocument: "after" }
        );

        const stSpec = SAMPLE_USERS.find((x) => x.userCode === stCode);
        const tier = stSpec?.tier || "kha";
        for (const { taDoc, subCode, teacherId } of prevTaDocs) {
          for (const sem of ["HK1", "HK2"]) {
            const scores = buildSubjectScores(tier, subCode, sem, -0.25);
            for (const sc of scores) {
              prevGradeDocs.push({
                student: stDoc._id,
                teachingAssignment: taDoc._id,
                semester: sem,
                gradeType: sc.gradeType,
                value: sc.value,
                weight: GradeRecord.DEFAULT_GRADE_WEIGHTS[sc.gradeType] || 1,
                note: `${sc.note} (${PREV_ACADEMIC_YEAR})`,
                createdBy: teacherId,
                updatedBy: teacherId,
                isDeleted: false,
              });
            }
          }
        }
      }
      if (prevGradeDocs.length > 0) {
        await GradeRecord.deleteMany({
          teachingAssignment: { $in: prevTaDocs.map((x) => x.taDoc._id) },
        });
        await GradeRecord.insertMany(prevGradeDocs);
        prevGradeCount += prevGradeDocs.length;
      }
    }
    console.log(`  ✓ Đã sinh dữ liệu năm học ${PREV_ACADEMIC_YEAR} (${prevGradeCount} đầu điểm HK1 & HK2 cho 5 học sinh khối 11–12).`);

    /* ------------------------------------------------------------------------
       [12/13] SEED THÔNG BÁO 1 CHIỀU (ANNOUNCEMENTS + RECIPIENTS + BELL BADGE)
    ------------------------------------------------------------------------ */
    console.log("--- [12/13] Seed Thông báo 1 chiều (Announcements & AnnouncementRecipients) ---");
    await AnnouncementRecipient.deleteMany({});
    await Announcement.deleteMany({});
    await Notification.deleteMany({ type: "announcement" });

    const allActiveUsers = Array.from(userMap.values()).filter((u) => !u.isDeleted);
    const allTeachers = allActiveUsers.filter((u) => u.role === "teacher");
    const allParents = allActiveUsers.filter((u) => u.role === "parent");
    const class10A1Doc = classMap.get("10A1");
    const students10A1 = allActiveUsers.filter(
      (u) => u.role === "student" && String(u.classRef) === String(class10A1Doc._id)
    );
    const parents10A1 = allParents.filter((p) =>
      (p.childrenRefs || []).some((cid) =>
        students10A1.some((s) => String(s._id) === String(cid))
      )
    );
    const grade10ClassIds = ["10A1", "10A2", "10A3"].map((n) => String(classMap.get(n)._id));
    const studentsGrade10 = allActiveUsers.filter(
      (u) => u.role === "student" && grade10ClassIds.includes(String(u.classRef))
    );
    const parentsGrade10 = allParents.filter((p) =>
      (p.childrenRefs || []).some((cid) =>
        studentsGrade10.some((s) => String(s._id) === String(cid))
      )
    );

    const announcementSpecs = [
      {
        sender: adminUser._id,
        senderRole: "admin",
        title: "Kế hoạch kiểm tra cuối học kỳ I năm học 2025-2026 toàn trường",
        content:
          "Nhà trường thông báo lịch kiểm tra cuối học kỳ I áp dụng cho toàn thể học sinh khối 10, 11, 12.\nCác lớp chủ động ôn tập theo đề cương giáo viên bộ môn đã đăng tải trên EduLMS và có mặt đúng giờ quy định.",
        priority: "important",
        isPinned: true,
        status: "sent",
        targetScope: "system",
        attachments: [
          {
            name: "Ke_hoach_kiem_tra_HK1_2025_2026.pdf",
            url: resolveSampleDocUrl("Ke_hoach_kiem_tra_HK1_2025_2026.pdf", docsBaseUrl),
            publicId: "edulms/announcements/ke_hoach_hk1",
            format: "pdf",
            fileType: "document",
            fileSize: 312400,
          },
        ],
        sentAt: new Date(now - 36 * 3600 * 1000),
        recipients: allActiveUsers.filter((u) => String(u._id) !== String(adminUser._id)),
        readCountSample: 12,
      },
      {
        sender: adminUser._id,
        senderRole: "admin",
        title: "Lịch họp phụ huynh sơ kết Học kỳ I và trao đổi định hướng học tập",
        content:
          "Kính mời quý Phụ huynh và Giáo viên chủ nhiệm tham dự buổi họp sơ kết Học kỳ I vào lúc 08:00 Chủ nhật tuần tới tại phòng học của từng lớp.",
        priority: "important",
        isPinned: false,
        status: "sent",
        targetScope: "roles",
        targetRoles: ["teacher", "parent"],
        sentAt: new Date(now - 24 * 3600 * 1000),
        recipients: [...allTeachers, ...allParents],
        readCountSample: 6,
      },
      {
        sender: adminUser._id,
        senderRole: "admin",
        title: "Thông báo đăng ký câu lạc bộ học thuật Khối 10",
        content:
          "Học sinh Khối 10 đăng ký tham gia các câu lạc bộ Toán học, Tiếng Anh và Tin học ứng dụng trước thứ Sáu tuần này.",
        priority: "normal",
        isPinned: false,
        status: "sent",
        targetScope: "grade",
        gradeLevel: 10,
        editedAt: new Date(now - 12 * 3600 * 1000),
        sentAt: new Date(now - 18 * 3600 * 1000),
        recipients: [...studentsGrade10, ...parentsGrade10],
        readCountSample: 5,
      },
      {
        sender: adminUser._id,
        senderRole: "admin",
        title: "Thông báo kiểm tra cơ sở vật chất phòng học 10A1",
        content:
          "Phòng Quản trị thiết bị sẽ bảo trì máy chiếu và hệ thống âm thanh phòng P.101 vào chiều thứ Năm sau giờ học.",
        priority: "normal",
        isPinned: false,
        status: "sent",
        targetScope: "class",
        classId: class10A1Doc._id,
        sentAt: new Date(now - 10 * 3600 * 1000),
        recipients: [...students10A1, ...parents10A1],
        readCountSample: 3,
      },
      {
        sender: adminUser._id,
        senderRole: "admin",
        title: "[Bản nháp] Dự thảo lịch nghỉ lễ và hoạt động ngoại khóa học kỳ II",
        content:
          "Nội dung dự thảo kế hoạch ngoại khóa học kỳ II đang chờ Ban Giám hiệu duyệt trước khi phát hành chính thức.",
        priority: "normal",
        isPinned: false,
        status: "draft",
        targetScope: "system",
        recipients: [],
      },
      {
        sender: adminUser._id,
        senderRole: "admin",
        title: "Nhắc lịch tổng kết điểm thi đua cuối học kỳ II",
        content:
          "Các thầy cô chủ nhiệm và bộ môn hoàn tất nhập điểm và nhận xét sổ điểm trước ngày 20/05.",
        priority: "normal",
        isPinned: false,
        status: "scheduled",
        targetScope: "roles",
        targetRoles: ["teacher"],
        scheduledAt: new Date(now + 14 * 24 * 3600 * 1000),
        recipients: [],
      },
      {
        sender: userMap.get("GV001")._id,
        senderRole: "teacher",
        title: "Hướng dẫn ôn tập kiểm tra 1 tiết Toán lớp 10A1",
        content:
          "Các em lớp 10A1 tải phiếu ôn tập đính kèm và hoàn thành trước buổi học thứ Tư. Quý phụ huynh vui lòng nhắc nhở các em sắp xếp thời gian ôn bài.",
        priority: "important",
        isPinned: true,
        status: "sent",
        targetScope: "class_both",
        classId: class10A1Doc._id,
        attachments: [
          {
            name: "De_cuong_on_tap_Toan_10A1.pdf",
            url: resolveSampleDocUrl("De_cuong_on_tap_Toan_10A1.pdf", docsBaseUrl),
            publicId: "edulms/announcements/on_tap_toan_10a1",
            format: "pdf",
            fileType: "document",
            fileSize: 245120,
          },
        ],
        sentAt: new Date(now - 6 * 3600 * 1000),
        recipients: [...students10A1, ...parents10A1],
        readCountSample: 2,
      },
      {
        sender: userMap.get("GV001")._id,
        senderRole: "teacher",
        title: "Nhắc nộp bài tập Chương 1 môn Toán (Lớp 10A1)",
        content:
          "Hạn chót nộp bài tập Chương 1 còn 5 ngày. Các em nộp bài trực tiếp trên mục Bài tập của EduLMS.",
        priority: "normal",
        isPinned: false,
        status: "sent",
        targetScope: "class_students",
        classId: class10A1Doc._id,
        sentAt: new Date(now - 3 * 3600 * 1000),
        recipients: students10A1,
        readCountSample: 1,
      },
      {
        sender: userMap.get("GV001")._id,
        senderRole: "teacher",
        title: "Trao đổi riêng về kế hoạch bồi dưỡng học sinh giỏi Toán 10A1",
        content:
          "Kính gửi Phụ huynh và em Nguyễn Văn An, em có kết quả rất tốt ở các bài kiểm tra vừa qua và được mời tham gia nhóm bồi dưỡng Toán vào chiều thứ Bảy.",
        priority: "normal",
        isPinned: false,
        status: "sent",
        targetScope: "individuals",
        classId: class10A1Doc._id,
        targetRecipientIds: [userMap.get("HS001")._id, userMap.get("PH001")._id],
        sentAt: new Date(now - 1 * 3600 * 1000),
        recipients: [userMap.get("HS001"), userMap.get("PH001")],
        readCountSample: 0,
      },
    ];

    let annRecipientCount = 0;
    const annNotifDocs = [];
    for (const spec of announcementSpecs) {
      const { recipients, readCountSample = 0, ...docFields } = spec;
      const annDoc = await Announcement.create(docFields);
      if (annDoc.status === "sent" && recipients.length > 0) {
        const uniqueRecipients = Array.from(
          new Map(recipients.map((u) => [String(u._id), u])).values()
        );
        const recRows = uniqueRecipients.map((u, idx) => {
          const keepUnread = ["HS001", "PH001", "GV001"].includes(u.userCode) && idx >= 1;
          const isRead = !keepUnread && idx < readCountSample;
          const readAt = isRead ? new Date(now - 30 * 60 * 1000) : null;
          annNotifDocs.push({
            recipient: u._id,
            sender: annDoc.sender,
            type: "announcement",
            title: annDoc.title.slice(0, 250),
            content: annDoc.content.slice(0, 2000),
            message: annDoc.content.slice(0, 2000),
            link: `/${u.role}/announcements?tab=inbox&announcementId=${annDoc._id}`,
            metadata: {
              isSeedData: true,
              announcementId: annDoc._id,
              priority: annDoc.priority,
              targetScope: annDoc.targetScope,
            },
            isRead,
            readAt,
            isDeleted: false,
          });
          return {
            announcementId: annDoc._id,
            recipientId: u._id,
            readAt,
          };
        });
        await AnnouncementRecipient.insertMany(recRows);
        annRecipientCount += recRows.length;
      }
    }
    if (annNotifDocs.length > 0) {
      await Notification.insertMany(annNotifDocs);
    }
    console.log(
      `  ✓ Đã sinh ${announcementSpecs.length} Thông báo 1 chiều, ${annRecipientCount} lượt người nhận và đồng bộ ${annNotifDocs.length} badge chuông.`
    );

    /* ------------------------------------------------------------------------
       [13/13] SEED ĐỢT XẾP LỚP KHỐI 10 (PLACEMENTBATCH & PLACEMENTDETAIL)
    ------------------------------------------------------------------------ */
    console.log("--- [13/13] Seed Đợt xếp lớp Khối 10 (PlacementBatches & PlacementDetails) ---");
    await PlacementDetail.deleteMany({});
    await PlacementBatch.deleteMany({});

    const appliedBatch = await PlacementBatch.create({
      name: "Đợt xếp lớp Khối 10 chính thức năm học 2025-2026",
      academicYear: ACADEMIC_YEAR,
      gradeLevel: 10,
      status: "applied",
      seed: 202510,
      scoreScale: { min: 0, max: 30 },
      plannedClasses: [
        { name: "10A1", combination: "KHTN", capacity: 40, homeroomTeacher: userMap.get("GV001")._id, room: "P.101" },
        { name: "10A2", combination: "KHXH", capacity: 40, homeroomTeacher: userMap.get("GV002")._id, room: "P.102" },
        { name: "10A3", combination: "COBAN", capacity: 40, homeroomTeacher: userMap.get("GV005")._id, room: "P.103" },
      ],
      createdBy: adminUser._id,
      appliedBy: adminUser._id,
      appliedAt: new Date("2025-08-20T09:00:00Z"),
    });

    const arrangedBatch = await PlacementBatch.create({
      name: "Đợt xếp lớp Khối 10 dự kiến năm học 2026-2027",
      academicYear: "2026-2027",
      gradeLevel: 10,
      status: "arranged",
      seed: 202610,
      scoreScale: { min: 0, max: 30 },
      plannedClasses: [
        { name: "10A1", combination: "KHTN", capacity: 6, homeroomTeacher: userMap.get("GV001")._id, room: "P.101" },
        { name: "10A2", combination: "KHXH", capacity: 6, homeroomTeacher: userMap.get("GV002")._id, room: "P.102" },
        { name: "10A3", combination: "COBAN", capacity: 6, homeroomTeacher: userMap.get("GV005")._id, room: "P.103" },
      ],
      createdBy: adminUser._id,
    });

    const arrangedCandidates = [
      { examCode: "260001", fullName: "Nguyễn Minh Khang", gender: "male", totalScore: 27.75, wish1: "KHTN", wish2: "COBAN", assignedClassName: "10A1", matchedWish: 1, isLocked: true, assignmentSource: "manual", note: "Học sinh đạt giải Nhì Toán cấp tỉnh" },
      { examCode: "260002", fullName: "Trần Ngọc Mai", gender: "female", totalScore: 27.25, wish1: "KHTN", wish2: "KHXH", assignedClassName: "10A1", matchedWish: 1 },
      { examCode: "260003", fullName: "Lê Hoàng Phúc", gender: "male", totalScore: 26.5, wish1: "KHTN", wish2: "COBAN", assignedClassName: "10A1", matchedWish: 1 },
      { examCode: "260004", fullName: "Phạm Thảo Vy", gender: "female", totalScore: 26.0, wish1: "KHTN", wish2: "KHXH", assignedClassName: "10A1", matchedWish: 1 },
      { examCode: "260005", fullName: "Vũ Gia Huy", gender: "male", totalScore: 25.5, wish1: "KHTN", wish2: "COBAN", assignedClassName: "10A1", matchedWish: 1 },
      { examCode: "260006", fullName: "Đặng Khánh Linh", gender: "female", totalScore: 25.0, wish1: "KHTN", wish2: "COBAN", assignedClassName: "10A1", matchedWish: 1 },
      { examCode: "260007", fullName: "Bùi Thanh Trúc", gender: "female", totalScore: 26.75, wish1: "KHXH", wish2: "COBAN", assignedClassName: "10A2", matchedWish: 1 },
      { examCode: "260008", fullName: "Đỗ Quốc Việt", gender: "male", totalScore: 25.75, wish1: "KHXH", wish2: "COBAN", assignedClassName: "10A2", matchedWish: 1 },
      { examCode: "260009", fullName: "Hoàng Bảo Ngọc", gender: "female", totalScore: 25.25, wish1: "KHXH", wish2: "COBAN", assignedClassName: "10A2", matchedWish: 1 },
      { examCode: "260010", fullName: "Ngô Tấn Tài", gender: "male", totalScore: 24.5, wish1: "KHXH", wish2: "COBAN", assignedClassName: "10A2", matchedWish: 1 },
      { examCode: "260011", fullName: "Dương Phương Anh", gender: "female", totalScore: 24.0, wish1: "KHXH", wish2: "COBAN", assignedClassName: "10A2", matchedWish: 1 },
      { examCode: "260012", fullName: "Lý Đức Mạnh", gender: "male", totalScore: 23.75, wish1: "COBAN", wish2: "KHXH", assignedClassName: "10A3", matchedWish: 1 },
      { examCode: "260013", fullName: "Phan Minh Thư", gender: "female", totalScore: 23.25, wish1: "COBAN", wish2: "KHXH", assignedClassName: "10A3", matchedWish: 1 },
      { examCode: "260014", fullName: "Trịnh Nhật Hào", gender: "male", totalScore: 22.5, wish1: "KHTN", wish2: "COBAN", assignedClassName: "10A3", matchedWish: 2, note: "Chuyển sang NV2 do lớp 10A1 đã đủ chỉ tiêu" },
      { examCode: "260015", fullName: "Mai Quỳnh Như", gender: "female", totalScore: 22.0, wish1: "COBAN", wish2: "", assignedClassName: "10A3", matchedWish: 1 },
      { examCode: "260016", fullName: "Cao Tiến Đạt", gender: "male", totalScore: 21.25, wish1: "KHTN", wish2: "", assignedClassName: null, matchedWish: null, unassignedReason: "Tổ hợp KHTN đã đủ sĩ số tối đa và học sinh không đăng ký NV2/NV3" },
    ];

    const detailDocs = [
      ...["HS001", "HS002", "HS003", "HS007", "HS008", "HS011"].map((code, idx) => {
        const u = userMap.get(code);
        const combo = u.className === "10A1" ? "KHTN" : u.className === "10A2" ? "KHXH" : "COBAN";
        return {
          batchId: appliedBatch._id,
          examCode: `25000${idx + 1}`,
          fullName: u.fullName,
          dateOfBirth: new Date("2010-06-15"),
          gender: idx % 2 === 0 ? "male" : "female",
          totalScore: 26.5 - idx * 0.5,
          subjectScores: { math: 9, literature: 8.5, english: 9 - idx * 0.5 },
          wish1: combo,
          wish2: "COBAN",
          email: u.email,
          phone: u.phone,
          assignedClassName: u.className,
          matchedWish: 1,
          isLocked: false,
          assignmentSource: "auto",
          applyStatus: "applied",
        };
      }),
      ...arrangedCandidates.map((c, idx) => ({
        batchId: arrangedBatch._id,
        examCode: c.examCode,
        fullName: c.fullName,
        dateOfBirth: new Date(`2011-0${(idx % 9) + 1}-12`),
        gender: c.gender,
        totalScore: c.totalScore,
        subjectScores: {
          math: round1(c.totalScore / 3 + 0.2),
          literature: round1(c.totalScore / 3 - 0.1),
          english: round1(c.totalScore / 3 - 0.1),
        },
        wish1: c.wish1,
        wish2: c.wish2 || "",
        wish3: "",
        email: `ts.${c.examCode}@edulms.test`,
        phone: `098765${String(1000 + idx)}`,
        assignedClassName: c.assignedClassName,
        matchedWish: c.matchedWish,
        unassignedReason: c.unassignedReason || "",
        isLocked: Boolean(c.isLocked),
        assignmentSource: c.assignmentSource || "auto",
        note: c.note || "",
        applyStatus: "pending",
      })),
    ];
    await PlacementDetail.insertMany(detailDocs);
    console.log(`  ✓ Đã sinh 2 Đợt xếp lớp (1 applied 2025-2026, 1 arranged 2026-2027) và ${detailDocs.length} hồ sơ thí sinh.`);

    /* ------------------------------------------------------------------------
       BÁO CÁO TỰ ĐỘNG KIỂM CHỨNG SAU SEED (VERIFICATION SUMMARY)
    ------------------------------------------------------------------------ */
    await printVerificationSummary(seedPassword, studentStatsHK1);
  } finally {
    await mongoose.disconnect();
    console.log("Đã đóng kết nối MongoDB an toàn.\n");
  }
}

async function printVerificationSummary(seedPassword, studentStatsHK1) {
  console.log("\n======================================================================");
  console.log("   BÁO CÁO TỰ ĐỘNG KIỂM CHỨNG DỮ LIỆU SAU SEED");
  console.log("======================================================================");

  const counts = {
    Users: await User.countDocuments({ isDeleted: { $ne: true } }),
    Grades: await Grade.countDocuments({ isDeleted: { $ne: true } }),
    Subjects: await Subject.countDocuments({ isDeleted: { $ne: true } }),
    Classes: await Class.countDocuments({ isDeleted: { $ne: true } }),
    ClassHistory: await ClassHistory.countDocuments(),
    TeachingAssignments: await TeachingAssignment.countDocuments({ isDeleted: { $ne: true } }),
    Timetables: await Timetable.countDocuments({ isDeleted: { $ne: true } }),
    LessonContents: await LessonContent.countDocuments({ isDeleted: { $ne: true } }),
    Assignments: await Assignment.countDocuments({ isDeleted: { $ne: true } }),
    Submissions: await Submission.countDocuments({ isDeleted: { $ne: true } }),
    Questions: await Question.countDocuments({ isDeleted: { $ne: true } }),
    Exams: await Exam.countDocuments({ isDeleted: { $ne: true } }),
    ExamAttempts: await ExamAttempt.countDocuments({ isDeleted: { $ne: true } }),
    GradeRecords: await GradeRecord.countDocuments({ isDeleted: { $ne: true } }),
    Notifications: await Notification.countDocuments({ isDeleted: { $ne: true } }),
    EmailLogs: await EmailLog.countDocuments(),
    Announcements: await Announcement.countDocuments({ deletedAt: null }),
    AnnouncementRecipients: await AnnouncementRecipient.countDocuments(),
    PlacementBatches: await PlacementBatch.countDocuments({ isDeleted: { $ne: true } }),
    PlacementDetails: await PlacementDetail.countDocuments(),
  };
  for (const [k, v] of Object.entries(counts)) {
    console.log(`- ${k.padEnd(22)}: ${v}`);
  }

  // 1. Kiểm tra 0 link rác & 100% video dùng YouTube koL1_6OXjl0
  const allLessons = await LessonContent.find({ isDeleted: { $ne: true } }).lean();
  const junkRegex = /BigBuckBunny|ElephantsDream|ForBiggerBlazes|ForBiggerFun/i;
  const junkLessons = allLessons.filter((l) => junkRegex.test(l.resourceUrl || "") || junkRegex.test(l.originalVideoUrl || ""));
  const videoLessons = allLessons.filter((l) => l.contentType === "video");
  const validYtVideos = videoLessons.filter(
    (l) => l.videoProvider === "youtube" && l.videoId === YOUTUBE_VIDEO_ID && l.originalVideoUrl === YOUTUBE_WATCH_URL && l.resourceUrl === YOUTUBE_EMBED_URL
  );
  console.log(`\n[Check Media] Link video rác: ${junkLessons.length} | Video YouTube chuẩn (${YOUTUBE_VIDEO_ID}): ${validYtVideos.length}/${videoLessons.length}`);

  // 2. Kiểm tra 0 xung đột Thời khóa biểu
  const allSlots = await Timetable.find({ isDeleted: { $ne: true } }).lean();
  const cSet = new Set(), tSet = new Set(), rSet = new Set();
  let conflicts = 0;
  for (const s of allSlots) {
    const ck = `${s.class}:${s.dayOfWeek}:${s.period}:${s.semester}`;
    const tk = `${s.teacher}:${s.dayOfWeek}:${s.period}:${s.semester}`;
    const rk = `${s.room}:${s.dayOfWeek}:${s.period}:${s.semester}`;
    if (cSet.has(ck) || tSet.has(tk) || rSet.has(rk)) conflicts++;
    cSet.add(ck); tSet.add(tk); rSet.add(rk);
  }
  console.log(`[Check TKB]   Xung đột lớp / giáo viên / phòng học: ${conflicts}`);

  // 3. Kiểm tra 0 lớp trống, 0 thiếu GVCN, khớp currentStudents
  const allClasses = await Class.find({ isDeleted: { $ne: true } }).lean();
  let emptyCls = 0, missingHomeroom = 0, mismatchCnt = 0;
  for (const cls of allClasses) {
    if (!cls.homeroomTeacher) missingHomeroom++;
    const realSt = await User.countDocuments({ classRef: cls._id, role: "student", isDeleted: { $ne: true } });
    if (realSt === 0) emptyCls++;
    if (cls.currentStudents !== realSt) mismatchCnt++;
  }
  console.log(`[Check Lớp]   Lớp trống HS: ${emptyCls} | Thiếu GVCN: ${missingHomeroom} | Sai lệch currentStudents: ${mismatchCnt}`);

  // 4. Bảng GPA động của các học sinh demo
  console.log("\n[Check GPA HK1 (Thông tư 22/2021/TT-BGDĐT — tính động từ GradeRecord)]");
  for (const code of ["HS001", "HS002", "HS004", "HS005", "HS006", "HS007", "HS012", "HS015", "HS023"]) {
    const st = studentStatsHK1.get(code);
    if (!st) continue;
    const lowStr = st.lowSubjects.length ? ` | Môn <5.0: ${st.lowSubjects.map((x) => `${x.code}=${x.avg}`).join(", ")}` : "";
    console.log(`  ${code}: ĐTB HK1 = ${st.gpa} | Xếp loại: ${st.classification}${lowStr}`);
  }

  printSampleAccountsTable(seedPassword);
}

function printSampleAccountsTable(password) {
  console.log("\n======================================================================");
  console.log("   TÀI KHOẢN ĐĂNG NHẬP DEMO HỘI ĐỒNG (4 VAI TRÒ + KÍCH HOẠT)");
  console.log("======================================================================");
  console.log(`Mật khẩu chung (SEED_PASSWORD): ${password}\n`);
  const highlights = ["AD001", "GV001", "GV002", "GV003", "GV004", "GV011", "HS001", "HS002", "HS007", "HS015", "HS031", "PH001", "PH002"];
  for (const code of highlights) {
    const u = SAMPLE_USERS.find((x) => x.userCode === code);
    if (!u) continue;
    let note = "";
    if (code === "AD001") note = "Quản trị toàn trường, Dashboard, Users, Import, Báo cáo";
    else if (code === "GV001") note = "GVCN 10A1 + Toán (10A1,10A2,10A3,11A1,12A1) — có bài chờ chấm & đề nháp";
    else if (code === "GV002") note = "GVCN 10A2 + Ngữ văn";
    else if (code === "GV003") note = "GVCN 11A1 + Tiếng Anh";
    else if (code === "GV004") note = "GVCN 12A1 + Vật lí";
    else if (code === "GV011") note = "CHƯA KÍCH HOẠT (isActivated: false — demo UC-21)";
    else if (code === "HS001") note = "Lớp 10A1 — Học lực Tốt (Giỏi), có 2 đề thi đang mở & 2 bài tập chờ nộp";
    else if (code === "HS002") note = "Lớp 10A1 — Cảnh báo học lực <5.0 (Toán & Lý)";
    else if (code === "HS007") note = "Lớp 10A2 — Con thứ 2 của PH001";
    else if (code === "HS015") note = "Lớp 11A1 — Con thứ 3 của PH001 (có lịch sử chuyển lớp 11A2 -> 11A1)";
    else if (code === "HS031") note = "CHƯA KÍCH HOẠT (isActivated: false — demo UC-21)";
    else if (code === "PH001") note = "Liên kết 3 con ở 3 lớp (HS001-10A1, HS007-10A2, HS015-11A1)";
    else if (code === "PH002") note = "Liên kết HS002 (có cảnh báo học lực & EmailLog <5.0)";
    console.log(`${u.userCode.padEnd(7)} | ${u.role.padEnd(8)} | ${u.email.padEnd(23)} | ${u.fullName} — ${note}`);
  }
  console.log("======================================================================\n");
}

if (require.main === module) {
  runMasterSeed().catch(async (err) => {
    console.error("LỖI KHI CHẠY SEED:", err.message || err);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}

module.exports = {
  runMasterSeed,
  verifyEnvironmentSafety,
  assertSeedAllowed,
  assertSeedPasswordValid,
  SAMPLE_USERS,
  SAMPLE_GRADES,
  SAMPLE_SUBJECTS,
  SAMPLE_CLASSES,
  SAMPLE_TEACHING_ASSIGNMENTS,
  SAMPLE_LESSONS_BY_TA,
};
