"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/api";
import type { MediaState, RoomChat, RoomEvent, RoomParticipant, RoomPreview, RoomState } from "@/types/meet";

import { PeerMesh } from "./mesh";
import { MeetingRecorder } from "./recorder";
import { roomApi, type Visit } from "./roomApi";
import { Transcriber, canTranscribe, saveCaptionLang, savedCaptionLang } from "./transcriber";

export type Stage = "loading" | "prejoin" | "joining" | "waiting" | "room" | "left" | "denied" | "removed" | "ended" | "error";

export type Person = RoomParticipant & { stream: MediaStream | null; connection: RTCPeerConnectionState | "new" };
export type Caption = { participantId: string; name: string; text: string; final: boolean; at: number };
export type FloatingReaction = { key: number; emoji: string; name: string };
export type LobbyGuest = { id: string; name: string; email: string | null; requestedAt: string };

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

/** Everything the meeting room does: devices, joining, the lobby, connections, chat, captions, recording. */
export function useMeetingRoom(code: string) {
  const [stage, setStage] = useState<Stage>("loading");
  const [preview, setPreview] = useState<RoomPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // This device
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [audioOn, setAudioOn] = useState(true);
  const [videoOn, setVideoOn] = useState(true);
  const [screenOn, setScreenOn] = useState(false);
  const [handUp, setHandUp] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);

  // The room
  const [me, setMe] = useState<RoomParticipant | null>(null);
  const [people, setPeople] = useState<Map<string, Person>>(new Map());
  const [messages, setMessages] = useState<RoomChat[]>([]);
  const [lobby, setLobby] = useState<LobbyGuest[]>([]);
  const [lobbyOn, setLobbyOn] = useState(true);
  const [recording, setRecording] = useState<RoomState["recording"]>({ on: false });
  const [recordingMine, setRecordingMine] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  // The language this person speaks, for their own captions.
  const [captionLang, setCaptionLangState] = useState(savedCaptionLang);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [meetingId, setMeetingId] = useState<string | null>(null);

  const visit = useRef<Visit | null>(null);
  const mesh = useRef<PeerMesh | null>(null);
  const events = useRef<EventSource | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const cameraTrack = useRef<MediaStreamTrack | null>(null);
  const screenTrack = useRef<MediaStreamTrack | null>(null);
  const recorder = useRef<MeetingRecorder | null>(null);
  const transcriber = useRef<Transcriber | null>(null);
  const audioOnRef = useRef(true);
  const videoOnRef = useRef(true);
  const recordingIdRef = useRef<string | null>(null);
  const reactionKey = useRef(0);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);

  // ---------- Devices ----------

  const getDevices = useCallback(async () => {
    setDeviceError(null);
    const constraints = {
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
    };
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: constraints.audio });
        setVideoOn(false);
        setDeviceError("Camera not available. You can still join with your microphone.");
      } catch {
        setAudioOn(false);
        setVideoOn(false);
        setDeviceError("Camera and microphone are blocked. Allow them in your browser's address bar to be seen and heard.");
      }
    }
    localRef.current = stream;
    cameraTrack.current = stream?.getVideoTracks()[0] ?? null;
    setLocalStream(stream);
  }, []);

  useEffect(() => {
    let cancelled = false;
    roomApi.preview(code).then(
      (p) => {
        if (cancelled) return;
        setPreview(p);
        setStage(p.meeting.status === "cancelled" ? "error" : "prejoin");
        if (p.meeting.status === "cancelled") setError("This meeting was cancelled.");
        else getDevices();
      },
      (err) => {
        if (cancelled) return;
        setError(errorText(err));
        setStage("error");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [code, getDevices]);

  // ---------- Leaving ----------

  const teardown = useCallback(async (next: Stage) => {
    transcriber.current?.stop();
    transcriber.current = null;
    if (recorder.current && meetingId) {
      const r = recorder.current;
      recorder.current = null;
      const seconds = await r.stop().catch(() => 0);
      const rid = recordingIdRef.current;
      if (rid) api.finishMeetingRecording(meetingId, rid, seconds).catch(() => {});
    }
    mesh.current?.closeAll();
    mesh.current = null;
    events.current?.close();
    events.current = null;
    localRef.current?.getTracks().forEach((t) => t.stop());
    screenTrack.current?.stop();
    setLocalStream(null);
    setPeople(new Map());
    setStage(next);
  }, [meetingId]);

  // Tell the room when the tab closes.
  useEffect(() => {
    const onHide = () => {
      const v = visit.current;
      if (!v || stage !== "room") return;
      fetch(`/api/public/meet/${v.code}/leave`, { method: "POST", keepalive: true, headers: { "X-Meet-Participant": v.participantId, "X-Meet-Token": v.token } }).catch(() => {});
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [stage]);

  // ---------- Entering ----------

  const sendMedia = useCallback((media: MediaState) => {
    if (visit.current) roomApi.media(visit.current, media as Record<string, boolean>).catch(() => {});
  }, []);

  const enterRoom = useCallback(async () => {
    const v = visit.current;
    if (!v || !preview) return;
    try {
      const room = await roomApi.enter(v);
      setMe(room.me);
      setMessages(room.messages);
      setLobby(room.lobby);
      setLobbyOn(room.lobbyOn);
      setRecording(room.recording);
      setTranscribing(room.transcribing);
      setStartedAt(room.startedAt);
      setMeetingId(room.meetingId ?? null);
      const m = new PeerMesh({
        myId: room.me.id,
        iceServers: preview.iceServers,
        send: (to, data) => roomApi.signal(v, to, data).catch(() => {}),
        onStream: (peerId, stream) =>
          setPeople((map) => {
            const p = map.get(peerId);
            if (!p) return map;
            const next = new Map(map);
            next.set(peerId, { ...p, stream });
            recorder.current?.addAudio(peerId, stream);
            return next;
          }),
        onConnectionState: (peerId, state) =>
          setPeople((map) => {
            const p = map.get(peerId);
            if (!p) return map;
            const next = new Map(map);
            next.set(peerId, { ...p, connection: state });
            return next;
          }),
      });
      const local = localRef.current;
      m.setLocalTrack("audio", local?.getAudioTracks()[0] ?? null);
      m.setLocalTrack("video", videoOnRef.current ? (cameraTrack.current ?? null) : null);
      mesh.current = m;
      // Keep anyone whose "joined" arrived while this request was on its way.
      setPeople((map) => {
        const next = new Map(map);
        for (const p of room.participants) if (!next.has(p.id)) next.set(p.id, { ...p, stream: null, connection: "new" });
        return next;
      });
      // The newcomer calls everyone already here.
      for (const p of room.participants) m.connect(p.id).catch(() => {});
      sendMedia({ audio: audioOnRef.current, video: videoOnRef.current, screen: false, hand: false });
      setStage("room");
    } catch (err) {
      setError(errorText(err));
      await teardown("error");
    }
  }, [preview, sendMedia, teardown]);

  useEffect(() => {
    videoOnRef.current = videoOn;
    audioOnRef.current = audioOn;
  }, [videoOn, audioOn]);

  // ---------- Live events ----------

  // The stream's handler always sees the latest state (set after each render).
  const onEvent = useRef<(e: RoomEvent) => void>(() => {});
  const handleEvent = (e: RoomEvent) => {
    switch (e.type) {
      case "admitted":
        if (stage === "waiting") enterRoom();
        break;
      case "denied":
        teardown("denied");
        break;
      case "removed":
        teardown("removed");
        break;
      case "ended":
        teardown("ended");
        break;
      case "joined":
        if (e.participant.id === visit.current?.participantId) break;
        setPeople((map) => new Map(map).set(e.participant.id, { ...e.participant, stream: null, connection: "new" }));
        setLobby((l) => l.filter((g) => g.id !== e.participant.id));
        break;
      case "left":
        mesh.current?.close(e.participantId);
        recorder.current?.addAudio(e.participantId, null);
        setPeople((map) => {
          const next = new Map(map);
          next.delete(e.participantId);
          return next;
        });
        break;
      case "signal":
        mesh.current?.handleSignal(e.from, e.data).catch(() => {});
        break;
      case "media":
        setPeople((map) => {
          const p = map.get(e.participantId);
          if (!p) return map;
          return new Map(map).set(e.participantId, { ...p, media: e.media });
        });
        break;
      case "chat":
        setMessages((list) => (list.some((m) => m.id === e.message.id) ? list : [...list, e.message]));
        break;
      case "caption":
        setCaptions((list) => {
          const rest = list.filter((c) => !(c.participantId === e.participantId && !c.final));
          return [...rest, { participantId: e.participantId, name: e.name, text: e.text, final: e.final, at: Date.now() }].slice(-6);
        });
        break;
      case "reaction": {
        const key = ++reactionKey.current;
        setReactions((list) => [...list, { key, emoji: e.emoji, name: e.name }]);
        setTimeout(() => setReactions((list) => list.filter((r) => r.key !== key)), 4000);
        break;
      }
      case "transcribing":
        setTranscribing(e.on);
        setNotice(e.on ? `${e.by} turned on captions. What's said is transcribed and saved with the meeting.` : `${e.by} turned off captions.`);
        break;
      case "recording":
        setRecording({ on: e.on, by: e.by ?? null, recordingId: e.recordingId });
        if (e.on) setNotice(`${e.by?.name ?? "Someone"} started recording this meeting.`);
        break;
      case "settings":
        setLobbyOn(e.lobby);
        break;
      case "knock":
        setLobby((l) => (l.some((g) => g.id === e.participant.id) ? l : [...l, e.participant]));
        break;
      case "lobby-handled":
        setLobby((l) => l.filter((g) => g.id !== e.participantId));
        break;
    }
  };

  useEffect(() => {
    onEvent.current = handleEvent;
  });

  const join = useCallback(
    async (name: string, email?: string) => {
      setStage("joining");
      setError(null);
      try {
        const r = await roomApi.join(code, name, email);
        const v = { code, participantId: r.participantId, token: r.token };
        visit.current = v;
        const source = new EventSource(roomApi.eventsUrl(v));
        events.current = source;
        source.onmessage = (msg) => {
          try {
            onEvent.current(JSON.parse(msg.data));
          } catch {
            // ignore malformed
          }
        };
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          source.addEventListener("message", done, { once: true });
          setTimeout(done, 4000);
        });
        if (r.admitted) await enterRoom();
        else setStage("waiting");
      } catch (err) {
        setError(errorText(err));
        setStage("prejoin");
      }
    },
    [code, enterRoom],
  );

  const leave = useCallback(async () => {
    const v = visit.current;
    if (v) await roomApi.leave(v).catch(() => {});
    await teardown("left");
  }, [teardown]);

  const endForAll = useCallback(async () => {
    const v = visit.current;
    if (!v) return;
    try {
      await roomApi.end(v);
    } catch (err) {
      setNotice(errorText(err));
    }
  }, []);

  // ---------- Controls ----------

  const toggleAudio = useCallback(() => {
    const track = localRef.current?.getAudioTracks()[0];
    if (!track) {
      setDeviceError("No microphone available. Allow it in your browser's address bar.");
      return;
    }
    const on = !audioOn;
    track.enabled = on;
    setAudioOn(on);
    sendMedia({ audio: on });
  }, [audioOn, sendMedia]);

  const toggleVideo = useCallback(async () => {
    if (videoOn) {
      cameraTrack.current?.stop();
      if (localRef.current && cameraTrack.current) localRef.current.removeTrack(cameraTrack.current);
      cameraTrack.current = null;
      if (!screenOn) mesh.current?.setLocalTrack("video", null);
      setVideoOn(false);
      setLocalStream(localRef.current ? new MediaStream(localRef.current.getTracks()) : null);
      sendMedia({ video: false });
      return;
    }
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
      const track = cam.getVideoTracks()[0];
      cameraTrack.current = track;
      if (!localRef.current) localRef.current = new MediaStream();
      localRef.current.addTrack(track);
      if (!screenOn) mesh.current?.setLocalTrack("video", track);
      setVideoOn(true);
      setLocalStream(new MediaStream(localRef.current.getTracks()));
      sendMedia({ video: true });
    } catch {
      setDeviceError("Camera is blocked. Allow it in your browser's address bar.");
    }
  }, [videoOn, screenOn, sendMedia]);

  const stopScreen = useCallback(() => {
    screenTrack.current?.stop();
    screenTrack.current = null;
    setScreenStream(null);
    mesh.current?.setLocalTrack("video", videoOnRef.current ? cameraTrack.current : null);
    setScreenOn(false);
    sendMedia({ screen: false });
  }, [sendMedia]);

  const toggleScreen = useCallback(async () => {
    if (screenOn) return stopScreen();
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
      const track = display.getVideoTracks()[0];
      track.contentHint = "detail";
      track.onended = () => stopScreen();
      screenTrack.current = track;
      setScreenStream(new MediaStream([track]));
      mesh.current?.setLocalTrack("video", track);
      setScreenOn(true);
      sendMedia({ screen: true });
    } catch {
      // picker closed
    }
  }, [screenOn, stopScreen, sendMedia]);

  const toggleHand = useCallback(() => {
    const on = !handUp;
    setHandUp(on);
    sendMedia({ hand: on });
  }, [handUp, sendMedia]);

  const react = useCallback((emoji: string) => {
    if (visit.current) roomApi.reaction(visit.current, emoji).catch(() => {});
  }, []);

  const sendChat = useCallback(async (body: string) => {
    if (visit.current) await roomApi.chat(visit.current, body);
  }, []);

  const setTranscription = useCallback(async (on: boolean) => {
    if (!visit.current) return;
    try {
      await roomApi.transcription(visit.current, on);
    } catch (err) {
      setNotice(errorText(err));
    }
  }, []);

  const setLobbyMode = useCallback(async (on: boolean) => {
    if (visit.current) await roomApi.lobby(visit.current, on).catch((err) => setNotice(errorText(err)));
  }, []);

  const admit = useCallback(async (participantId: string, allow: boolean) => {
    if (!visit.current) return;
    setLobby((l) => l.filter((g) => g.id !== participantId));
    await roomApi.admit(visit.current, participantId, allow).catch((err) => setNotice(errorText(err)));
  }, []);

  const removePerson = useCallback(async (participantId: string) => {
    if (visit.current) await roomApi.remove(visit.current, participantId).catch((err) => setNotice(errorText(err)));
  }, []);

  // ---------- Captions (each browser transcribes its own microphone) ----------

  useEffect(() => {
    if (stage !== "room" || !transcribing || !audioOn || !canTranscribe()) {
      transcriber.current?.stop();
      transcriber.current = null;
      return;
    }
    const t = new Transcriber(
      (text, final) => {
        const v = visit.current;
        if (v) roomApi.caption(v, text, final).catch(() => {});
      },
      (message) => setNotice(message),
    );
    t.start(captionLang);
    transcriber.current = t;
    // Changing the language restarts recognition in the new one.
    return () => {
      t.stop();
      transcriber.current = null;
    };
  }, [stage, transcribing, audioOn, captionLang]);

  const setCaptionLang = useCallback((lang: string) => {
    saveCaptionLang(lang);
    setCaptionLangState(lang);
  }, []);

  // Captions fade after a while.
  useEffect(() => {
    if (!captions.length) return;
    const t = setInterval(() => setCaptions((list) => list.filter((c) => Date.now() - c.at < 7000)), 1000);
    return () => clearInterval(t);
  }, [captions.length]);

  // ---------- Recording (members only) ----------

  const startRecording = useCallback(
    async (tiles: () => { video: HTMLVideoElement | null; name: string; showVideo: boolean }[]) => {
      if (!meetingId) return;
      try {
        const { id } = await api.startMeetingRecording(meetingId);
        recordingIdRef.current = id;
        const r = new MeetingRecorder(meetingId, id, tiles);
        r.addAudio("me", localRef.current);
        for (const [pid, p] of people) r.addAudio(pid, p.stream);
        recorder.current = r;
        setRecordingMine(true);
      } catch (err) {
        setNotice(errorText(err));
      }
    },
    [meetingId, people],
  );

  const stopRecording = useCallback(async () => {
    const r = recorder.current;
    const rid = recordingIdRef.current;
    if (!r || !meetingId || !rid) return;
    recorder.current = null;
    setRecordingMine(false);
    const seconds = await r.stop();
    await api.finishMeetingRecording(meetingId, rid, seconds).catch((err) => setNotice(errorText(err)));
    setNotice(r.failed ? `Some of the recording couldn't be uploaded: ${r.failed}` : "Recording saved to the meeting's record.");
  }, [meetingId]);

  // ---------- Who is speaking ----------

  // Rebuilt only when someone's audio changes, not on every mute / hand update.
  const peopleRef = useRef(people);
  useEffect(() => {
    peopleRef.current = people;
  }, [people]);
  const streamKey = [...people].map(([id, p]) => `${id}:${p.stream?.getAudioTracks()[0]?.id ?? ""}`).join(",");
  const myId = me?.id;

  useEffect(() => {
    if (stage !== "room") return;
    const ctx = new AudioContext();
    const analysers = new Map<string, AnalyserNode>();
    const add = (id: string, stream: MediaStream | null) => {
      const track = stream?.getAudioTracks()[0];
      if (!track) return;
      const a = ctx.createAnalyser();
      a.fftSize = 512;
      ctx.createMediaStreamSource(new MediaStream([track])).connect(a);
      analysers.set(id, a);
    };
    if (myId) add(myId, localStream);
    for (const [id, p] of peopleRef.current) add(id, p.stream);
    const data = new Uint8Array(256);
    const timer = setInterval(() => {
      const now = new Set<string>();
      for (const [id, a] of analysers) {
        a.getByteFrequencyData(data);
        const level = data.reduce((s, v) => s + v, 0) / data.length;
        if (level > 18) now.add(id);
      }
      setSpeaking((prev) => (prev.size === now.size && [...now].every((x) => prev.has(x)) ? prev : now));
    }, 250);
    return () => {
      clearInterval(timer);
      ctx.close().catch(() => {});
    };
  }, [stage, myId, localStream, streamKey]);

  return {
    stage,
    preview,
    error,
    notice,
    setNotice,
    localStream,
    audioOn,
    videoOn,
    screenOn,
    handUp,
    deviceError,
    me,
    people,
    messages,
    lobby,
    lobbyOn,
    recording,
    recordingMine,
    transcribing,
    captions,
    reactions,
    speaking,
    startedAt,
    meetingId,
    canTranscribe: canTranscribe(),
    captionLang,
    setCaptionLang,
    screenStream,
    join,
    leave,
    endForAll,
    toggleAudio,
    toggleVideo,
    toggleScreen,
    toggleHand,
    react,
    sendChat,
    setTranscription,
    setLobbyMode,
    admit,
    removePerson,
    startRecording,
    stopRecording,
    retryDevices: getDevices,
  };
}

export type MeetingRoom = ReturnType<typeof useMeetingRoom>;
