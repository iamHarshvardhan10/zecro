import { ApiError } from "@/lib/api";
import type { JoinResult, RoomPreview, RoomState } from "@/types/meet";

// The meeting room's calls (/api/public/meet/:code). They work for guests too: after joining, every
// call carries the visit's id and secret.

type Visit = { code: string; participantId: string; token: string };

async function call<T>(method: string, path: string, body?: unknown, visit?: Visit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/public/meet${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(visit ? { "X-Meet-Participant": visit.participantId, "X-Meet-Token": visit.token } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach the meeting. Check your connection.");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.message ?? "Something went wrong");
  return data as T;
}

export const roomApi = {
  preview: (code: string) => call<RoomPreview>("GET", `/${code}`),
  join: (code: string, name: string, email?: string) => call<JoinResult>("POST", `/${code}/join`, { name, email }),
  eventsUrl: (v: Visit) => `/api/public/meet/${v.code}/events?${new URLSearchParams({ p: v.participantId, t: v.token })}`,
  enter: (v: Visit) => call<RoomState>("POST", `/${v.code}/enter`, undefined, v),
  signal: (v: Visit, to: string, data: unknown) => call<void>("POST", `/${v.code}/signal`, { to, data }, v),
  media: (v: Visit, media: Record<string, boolean>) => call<void>("POST", `/${v.code}/media`, media, v),
  chat: (v: Visit, body: string) => call<void>("POST", `/${v.code}/chat`, { body }, v),
  caption: (v: Visit, text: string, final: boolean) => call<void>("POST", `/${v.code}/caption`, { text, final }, v),
  reaction: (v: Visit, emoji: string) => call<void>("POST", `/${v.code}/reaction`, { emoji }, v),
  transcription: (v: Visit, on: boolean) => call<void>("POST", `/${v.code}/transcription`, { on }, v),
  lobby: (v: Visit, on: boolean) => call<void>("POST", `/${v.code}/lobby`, { on }, v),
  admit: (v: Visit, participantId: string, allow: boolean) => call<void>("POST", `/${v.code}/admit`, { participantId, allow }, v),
  remove: (v: Visit, participantId: string) => call<void>("POST", `/${v.code}/remove`, { participantId }, v),
  leave: (v: Visit) => call<void>("POST", `/${v.code}/leave`, undefined, v),
  end: (v: Visit) => call<void>("POST", `/${v.code}/end`, undefined, v),
  /** Recording pieces go to the team API (signed-in members only). */
  uploadChunk: async (meetingId: string, recordingId: string, seq: number, blob: Blob) => {
    const res = await fetch(`/api/meetings/${meetingId}/recordings/${recordingId}/chunks?seq=${seq}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/octet-stream" },
      body: blob,
    });
    if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).message ?? "Upload failed");
  },
};

export type { Visit };
