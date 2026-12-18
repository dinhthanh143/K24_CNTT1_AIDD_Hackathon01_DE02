# Đặc tả hoàn thiện LensHub Rental

Nhân viên LensHub cần lọc và bàn giao thiết bị, gia hạn đơn, nhận lại thiết bị và quyết toán cọc trên một giao diện. Kết quả phải đúng với dữ liệu MySQL bất kỳ có cấu trúc của đề.

## Thiết kế và phạm vi

Tái sử dụng controller, service, repository và màn hình hiện tại. Tách theo luồng nghiệp vụ để mỗi bước có thể chạy xuyên suốt API, MySQL và React. Tách thành dịch vụ hoặc màn hình riêng sẽ tăng phần tích hợp trong khi các thao tác đều xoay quanh cùng danh sách đơn. Dùng bảng lịch sử có khóa ngoại để xem lại từng lần gia hạn; chỉ lưu tổng trên đơn sẽ mất chi tiết từng lần.

Phạm vi ngoài bài gồm đăng nhập, thanh toán trực tuyến, sửa/hủy đơn, quản lý danh mục thiết bị, xuất báo cáo và khôi phục lịch sử chi tiết cho các đơn cũ chỉ có số tổng hợp.

## Hợp đồng chung

- Ngày nghiệp vụ lấy từ cấu hình `LENSHUB_TODAY` và giữ giá trị 2026-12-21. Đầu vào ngày là ngày có thật dạng YYYY-MM-DD.
- Khoảng thuê và khoảng báo cáo tính cả hai đầu. Tiền VND làm tròn đến đồng theo quy tắc half-up sau khi tính tổng từng khoản phí. Dùng số trung gian đủ rộng cho tích và tổng.
- API mới trả 200 khi thành công. Giữ phản hồi 201 của API tạo đơn. Lỗi JSON `{"error":"..."}`: 400 cho đầu vào sai, 404 cho ID hợp lệ không tồn tại, 409 cho vi phạm nghiệp vụ.
- Giữ danh sách thiết bị, thứ tự ID tăng của đơn, giới hạn tạo đơn hiện có, cách tính tiền thuê và chống trùng khi tạo. Chỉ RESERVED và PICKED_UP giữ lịch. Một ngày giao nhau cũng là trùng.
- Serialize thay đổi cùng thiết bị bằng khóa ghi trên hàng thiết bị trong giao dịch; sau khi lấy khóa, đọc lại trạng thái và lịch trước khi kiểm tra. Áp dụng cùng thứ tự khóa cho tạo, nhận, gia hạn và trả để tránh đọc trạng thái cũ khi có yêu cầu đồng thời.

## 4.1 Lọc và nhận máy

`GET /api/rentals?status=&category=&date=` trả `{rentals}`. Bỏ tham số hoặc để rỗng nghĩa là không lọc theo trường đó. Kết hợp các bộ lọc bằng AND. Category chỉ nhận CAMERA hoặc LENS. Ngày D giữ đơn có `startDate <= D <= endDate` ở mọi trạng thái nếu không lọc trạng thái. Enum sai hoặc ngày sai trả 400.

`POST /api/rentals/{id}/pickup` trả `{rental}`. Chỉ RESERVED và `startDate <= TODAY <= endDate` được chuyển sang PICKED_UP. Nhận lại lần hai hay nhận ngoài kỳ trả 409. React thêm bộ lọc loại và nút Nhận máy cho đơn RESERVED. Hiển thị lỗi từ API và cập nhật danh sách theo bộ lọc hiện tại khi thành công.

## 4.2 Gia hạn và lịch sử

`POST /api/rentals/{id}/extend` nhận `{newEndDate}`, trả `{rental,fee,history}`. Thiếu ngày, ngày sai, số ngày thêm ngoài 1–7 trả 400. Chỉ RESERVED/PICKED_UP được gia hạn, `endDate >= TODAY`, `extensionCount < 2`, và khoảng `[endDate + 1, newEndDate]` không trùng đơn giữ cùng thiết bị. Các điều kiện nghiệp vụ này vi phạm trả 409.

