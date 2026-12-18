# PHIẾU NỘP BÀI – HACKATHON 01

- **Mã đề:** 02
- **Họ và tên: Đinh Đình Thành**
- **Lớp: cntt1**
- **Link repository GitHub:** https://github.com/dinhthanh143/K24_CNTT1_AIDD_Hackathon01_DE02
- **Hệ điều hành:** Windows
- **Phiên bản Java, Node.js:** Java 17.0.12, Node.js 24.19.0

---

## 1. Tài liệu chuẩn bị trước khi giao việc cho agent (mục 4.5)

Ghi đường dẫn các tệp quy ước dự án, đặc tả và kế hoạch trong repository (giảng viên chấm trực tiếp trên các tệp này). Ghi rõ tệp và mục chứa quyết định của bạn về trường hợp trả máy sớm (mục 4.3):

```text
AGENTS.md
docs/superpowers/specs/2026-12-18-lenshub-rental-design.md
docs/superpowers/plans/2026-12-18-lenshub-rental.md
Quyết định trả sớm nằm ở mục “Quyết định về trả máy sớm” của đặc tả.
```

---

## 2. Bằng chứng chạy thật – mục 4.1 (Lọc theo ngày, theo loại, nhận máy)

Gọi API thật bằng `Invoke-WebRequest -SkipHttpErrorCheck` tại `http://localhost:18080/api/rentals`. MySQL 8.0.44 chạy trên cổng 33306, nạp `database/init.sql`. Edge mở Vite tại `http://localhost:5173`. Backend đọc TODAY = 2026-12-21.

| Đầu vào | Kết quả quan sát |
|---|---|
| `GET ?date=2026-12-22` trước khi sửa | 200, ID 1, 7; thiếu 3, 6. |
| `GET ?date=2026-12-22` sau khi sửa | 200, ID 1, 3, 6, 7. |
| `GET ?date=2026-12-22&category=LENS&status=PICKED_UP` | 200, ID 6, 7. Edge hiển thị đúng hai hàng với ba bộ lọc. |
| `GET ?date=2026-13-01` | Trước 500; sau 400, JSON `{"error":"date is not a valid calendar date"}`. |
| `GET ?category=OTHER` | 400, `Invalid category filter`. |
| `POST /1/pickup` | 200, PICKED_UP. Edge hiển thị “Đang thuê”. Lần nhấn lại qua HTTP trả 409. |
| `POST /2/pickup`, `POST /9999/pickup` | 409 vì chưa đến kỳ; 404 vì không tìm thấy đơn. |
| Tạo đơn thiết bị 1 cho đúng ngày 2026-12-23 | 409 vì chạm ngày cuối đơn #1. |
| Tạo đơn thiết bị 2, từ 2026-12-21 đến 2026-12-21; `POST /21/pickup` | 201, phí 350.000; nhận vào ngày cuối trả 200, PICKED_UP. |

---

## 3. Bằng chứng chạy thật – mục 4.2 (Gia hạn và lịch sử)

Nạp lại seed sau mục 2. Các yêu cầu gia hạn là `POST /api/rentals/{id}/extend` với JSON `{"newEndDate":"YYYY-MM-DD"}`.

| Đơn và đầu vào | Kết quả quan sát |
|---|---|
| #3 → 2026-12-25 | 200, thêm 3 ngày, phí 750.000. |
| #1 → 2026-12-28 | 200, thêm 5 ngày, phí 1.380.000; rentalFee vẫn 900.000. |
| #1 lần 2 → 2027-01-04 | 200, thêm 7 ngày, phí 1.860.000; tổng extensionFee 3.240.000. |
| #7 → 2026-12-24 | 409 vì chạm ngày bắt đầu đơn #8. |
| #9 → 2026-12-30 | 409 vì đã có 2 lần gia hạn. |
| #10 → 2026-12-23 | 409 vì đơn quá hạn. |
| #1 ngày 2026-02-30, thiếu trường, bằng 2026-12-28, hoặc 2027-01-05 (8 ngày) | Cả bốn trả 400. |
| #12 (CANCELLED), #13 (RETURNED), #9999 (không tồn tại) | 409, 409, 404. |
| `GET /api/rentals/1/extensions` | 200; hai mục theo thứ tự, lần lượt 1.380.000 và 1.860.000, createdDate đều 2026-12-21. |
| Edge gia hạn #4 đến 2026-12-26, tải lại, mở lịch sử | Thấy bản ghi 2026-12-25 → 2026-12-26, thêm 1 ngày, 150.000 VND. |
| Hai yêu cầu đồng thời #4 → 2026-12-27 | HTTP 200 và 400; lần đến sau gặp endDate đã cập nhật. Lịch sử #4 có đúng hai mục tính cả lần trước. |
| Đồng thời gia hạn #2 và tạo đơn mới cùng thiết bị cho 2026-12-27 | HTTP 200 (gia hạn) và 409 (tạo đơn trùng lịch). |

