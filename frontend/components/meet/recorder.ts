import { roomApi } from "./roomApi";

// Records the meeting as everyone sees it: the visible tiles drawn into one 1280×720 frame, with
// every voice mixed into one audio track. Pieces are uploaded every few seconds while recording, so
// a closed tab or a dropped connection loses seconds, not the whole meeting.

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 15;
const SLICE_MS = 3000;

export class MeetingRecorder {
  private canvas = document.createElement("canvas");
  private audio = new AudioContext();
  private destination = this.audio.createMediaStreamDestination();
  private sources = new Map<string, MediaStreamAudioSourceNode>();
  private recorder: MediaRecorder;
  private timer: ReturnType<typeof setInterval>;
  private queue: Promise<void> = Promise.resolve();
  private seq = 0;
  private started = Date.now();
  failed: string | null = null;

  constructor(
    private meetingId: string,
    private recordingId: string,
    /** The <video> elements to draw, with the name under each. */
    private tiles: () => { video: HTMLVideoElement | null; name: string; showVideo: boolean }[],
  ) {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.timer = setInterval(() => this.draw(), 1000 / FPS);
    const stream = new MediaStream([...this.canvas.captureStream(FPS).getVideoTracks(), ...this.destination.stream.getAudioTracks()]);
    const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    this.recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_500_000, audioBitsPerSecond: 96_000 });
    this.recorder.ondataavailable = (e) => {
      if (!e.data.size) return;
      const seq = this.seq++;
      this.queue = this.queue.then(() => this.upload(seq, e.data));
    };
    this.recorder.start(SLICE_MS);
  }

  private async upload(seq: number, blob: Blob) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await roomApi.uploadChunk(this.meetingId, this.recordingId, seq, blob);
        return;
      } catch (err) {
        if (attempt === 3) this.failed = err instanceof Error ? err.message : "Upload failed";
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
  }

  /** Mixes a person's voice into the recording (call again when their stream changes). */
  addAudio(key: string, stream: MediaStream | null) {
    this.sources.get(key)?.disconnect();
    this.sources.delete(key);
    if (!stream || !stream.getAudioTracks().length) return;
    const source = this.audio.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
    source.connect(this.destination);
    this.sources.set(key, source);
  }

  private draw() {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#202124";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const tiles = this.tiles();
    if (!tiles.length) return;
    const cols = Math.ceil(Math.sqrt(tiles.length));
    const rows = Math.ceil(tiles.length / cols);
    const gap = 8;
    const w = (WIDTH - gap * (cols + 1)) / cols;
    const h = (HEIGHT - gap * (rows + 1)) / rows;
    tiles.forEach((t, i) => {
      const x = gap + (i % cols) * (w + gap);
      const y = gap + Math.floor(i / cols) * (h + gap);
      ctx.fillStyle = "#3c4043";
      ctx.fillRect(x, y, w, h);
      const v = t.video;
      if (t.showVideo && v && v.videoWidth) {
        // Cover the tile, keeping the picture's shape.
        const scale = Math.max(w / v.videoWidth, h / v.videoHeight);
        const sw = w / scale;
        const sh = h / scale;
        ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, x, y, w, h);
      } else {
        ctx.fillStyle = "#5f6368";
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = `${Math.round(Math.min(w, h) / 8)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(t.name.charAt(0).toUpperCase(), x + w / 2, y + h / 2);
      }
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.font = "16px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      const label = t.name;
      const lw = ctx.measureText(label).width + 16;
      ctx.fillRect(x + 8, y + h - 34, lw, 26);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, x + 16, y + h - 16);
    });
  }

  /** Stops, uploads what's left and marks the recording finished. */
  async stop() {
    clearInterval(this.timer);
    await new Promise<void>((resolve) => {
      if (this.recorder.state === "inactive") return resolve();
      this.recorder.onstop = () => resolve();
      this.recorder.stop();
    });
    await this.queue;
    this.audio.close().catch(() => {});
    return Math.round((Date.now() - this.started) / 1000);
  }
}
