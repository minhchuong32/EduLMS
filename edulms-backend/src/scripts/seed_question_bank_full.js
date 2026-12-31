require("dotenv").config();
const mongoose = require("mongoose");
const Question = require("../models/Question");
const Subject = require("../models/Subject");
const User = require("../models/User");

/**
 * Ngân hàng câu hỏi mẫu đầy đủ 7 dạng, gắn ĐÚNG mã môn học (subjectCode):
 * TOAN, VAN, ANH, LY, HOA, SINH, SU, DIA, TIN, GDKTPL
 *
 * 7 dạng câu hỏi:
 * - single_choice, multiple_choice, true_false, short_answer, essay, matching, ordering
 */
const FULL_SAMPLE_QUESTIONS = [
  // ==================== TOÁN HỌC (TOAN) ====================
  {
    subjectCode: "TOAN",
    type: "single_choice",
    chapter: "Chương 1: Phương trình",
    difficulty: "thong_hieu",
    points: 1,
    content: "Nghiệm của phương trình bậc nhất 3x - 9 = 0 là bao nhiêu?",
    options: ["x = -3", "x = 0", "x = 3", "x = 9"],
    correctIndex: 2,
    explanation: "3x - 9 = 0 => 3x = 9 => x = 3.",
  },
  {
    subjectCode: "TOAN",
    type: "single_choice",
    chapter: "Chương 2: Hình học",
    difficulty: "thong_hieu",
    points: 1,
    content: "Diện tích hình chữ nhật có chiều dài 8cm và chiều rộng 5cm là:",
    options: ["13 cm²", "26 cm²", "40 cm²", "80 cm²"],
    correctIndex: 2,
    explanation: "Diện tích = dài × rộng = 8 × 5 = 40 cm².",
  },
  {
    subjectCode: "TOAN",
    type: "single_choice",
    chapter: "Chương 2: Hình học",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Trong một tam giác vuông có hai cạnh góc vuông là 6cm và 8cm, độ dài cạnh huyền là:",
    options: ["9 cm", "10 cm", "12 cm", "14 cm"],
    correctIndex: 1,
    explanation: "Theo định lý Pythagoras: c = √(6² + 8²) = √(36 + 64) = √100 = 10 cm.",
  },
  {
    subjectCode: "TOAN",
    type: "multiple_choice",
    chapter: "Chương 1: Số học",
    difficulty: "nhan_biet",
    points: 1.5,
    content: "Chọn tất cả các số nguyên tố trong danh sách sau:",
    options: ["2", "4", "7", "9", "13"],
    correctIndices: [0, 2, 4],
    explanation: "2, 7, 13 là các số nguyên tố (chỉ chia hết cho 1 và chính nó).",
  },
  {
    subjectCode: "TOAN",
    type: "multiple_choice",
    chapter: "Chương 1: Số học",
    difficulty: "thong_hieu",
    points: 1.5,
    content: "Những số nào sau đây chia hết cho cả 2 và 3 (tức chia hết cho 6)?",
    options: ["12", "18", "20", "24", "25"],
    correctIndices: [0, 1, 3],
    explanation: "12, 18, 24 đều chia hết cho 6.",
  },
  {
    subjectCode: "TOAN",
    type: "multiple_choice",
    chapter: "Chương 1: Phương trình",
    difficulty: "thong_hieu",
    points: 1.5,
    content: "Các phương trình nào sau đây có nghiệm x = 2?",
    options: ["2x - 4 = 0", "x + 3 = 5", "x² = 9", "3x = 6"],
    correctIndices: [0, 1, 3],
    explanation: "Thay x = 2 vào từng phương trình, các phương trình 0, 1, 3 thỏa mãn.",
  },
  {
    subjectCode: "TOAN",
    type: "true_false",
    chapter: "Chương 1: Số học",
    difficulty: "thong_hieu",
    points: 1,
    content: "Mọi số tự nhiên chia hết cho 4 đều chia hết cho 2.",
    trueFalseAnswer: true,
    explanation: "Vì 4 = 2 × 2 nên nếu một số chia hết cho 4 thì chắc chắn chia hết cho 2.",
  },
  {
    subjectCode: "TOAN",
    type: "true_false",
    chapter: "Chương 1: Số học",
    difficulty: "thong_hieu",
    points: 1,
    content: "Số 1 là số nguyên tố nhỏ nhất.",
    trueFalseAnswer: false,
    explanation: "Số nguyên tố nhỏ nhất là 2. Số 1 không phải số nguyên tố cũng không phải hợp số.",
  },
  {
    subjectCode: "TOAN",
    type: "true_false",
    chapter: "Chương 2: Hình học",
    difficulty: "thong_hieu",
    points: 2,
    content: "Xét tính đúng/sai của các mệnh đề sau về hình học phẳng:",
    trueFalseStatements: [
      { text: "Tổng ba góc trong một tam giác luôn bằng 180°.", isTrue: true },
      { text: "Hình chữ nhật là một trường hợp đặc biệt của hình bình hành.", isTrue: true },
      { text: "Hình thoi luôn có bốn góc vuông.", isTrue: false },
      { text: "Đường chéo của hình vuông bằng nhau và vuông góc với nhau.", isTrue: true },
    ],
    explanation: "Hình thoi có bốn cạnh bằng nhau nhưng không nhất thiết có bốn góc vuông.",
  },
  {
    subjectCode: "TOAN",
    type: "short_answer",
    chapter: "Chương 1: Số học",
    difficulty: "nhan_biet",
    points: 1,
    content: "Kết quả của phép tính 25 + 17 là bao nhiêu?",
    shortAnswers: ["42"],
    explanation: "25 + 17 = 42.",
  },
  {
    subjectCode: "TOAN",
    type: "short_answer",
    chapter: "Chương 1: Phương trình",
    difficulty: "thong_hieu",
    points: 1.5,
    content: "Giải phương trình 2x + 6 = 0. Nhập giá trị của x:",
    shortAnswers: ["-3", "x=-3", "x = -3"],
    explanation: "2x = -6 => x = -3.",
  },
  {
    subjectCode: "TOAN",
    type: "short_answer",
    chapter: "Chương 2: Hình học",
    difficulty: "thong_hieu",
    points: 1.5,
    content: "Tính chu vi hình vuông có cạnh bằng 7 cm (chỉ nhập số hoặc kèm cm):",
    shortAnswers: ["28", "28 cm", "28cm"],
    explanation: "Chu vi = 4 × cạnh = 4 × 7 = 28 cm.",
  },
  {
    subjectCode: "TOAN",
    type: "short_answer",
    chapter: "Chương 3: Lũy thừa",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Tính giá trị của biểu thức 2³ + 3²:",
    shortAnswers: ["17"],
    explanation: "2³ = 8, 3² = 9, tổng = 8 + 9 = 17.",
  },
  {
    subjectCode: "TOAN",
    type: "matching",
    chapter: "Chương 2: Hình học",
    difficulty: "thong_hieu",
    points: 2,
    content: "Nối tên hình phẳng với công thức tính diện tích:",
    matchingPairs: [
      { left: "Hình chữ nhật (a, b)", right: "a × b" },
      { left: "Hình vuông (a)", right: "a²" },
      { left: "Hình tam giác (đáy a, cao h)", right: "(a × h) / 2" },
      { left: "Hình tròn (bán kính r)", right: "π × r²" },
    ],
    explanation: "Các công thức tính diện tích cơ bản trong hình học phẳng.",
  },
  {
    subjectCode: "TOAN",
    type: "ordering",
    chapter: "Chương 1: Số học",
    difficulty: "thong_hieu",
    points: 1.5,
    content: "Sắp xếp thứ tự ưu tiên thực hiện phép tính từ cao đến thấp:",
    orderingItems: [
      "Biểu thức trong ngoặc ()",
      "Lũy thừa và căn bậc",
      "Nhân và chia",
      "Cộng và trừ",
    ],
    explanation: "Thứ tự ưu tiên toán học chuẩn.",
  },

  // ==================== TIN HỌC (TIN) ====================
  {
    subjectCode: "TIN",
    type: "single_choice",
    chapter: "Chương 1: Hệ đếm",
    difficulty: "thong_hieu",
    points: 1,
    content: "Trong hệ nhị phân, số 101₂ tương đương với số nào trong hệ thập phân?",
    options: ["3", "5", "6", "7"],
    correctIndex: 1,
    explanation: "1×2² + 0×2¹ + 1×2⁰ = 4 + 0 + 1 = 5.",
  },
  {
    subjectCode: "TIN",
    type: "single_choice",
    chapter: "Chương 2: Mạng máy tính",
    difficulty: "van_dung",
    points: 1.5,
    content: "Giao thức nào được sử dụng để truyền tải trang web một cách bảo mật (mã hóa)?",
    options: ["HTTP", "FTP", "HTTPS", "SMTP"],
    correctIndex: 2,
    explanation: "HTTPS sử dụng TLS/SSL để mã hóa dữ liệu truyền tải giữa trình duyệt và máy chủ.",
  },
  {
    subjectCode: "TIN",
    type: "single_choice",
    chapter: "Chương 3: Thuật toán",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Độ phức tạp thời gian trung bình của thuật toán tìm kiếm nhị phân (Binary Search) là:",
    options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
    correctIndex: 1,
    explanation: "Mỗi bước tìm kiếm nhị phân giảm một nửa không gian tìm kiếm nên độ phức tạp là O(log n).",
  },
  {
    subjectCode: "TIN",
    type: "multiple_choice",
    chapter: "Chương 1: Phần cứng",
    difficulty: "nhan_biet",
    points: 1.5,
    content: "Những thiết bị nào sau đây là thiết bị đầu vào (Input Device) của máy tính?",
    options: ["Bàn phím", "Chuột", "Màn hình", "Micro", "Loa"],
    correctIndices: [0, 1, 3],
    explanation: "Bàn phím, chuột và micro là thiết bị nhập dữ liệu.",
  },
  {
    subjectCode: "TIN",
    type: "multiple_choice",
    chapter: "Chương 2: Lập trình Web",
    difficulty: "van_dung",
    points: 2,
    content: "Những ngôn ngữ nào sau đây thường được sử dụng trong phát triển web Frontend?",
    options: ["HTML", "CSS", "JavaScript", "PostgreSQL"],
    correctIndices: [0, 1, 2],
    explanation: "HTML, CSS, JavaScript là 3 công nghệ cốt lõi của Frontend.",
  },
  {
    subjectCode: "TIN",
    type: "multiple_choice",
    chapter: "Chương 3: Cơ sở dữ liệu",
    difficulty: "van_dung",
    points: 2,
    content: "Những đặc điểm nào đúng với cơ sở dữ liệu NoSQL (như MongoDB)?",
    options: [
      "Lưu trữ linh hoạt dạng document (JSON/BSON)",
      "Dễ dàng mở rộng theo chiều ngang (Horizontal Scaling)",
      "Bắt buộc mọi bản ghi cùng bảng phải có schema giống hệt nhau",
      "Hỗ trợ tốt cho dữ liệu phi cấu trúc hoặc bán cấu trúc",
    ],
    correctIndices: [0, 1, 3],
    explanation: "NoSQL có schema linh hoạt, không bắt buộc cố định như RDBMS.",
  },
  {
    subjectCode: "TIN",
    type: "multiple_choice",
    chapter: "Chương 3: Cơ sở dữ liệu",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Chọn các tính chất ACID trong giao dịch (Transaction) của cơ sở dữ liệu:",
    options: ["Atomicity", "Consistency", "Isolation", "Durability", "Availability"],
    correctIndices: [0, 1, 2, 3],
    explanation: "ACID là viết tắt của Atomicity, Consistency, Isolation, Durability.",
  },
  {
    subjectCode: "TIN",
    type: "multiple_choice",
    chapter: "Chương 3: Thuật toán",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Những thuật toán sắp xếp nào có độ phức tạp thời gian trung bình O(n log n)?",
    options: ["Merge Sort", "Quick Sort", "Bubble Sort", "Heap Sort"],
    correctIndices: [0, 1, 3],
    explanation: "Merge Sort, Quick Sort và Heap Sort có độ phức tạp trung bình O(n log n).",
  },
  {
    subjectCode: "TIN",
    type: "true_false",
    chapter: "Chương 2: Mạng máy tính",
    difficulty: "thong_hieu",
    points: 2,
    content: "Đánh giá tính đúng/sai của các phát biểu về mạng máy tính:",
    trueFalseStatements: [
      { text: "Địa chỉ IPv4 gồm 32 bit chia làm 4 octet.", isTrue: true },
      { text: "DNS dùng để phân giải tên miền thành địa chỉ IP.", isTrue: true },
      { text: "HTTP là giao thức luôn mã hóa dữ liệu đầu cuối.", isTrue: false },
      { text: "Switch hoạt động chủ yếu ở tầng Liên kết dữ liệu (Layer 2).", isTrue: true },
    ],
    explanation: "HTTP không mã hóa dữ liệu; HTTPS mới có mã hóa TLS/SSL.",
  },
  {
    subjectCode: "TIN",
    type: "true_false",
    chapter: "Chương 1: Phần cứng",
    difficulty: "van_dung",
    points: 2,
    content: "Đánh giá tính đúng/sai của các nhận định về bộ nhớ máy tính:",
    trueFalseStatements: [
      { text: "RAM là bộ nhớ khả biến (mất dữ liệu khi mất điện).", isTrue: true },
      { text: "SSD có tốc độ đọc/ghi thường nhanh hơn HDD.", isTrue: true },
      { text: "ROM dùng để lưu trữ tạm thời các ứng dụng đang chạy.", isTrue: false },
      { text: "Bộ nhớ Cache nằm gần CPU giúp tăng tốc độ truy xuất.", isTrue: true },
    ],
    explanation: "RAM lưu tạm ứng dụng đang chạy; ROM lưu chương trình khởi động cơ bản (BIOS/UEFI).",
  },
  {
    subjectCode: "TIN",
    type: "true_false",
    chapter: "Chương 3: Thuật toán",
    difficulty: "van_dung_cao",
    points: 1,
    content: "Mọi thuật toán đệ quy đều có thể chuyển đổi sang dạng lặp tương đương.",
    trueFalseAnswer: true,
    explanation: "Bằng cách sử dụng cấu trúc dữ liệu ngăn xếp (Stack), mọi đệ quy đều có thể khử đệ quy.",
  },
  {
    subjectCode: "TIN",
    type: "true_false",
    chapter: "Chương 4: An toàn thông tin",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Xét tính đúng/sai của các phát biểu về bảo mật ứng dụng web:",
    trueFalseStatements: [
      { text: "Sử dụng câu truy vấn tham số hóa (Parameterized Query) giúp phòng chống SQL Injection.", isTrue: true },
      { text: "Mã hóa mật khẩu bằng Base64 là phương pháp an toàn.", isTrue: false },
      { text: "Escape output HTML giúp giảm thiểu nguy cơ XSS.", isTrue: true },
      { text: "Cờ HttpOnly trên cookie ngăn JavaScript phía client đọc cookie đó.", isTrue: true },
    ],
    explanation: "Base64 chỉ là mã hóa biểu diễn, không phải băm mật khẩu an toàn (nên dùng bcrypt/Argon2).",
  },
  {
    subjectCode: "TIN",
    type: "short_answer",
    chapter: "Chương 2: Lập trình Web",
    difficulty: "van_dung",
    points: 1.5,
    content: "Tên viết tắt tiếng Anh của giao diện lập trình ứng dụng là gì?",
    shortAnswers: ["API", "api"],
    explanation: "API viết tắt của Application Programming Interface.",
  },
  {
    subjectCode: "TIN",
    type: "short_answer",
    chapter: "Chương 2: Mạng máy tính",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Cổng mặc định (default port) của giao thức HTTPS là bao nhiêu?",
    shortAnswers: ["443"],
    explanation: "HTTP mặc định dùng port 80, HTTPS mặc định dùng port 443.",
  },
  {
    subjectCode: "TIN",
    type: "essay",
    chapter: "Chương 4: An toàn thông tin",
    difficulty: "van_dung_cao",
    points: 3,
    content: "Trình bày nguyên lý hoạt động và lợi ích của việc sao lưu dữ liệu (Backup) theo quy tắc 3-2-1.",
    sampleAnswer:
      "Quy tắc 3-2-1 gồm: giữ 3 bản sao dữ liệu, lưu trên 2 loại phương tiện lưu trữ khác nhau, và có ít nhất 1 bản lưu trữ ở nơi khác (offsite/cloud). Giúp giảm rủi ro mất dữ liệu do hỏng ổ cứng, mã độc hoặc thiên tai.",
    explanation: "Giải thích chính xác ý nghĩa 3, 2, 1 và lợi ích thực tế.",
  },
  {
    subjectCode: "TIN",
    type: "essay",
    chapter: "Chương 4: Ứng dụng AI",
    difficulty: "van_dung",
    points: 3,
    content: "Phân tích những tác động tích cực và thách thức của trí tuệ nhân tạo (AI) trong lĩnh vực giáo dục hiện nay.",
    sampleAnswer:
      "Tích cực: cá nhân hóa lộ trình học, hỗ trợ chấm bài và giải đáp 24/7, tạo học liệu nhanh. Thách thức: nguy cơ gian lận học thuật, phụ thuộc công nghệ, vấn đề bảo mật dữ liệu và đạo đức AI.",
    explanation: "Đánh giá đủ 2 mặt tích cực và thách thức, có ví dụ minh họa.",
  },
  {
    subjectCode: "TIN",
    type: "matching",
    chapter: "Chương 2: Mạng máy tính",
    difficulty: "thong_hieu",
    points: 2,
    content: "Nối giao thức mạng với chức năng tương ứng:",
    matchingPairs: [
      { left: "HTTP/HTTPS", right: "Truyền tải trang web" },
      { left: "FTP", right: "Truyền tải tệp tin" },
      { left: "SMTP", right: "Gửi thư điện tử" },
      { left: "DNS", right: "Phân giải tên miền thành IP" },
    ],
    explanation: "Mỗi giao thức đảm nhiệm một vai trò riêng ở tầng ứng dụng.",
  },
  {
    subjectCode: "TIN",
    type: "matching",
    chapter: "Chương 1: Phần mềm",
    difficulty: "van_dung",
    points: 2,
    content: "Nối phần mở rộng tệp (file extension) với loại tệp phổ biến:",
    matchingPairs: [
      { left: ".pdf", right: "Tài liệu cố định định dạng" },
      { left: ".xlsx", right: "Bảng tính Excel" },
      { left: ".png", right: "Hình ảnh hỗ trợ nền trong suốt" },
      { left: ".mp4", right: "Tệp video đa phương tiện" },
    ],
    explanation: "Nhận biết định dạng tệp thông dụng trong học tập và văn phòng.",
  },
  {
    subjectCode: "TIN",
    type: "matching",
    chapter: "Chương 3: Cấu trúc dữ liệu",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Nối cấu trúc dữ liệu với đặc trưng hoạt động:",
    matchingPairs: [
      { left: "Stack (Ngăn xếp)", right: "LIFO - Vào sau ra trước" },
      { left: "Queue (Hàng đợi)", right: "FIFO - Vào trước ra trước" },
      { left: "Hash Table (Bảng băm)", right: "Truy cập nhanh theo khóa (Key)" },
      { left: "Linked List (Danh sách liên kết)", right: "Các nút liên kết qua con trỏ" },
    ],
    explanation: "Đặc trưng cơ bản của 4 cấu trúc dữ liệu phổ biến.",
  },
  {
    subjectCode: "TIN",
    type: "ordering",
    chapter: "Chương 1: Phần cứng",
    difficulty: "nhan_biet",
    points: 1.5,
    content: "Sắp xếp các đơn vị đo dung lượng bộ nhớ theo thứ tự từ nhỏ đến lớn:",
    orderingItems: ["Byte (B)", "Kilobyte (KB)", "Megabyte (MB)", "Gigabyte (GB)", "Terabyte (TB)"],
    explanation: "Mỗi đơn vị sau lớn hơn đơn vị trước khoảng 1024 lần (theo chuẩn nhị phân).",
  },
  {
    subjectCode: "TIN",
    type: "ordering",
    chapter: "Chương 3: Thuật toán",
    difficulty: "thong_hieu",
    points: 1.5,
    content: "Sắp xếp các bước trong quy trình giải bài toán bằng máy tính:",
    orderingItems: [
      "Xác định bài toán",
      "Lựa chọn và thiết kế thuật toán",
      "Viết chương trình",
      "Kiểm thử và hiệu chỉnh",
      "Viết tài liệu và triển khai",
    ],
    explanation: "Quy trình chuẩn gồm 5 bước tuần tự.",
  },
  {
    subjectCode: "TIN",
    type: "ordering",
    chapter: "Chương 4: Công nghệ phần mềm",
    difficulty: "van_dung",
    points: 2,
    content: "Sắp xếp vòng đời phát triển phần mềm (SDLC) theo thứ tự chuẩn:",
    orderingItems: [
      "Thu thập và phân tích yêu cầu",
      "Thiết kế hệ thống",
      "Lập trình (Implementation)",
      "Kiểm thử (Testing)",
      "Triển khai và bảo trì",
    ],
    explanation: "Các giai đoạn cơ bản của mô hình phát triển phần mềm truyền thống.",
  },
  {
    subjectCode: "TIN",
    type: "ordering",
    chapter: "Chương 2: Mạng máy tính",
    difficulty: "van_dung",
    points: 2,
    content: "Sắp xếp các tầng của mô hình TCP/IP từ thấp lên cao:",
    orderingItems: [
      "Tầng Truy cập mạng (Network Access)",
      "Tầng Mạng (Internet)",
      "Tầng Giao vận (Transport)",
      "Tầng Ứng dụng (Application)",
    ],
    explanation: "Mô hình TCP/IP gồm 4 tầng từ dưới lên trên.",
  },
  {
    subjectCode: "TIN",
    type: "ordering",
    chapter: "Chương 3: Thuật toán",
    difficulty: "van_dung_cao",
    points: 2,
    content: "Sắp xếp độ phức tạp thời gian từ tối ưu nhất đến chậm nhất (với n rất lớn):",
    orderingItems: ["O(1)", "O(log n)", "O(n)", "O(n log n)", "O(n²)"],
    explanation: "Thứ tự tăng trưởng độ phức tạp từ hằng số đến bậc hai.",
  },

  // ==================== VẬT LÍ (LY) ====================
  {
    subjectCode: "LY",
    type: "single_choice",
    chapter: "Chương 1: Điện học",
    difficulty: "nhan_biet",
    points: 1,
    content: "Đơn vị đo điện trở trong hệ SI là gì?",
    options: ["Ampe (A)", "Vôn (V)", "Ôm (Ω)", "Oát (W)"],
    correctIndex: 2,
    explanation: "Đơn vị đo điện trở là Ôm, ký hiệu Ω.",
  },
  {
    subjectCode: "LY",
    type: "single_choice",
    chapter: "Chương 2: Cơ học",
    difficulty: "van_dung",
    points: 1.5,
    content: "Một vật chuyển động đều với vận tốc 15 m/s trong thời gian 4 giây. Quãng đường vật đi được là:",
    options: ["19 m", "45 m", "60 m", "75 m"],
    correctIndex: 2,
    explanation: "s = v × t = 15 × 4 = 60 m.",
  },
  {
    subjectCode: "LY",
    type: "true_false",
    chapter: "Chương 3: Nhiệt học",
    difficulty: "nhan_biet",
    points: 1,
    content: "Nước sôi ở nhiệt độ 100°C ở điều kiện áp suất khí quyển tiêu chuẩn (1 atm).",
    trueFalseAnswer: true,
    explanation: "Ở áp suất 1 atm, nhiệt độ sôi của nước tinh khiết là 100°C.",
  },
  {
    subjectCode: "LY",
    type: "matching",
    chapter: "Chương 1: Điện học",
    difficulty: "nhan_biet",
    points: 2,
    content: "Nối đại lượng vật lý với đơn vị đo trong hệ SI:",
    matchingPairs: [
      { left: "Cường độ dòng điện", right: "Ampe (A)" },
      { left: "Hiệu điện thế", right: "Vôn (V)" },
      { left: "Điện trở", right: "Ôm (Ω)" },
      { left: "Công suất", right: "Oát (W)" },
    ],
    explanation: "Đơn vị chuẩn SI cho các đại lượng điện học cơ bản.",
  },

  // ==================== HÓA HỌC (HOA) ====================
  {
    subjectCode: "HOA",
    type: "single_choice",
    chapter: "Chương 1: Chất và nguyên tử",
    difficulty: "nhan_biet",
    points: 1,
    content: "Công thức hóa học của nước tinh khiết là gì?",
    options: ["CO2", "H2O", "O2", "NaCl"],
    correctIndex: 1,
    explanation: "Mỗi phân tử nước gồm 2 nguyên tử Hiđrô và 1 nguyên tử Ôxi (H2O).",
  },
  {
    subjectCode: "HOA",
    type: "multiple_choice",
    chapter: "Chương 2: Hóa học môi trường",
    difficulty: "van_dung",
    points: 2,
    content: "Chọn các khí gây hiệu ứng nhà kính chủ yếu trong khí quyển:",
    options: ["CO2 (Cacbon điôxít)", "CH4 (Mêtan)", "O2 (Ôxi)", "N2O (Nitơ ôxít)"],
    correctIndices: [0, 1, 3],
    explanation: "CO2, CH4 và N2O là các khí nhà kính chính.",
  },
  {
    subjectCode: "HOA",
    type: "short_answer",
    chapter: "Chương 1: Bảng tuần hoàn",
    difficulty: "van_dung",
    points: 1.5,
    content: "Ký hiệu hóa học của nguyên tố Vàng là gì?",
    shortAnswers: ["Au", "AU"],
    explanation: "Vàng có tên Latin là Aurum, ký hiệu hóa học là Au.",
  },

  // ==================== SINH HỌC (SINH) ====================
  {
    subjectCode: "SINH",
    type: "true_false",
    chapter: "Chương 1: Tế bào học",
    difficulty: "van_dung",
    points: 2,
    content: "Đánh giá tính đúng/sai của các phát biểu về sinh học tế bào:",
    trueFalseStatements: [
      { text: "Ti thể được ví là 'nhà máy năng lượng' của tế bào.", isTrue: true },
      { text: "Tế bào động vật có thành tế bào bằng xenlulôzơ.", isTrue: false },
      { text: "Lục lạp thực hiện chức năng quang hợp ở thực vật.", isTrue: true },
      { text: "ADN chứa thông tin di truyền của sinh vật.", isTrue: true },
    ],
    explanation: "Thành tế bào bằng xenlulôzơ có ở tế bào thực vật, không có ở tế bào động vật.",
  },
  {
    subjectCode: "SINH",
    type: "essay",
    chapter: "Chương 2: Sinh thái học",
    difficulty: "van_dung_cao",
    points: 3,
    content: "Đề xuất các giải pháp thiết thực nhằm bảo vệ môi trường xanh - sạch - đẹp tại trường học và khu dân cư.",
    sampleAnswer:
      "Phân loại rác tại nguồn, hạn chế nhựa dùng một lần, tiết kiệm điện nước, trồng thêm cây xanh, sử dụng phương tiện công cộng/xe đạp và tuyên truyền nâng cao ý thức cộng đồng.",
    explanation: "Nêu ít nhất 4 giải pháp khả thi kèm lý giải hiệu quả.",
  },

  // ==================== ĐỊA LÍ (DIA) ====================
  {
    subjectCode: "DIA",
    type: "single_choice",
    chapter: "Chương 1: Địa lí Việt Nam",
    difficulty: "nhan_biet",
    points: 1,
    content: "Thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam là thành phố nào?",
    options: ["TP. Hồ Chí Minh", "Hà Nội", "Đà Nẵng", "Hải Phòng"],
    correctIndex: 1,
    explanation: "Hà Nội là thủ đô của Việt Nam.",
  },
  {
    subjectCode: "DIA",
    type: "multiple_choice",
    chapter: "Chương 2: Trái Đất & Hệ Mặt Trời",
    difficulty: "thong_hieu",
    points: 1.5,
    content: "Chọn các hành tinh thuộc nhóm hành tinh đất đá trong Hệ Mặt Trời:",
    options: ["Sao Thủy", "Sao Kim", "Sao Mộc", "Trái Đất", "Sao Thổ"],
    correctIndices: [0, 1, 3],
    explanation: "4 hành tinh đất đá gồm Sao Thủy, Sao Kim, Trái Đất và Sao Hỏa.",
  },
  {
    subjectCode: "DIA",
    type: "true_false",
    chapter: "Chương 2: Trái Đất & Hệ Mặt Trời",
    difficulty: "nhan_biet",
    points: 1,
    content: "Mặt Trời quay quanh Trái Đất.",
    trueFalseAnswer: false,
    explanation: "Trái Đất và các hành tinh quay quanh Mặt Trời.",
  },
  {
    subjectCode: "DIA",
    type: "short_answer",
    chapter: "Chương 2: Trái Đất & Lịch",
    difficulty: "nhan_biet",
    points: 1,
    content: "Một năm nhuận có bao nhiêu ngày?",
    shortAnswers: ["366", "366 ngày"],
    explanation: "Năm nhuận có thêm ngày 29/2 nên tổng cộng 366 ngày.",
  },
  {
    subjectCode: "DIA",
    type: "matching",
    chapter: "Chương 3: Địa lí thế giới",
    difficulty: "nhan_biet",
    points: 2,
    content: "Nối quốc gia với thủ đô tương ứng:",
    matchingPairs: [
      { left: "Việt Nam", right: "Hà Nội" },
      { left: "Nhật Bản", right: "Tokyo" },
      { left: "Pháp", right: "Paris" },
      { left: "Hàn Quốc", right: "Seoul" },
    ],
    explanation: "Việt Nam - Hà Nội, Nhật Bản - Tokyo, Pháp - Paris, Hàn Quốc - Seoul.",
  },

  // ==================== NGỮ VĂN (VAN) ====================
  {
    subjectCode: "VAN",
    type: "essay",
    chapter: "Chương 1: Nghị luận xã hội",
    difficulty: "thong_hieu",
    points: 2,
    content: "Trình bày vai trò của việc tự học đối với học sinh, sinh viên trong thời đại số.",
    sampleAnswer:
      "Tự học giúp rèn luyện tư duy độc lập, khả năng tìm kiếm và chọn lọc thông tin, cập nhật kiến thức nhanh chóng và thích ứng tốt với sự thay đổi của công nghệ.",
    explanation: "Chấm theo 3 ý: khái niệm/vai trò, lợi ích cụ thể, liên hệ bản thân.",
  },
  {
    subjectCode: "VAN",
    type: "essay",
    chapter: "Chương 1: Nghị luận xã hội",
    difficulty: "van_dung",
    points: 2.5,
    content: "Giải thích sự khác nhau giữa học trực tuyến (E-Learning) và học trực tiếp truyền thống, nêu ưu và nhược điểm của mỗi hình thức.",
    sampleAnswer:
      "Học trực tuyến linh hoạt thời gian/địa điểm, dễ lưu trữ bài giảng nhưng đòi hỏi tính tự giác cao và hạn chế tương tác trực tiếp. Học truyền thống có tương tác tốt, dễ giám sát nhưng kém linh hoạt về thời gian và không gian.",
    explanation: "So sánh rõ ưu/nhược điểm và đề xuất cách kết hợp (Blended Learning).",
  },
  {
    subjectCode: "VAN",
    type: "essay",
    chapter: "Chương 2: Viết đoạn văn",
    difficulty: "van_dung_cao",
    points: 2.5,
    content: "Hãy viết một đoạn văn ngắn (150-200 từ) nêu quan điểm của em về kỹ năng làm việc nhóm.",
    sampleAnswer:
      "Làm việc nhóm là kỹ năng thiết yếu giúp các thành viên phối hợp thế mạnh, giải quyết vấn đề phức tạp hiệu quả hơn. Để làm việc nhóm tốt cần giao tiếp rõ ràng, tôn trọng ý kiến khác biệt, phân công trách nhiệm minh bạch và hỗ trợ lẫn nhau.",
    explanation: "Chấm theo bố cục mạch lạc, đúng độ dài và lập luận thuyết phục.",
  },
];