Đối chiếu MySQL bằng `SELECT rental_id,old_end_date,new_end_date,added_days,fee,created_date FROM rental_extensions ORDER BY id;` thu được 6 dòng, đúng 6 lần gia hạn thành công. Đọc lại `rentals` cho thấy #7 giữ ngày 2026-12-23 và count 0, #9 giữ 2026-12-29 và count 2, #10 giữ 2026-12-19 và count 0.

---

## 4. Bằng chứng chạy thật – mục 4.3 (Trả máy và báo cáo)

Nạp lại seed sau mục 3. Đường dẫn dưới đây tính từ `/api/rentals`.

| Đầu vào | Kết quả quan sát |
|---|---|
| `POST /10/return`, damageFee 800.000 | 200, trễ 2 ngày, lateFee 300.000, refundAmount 0, extraCharge 100.000. |
| `curl.exe -i -X POST http://localhost:18080/api/rentals/11/return` | 200, trễ 5 ngày, damageFee mặc định 0, lateFee chạm trần cọc 1.200.000. |
| `POST /10/return` với damageFee lần lượt là `-1`, `"10"`, `null`, `5.5`, `2147483648`, `true`, trước lần trả thành công | Tất cả trả 400 với `damageFee must be a non-negative integer`. |
| `POST /2/return` và `POST /9999/return` với `{}` | 409 do RESERVED; 404 do không tồn tại. |
| `POST /3/return` với `{}` | 200, RETURNED ngày 2026-12-21, endDate 2026-12-22, rentalFee 1.000.000, phí trễ 0, hoàn cọc 800.000. |
| `POST /3/return`, `/3/pickup`, `/3/extend` (đến 2026-12-23) sau khi trả | Cả ba trả 409. Tạo đơn mới cho thiết bị 3 ngày 2026-12-22 trả 201. |
| #22, thuê một ngày và trả đúng hạn 2026-12-21 | 200, phí trễ 0, hoàn cọc 1.200.000. |
| Fixture #51, giá ngày 101, cọc 300, endDate 2026-12-18 | 200, trễ 3 ngày, lateFee 202, refundAmount 98. |
| Fixture #52, cọc 0, endDate 2026-12-16 | 200, lateFee 0; báo cáo ngày 21/12 vẫn đếm đơn này là trả trễ. |
| `GET /return-report?from=2026-12-01&to=2026-12-20` trên seed | 200, returnedCount 5, lateCount 3, lateRate 60, revenue 4.280.000. |
| Báo cáo chỉ ngày 2026-12-20; báo cáo tháng 11/2026 | 200, lần lượt 1 đơn/1 trễ/100%/700.000 và tất cả chỉ số bằng 0. |
| Báo cáo thiếu to, from sau to, from là 2026-13-01 | Ba ca đều trả 400. |
| Báo cáo ngày 2026-12-21 sau sáu lượt trả qua API | 200, 6 đơn, 4 trễ, tỷ lệ làm tròn 67%, doanh thu 6.600.505. |
| Edge trả #6 với damageFee 1.000, rồi xem báo cáo 01–20/12 | Quyết toán hiển thị hoàn cọc 499.000 VND. Báo cáo hiển thị 5 đơn, 3 trễ, 60%, 4.280.000 VND. |

Truy vấn MySQL `SELECT id,status,late_fee,damage_fee,refund_amount,extra_charge,returned_date FROM rentals WHERE id IN (3,6,10,11,22,51,52) ORDER BY id;` trả 7 dòng RETURNED, cùng returned_date 2026-12-21. Các khoản lưu trùng với kết quả HTTP và Edge ở trên.


---

## 5. Phản biện mã agent – mục 4.4 (`sample-agent.diff`)

