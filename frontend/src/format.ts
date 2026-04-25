/** Format an ISO timestamp for display in local time. */
export function formatDateLong(iso: string | null): string {
  if (!iso) return "Дата не выбрана";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Дата не выбрана";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatDateTimeLong(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Convert an ISO timestamp into the format accepted by <input type="datetime-local">. */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Convert a "YYYY-MM-DDTHH:mm" local value into an ISO UTC string. */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

/** e.g. 3 -> "03" */
export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

// ---------- date-only helpers (YYYY-MM-DD) ----------

export function todayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseIsoDate(s: string): Date {
  // "YYYY-MM-DD" parsed as local midnight
  const [y, m, day] = s.split("-").map((x) => parseInt(x, 10));
  return new Date(y, (m || 1) - 1, day || 1);
}

export function isoToDateInput(s: string | null | undefined): string {
  if (!s) return "";
  return s.slice(0, 10);
}

export function dateInputToIso(s: string): string {
  return s; // already YYYY-MM-DD
}

export function formatDayLong(s: string | null | undefined): string {
  if (!s) return "—";
  const d = parseIsoDate(s.slice(0, 10));
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function daysBetween(aIso: string, bIso: string): number {
  const a = parseIsoDate(aIso.slice(0, 10));
  const b = parseIsoDate(bIso.slice(0, 10));
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}
