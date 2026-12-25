/** Zecroo Meet. Mirrors backend/src/services/meet.service.js. */

export type MeetingStatus = "scheduled" | "live" | "ended" | "cancelled";
type Ref = { id: string; name: string };

export type MeetingSummary = {
  id: string;
  code: string;
  url: string;
  title: string;
  status: MeetingStatus;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  timeZone: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  host: Ref | null;
  client: Ref | null;
  deal: { id: string; title: string } | null;
  invitees: number;
  attendees: number;
  recordings: number;
  transcriptLines: number;
  chatMessages: number;
  canManage: boolean;
  missed?: boolean;
};

export type MeetingDetail = MeetingSummary & {
  description: string | null;
  notes: string | null;
  lobby: boolean;
  crmActivityId: string | null;
  createdAt: string;
  inviteesList: { id: string; userId: string | null; name: string; email: string; isMember: boolean; emailedAt: string | null; attended: boolean }[];
  attendance: {
    name: string;
    email: string | null;
    userId: string | null;
    role: "host" | "member" | "guest";
    firstJoinedAt: string;
    lastLeftAt: string | null;
    seconds: number;
    visits: number;
    present: boolean;
  }[];
  lobbyLog: { name: string; email: string | null; requestedAt: string; denied: boolean }[];
  messages: { id: string; name: string; body: string; createdAt: string }[];
  transcript: { id: string; speaker: string; text: string; offsetMs: number; createdAt: string }[];
  recordingsList: {
    id: string;
    status: "recording" | "ready" | "failed";
    size: number;
    durationSeconds: number | null;
    startedAt: string;
    endedAt: string | null;
    startedBy: Ref | null;
    url: string;
  }[];
};

export type MeetingOptions = {
  members: { id: string; name: string; email: string; designation: string | null }[];
  clients: {
    id: string;
    name: string;
    contacts: { id: string; name: string; email: string | null; designation: string | null }[];
    deals: { id: string; title: string }[];
  }[];
  canLinkClients: boolean;
};

export type MeetingInput = {
  title: string;
  description?: string | null;
  clientId?: string | null;
  dealId?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  timeZone?: string;
  memberIds?: string[];
  guests?: { email: string; name?: string | null }[];
  lobby?: boolean;
  sendInvites?: boolean;
  addToCalendar?: boolean;
};

// ---------- The room ----------

export type MediaState = { audio?: boolean; video?: boolean; screen?: boolean; hand?: boolean };

export type RoomParticipant = { id: string; name: string; role: "host" | "member" | "guest"; userId: string | null; media: MediaState; joinedAt: string | null };

export type RoomPreview = {
  meeting: {
    title: string;
    status: MeetingStatus;
    organizationName: string;
    hostName: string | null;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    timeZone: string;
    lobby: boolean;
    inRoom: number;
    id?: string;
  };
  me: { name: string; email: string; member: boolean; isHost: boolean } | null;
  iceServers: RTCIceServer[];
};

export type JoinResult = { participantId: string; token: string; role: RoomParticipant["role"]; admitted: boolean; meetingId?: string };

export type RoomChat = { id: string; name: string; participantId: string | null; body: string; createdAt: string };

export type RoomState = {
  me: RoomParticipant;
  participants: RoomParticipant[];
  messages: RoomChat[];
  lobby: { id: string; name: string; email: string | null; requestedAt: string }[];
  recording: { on: boolean; by?: { id: string; name: string } | null; recordingId?: string };
  transcribing: boolean;
  lobbyOn: boolean;
  startedAt: string | null;
  meetingId?: string;
};

export type RoomEvent =
  | { type: "connected" }
  | { type: "admitted"; by: string }
  | { type: "denied"; by: string }
  | { type: "removed"; by: string }
  | { type: "ended" }
  | { type: "knock"; participant: { id: string; name: string; email: string | null; requestedAt: string } }
  | { type: "lobby-handled"; participantId: string; allowed: boolean; by?: string }
  | { type: "joined"; participant: RoomParticipant }
  | { type: "left"; participantId: string }
  | { type: "signal"; from: string; data: SignalData }
  | { type: "media"; participantId: string; media: MediaState }
  | { type: "chat"; message: RoomChat }
  | { type: "caption"; participantId: string; name: string; text: string; final: boolean }
  | { type: "reaction"; participantId: string; name: string; emoji: string }
  | { type: "transcribing"; on: boolean; by: string }
  | { type: "recording"; on: boolean; by?: { id: string; name: string } | null; recordingId?: string }
  | { type: "settings"; lobby: boolean };

export type SignalData =
  | { kind: "description"; description: RTCSessionDescriptionInit }
  | { kind: "candidate"; candidate: RTCIceCandidateInit };
