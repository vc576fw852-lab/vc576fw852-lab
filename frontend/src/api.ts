export interface MemberDTO {
  slot: 1 | 2;
  name: string | null;
  photo_url: string | null;
}

export interface PairDTO {
  id: string;
  start_date: string | null;
  created_at: string;
  invite_token: string | null;
  members: MemberDTO[];
  me_slot: 1 | 2;
}

export interface InviteInfo {
  pair_id: string;
  full: boolean;
  inviter_name: string | null;
  inviter_photo_url: string | null;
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

  updateStartDate: (token: string, startDate: string | null) =>
    request<PairDTO>(
      "/api/pair/me/start-date",
      {
        method: "PUT",
        body: JSON.stringify({ start_date: startDate }),
      },
      token,
    ),

  updateMe: (token: string, patch: { name?: string | null }) =>
    request<PairDTO>(
      "/api/pair/me",
      {
        method: "PUT",
        body: JSON.stringify(patch),
      },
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
};
