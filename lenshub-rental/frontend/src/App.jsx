import { useEffect, useState } from "react";
import { createRental, extendRental, fetchExtensions, fetchDevices, fetchHealth, fetchRentals, pickUpRental } from "./api/rentalsApi";

const INITIAL_FORM = {
  deviceId: "1",
  customerName: "",
  startDate: "2026-12-24",
  endDate: "2026-12-25",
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
  const [banner, setBanner] = useState(null);
  const [extensionId, setExtensionId] = useState(null);
  const [newEndDate, setNewEndDate] = useState("");
  const [extensionHistory, setExtensionHistory] = useState(null);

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

  async function refreshList(nextFilters = filters) {
    try {
      const [healthData, rentalsData] = await Promise.all([fetchHealth(), fetchRentals(nextFilters)]);
      setToday(healthData.today);
      setRentals(rentalsData.rentals);
    } catch (err) {
      setBanner({ type: "err", text: err.message });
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
    const next = { ...filters, [field]: value };
    setFilters(next);
    refreshList(next);
  }

  return (
    <div>
      <h1>LensHub</h1>
      <div className="meta">Quản lý thuê thiết bị chụp ảnh · Ngày hệ thống: {today}</div>

      {banner && <div className={`banner ${banner.type}`}>{banner.text}</div>}

      <div className="card">
        <h3>Tạo đơn thuê</h3>
        <form className="form-grid" onSubmit={handleCreate}>
          <select value={form.deviceId} onChange={(e) => setForm({ ...form, deviceId: e.target.value })}>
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
            Từ ngày <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </label>
          <label>
            Đến ngày <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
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
    </div>
  );
}
