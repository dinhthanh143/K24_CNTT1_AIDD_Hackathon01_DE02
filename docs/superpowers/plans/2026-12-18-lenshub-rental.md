# LensHub Rental Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hoàn thiện ba nhóm nghiệp vụ LensHub và bàn giao bằng chứng chạy thật.

**Architecture:** Mở rộng RentalController và RentalService theo từng luồng. MySQL lưu trạng thái và lịch sử, React dùng các hợp đồng API trong đặc tả.

**Tech Stack:** Java 17, Spring Boot 3, Spring Data JPA, MySQL, React, Vite.

**Spec:** [Đặc tả LensHub](../specs/2026-12-18-lenshub-rental-design.md)

## Ràng buộc chung

Đọc `AGENTS.md`. Giữ TODAY 2026-12-21 từ cấu hình. Lịch và báo cáo gồm hai đầu. Tiền VND số nguyên, lỗi JSON 400/404/409. Không hardcode dữ liệu mẫu trong ứng dụng. Giữ API tạo đơn và thiết bị. Mỗi task có commit riêng sau kiểm chứng.

## Điểm cần rà soát

- Ngày kết thúc cũng thuộc kỳ thuê và là ngày nhận hợp lệ → Task 1.
- Hai yêu cầu ghi cùng thiết bị không được bỏ qua giới hạn hoặc lịch trùng → Task 2.
- Gia hạn đến đúng ngày bắt đầu đơn khác phải bị chặn → Task 2.
- Trả sớm giải phóng lịch và giữ phí thuê → Task 3.
- Tỷ lệ trễ dựa vào ngày trả ngay cả khi phí bằng 0 → Task 3.

## Chuẩn bị

- [ ] Từ thư mục gốc lưu `git status -sb` và `git log --oneline`. Đối chiếu commit đầu `780ba21`.
- [ ] Tạo cấu hình cục bộ theo .env.example, xác nhận MySQL là CSDL luyện tập. Dừng backend trước mỗi lần reset seed. Dùng `mysql -u <user> -p` và lệnh `SOURCE <đường-dẫn-tuyệt-đối>/lenshub-rental/database/init.sql` trong client.
- [ ] Chạy `.\gradlew.bat bootRun` từ backend và `npm ci`, `npm run dev` từ frontend. Dùng `curl.exe -i http://localhost:8080/api/health` để kiểm tra ngày, mở localhost:5173 kiểm tra danh sách. Ghi lệnh và đầu ra thực tế khi thực hiện các task. Reset trước nhóm ca có mâu thuẫn trạng thái.

### Task 1 — Lọc và nhận máy

**Tệp.** Dưới `lenshub-rental/backend/src/main/java/com/lenshub/` sửa `controller/RentalController.java`, `service/RentalService.java`, `repository/DeviceRepository.java`. Dưới `lenshub-rental/frontend/src/` sửa `api/rentalsApi.js`, `App.jsx` và `styles.css` nếu cần.

- [ ] Chạy GET /api/rentals?date=2026-12-22 và ?date=2026-13-01 để xác nhận lỗi baseline.
- [ ] Đổi service thành `List<Rental> listRentals(String status, String category, String date)`. Tái dùng parseStrictDate và so sánh ngày bao gồm hai đầu. Giữ DTO và HTTP hiện tại của tạo đơn.
- [ ] Thêm truy vấn khóa ghi hàng thiết bị `Optional<Device> findByIdForUpdate(Long id)` với JPQL và PESSIMISTIC_WRITE. Dùng trong giao dịch createRental và `Rental pickUpRental(Long id)`. Với thao tác theo ID đơn, tìm ID thiết bị bằng truy vấn chỉ trả ID, khóa thiết bị rồi đọc đơn để kiểm tra trạng thái mới nhất. Thêm endpoint pickup như đặc tả.
- [ ] Mở rộng fetchRentals với category, thêm pickUpRental(id), thêm ô chọn loại và thao tác nhận trên App. Giữ bộ lọc và thông báo lỗi sau thao tác.
- [ ] Kiểm tra ngày 12-22 có #3 và #6. Khi thêm status=PICKED_UP và category=LENS, kỳ vọng #6, #7. Ngày sai và category=OTHER trả 400. POST pickup #1 trả PICKED_UP, lần hai và #2 trả 409, ID không tồn tại trả 404. Tạo fixture riêng có endDate=TODAY để kiểm tra nhận vào ngày cuối. Kiểm tra tạo đơn giữ cùng một ngày vẫn trả 409 và kỳ trống vẫn trả 201.
- [ ] Chạy kiểm tra trực tiếp trên giao diện, ghi lệnh/kết quả vào mục 2 của phiếu. Commit `fix(rentals): include end date and support pickup`.

### Task 2 — Gia hạn và lịch sử

**Tệp.** Cập nhật `lenshub-rental/database/init.sql`, `controller/RentalController.java`, `service/RentalService.java`, thêm `dto/ExtendRentalRequest.java`, `dto/ExtendRentalResponse.java`, `model/RentalExtension.java`, `repository/RentalExtensionRepository.java` dưới gốc Java Task 1. Cập nhật `api/rentalsApi.js` và `App.jsx`.

