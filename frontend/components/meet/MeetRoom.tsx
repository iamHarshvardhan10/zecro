"use client";

import {
  Captions,
  CaptionsOff,
  Check,
  Copy,
  Hand,
  Info,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  MonitorUp,
  MoreVertical,
  PhoneOff,
  ScreenShare,
  SendHorizonal,
  Smile,
  UserMinus,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { CAPTION_LANGUAGES } from "./transcriber";
import { useMeetingRoom, type MeetingRoom, type Person } from "./useMeetingRoom";

// The meeting room clients and the team open from the link (/m/<code>). It shows only the
// organization's name: guests see "ABC Designs", never the software behind it.

const AVATAR_COLORS = ["#1a73e8", "#e8710a", "#188038", "#a142f4", "#d93025", "#12b5cb", "#f538a0", "#7cb342"];
const colorFor = (name: string) => AVATAR_COLORS[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
const REACTIONS = ["👍", "👏", "😂", "🎉", "❤️", "😮", "🤔", "🙏"];

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function VideoView({ stream, mirror, muted, className, videoRef }: { stream: MediaStream | null; mirror?: boolean; muted?: boolean; className?: string; videoRef?: (el: HTMLVideoElement | null) => void }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <video
      ref={(el) => {
        ref.current = el;
        videoRef?.(el);
      }}
      autoPlay
      playsInline
      muted={muted}
      className={cn("h-full w-full object-cover", mirror && "-scale-x-100", className)}
    />
  );
}

function Avatar({ name, size = 96 }: { name: string; size?: number }) {
  return (
    <span className="grid place-items-center rounded-full font-medium text-white select-none" style={{ width: size, height: size, background: colorFor(name), fontSize: size * 0.42 }}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function RoundButton({ label, onClick, active = true, danger, children, className, badge }: { label: string; onClick: () => void; active?: boolean; danger?: boolean; children: ReactNode; className?: string; badge?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "relative grid size-12 place-items-center rounded-full transition-colors [&_svg]:size-5",
        danger ? "bg-[#ea4335] text-white hover:bg-[#d93025]" : active ? "bg-[#3c4043] text-white hover:bg-[#4a4e52]" : "bg-[#ea4335] text-white hover:bg-[#d93025]",
        className,
      )}
    >
      {children}
      {badge}
    </button>
  );
}

// ---------- Before joining ----------

function PreJoin({ room }: { room: MeetingRoom }) {
  const p = room.preview!;
  const [name, setName] = useState(p.me?.name ?? "");
  const [email, setEmail] = useState(p.me?.email ?? "");
  const member = !!p.me;
  const asks = !member && p.meeting.lobby;
  const joining = room.stage === "joining";
  const when = p.meeting.scheduledStart
    ? new Date(p.meeting.scheduledStart).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
    : null;

  return (
    <div className="flex min-h-svh flex-col bg-white text-[#202124]">
      <header className="flex h-16 items-center gap-3 px-6">
        <span className="grid size-9 place-items-center rounded-lg bg-[#1a73e8] text-white">
          <Video className="size-5" />
        </span>
        <span className="text-[22px] text-[#5f6368]">{p.meeting.organizationName}</span>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-10 px-6 pb-10 lg:flex-row">
        <div className="relative aspect-video w-full max-w-[740px] overflow-hidden rounded-lg bg-[#202124] shadow-md">
          {room.localStream && room.videoOn ? (
            <VideoView stream={room.localStream} mirror muted />
          ) : (
            <div className="grid h-full place-items-center text-white">
              <div className="flex flex-col items-center gap-3">
                <Avatar name={name || "?"} />
                <p className="text-lg">{room.localStream ? "Camera is off" : "Starting camera…"}</p>
              </div>
            </div>
          )}
          <p className="absolute top-3 left-4 text-sm text-white drop-shadow">{name}</p>
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-4">
            <RoundButton label={room.audioOn ? "Turn off microphone" : "Turn on microphone"} active={room.audioOn} onClick={room.toggleAudio} className="border border-white/70 bg-transparent">
              {room.audioOn ? <Mic /> : <MicOff />}
            </RoundButton>
            <RoundButton label={room.videoOn ? "Turn off camera" : "Turn on camera"} active={room.videoOn} onClick={room.toggleVideo} className="border border-white/70 bg-transparent">
              {room.videoOn ? <Video /> : <VideoOff />}
            </RoundButton>
          </div>
        </div>

        <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
          <div>
            <h1 className="text-[28px] leading-tight">{member ? "Ready to join?" : "What's your name?"}</h1>
            <p className="mt-2 text-sm text-[#5f6368]">{p.meeting.title}</p>
            {when && <p className="text-sm text-[#5f6368]">{when}</p>}
            <p className="mt-3 text-sm text-[#5f6368]">
              {p.meeting.inRoom === 0 ? "No one else is here" : `${p.meeting.inRoom} ${p.meeting.inRoom === 1 ? "person is" : "people are"} in the call`}
            </p>
          </div>
          {!member && (
            <div className="w-full space-y-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={80}
                autoFocus
                className="h-14 w-full rounded border border-[#dadce0] px-4 text-base outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8]"
              />
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (optional)"
                type="email"
                maxLength={200}
                className="h-11 w-full rounded border border-[#dadce0] px-4 text-sm outline-none focus:border-[#1a73e8]"
              />
            </div>
          )}
          {room.deviceError && (
            <p className="w-full rounded-lg bg-[#fef7e0] px-3 py-2 text-left text-sm text-[#7a5b00]">
              {room.deviceError}{" "}
              <button type="button" className="font-medium underline" onClick={room.retryDevices}>
                Try again
              </button>
            </p>
          )}
          {room.error && <p className="w-full rounded-lg bg-[#fce8e6] px-3 py-2 text-sm text-[#c5221f]">{room.error}</p>}
          <button
            type="button"
            disabled={joining || !name.trim()}
            onClick={() => room.join(name.trim(), email.trim() || undefined)}
            className="flex h-12 items-center gap-2 rounded-full bg-[#1a73e8] px-8 text-sm font-medium text-white shadow-sm hover:bg-[#1765cc] disabled:opacity-50"
          >
            {joining && <Loader2 className="size-4 animate-spin" />}
            {asks ? "Ask to join" : "Join now"}
          </button>
          {asks && <p className="text-xs text-[#5f6368]">Someone in the meeting will let you in.</p>}
        </div>
      </main>
    </div>
  );
}

function StatusScreen({ room, title, text, children }: { room: MeetingRoom; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-white text-[#202124]">
      <header className="flex h-16 items-center gap-3 px-6">
        <span className="grid size-9 place-items-center rounded-lg bg-[#1a73e8] text-white">
          <Video className="size-5" />
        </span>
        <span className="text-[22px] text-[#5f6368]">{room.preview?.meeting.organizationName ?? ""}</span>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-20 text-center">
        <h1 className="text-[32px] leading-tight">{title}</h1>
        {text && <p className="max-w-md text-[#5f6368]">{text}</p>}
        {children}
      </main>
    </div>
  );
}

// ---------- In the room ----------

function Tile({
  person,
  stream,
  isMe,
  speaking,
  mirror,
  big,
  videoRef,
}: {
  person: { id: string; name: string; media: { audio?: boolean; video?: boolean; screen?: boolean; hand?: boolean } };
  stream: MediaStream | null;
  isMe?: boolean;
  speaking?: boolean;
  mirror?: boolean;
  big?: boolean;
  videoRef?: (el: HTMLVideoElement | null) => void;
}) {
  const showVideo = !!stream?.getVideoTracks().length && (person.media.video !== false || !!person.media.screen);
  return (
    <div
      data-tile
      data-name={isMe ? `${person.name} (You)` : person.name}
      data-show={showVideo ? "1" : "0"}
      className={cn("relative h-full w-full overflow-hidden rounded-lg bg-[#3c4043] transition-shadow", speaking && "ring-4 ring-[#8ab4f8]")}
    >
      {stream && (
        <VideoView
          stream={stream}
          mirror={mirror}
          muted={isMe}
          videoRef={videoRef}
          className={cn(!showVideo && "invisible", person.media.screen && "object-contain")}
        />
      )}
      {!showVideo && (
        <div className="absolute inset-0 grid place-items-center">
          <Avatar name={person.name} size={big ? 140 : 80} />
        </div>
      )}
      <div className="absolute bottom-2 left-3 flex items-center gap-1.5 text-sm font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
        {person.media.hand && <Hand className="size-4 text-[#fdd663]" />}
        {person.media.screen ? `${isMe ? "You are" : `${person.name} is`} presenting` : isMe ? "You" : person.name}
      </div>
      {person.media.audio === false && (
        <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-black/50 text-white">
          <MicOff className="size-4" />
        </span>
      )}
      {person.media.hand && (
        <span className="absolute top-2 left-2 grid size-8 place-items-center rounded-full bg-white text-[#202124]">
          <Hand className="size-4" />
        </span>
      )}
    </div>
  );
}

type Panel = "people" | "chat" | "info" | null;

function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-lg bg-white text-[#202124] sm:w-[360px]">
      <div className="flex h-16 items-center justify-between px-6">
        <h2 className="text-lg">{title}</h2>
        <button type="button" aria-label="Close" onClick={onClose} className="grid size-10 place-items-center rounded-full hover:bg-[#f1f3f4]">
          <X className="size-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
    </aside>
  );
}

function ChatPanel({ room, onClose }: { room: MeetingRoom; onClose: () => void }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces: scrollIntoView may return a promise, and an effect must return nothing but a cleanup.
    end.current?.scrollIntoView({ block: "end" });
  }, [room.messages.length]);
  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      await room.sendChat(body);
      setText("");
    } finally {
      setSending(false);
    }
  };
  return (
    <SidePanel title="In-call messages" onClose={onClose}>
      <div className="flex h-full flex-col">
        <p className="mb-3 rounded-lg bg-[#f1f3f4] px-3 py-2 text-xs text-[#5f6368]">Messages can be seen by people in the call and are kept with the meeting&apos;s record.</p>
        <div className="flex-1 space-y-4">
          {room.messages.map((m) => (
            <div key={m.id}>
              <p className="text-[13px]">
                <b className="font-medium">{m.participantId === room.me?.id ? "You" : m.name}</b>{" "}
                <span className="text-xs text-[#5f6368]">{new Date(m.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
              </p>
              <p className="text-sm break-words whitespace-pre-wrap">{m.body}</p>
            </div>
          ))}
          <div ref={end} />
        </div>
        <div className="sticky bottom-0 mt-3 flex items-center gap-2 rounded-full bg-[#f1f3f4] py-1 pr-1 pl-4">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
            placeholder="Send a message"
            maxLength={2000}
            className="h-10 flex-1 bg-transparent text-sm outline-none"
          />
          <button type="button" aria-label="Send" disabled={!text.trim() || sending} onClick={send} className="grid size-10 place-items-center rounded-full text-[#1a73e8] hover:bg-white disabled:text-[#bdc1c6]">
            <SendHorizonal className="size-5" />
          </button>
        </div>
      </div>
    </SidePanel>
  );
}

function PeoplePanel({ room, onClose }: { room: MeetingRoom; onClose: () => void }) {
  const staff = room.me?.role !== "guest";
  const everyone = [...(room.me ? [{ ...room.me, isMe: true }] : []), ...[...room.people.values()].map((p) => ({ ...p, isMe: false }))];
  return (
    <SidePanel title="People" onClose={onClose}>
      {staff && room.lobby.length > 0 && (
        <div className="mb-4 rounded-lg border border-[#dadce0] p-3">
          <p className="mb-2 text-xs font-medium tracking-wide text-[#5f6368] uppercase">Waiting to join ({room.lobby.length})</p>
          {room.lobby.map((g) => (
            <div key={g.id} className="flex items-center gap-3 py-1.5">
              <Avatar name={g.name} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{g.name}</p>
                {g.email && <p className="truncate text-xs text-[#5f6368]">{g.email}</p>}
              </div>
              <button type="button" onClick={() => room.admit(g.id, false)} className="rounded-full px-3 py-1.5 text-sm text-[#1a73e8] hover:bg-[#e8f0fe]">
                Deny
              </button>
              <button type="button" onClick={() => room.admit(g.id, true)} className="rounded-full px-3 py-1.5 text-sm font-medium text-[#1a73e8] hover:bg-[#e8f0fe]">
                Admit
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="mb-2 text-xs font-medium tracking-wide text-[#5f6368] uppercase">In the meeting ({everyone.length})</p>
      {everyone.map((p) => (
        <div key={p.id} className="group flex items-center gap-3 py-2">
          <Avatar name={p.name} size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">
              {p.name}
              {p.isMe && " (You)"}
            </p>
            <p className="text-xs text-[#5f6368]">{p.role === "host" ? "Meeting host" : p.role === "guest" ? "Guest" : ""}</p>
          </div>
          {p.media.hand && <Hand className="size-4 text-[#e37400]" />}
          {p.media.audio === false ? <MicOff className="size-4 text-[#5f6368]" /> : <Mic className="size-4 text-[#5f6368]" />}
          {staff && !p.isMe && p.role !== "host" && (
            <button type="button" aria-label={`Remove ${p.name}`} title="Remove from the call" onClick={() => room.removePerson(p.id)} className="hidden size-8 place-items-center rounded-full text-[#5f6368] group-hover:grid hover:bg-[#f1f3f4]">
              <UserMinus className="size-4" />
            </button>
          )}
        </div>
      ))}
    </SidePanel>
  );
}

function InfoPanel({ room, onClose }: { room: MeetingRoom; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? window.location.href.split("?")[0] : "";
  const staff = room.me?.role !== "guest";
  return (
    <SidePanel title="Meeting details" onClose={onClose}>
      <p className="mb-1 text-sm font-medium">{room.preview?.meeting.title}</p>
      <p className="mb-4 text-sm text-[#5f6368]">Joining info</p>
      <p className="mb-3 text-sm break-all">{url}</p>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
        className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-[#1a73e8] hover:bg-[#e8f0fe]"
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy joining info"}
      </button>
      <div className="mt-6 space-y-2 border-t border-[#dadce0] pt-4">
        <p className="text-sm">Language you speak</p>
        <p className="text-xs text-[#5f6368]">Your captions and transcript lines are written in this language (Hindi also understands Hinglish).</p>
        <CaptionLanguageSelect room={room} light />
      </div>
      {staff && (
        <div className="mt-6 space-y-4 border-t border-[#dadce0] pt-4">
          <label className="flex items-start justify-between gap-3 text-sm">
            <span>
              <span className="block">Guests must ask to join</span>
              <span className="text-xs text-[#5f6368]">People outside your organization wait until someone admits them.</span>
            </span>
            <input type="checkbox" checked={room.lobbyOn} onChange={(e) => room.setLobbyMode(e.target.checked)} className="mt-1 size-4 accent-[#1a73e8]" />
          </label>
          <label className="flex items-start justify-between gap-3 text-sm">
            <span>
              <span className="block">Captions & transcript</span>
              <span className="mb-1 block text-xs text-[#5f6368]">Each person picks the language they speak, below.</span>
              <span className="text-xs text-[#5f6368]">
                {room.canTranscribe ? "Transcribes what everyone says and saves it with the meeting." : "Your browser can't transcribe; others' speech still appears if their browser can."}
              </span>
            </span>
            <input type="checkbox" checked={room.transcribing} onChange={(e) => room.setTranscription(e.target.checked)} className="mt-1 size-4 accent-[#1a73e8]" />
          </label>
        </div>
      )}
    </SidePanel>
  );
}

/** The language this person speaks; their browser transcribes their microphone in it. */
function CaptionLanguageSelect({ room, light }: { room: MeetingRoom; light?: boolean }) {
  return (
    <select
      aria-label="The language you speak (for captions)"
      value={room.captionLang}
      onChange={(e) => room.setCaptionLang(e.target.value)}
      className={cn(
        "h-6 cursor-pointer rounded-full px-2 text-xs outline-none",
        light ? "border border-[#dadce0] bg-white text-[#202124]" : "bg-[#5f6368] text-white",
      )}
    >
      {CAPTION_LANGUAGES.map((l) => (
        <option key={l.value} value={l.value} className="bg-white text-[#202124]">
          {l.label}
        </option>
      ))}
    </select>
  );
}

function Room({ room }: { room: MeetingRoom }) {
  const clock = useClock();
  const [panel, setPanel] = useState<Panel>(null);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [leaveMenu, setLeaveMenu] = useState(false);
  const [seenChat, setSeenChat] = useState(room.messages.length);
  const code = room.preview ? (typeof window !== "undefined" ? window.location.pathname.split("/").pop() : "") : "";
  const staff = room.me?.role !== "guest";
  const isHost = room.me?.role === "host";
  const canRecord = staff && !!room.meetingId;
  // Messages count as seen while the chat is open.
  if (panel === "chat" && seenChat !== room.messages.length) setSeenChat(room.messages.length);
  const unread = panel === "chat" ? 0 : room.messages.length - seenChat;

  // Notices fade.
  const { notice, setNotice } = room;
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice, setNotice]);

  const me = room.me!;
  const myMedia = { audio: room.audioOn, video: room.videoOn, screen: room.screenOn, hand: room.handUp };
  const myStream = room.screenOn ? room.screenStream : room.localStream;
  const others = [...room.people.values()];
  const presenter: (Person | null) | undefined = room.screenOn ? null : others.find((p) => p.media.screen);
  const presenting = room.screenOn || !!presenter;

  const tiles: { key: string; node: ReactNode }[] = [
    {
      key: me.id,
      node: (
        <Tile
          person={{ ...me, media: myMedia }}
          stream={myStream}
          isMe
          mirror={!room.screenOn}
          speaking={room.speaking.has(me.id) && room.audioOn}
        />
      ),
    },
    ...others.map((p) => ({
      key: p.id,
      node: <Tile person={p} stream={p.stream} speaking={room.speaking.has(p.id) && p.media.audio !== false} />,
    })),
  ];
  const count = tiles.length;
  const cols = count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4;

  const recordTiles = () =>
    [...document.querySelectorAll<HTMLElement>("[data-tile]")].map((el) => ({
      video: el.querySelector("video"),
      name: el.dataset.name ?? "",
      showVideo: el.dataset.show === "1",
    }));

  const latestKnock = staff ? room.lobby[room.lobby.length - 1] : undefined;
  const liveCaptions = room.captions.slice(-3);

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-[#202124] text-white">
      {/* Status chips */}
      <div className="pointer-events-none absolute top-3 left-4 z-20 flex gap-2">
        {room.recording.on && (
          <span className="flex items-center gap-1.5 rounded-full bg-[#3c4043] px-3 py-1 text-xs">
            <span className="size-2 animate-pulse rounded-full bg-[#ea4335]" /> Recording
          </span>
        )}
        {room.transcribing && (
          <span className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-[#3c4043] py-1 pr-1 pl-3 text-xs">
            <Captions className="size-3.5" /> Transcribing · I speak
            <CaptionLanguageSelect room={room} />
          </span>
        )}
      </div>

      <div className="flex min-h-0 flex-1 gap-4 p-4 pb-0">
        {/* Stage */}
        <div className="relative min-w-0 flex-1">
          {presenting ? (
            <div className="flex h-full gap-3">
              <div className="min-w-0 flex-1">
                {room.screenOn ? (
                  <div className="grid h-full place-items-center rounded-lg bg-[#3c4043] text-center">
                    <div className="space-y-3">
                      <MonitorUp className="mx-auto size-10" />
                      <p>You are presenting to everyone</p>
                      <button type="button" onClick={room.toggleScreen} className="rounded-full bg-[#8ab4f8] px-5 py-2 text-sm font-medium text-[#202124]">
                        Stop presenting
                      </button>
                    </div>
                  </div>
                ) : (
                  <Tile person={presenter!} stream={presenter!.stream} big speaking={false} />
                )}
              </div>
              <div className="hidden w-60 flex-col gap-3 overflow-y-auto md:flex">
                {tiles
                  .filter((t) => t.key !== presenter?.id)
                  .map((t) => (
                    <div key={t.key} className="aspect-video shrink-0">
                      {t.node}
                    </div>
                  ))}
              </div>
            </div>
          ) : (
            <div className="grid h-full content-center gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
              {tiles.map((t) => (
                <div key={t.key} className={cn("mx-auto w-full", count === 1 ? "aspect-video max-h-full max-w-[min(100%,calc((100svh-9rem)*16/9))]" : "aspect-video")}>
                  {t.node}
                </div>
              ))}
            </div>
          )}

          {/* Captions */}
          {room.transcribing && liveCaptions.length > 0 && (
            <div className="absolute inset-x-0 bottom-4 flex justify-center px-6">
              <div className="max-w-3xl space-y-1 rounded-lg bg-black/70 px-4 py-2 text-lg leading-snug">
                {liveCaptions.map((c, i) => (
                  <p key={`${c.participantId}-${c.at}-${i}`}>
                    <span className="font-medium text-[#8ab4f8]">{c.participantId === me.id ? "You" : c.name}: </span>
                    <span className={cn(!c.final && "text-white/80")}>{c.text}</span>
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Floating reactions */}
          <div className="pointer-events-none absolute bottom-6 left-6 flex flex-col-reverse gap-2">
            {room.reactions.map((r) => (
              <span key={r.key} className="flex animate-in items-center gap-2 rounded-full bg-black/50 px-3 py-1 text-sm fade-in slide-in-from-bottom-4">
                <span className="text-2xl">{r.emoji}</span> {r.name}
              </span>
            ))}
          </div>
        </div>

        {panel === "chat" && <ChatPanel room={room} onClose={() => setPanel(null)} />}
        {panel === "people" && <PeoplePanel room={room} onClose={() => setPanel(null)} />}
        {panel === "info" && <InfoPanel room={room} onClose={() => setPanel(null)} />}
      </div>

      {/* Someone is asking to join */}
      {latestKnock && panel !== "people" && (
        <div className="absolute top-4 right-4 z-30 w-80 rounded-lg bg-white p-4 text-[#202124] shadow-xl">
          <p className="text-sm font-medium">Someone wants to join this call</p>
          <div className="mt-3 flex items-center gap-3">
            <Avatar name={latestKnock.name} size={36} />
            <div className="min-w-0">
              <p className="truncate text-sm">{latestKnock.name}</p>
              {latestKnock.email && <p className="truncate text-xs text-[#5f6368]">{latestKnock.email}</p>}
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-1">
            {room.lobby.length > 1 && (
              <button type="button" onClick={() => setPanel("people")} className="rounded-full px-3 py-1.5 text-sm text-[#1a73e8] hover:bg-[#e8f0fe]">
                View all ({room.lobby.length})
              </button>
            )}
            <button type="button" onClick={() => room.admit(latestKnock.id, false)} className="rounded-full px-3 py-1.5 text-sm text-[#1a73e8] hover:bg-[#e8f0fe]">
              Deny entry
            </button>
            <button type="button" onClick={() => room.admit(latestKnock.id, true)} className="rounded-full px-3 py-1.5 text-sm font-medium text-[#1a73e8] hover:bg-[#e8f0fe]">
              Admit
            </button>
          </div>
        </div>
      )}

      {room.notice && (
        <div className="absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-md bg-[#323232] px-4 py-3 text-sm shadow-lg">{room.notice}</div>
      )}

      {/* Control bar */}
      <div className="flex h-20 shrink-0 items-center px-4">
        <div className="hidden min-w-0 flex-1 items-center gap-3 text-base md:flex">
          <span>{clock}</span>
          <span className="h-4 w-px bg-white/30" />
          <span className="truncate">{room.preview?.meeting.title || code}</span>
        </div>
        <div className="flex flex-1 items-center justify-center gap-3">
          <RoundButton label={room.audioOn ? "Turn off microphone" : "Turn on microphone"} active={room.audioOn} onClick={room.toggleAudio}>
            {room.audioOn ? <Mic /> : <MicOff />}
          </RoundButton>
          <RoundButton label={room.videoOn ? "Turn off camera" : "Turn on camera"} active={room.videoOn} onClick={room.toggleVideo}>
            {room.videoOn ? <Video /> : <VideoOff />}
          </RoundButton>
          {staff && (
            <RoundButton
              label={room.transcribing ? "Turn off captions & transcript" : "Turn on captions & transcript"}
              onClick={() => room.setTranscription(!room.transcribing)}
              className={room.transcribing ? "bg-[#8ab4f8]! text-[#202124]!" : ""}
            >
              {room.transcribing ? <Captions /> : <CaptionsOff />}
            </RoundButton>
          )}
          <div className="relative">
            <RoundButton label="Send a reaction" onClick={() => setReactionsOpen((o) => !o)}>
              <Smile />
            </RoundButton>
            {reactionsOpen && (
              <div className="absolute bottom-14 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-[#3c4043] p-1.5 shadow-lg">
                {REACTIONS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => {
                      room.react(e);
                      setReactionsOpen(false);
                    }}
                    className="grid size-10 place-items-center rounded-full text-2xl hover:bg-[#4a4e52]"
                  >
                    {e}
                  </button>
                ))}
              </div>
            )}
          </div>
          <RoundButton label={room.handUp ? "Lower hand" : "Raise hand"} onClick={room.toggleHand} className={room.handUp ? "bg-[#fdd663]! text-[#202124]!" : ""}>
            <Hand />
          </RoundButton>
          <RoundButton label={room.screenOn ? "Stop presenting" : "Present now"} onClick={room.toggleScreen} className={room.screenOn ? "bg-[#8ab4f8]! text-[#202124]!" : ""}>
            <ScreenShare />
          </RoundButton>
          {canRecord && (
            <RoundButton
              label={room.recordingMine ? "Stop recording" : room.recording.on ? `${room.recording.by?.name ?? "Someone"} is recording` : "Record meeting"}
              onClick={() => (room.recordingMine ? room.stopRecording() : !room.recording.on && room.startRecording(recordTiles))}
              className={room.recordingMine ? "bg-[#ea4335]!" : ""}
            >
              <span className={cn("size-4 rounded-full border-2 border-white", room.recordingMine && "bg-white")} />
            </RoundButton>
          )}
          <div className="relative">
            <RoundButton
              label="Leave call"
              danger
              onClick={() => (isHost ? setLeaveMenu((o) => !o) : room.leave())}
              className="w-16 rounded-full"
            >
              <PhoneOff />
            </RoundButton>
            {leaveMenu && (
              <div className="absolute right-0 bottom-14 w-64 overflow-hidden rounded-lg bg-white py-2 text-[#202124] shadow-xl">
                <button type="button" onClick={room.leave} className="block w-full px-4 py-2.5 text-left text-sm hover:bg-[#f1f3f4]">
                  Just leave the call
                </button>
                <button type="button" onClick={room.endForAll} className="block w-full px-4 py-2.5 text-left text-sm text-[#c5221f] hover:bg-[#f1f3f4]">
                  End the call for everyone
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-1 items-center justify-end gap-1">
          {[
            { key: "info" as const, label: "Meeting details", icon: <Info /> },
            {
              key: "people" as const,
              label: "People",
              icon: <Users />,
              badge: (
                <span className={cn("absolute -top-0.5 -right-0.5 min-w-5 rounded-full px-1 text-[11px] leading-5", room.lobby.length && staff ? "bg-[#fdd663] text-[#202124]" : "bg-[#5f6368]")}>
                  {room.lobby.length && staff ? `+${room.lobby.length}` : room.people.size + 1}
                </span>
              ),
            },
            {
              key: "chat" as const,
              label: "Chat with everyone",
              icon: <MessageSquareText />,
              badge: unread > 0 ? <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-[#8ab4f8]" /> : null,
            },
          ].map((b) => (
            <button
              key={b.key}
              type="button"
              aria-label={b.label}
              title={b.label}
              onClick={() => setPanel((p) => (p === b.key ? null : b.key))}
              className={cn("relative grid size-12 place-items-center rounded-full [&_svg]:size-5", panel === b.key ? "bg-[#8ab4f8]/25 text-[#8ab4f8]" : "hover:bg-[#3c4043]")}
            >
              {b.icon}
              {b.badge}
            </button>
          ))}
          <button type="button" aria-label="More" className="hidden size-12 place-items-center rounded-full hover:bg-[#3c4043] lg:grid" onClick={() => setPanel("info")}>
            <MoreVertical className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function MeetRoom() {
  const { code } = useParams<{ code: string }>();
  const room = useMeetingRoom(code);
  const org = room.preview?.meeting.organizationName;

  useEffect(() => {
    if (room.preview) document.title = `${room.preview.meeting.title}${org ? ` · ${org}` : ""}`;
  }, [room.preview, org]);

  const memberRecordLink = useMemo(() => (room.meetingId ? `/dashboard/meet/${room.meetingId}` : null), [room.meetingId]);

  switch (room.stage) {
    case "loading":
      return (
        <div className="grid min-h-svh place-items-center bg-white">
          <Loader2 className="size-8 animate-spin text-[#1a73e8]" />
        </div>
      );
    case "error":
      return <StatusScreen room={room} title="Can't join this meeting" text={room.error ?? undefined} />;
    case "prejoin":
    case "joining":
      return <PreJoin room={room} />;
    case "waiting":
      return (
        <StatusScreen room={room} title="Asking to join…" text="You'll join the call when someone lets you in.">
          <Loader2 className="size-8 animate-spin text-[#1a73e8]" />
          <button type="button" onClick={room.leave} className="mt-4 rounded-full px-5 py-2 text-sm font-medium text-[#1a73e8] hover:bg-[#e8f0fe]">
            Cancel
          </button>
        </StatusScreen>
      );
    case "denied":
      return <StatusScreen room={room} title="You can't join this call" text="Someone in the call denied your request to join." />;
    case "removed":
      return <StatusScreen room={room} title="You've been removed from the meeting" />;
    case "ended":
    case "left":
      return (
        <StatusScreen room={room} title={room.stage === "ended" ? "The call has ended" : "You left the meeting"}>
          <div className="mt-2 flex gap-3">
            {room.stage === "left" && (
              <button type="button" onClick={() => window.location.reload()} className="rounded border border-[#dadce0] px-5 py-2 text-sm font-medium text-[#1a73e8] hover:bg-[#f8f9fa]">
                Rejoin
              </button>
            )}
            {memberRecordLink && (
              <a href={memberRecordLink} className="rounded bg-[#1a73e8] px-5 py-2 text-sm font-medium text-white hover:bg-[#1765cc]">
                Open meeting record
              </a>
            )}
          </div>
        </StatusScreen>
      );
    default:
      return <Room room={room} />;
  }
}
