// ---------- DTOs ----------

export interface MemberDTO {
  slot: 1 | 2;
  name: string | null;
  photo_url: string | null;
}

export type ThemeName = "rose" | "aurora" | "sunset" | "ocean" | "forest";
export type Appearance = "dark" | "light" | "auto";

export interface PairDTO {
  id: string;
  start_date: string | null;
  created_at: string;
  invite_token: string | null;
  members: MemberDTO[];
  me_slot: 1 | 2;
  theme: ThemeName;
  appearance: Appearance;
}

export interface InviteInfo {
  pair_id: string;
  full: boolean;
  inviter_name: string | null;
  inviter_photo_url: string | null;
}

export type Recurrence = "none" | "yearly" | "monthly";
export type Palette = "rose" | "violet" | "peach" | "mint" | "sky" | "amber";

export interface EventDTO {
  id: string;
  title: string;
  on_date: string; // YYYY-MM-DD
  recurrence: Recurrence;
  color: Palette;
  note: string | null;
  created_by_slot: number | null;
  created_at: string;
}

export type CountdownIcon =
  | "hourglass"
  | "heart"
  | "plane"
  | "rocket"
  | "cake"
  | "star"
  | "ring"
  | "calendar"
  | "graduation"
  | "bell";

export interface CountdownDTO {
  id: string;
  title: string;
  started_on: string; // YYYY-MM-DD
  target_on: string; // YYYY-MM-DD
  color: Palette;
  icon: CountdownIcon;
  note: string | null;
  created_by_slot: number | null;
  created_at: string;
}

export interface WishDTO {
  id: string;
  title: string;
  done: boolean;
  order_index: number;
  created_by_slot: number | null;
  completed_at: string | null;
  created_at: string;
}

export interface CapsuleDTO {
  id: string;
  author_slot: 1 | 2;
  title: string | null;
  unlock_on: string; // YYYY-MM-DD
  is_unlocked: boolean;
  body: string | null; // null while locked
  opened_at: string | null;
  created_at: string;
}

export interface DashboardDTO {
  pair: PairDTO;
  events: EventDTO[];
  countdowns: CountdownDTO[];
  wishes: WishDTO[];
  capsules: CapsuleDTO[];
}

const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");

export function absoluteUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path}`;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (token) headers.set("X-Member-Token", token);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const data = await res.json();
      detail = data.detail ?? detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail || `Request failed: ${res.status}`);
  }
  if (res.status === 204) return undefined as unknown as T;
  return (await res.json()) as T;
}

export const api = {
  createPair: () =>
    request<{ pair_id: string; member_token: string; invite_token: string }>(
      "/api/pair",
      { method: "POST" },
    ),

  inspectInvite: (inviteToken: string) =>
    request<InviteInfo>(`/api/pair/invite/${encodeURIComponent(inviteToken)}`),

  joinPair: (inviteToken: string) =>
    request<{ pair_id: string; member_token: string }>(
      `/api/pair/join/${encodeURIComponent(inviteToken)}`,
      { method: "POST" },
    ),

  getMyPair: (token: string) => request<PairDTO>("/api/pair/me", {}, token),

  getDashboard: (token: string) =>
    request<DashboardDTO>("/api/pair/me/dashboard", {}, token),

  updateStartDate: (token: string, startDate: string | null) =>
    request<PairDTO>(
      "/api/pair/me/start-date",
      { method: "PUT", body: JSON.stringify({ start_date: startDate }) },
      token,
    ),

  updateMe: (token: string, patch: { name?: string | null }) =>
    request<PairDTO>(
      "/api/pair/me",
      { method: "PUT", body: JSON.stringify(patch) },
      token,
    ),

  updateAppearance: (
    token: string,
    patch: { theme?: ThemeName; appearance?: Appearance },
  ) =>
    request<PairDTO>(
      "/api/pair/me/appearance",
      { method: "PUT", body: JSON.stringify(patch) },
      token,
    ),

  uploadPhoto: (token: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<PairDTO>(
      "/api/pair/me/photo",
      { method: "POST", body: form },
      token,
    );
  },

  deletePhoto: (token: string) =>
    request<PairDTO>("/api/pair/me/photo", { method: "DELETE" }, token),

  // events
  listEvents: (token: string) =>
    request<EventDTO[]>("/api/pair/me/events", {}, token),
  createEvent: (
    token: string,
    body: Omit<EventDTO, "id" | "created_at" | "created_by_slot">,
  ) =>
    request<EventDTO>(
      "/api/pair/me/events",
      { method: "POST", body: JSON.stringify(body) },
      token,
    ),
  updateEvent: (
    token: string,
    id: string,
    body: Omit<EventDTO, "id" | "created_at" | "created_by_slot">,
  ) =>
    request<EventDTO>(
      `/api/pair/me/events/${encodeURIComponent(id)}`,
      { method: "PUT", body: JSON.stringify(body) },
      token,
    ),
  deleteEvent: (token: string, id: string) =>
    request<void>(
      `/api/pair/me/events/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      token,
    ),

  // countdowns
  listCountdowns: (token: string) =>
    request<CountdownDTO[]>("/api/pair/me/countdowns", {}, token),
  createCountdown: (
    token: string,
    body: Omit<CountdownDTO, "id" | "created_at" | "created_by_slot">,
  ) =>
    request<CountdownDTO>(
      "/api/pair/me/countdowns",
      { method: "POST", body: JSON.stringify(body) },
      token,
    ),
  updateCountdown: (
    token: string,
    id: string,
    body: Omit<CountdownDTO, "id" | "created_at" | "created_by_slot">,
  ) =>
    request<CountdownDTO>(
      `/api/pair/me/countdowns/${encodeURIComponent(id)}`,
      { method: "PUT", body: JSON.stringify(body) },
      token,
    ),
  deleteCountdown: (token: string, id: string) =>
    request<void>(
      `/api/pair/me/countdowns/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      token,
    ),

  // wishes
  listWishes: (token: string) => request<WishDTO[]>("/api/pair/me/wishes", {}, token),
  createWish: (token: string, title: string) =>
    request<WishDTO>(
      "/api/pair/me/wishes",
      { method: "POST", body: JSON.stringify({ title }) },
      token,
    ),
  updateWish: (
    token: string,
    id: string,
    patch: { title?: string; done?: boolean },
  ) =>
    request<WishDTO>(
      `/api/pair/me/wishes/${encodeURIComponent(id)}`,
      { method: "PUT", body: JSON.stringify(patch) },
      token,
    ),
  deleteWish: (token: string, id: string) =>
    request<void>(
      `/api/pair/me/wishes/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      token,
    ),

  // capsules
  listCapsules: (token: string) =>
    request<CapsuleDTO[]>("/api/pair/me/capsules", {}, token),
  createCapsule: (
    token: string,
    body: { title: string | null; body: string; unlock_on: string },
  ) =>
    request<CapsuleDTO>(
      "/api/pair/me/capsules",
      { method: "POST", body: JSON.stringify(body) },
      token,
    ),
  openCapsule: (token: string, id: string) =>
    request<CapsuleDTO>(
      `/api/pair/me/capsules/${encodeURIComponent(id)}/open`,
      { method: "POST" },
      token,
    ),
  deleteCapsule: (token: string, id: string) =>
    request<void>(
      `/api/pair/me/capsules/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      token,
    ),
};
