export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getYesterdayDateString(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isOverdue(dueDate: string | null, status: "pending" | "completed"): boolean {
  if (!dueDate || status === "completed") return false;
  return dueDate < getTodayDateString();
}

export function isDueToday(dueDate: string | null): boolean {
  if (!dueDate) return false;
  return dueDate === getTodayDateString();
}

export function isUpcoming(dueDate: string | null, days = 7): boolean {
  if (!dueDate) return false;
  const today = getTodayDateString();
  if (dueDate <= today) return false;
  const target = new Date();
  target.setDate(target.getDate() + days);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, "0");
  const d = String(target.getDate()).padStart(2, "0");
  return dueDate <= `${y}-${m}-${d}`;
}

export function formatDueDate(dueDate: string | null, dueTime: string | null): string {
  if (!dueDate) return "";
  const today = getTodayDateString();
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, "0")}-${String(tomorrowDate.getDate()).padStart(2, "0")}`;

  let label = dueDate;
  if (dueDate === today) {
    label = "Today";
  } else if (dueDate === tomorrow) {
    label = "Tomorrow";
  } else {
    const [year, month, day] = dueDate.split("-").map(Number);
    const dt = new Date(year, (month ?? 1) - 1, day ?? 1);
    label = dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  if (dueTime) {
    return `${label} at ${formatTime(dueTime)}`;
  }
  return label;
}

export function formatTime(time24: string): string {
  const [hStr, mStr] = time24.split(":");
  const h = Number(hStr);
  const m = Number(mStr ?? 0);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function buildReminderIso(dueDate: string | null, dueTime: string | null): string | null {
  if (!dueDate) return null;
  const time = dueTime || "09:00";
  const [y, m, d] = dueDate.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1, hh ?? 9, mm ?? 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString();
}
