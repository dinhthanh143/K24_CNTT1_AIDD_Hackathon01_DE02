import { useEffect, useRef, useState } from "react";
import { createRental, extendRental, fetchExtensions, fetchDevices, fetchHealth, fetchRentals, fetchReturnReport, pickUpRental, returnRental } from "./api/rentalsApi";

const INITIAL_FORM = {
  deviceId: "",
  customerName: "",
  startDate: "",
  endDate: "",
};

const STATUS_LABELS = {
  RESERVED: "Đã đặt",
  PICKED_UP: "Đang thuê",
  RETURNED: "Đã trả",
  CANCELLED: "Đã huỷ",
};

const money = (value) => `${Number(value || 0).toLocaleString("vi-VN")} VND`;

export default function App() {
  const [today, setToday] = useState("...");
  const [devices, setDevices] = useState([]);
  const [rentals, setRentals] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [filters, setFilters] = useState({ status: "", category: "", date: "" });
  const currentFilters = useRef(filters);
  const latestRefresh = useRef(0);
  const [banner, setBanner] = useState(null);
  const [extensionId, setExtensionId] = useState(null);
  const [newEndDate, setNewEndDate] = useState("");
  const [extensionHistory, setExtensionHistory] = useState(null);
  const [returnId, setReturnId] = useState(null);
  const [damageFee, setDamageFee] = useState("");
  const [settlement, setSettlement] = useState(null);
  const [reportDates, setReportDates] = useState({ from: "", to: "" });
  const [report, setReport] = useState(null);

  async function submitReturn(event) {
    event.preventDefault();
    await runAction(async () => {
      const { rental } = await returnRental(returnId, damageFee === "" ? undefined : Number(damageFee));
      setSettlement(rental);
      setReturnId(null);
      return rental;
    }, (rental) => `Đã trả máy cho đơn #${rental.id}`);
  }

  async function loadReport(event) {
    event.preventDefault();
    setReport(null);
    try {
      setReport(await fetchReturnReport(reportDates.from, reportDates.to));
      setBanner(null);
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  async function showHistory(id) {
    try {
      const { history } = await fetchExtensions(id);
      setExtensionHistory({ id, history });
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  async function submitExtension(event) {
    event.preventDefault();
    await runAction(async () => {
      const result = await extendRental(extensionId, newEndDate);
      setExtensionHistory({ id: extensionId, history: result.history });
      setExtensionId(null);
      return result;
    }, ({ fee }) => `Đã gia hạn. Phí lần này: ${money(fee)}`);
  }

  async function refreshList() {
    const request = ++latestRefresh.current;
    try {
      const [healthData, rentalsData] = await Promise.all([fetchHealth(), fetchRentals(currentFilters.current)]);
      if (request === latestRefresh.current) {
        setToday(healthData.today);
        setRentals(rentalsData.rentals);
      }
    } catch (err) {
      if (request === latestRefresh.current) {
        setBanner({ type: "err", text: err.message });
      }
    }
  }

  useEffect(() => {
    refreshList();
    fetchDevices()
      .then((data) => setDevices(data.devices))
      .catch((err) => setBanner({ type: "err", text: err.message }));
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    try {
      const data = await createRental({ ...form, deviceId: Number(form.deviceId) });
      setBanner({ type: "ok", text: `Đã tạo đơn #${data.rental.id}` });
      setForm(INITIAL_FORM);
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  async function runAction(action, message) {
    try {
      const result = await action();
      setBanner({ type: "ok", text: message(result) });
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  function changeFilter(field, value) {
    const next = { ...currentFilters.current, [field]: value };
    currentFilters.current = next;
    setFilters(next);
    refreshList();
  }

  return (
    <div>
      <h1>LensHub</h1>
      <div className="meta">Quản lý thuê thiết bị chụp ảnh · Ngày hệ thống: {today}</div>

      {banner && <div className={`banner ${banner.type}`}>{banner.text}</div>}

      <div className="card">
        <h3>Tạo đơn thuê</h3>
        <form className="form-grid" onSubmit={handleCreate}>
          <select aria-label="Thiết bị cho thuê" required value={form.deviceId} onChange={(e) => setForm({ ...form, deviceId: e.target.value })}>
            <option value="" disabled>Chọn thiết bị</option>
            {devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.name} ({money(device.dailyRate)}/ngày)
              </option>
            ))}
          </select>
          <input
            placeholder="Tên khách"
            value={form.customerName}
            onChange={(e) => setForm({ ...form, customerName: e.target.value })}
          />
          <span />
          <label>
            Từ ngày <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </label>
          <label>
            Đến ngày <input type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </label>
          <button type="submit">Tạo đơn</button>
        </form>
      </div>

      <div className="card">
        <div className="filter-row">
          <select value={filters.status} onChange={(e) => changeFilter("status", e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select aria-label="Loại thiết bị" value={filters.category} onChange={(e) => changeFilter("category", e.target.value)}>
            <option value="">Tất cả loại thiết bị</option>
            <option value="CAMERA">Máy ảnh</option>
            <option value="LENS">Ống kính</option>
          </select>
          <label>
            Đang thuê vào ngày <input type="date" value={filters.date} onChange={(e) => changeFilter("date", e.target.value)} />
          </label>
        </div>
        <table>
          <thead>
            <tr>
              <th>ID</th><th>Thiết bị</th><th>Khách</th><th>Thời gian</th><th>Tiền thuê</th><th>Cọc</th><th>Trạng thái</th><th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rentals.map((rental) => (
              <tr key={rental.id}>
                <td>{rental.id}</td>
                <td>{rental.device?.name}</td>
                <td>{rental.customerName}</td>
                <td>{rental.startDate} → {rental.endDate}</td>
                <td>{money(rental.rentalFee + rental.extensionFee)}</td>
                <td>{money(rental.deposit)}</td>
                <td>{STATUS_LABELS[rental.status] || rental.status}</td>
                <td>
                  {["RESERVED", "PICKED_UP"].includes(rental.status) && (
                    <button onClick={() => { setExtensionId(rental.id); setNewEndDate(""); }}>Gia hạn</button>
                  )}
                  {rental.status === "PICKED_UP" && (
                    <button onClick={() => { setReturnId(rental.id); setDamageFee(""); }}>Trả máy</button>
                  )}
                  {rental.status === "RETURNED" && (
                    <button onClick={() => setSettlement(rental)}>Xem quyết toán</button>
                  )}
                  <button onClick={() => showHistory(rental.id)}>Lịch sử gia hạn</button>
                  {rental.status === "RESERVED" && (
                    <button onClick={() => runAction(() => pickUpRental(rental.id), () => `Đã nhận máy cho đơn #${rental.id}`)}>
                      Nhận máy
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {returnId !== null && (
          <form onSubmit={submitReturn} className="filter-row">
            <label>Phí hư hỏng đơn #{returnId}
              <input type="number" min="0" max="2147483647" step="1" value={damageFee}
                onChange={(e) => setDamageFee(e.target.value)} />
            </label>
            <button type="submit">Xác nhận trả máy</button>
            <button type="button" onClick={() => setReturnId(null)}>Đóng</button>
          </form>
        )}
        {settlement && (
          <section>
            <h3>Quyết toán đơn #{settlement.id}</h3>
            <ul>
              <li>Ngày trả: {settlement.returnedDate}</li>
              <li>Phí trễ: {money(settlement.lateFee)}</li>
              <li>Phí hư hỏng: {money(settlement.damageFee)}</li>
              <li>Hoàn cọc: {money(settlement.refundAmount)}</li>
              <li>Thu thêm: {money(settlement.extraCharge)}</li>
            </ul>
          </section>
        )}
        {extensionId !== null && (
          <form onSubmit={submitExtension} className="filter-row">
            <label>Ngày trả mới cho đơn #{extensionId}
              <input type="date" required value={newEndDate} onChange={(e) => setNewEndDate(e.target.value)} />
            </label>
            <button type="submit">Xác nhận gia hạn</button>
            <button type="button" onClick={() => setExtensionId(null)}>Đóng</button>
          </form>
        )}
        {extensionHistory && (
          <section>
            <h3>Lịch sử gia hạn đơn #{extensionHistory.id}</h3>
            {extensionHistory.history.length === 0 ? <p>Chưa có bản ghi chi tiết.</p> : (
              <ul>
                {extensionHistory.history.map((entry) => (
                  <li key={entry.id}>
                    {entry.createdDate} · {entry.oldEndDate} → {entry.newEndDate} · thêm {entry.addedDays} ngày · {money(entry.fee)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      <section className="card">
        <h3>Báo cáo trả máy</h3>
        <form className="filter-row" onSubmit={loadReport}>
          <label>Từ ngày báo cáo
            <input type="date" required value={reportDates.from}
              onChange={(e) => setReportDates({ ...reportDates, from: e.target.value })} />
          </label>
          <label>Đến ngày báo cáo
            <input type="date" required value={reportDates.to}
              onChange={(e) => setReportDates({ ...reportDates, to: e.target.value })} />
          </label>
          <button type="submit">Xem báo cáo</button>
        </form>
        {report && (
          <ul>
            <li>Số đơn đã trả: {report.returnedCount}</li>
            <li>Số đơn trả trễ: {report.lateCount}</li>
            <li>Tỷ lệ trả trễ: {report.lateRate}%</li>
            <li>Doanh thu: {money(report.revenue)}</li>
          </ul>
        )}
      </section>
    </div>
  );
}