- [ ] Chuẩn bị ca seed trước khi cài endpoint. #3 thêm 3 ngày đến 12-25 → 750.000. #1 thêm 5 ngày đến 12-28 → 1.380.000. #7 đến 12-24 chạm #8 → 409. #9 đến 12-30 đã đủ hai lần → 409. #10 đã quá hạn → 409.
- [ ] Tạo bảng và ánh xạ theo đặc tả. Repository cung cấp `List<RentalExtension> findByRentalIdOrderByIdAsc(Long rentalId)`.
- [ ] Thêm `ExtendRentalResponse extendRental(Long id, String newEndDate)` và `List<RentalExtension> listExtensions(Long id)`. Response có rental, fee, history. Dùng giao dịch và khóa từ Task 1. Dùng periodsOverlap với đoạn thêm. Kiểm tra 1–7 ngày trước khi ép kiểu. Ghi ngày, số lần, tổng phí và bản ghi lịch sử cùng giao dịch.
- [ ] Thêm `extendRental(id, newEndDate)` và `fetchExtensions(id)` vào client. Từ App gửi ngày, cập nhật bảng và đọc lại lịch sử. Hiển thị chi tiết từng lần theo hợp đồng API.
- [ ] Chạy lại các ca seed. Thử ngày sai, thiếu, bằng ngày cũ và thêm 8 ngày → 400; 7 ngày trong lịch trống → 200; ID thiếu → 404; CANCELLED/RETURNED → 409. Kiểm tra MySQL có đúng một dòng cho mỗi lần thành công, yêu cầu thất bại giữ nguyên dữ liệu, tải lại trang vẫn thấy lịch sử.
- [ ] Dùng fixture có extensionCount=1, gửi hai yêu cầu gia hạn hợp lệ đồng thời và kiểm tra chỉ một thành công. Thử tạo đơn và gia hạn đồng thời cho cùng thiết bị, cùng ngày trống, kiểm tra chỉ một ghi giữ lịch thành công.
- [ ] Ghi bằng chứng mục 3, commit `feat(rentals): persist priced rental extensions`.

### Task 3 — Trả máy và báo cáo

**Tệp.** Sửa controller, service, `repository/RentalRepository.java`, `exception/GlobalExceptionHandler.java` nếu cần chuẩn hóa lỗi đọc JSON; thêm `dto/ReturnReportResponse.java`. Sửa client API và App như Task 1.

- [ ] Chuẩn bị ca trả trên seed nguyên bản và báo cáo trước/sau khi thay đổi. Kiểm tra khoảng 12-01 đến 12-20 trên seed có 5 đơn trả, 3 trễ, 60%. Kỳ vọng doanh thu 4.280.000 đối chiếu từ bốn cột trong `init.sql`.
- [ ] Đọc damageFee qua JSON node để kiểm tra kiểu và giới hạn INT. Thêm `Rental returnRental(Long id, int damageFee)` dùng giao dịch và khóa chung. Tính phí như đặc tả, lưu đủ trường. Thêm `ReturnReportResponse getReturnReport(String from, String to)`. Repository dùng `findByStatusAndReturnedDateBetween(RentalStatus status, LocalDate from, LocalDate to)`. DTO có ba trường số đếm/tỷ lệ và revenue kiểu long.
- [ ] Thêm `returnRental(id, damageFee)`, `fetchReturnReport(from,to)`. Form gửi JSON number khi có giá trị. App hiển thị các khoản quyết toán và báo cáo, báo lỗi tại thao tác tương ứng.
- [ ] Chạy POST return #10 với damageFee=800000 → trễ 2 ngày phí 300.000, thu thêm 100.000. #11 → 5 ngày trễ, phí chạm trần 1.200.000. #3 → ca trả sớm theo đặc tả. Kiểm tra thêm fixture trả đúng hạn và fixture trễ 3 ngày chưa chạm trần. Thử âm, chuỗi, null, số lẻ → 400. Thử RESERVED, trả lần hai, nhận và gia hạn sau trả → 409. ID không tồn tại → 404.
- [ ] Chạy báo cáo seed, cùng ngày đầu/cuối, khoảng rỗng, fixture có phí trễ bằng 0 nhưng trả sau endDate, và trường hợp thiếu/sai/đảo ngày. Đối chiếu UI với HTTP và MySQL. Ghi bằng chứng mục 4.
- [ ] Commit `feat(rentals): settle returns and report revenue`.

### Task 4 — Bàn giao

- [ ] Đối chiếu ba lỗi tại mục 5 với sample-agent.diff và dữ liệu seed. Xác nhận diff gốc còn nguyên bằng `git diff 780ba21 -- sample-agent.diff`.
- [ ] Chạy lại các ca 4.1–4.3 với dữ liệu luyện tập và thử thêm thiết bị có giá khác seed. Chạy `npm run build` từ frontend và `.\gradlew.bat test` từ backend. Ghi kết quả thực tế, kể cả khi Gradle báo không tìm thấy test.
- [ ] Điền mục 6 với log, diff stat, build và trạng thái tại thời điểm kiểm tra. Ghi commit dùng làm mốc thống kê để tránh việc phiếu tự tham chiếu commit của chính nó.
- [ ] Commit `docs(submission): record runtime verification`. Sau commit chạy lại `git diff --check 780ba21 HEAD`, `git diff --stat 780ba21 HEAD`, `git status --short`, kiểm tra không có tệp bị cấm trong diff rồi xác minh remote nếu push.