| STT | Đoạn mã lỗi | Hậu quả khi chạy thật (ví dụ bằng dữ liệu mẫu) | Cách sửa đúng |
|---|---|---|---|
| 1 | `rental.getExtensionCount() > MAX_EXTENSION_COUNT` | Đơn #9 đã có hai lần gia hạn. Đổi ngày kết thúc từ 2026-12-29 đến 2026-12-30 sẽ lọt qua điều kiện, dù cần trả 409. | Đổi điều kiện thành `>= MAX_EXTENSION_COUNT` và kiểm tra trong giao dịch trước khi cập nhật. |
| 2 | `other.getStartDate().isBefore(newEndDate)` | Gia hạn #7 đến 2026-12-24 sẽ đụng #8 đúng ngày 24. So sánh loại ngày bằng nhau và cho phép giữ trùng thiết bị. | Dùng `periodsOverlap(oldEndDate.plusDays(1), newEndDate, other.getStartDate(), other.getEndDate())` với đơn giữ cùng thiết bị. |
| 3 | `Math.round(dailyRate * 0.8 * addedDays)` khi thêm trên ba ngày | Gia hạn #1 thêm năm ngày đến 2026-12-28 cho phí 1.200.000 thay vì 1.380.000. | Tính ba ngày đầu ở 100%, hai ngày còn lại ở 80%, rồi làm tròn tổng. |

---

## 6. Git, phạm vi sửa và build (mục 4.5)

Kết quả Git tại commit mã nguồn `1f27077`, ngay trước khi commit phiếu nộp bài.

```text
> git log --oneline
1f27077 fix(rentals): preserve active filters and validate rental fees
3ee9732 feat(rentals): settle returns and report revenue
1262461 feat(rentals): persist priced rental extensions
17bbee4 fix(rentals): include end date and support pickup
6e7c55b docs(planning): specify LensHub rental workflows
780ba21 chore(init): add unmodified starter-kit

> git diff --stat 780ba21 HEAD
 AGENTS.md                                          |  10 ++
 .../superpowers/plans/2026-12-18-lenshub-rental.md |  70 ++++++++
 .../specs/2026-12-18-lenshub-rental-design.md      |  53 ++++++
 .../com/lenshub/controller/RentalController.java   |  45 ++++-
 .../java/com/lenshub/dto/ExtendRentalRequest.java  |   3 +
 .../java/com/lenshub/dto/ExtendRentalResponse.java |   7 +
 .../java/com/lenshub/dto/ReturnReportResponse.java |   3 +
 .../java/com/lenshub/model/RentalExtension.java    |  55 ++++++
 .../com/lenshub/repository/DeviceRepository.java   |   9 +
 .../repository/RentalExtensionRepository.java      |   9 +
 .../com/lenshub/repository/RentalRepository.java   |   9 +
 .../java/com/lenshub/service/RentalService.java    | 137 ++++++++++++++-
 lenshub-rental/database/init.sql                   |  11 ++
 lenshub-rental/frontend/src/App.jsx                | 188 +++++++++++++++++++--
 lenshub-rental/frontend/src/api/rentalsApi.js      |  32 +++-
 submission.md                                      |  11 +-
 16 files changed, 624 insertions(+), 28 deletions(-)

> git status --short
 M submission.md

> git diff --exit-code 780ba21 HEAD -- sample-agent.diff
(exit 0, không có diff)
```

Các thay đổi nằm trong mã LensHub, SQL khởi tạo và tài liệu nộp bài. Tệp diff mẫu, `.env`, build, cache và thư mục phụ thuộc không nằm trong commit.

```text
> npm run build
> lenshub-frontend@1.0.0 build
> vite build

vite v5.4.21 building for production...
transforming...
✓ 32 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.42 kB │ gzip:  0.29 kB
dist/assets/index-D5ARogeF.css    0.97 kB │ gzip:  0.47 kB
dist/assets/index-CUJLleDa.js   150.91 kB │ gzip: 48.55 kB
✓ built in 736ms

> .\gradlew.bat test --console=plain
> Task :compileJava UP-TO-DATE
> Task :processResources UP-TO-DATE
> Task :classes UP-TO-DATE
> Task :compileTestJava NO-SOURCE
> Task :processTestResources NO-SOURCE
> Task :testClasses UP-TO-DATE
> Task :test NO-SOURCE

BUILD SUCCESSFUL in 2s
2 actionable tasks: 2 up-to-date
```

Gradle biên dịch thành công và báo `test NO-SOURCE`. Các kết quả chức năng ở mục 2–4 được kiểm tra bằng HTTP, MySQL và Edge.

Kiểm tra hồi quy sau review:

- Edge giữ kết quả LENS khi phản hồi CAMERA đến muộn, và giữ bộ lọc CAMERA khi yêu cầu tạo đơn đang chờ. Chọn thiết bị #50 với giá ngày 101 VND rồi tạo đơn một ngày trả 201, đúng thiết bị và phí 101 VND.
- Tạo đơn hai ngày với thiết bị #60 có giá ngày 1.500.000.000 VND. Bản trước trả 201 với phí âm −1.294.967.296; bản sửa trả HTTP 400 `Amount exceeds supported range`.