async function seedFullQuestionBank() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) {
    console.error("Thiếu MONGODB_URI trong file .env");
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log("Đã kết nối MongoDB thành công.");

  const teacher = await User.findOne({ role: { $in: ["teacher", "admin"] }, isDeleted: { $ne: true } });
  const subjects = await Subject.find({ isDeleted: { $ne: true } }).lean();

  if (!teacher) {
    console.error("Không tìm thấy tài khoản giáo viên/admin để gán quyền tạo câu hỏi.");
    await mongoose.disconnect();
    process.exit(1);
  }

  const subjectByCode = new Map(subjects.map((s) => [String(s.code).toUpperCase(), s]));

  // Xóa các câu hỏi cũ từ script này (nếu từng bị gán sai môn học) để nạp lại chính xác
  const allContents = FULL_SAMPLE_QUESTIONS.map((q) => q.content);
  const cleanup = await Question.deleteMany({ content: { $in: allContents } });
  console.log(`Đã dọn ${cleanup.deletedCount} câu hỏi mẫu cũ (nếu có) trước khi nạp lại đúng môn học.`);

  let insertedCount = 0;
  let missingSubjectCount = 0;
  const statsBySubject = {};
  const statsByType = {};

  for (const item of FULL_SAMPLE_QUESTIONS) {
    const { subjectCode, ...questionData } = item;
    const subject = subjectByCode.get(subjectCode.toUpperCase());

    if (!subject) {
      console.warn(`Không tìm thấy môn học mã "${subjectCode}", bỏ qua: ${item.content}`);
      missingSubjectCount++;
      continue;
    }

    await Question.create({
      ...questionData,
      subject: subject._id,
      teacher: teacher._id,
      createdBy: teacher._id,
      isActive: true,
      isDeleted: false,
    });

    insertedCount++;
    statsBySubject[subjectCode] = (statsBySubject[subjectCode] || 0) + 1;
    statsByType[item.type] = (statsByType[item.type] || 0) + 1;
  }

  console.log("=== KẾT QUẢ SEED NGÂN HÀNG CÂU HỎI (ĐÚNG MÔN HỌC) ===");
  console.log(`Giáo viên gán: ${teacher.fullName || teacher.email} (${teacher.role})`);
  console.log(`Đã thêm mới: ${insertedCount}`);
  console.log(`Thiếu môn học (bỏ qua): ${missingSubjectCount}`);
  console.log("Phân bổ theo môn học:", statsBySubject);
  console.log("Phân bổ theo dạng câu hỏi:", statsByType);

  await mongoose.disconnect();
}

seedFullQuestionBank().catch(async (err) => {
  console.error("Lỗi khi seed ngân hàng câu hỏi:", err);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore disconnect error
  }
  process.exit(1);
});
