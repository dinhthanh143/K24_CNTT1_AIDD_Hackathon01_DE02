# Quy ước dự án LensHub

- Đọc đặc tả và kế hoạch được liên kết ở mục 1 của `submission.md` trước khi sửa mã. Làm từng nhóm nghiệp vụ theo thứ tự. Đối chiếu diff và chạy ca thành công, ca lỗi trước khi chuyển bước.
- Dùng Java 17, Spring Boot 3, MySQL và React + Vite hiện có. Đặt tên tệp, lớp, hàm, biến, bảng và cột mới bằng tiếng Anh có nghĩa.
- Chạy backend từ `lenshub-rental/backend` bằng `.\gradlew.bat bootRun`. Chạy frontend từ `lenshub-rental/frontend` bằng `npm ci` và `npm run dev`. Backend đọc `.env` cục bộ. Giữ nguyên `LENSHUB_TODAY=2026-12-21`.
- Dùng dữ liệu MySQL để tính lịch và tiền. ID, ngày và số tiền mẫu chỉ được dùng trong kiểm thử hoặc tài liệu. Giữ API tạo đơn, xem thiết bị và sắp xếp đơn theo ID.
- Lỗi nghiệp vụ có JSON `{"error":"..."}` với HTTP 400/404/409. Chỉ sửa dữ liệu khi yêu cầu hợp lệ. Ghi cập nhật đơn và lịch sử gia hạn trong cùng giao dịch.
- Chỉ reset MySQL trên CSDL luyện tập có thể xóa. Dừng backend trước khi chạy `database/init.sql`, rồi khởi động lại. Ghi đầu vào và kết quả quan sát được vào phiếu nộp bài.
- Giữ `sample-agent.diff` nguyên vẹn. Kiểm tra `git diff --cached --stat` và `git diff --cached --check` trước mỗi commit. Stage theo đường dẫn, dùng Conventional Commits và giữ nguyên commit gốc `780ba21`.
- Kiểm tra `npm run build`, `git diff --stat 780ba21 HEAD` và `git status --short` trước bàn giao. Không stage `.env`, thư mục build, cache Gradle, node_modules hoặc dist.
