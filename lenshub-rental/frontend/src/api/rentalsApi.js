async function parseResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchHealth() {
  return parseResponse(await fetch("/api/health"));
}

export async function fetchDevices() {
  return parseResponse(await fetch("/api/devices"));
}

export async function fetchRentals({ status = "", category = "", date = "" } = {}) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (category) params.set("category", category);
  if (date) params.set("date", date);
  const query = params.toString();
  return parseResponse(await fetch(`/api/rentals${query ? `?${query}` : ""}`));
}

async function postRentalAction(id, action, payload) {
  return parseResponse(await fetch(`/api/rentals/${id}/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }));
}

export function returnRental(id, damageFee) {
  return postRentalAction(id, "return", { damageFee });
}

export function fetchReturnReport(from, to) {
  const query = new URLSearchParams({ from, to });
  return fetch(`/api/rentals/return-report?${query}`).then(parseResponse);
}

export function extendRental(id, newEndDate) {
  return postRentalAction(id, "extend", { newEndDate });
}

export function fetchExtensions(id) {
  return fetch(`/api/rentals/${id}/extensions`).then(parseResponse);
}

export function pickUpRental(id) {
  return fetch(`/api/rentals/${id}/pickup`, { method: "POST" }).then(parseResponse);
}

export async function createRental(payload) {
  return parseResponse(
    await fetch("/api/rentals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}
