// Live captions: the browser's own speech recognition transcribes this person's microphone, so every
// line already knows who said it. Chrome, Edge and Safari have it (Chrome sends the audio to
// Google's speech service to do so); Firefox doesn't.

type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
};

const Ctor = () =>
  typeof window === "undefined"
    ? undefined
    : ((window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition);

export const canTranscribe = () => !!Ctor();

// Speech recognition listens in one language at a time, so each person picks the language they
// speak (everyone's browser transcribes only their own microphone, so a Hindi speaker and an English
// speaker are both captioned correctly in the same meeting). Hindi also handles Hinglish fairly well:
// Hindi words come out in Devanagari, common English words usually in English.
export const CAPTION_LANGUAGES = [
  { value: "hi-IN", label: "हिन्दी (Hindi)" },
  { value: "en-IN", label: "English (India)" },
  { value: "en-US", label: "English (US)" },
  { value: "en-GB", label: "English (UK)" },
  { value: "mr-IN", label: "मराठी (Marathi)" },
  { value: "gu-IN", label: "ગુજરાતી (Gujarati)" },
  { value: "bn-IN", label: "বাংলা (Bengali)" },
  { value: "ta-IN", label: "தமிழ் (Tamil)" },
  { value: "te-IN", label: "తెలుగు (Telugu)" },
  { value: "kn-IN", label: "ಕನ್ನಡ (Kannada)" },
  { value: "ml-IN", label: "മലയാളം (Malayalam)" },
  { value: "pa-IN", label: "ਪੰਜਾਬੀ (Punjabi)" },
  { value: "ur-IN", label: "اردو (Urdu)" },
] as const;

const STORAGE_KEY = "meet-caption-lang";

/** The language this person chose before, else their browser's (Hindi for hi-*, Indian English otherwise). */
export function savedCaptionLang() {
  if (typeof window === "undefined") return "en-IN";
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved && CAPTION_LANGUAGES.some((l) => l.value === saved)) return saved;
  const browser = navigator.language || "en-IN";
  const match = CAPTION_LANGUAGES.find((l) => l.value.toLowerCase() === browser.toLowerCase()) ?? CAPTION_LANGUAGES.find((l) => l.value.split("-")[0] === browser.split("-")[0]);
  return match?.value ?? "en-IN";
}

export const saveCaptionLang = (lang: string) => localStorage.setItem(STORAGE_KEY, lang);

export class Transcriber {
  private rec: Recognition | null = null;
  private running = false;
  private lastInterim = 0;

  constructor(private onText: (text: string, final: boolean) => void, private onError: (message: string) => void) {}

  start(lang: string) {
    const C = Ctor();
    if (!C || this.running) return;
    this.running = true;
    const rec = new C();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0].transcript.trim();
        if (!text) continue;
        if (r.isFinal) this.onText(text, true);
        else if (Date.now() - this.lastInterim > 700) {
          this.lastInterim = Date.now();
          this.onText(text, false);
        }
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        this.running = false;
        this.onError("Captions need microphone permission for speech recognition.");
      }
    };
    // Recognition stops by itself after silence or about a minute; keep it going while captions are on.
    rec.onend = () => {
      if (this.running) setTimeout(() => this.running && rec.start(), 250);
    };
    this.rec = rec;
    try {
      rec.start();
    } catch {
      // already started
    }
  }

  stop() {
    this.running = false;
    this.rec?.stop();
    this.rec = null;
  }
}
