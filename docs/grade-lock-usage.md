# Khóa nhập điểm và đồng bộ điểm thi

## Cập nhật cơ sở dữ liệu hiện có

Sao lưu cơ sở dữ liệu trước khi triển khai. Từ thư mục `edulms-backend`, với `MONGO_URI` trỏ đến đúng cơ sở dữ liệu, chạy một lần:

```powershell
node src/scripts/migrate-grade-lock-index.js
```

Lệnh tạo chỉ mục theo năm học rồi xóa chỉ mục khóa cũ. Cấu hình cũ chưa có năm học vẫn áp dụng cho mọi năm. Admin có thể chỉnh sửa từng cấu hình để gán năm học cụ thể. Kiểm tra các cấu hình này trước khi sử dụng.

## Sử dụng

- Admin chọn năm học, học kỳ, phạm vi và loại điểm. Có thể khóa ngay hoặc đặt thời điểm khóa và mở lại.
- Nếu nhiều cấu hình cùng áp dụng, chỉ cần một cấu hình đang khóa là loại điểm tương ứng bị khóa.
- Sổ điểm giáo viên cập nhật trạng thái mỗi 30 giây và khi tải lại.
- Khi đồng bộ, hệ thống lấy lượt đã chấm hoàn tất có tỷ lệ điểm cao nhất của mỗi học sinh và quy đổi về thang 10. Giáo viên xem số điểm mới và điểm đã có, sau đó chọn có ghi đè hay không.
- Điểm cũ chỉ được gắn bài thi nguồn khi tìm thấy ghi chú khớp tên đề. Nếu đề đã đổi tên trước lần đồng bộ đầu tiên sau cập nhật, cần đối chiếu các điểm cũ thủ công.
