import type { SignalData } from "@/types/meet";

// Browser-to-browser connections for one meeting: one RTCPeerConnection per other person (a mesh,
// fine for small meetings).
//
// Who offers: the newcomer, to everyone already in the room. If two people happen to offer to each
// other at once, the "polite" side (the smaller id) drops its own attempt and answers instead.
// Every connection carries one audio and one video slot from the start, so muting, turning the
// camera off/on and screen sharing just swap the track in the slot (no renegotiation).

type Peer = {
  pc: RTCPeerConnection;
  pending: RTCIceCandidateInit[];
  initiator: boolean;
};

type MeshOptions = {
  myId: string;
  iceServers: RTCIceServer[];
  send: (to: string, data: SignalData) => void;
  onStream: (peerId: string, stream: MediaStream) => void;
  onConnectionState: (peerId: string, state: RTCPeerConnectionState) => void;
};

export class PeerMesh {
  private peers = new Map<string, Peer>();
  private tracks: { audio: MediaStreamTrack | null; video: MediaStreamTrack | null } = { audio: null, video: null };

  constructor(private opts: MeshOptions) {}

  setLocalTrack(kind: "audio" | "video", track: MediaStreamTrack | null) {
    this.tracks[kind] = track;
    for (const { pc } of this.peers.values()) {
      for (const t of pc.getTransceivers()) {
        if (this.kindOf(t) === kind) t.sender.replaceTrack(track).catch(() => {});
      }
    }
  }

  private kindOf(t: RTCRtpTransceiver) {
    return (t.receiver.track?.kind ?? t.sender.track?.kind) as "audio" | "video" | undefined;
  }

  private create(peerId: string, initiator: boolean): Peer {
    const pc = new RTCPeerConnection({ iceServers: this.opts.iceServers });
    const peer: Peer = { pc, pending: [], initiator };
    this.peers.set(peerId, peer);

    pc.onicecandidate = (e) => {
      if (e.candidate) this.opts.send(peerId, { kind: "candidate", candidate: e.candidate.toJSON() });
    };
    const publish = () => {
      const tracks = pc.getReceivers().map((r) => r.track).filter((t): t is MediaStreamTrack => !!t);
      this.opts.onStream(peerId, new MediaStream(tracks));
    };
    pc.ontrack = publish;
    pc.onconnectionstatechange = () => {
      this.opts.onConnectionState(peerId, pc.connectionState);
      // The network changed under us: the side that offered tries again with fresh routes.
      if (pc.connectionState === "failed" && peer.initiator) this.offer(peerId, true);
    };
    return peer;
  }

  /** Call someone already in the room. */
  async connect(peerId: string) {
    this.close(peerId);
    const peer = this.create(peerId, true);
    peer.pc.addTransceiver(this.tracks.audio ?? "audio", { direction: "sendrecv" });
    peer.pc.addTransceiver(this.tracks.video ?? "video", { direction: "sendrecv" });
    await this.offer(peerId);
  }

  private async offer(peerId: string, iceRestart = false) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    const offer = await peer.pc.createOffer({ iceRestart });
    await peer.pc.setLocalDescription(offer);
    this.opts.send(peerId, { kind: "description", description: peer.pc.localDescription!.toJSON() });
  }

  async handleSignal(from: string, data: SignalData) {
    if (data.kind === "candidate") {
      const peer = this.peers.get(from);
      if (!peer) return;
      if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(data.candidate).catch(() => {});
      else peer.pending.push(data.candidate);
      return;
    }
    const { description } = data;
    let peer = this.peers.get(from);
    if (description.type === "offer") {
      const collision = !!peer && peer.pc.signalingState !== "stable";
      if (collision) {
        // Both sides offered: the polite one (smaller id) gives way.
        if (this.opts.myId > from) return;
        this.close(from);
        peer = undefined;
      }
      if (!peer) peer = this.create(from, false);
      await peer.pc.setRemoteDescription(description);
      for (const t of peer.pc.getTransceivers()) {
        const kind = this.kindOf(t);
        if (!kind) continue;
        t.direction = "sendrecv";
        await t.sender.replaceTrack(this.tracks[kind]).catch(() => {});
      }
      await this.flush(peer);
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      this.opts.send(from, { kind: "description", description: peer.pc.localDescription!.toJSON() });
    } else if (peer && peer.pc.signalingState === "have-local-offer") {
      await peer.pc.setRemoteDescription(description);
      await this.flush(peer);
    }
  }

  private async flush(peer: Peer) {
    for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {});
  }

  close(peerId: string) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    peer.pc.onconnectionstatechange = null;
    peer.pc.close();
    this.peers.delete(peerId);
  }

  closeAll() {
    for (const id of [...this.peers.keys()]) this.close(id);
  }
}