Tính `fee = round(dailyRate × (min(days,3) + 0.8 × max(days-3,0)))`. Cập nhật endDate, tăng extensionCount, cộng extensionFee và lưu lịch sử trong cùng giao dịch. Giữ nguyên rentalFee gốc. Bảng `rental_extensions` gồm `id` BIGINT tự tăng, `rental_id` BIGINT có khóa ngoại đến rentals, `old_end_date`, `new_end_date`, `created_date` kiểu DATE, `added_days`, `fee` kiểu INT, các trường bắt buộc. Tạo bảng trong init.sql sau bảng rentals và ánh xạ JPA cho CSDL đang dùng. createdDate là TODAY.

`GET /api/rentals/{id}/extensions` trả `{history}` theo ID tăng. Mỗi mục có id, rentalId, oldEndDate, newEndDate, addedDays, fee, createdDate. Đơn cũ vẫn dùng extensionCount/extensionFee hiện có; hiển thị lịch sử chi tiết từ các bản ghi thực sự tồn tại. React có form Gia hạn cho hai trạng thái hợp lệ và nút xem lịch sử ở mọi trạng thái, tải từ API kể cả sau khi tải lại trang.

## 4.3 Trả máy và báo cáo

`POST /api/rentals/{id}/return` nhận `{damageFee}`, trả `{rental}`. Không gửi body hoặc bỏ trường thì mặc định 0. Trường được gửi phải là số nguyên JSON từ 0 đến giới hạn INT của cột; null, chuỗi, số âm và số thập phân trả 400. Chỉ PICKED_UP được trả. Tính `lateDays = max(0, TODAY - endDate)`, `lateFee = min(deposit, round(dailyRate × (0.5 × min(lateDays,2) + max(lateDays-2,0))))`. Tính `total = lateFee + damageFee`, `refundAmount = max(0,deposit-total)`, `extraCharge = max(0,total-deposit)`. Ghi các khoản, returnedDate = TODAY, trạng thái RETURNED và giải phóng lịch. Trả lần nữa, nhận hoặc gia hạn sau khi đã trả đều trả 409. React có nút Trả máy, ô phí hư hỏng và kết quả quyết toán.

### Quyết định về trả máy sớm

**Câu hỏi.** Khách có được hoàn tiền thuê cho những ngày còn lại không?

**Quyết định.** Giữ nguyên rentalFee, extensionFee và endDate đã thỏa thuận. Trả sớm có lateFee = 0 và hoàn cọc sau khi trừ phí hư hỏng. Thiết bị được giải phóng ngay khi trạng thái thành RETURNED.

**Lý do.** Giá thuê thanh toán cho khoảng thời gian cửa hàng đã giữ thiết bị theo hợp đồng. Tiền cọc được quyết toán độc lập.

**Ca kiểm.** Trả đơn #3 vào TODAY, không nhập phí hư hỏng. Kỳ thuê kết thúc 2026-12-22. Kỳ vọng RETURNED, returnedDate 2026-12-21, rentalFee 1.000.000, lateFee và extraCharge bằng 0, refundAmount 800.000. Yêu cầu tạo đơn mới trên thiết bị #3 cho ngày 2026-12-22 có thể thành công nếu lịch còn trống.

### Báo cáo

`GET /api/rentals/return-report?from=YYYY-MM-DD&to=YYYY-MM-DD` trả `{returnedCount,lateCount,lateRate,revenue}`. Thiếu ngày, ngày sai hoặc from > to trả 400. Chọn đơn RETURNED có returnedDate trong khoảng, đếm đơn trễ theo returnedDate > endDate (kể cả phí trễ bằng 0). Tỷ lệ là số nguyên `round(100 × lateCount / returnedCount)`, mặc định 0 khi không có đơn. Doanh thu cộng rentalFee, extensionFee, lateFee và damageFee; tổng rỗng bằng 0. React nhập hai đầu ngày và hiển thị bốn chỉ số.

## Nghiệm thu

Chạy qua cả HTTP, MySQL và React. Kiểm tra ca biên, ca lỗi và dữ liệu sau khi tải lại. Phản biện đủ ba lỗi trong sample-agent.diff ở mục 5 của submission.md. Ghi kết quả chạy thực tế, Git và build theo mẫu nộp bài.
