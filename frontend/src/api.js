export const num = (n) => Math.round(n).toLocaleString("en-IN"),
  cash = (n) => "₹" + num(n);
export const unique = (rows, k) => [...new Set(rows.map((r) => r[k]))].sort();
export async function api(path, data, method) {
  const file = data instanceof FormData;
  const res = await fetch("/api/" + path, {
    method: method || (data ? "POST" : "GET"),
    headers: data && !file ? { "Content-Type": "application/json" } : {},
    body: file ? data : JSON.stringify(data),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw Error(
      Array.isArray(e.detail)
        ? e.detail.map((d) => d.loc.at(-1) + " " + d.msg).join(", ")
        : e.detail || "Could not complete request",
    );
  }
  return res.json();
}
export const url = (s) => "data:image/jpeg;base64," + s;
