import type { ApiKeysConfig, AudioSourceMode } from "./types";

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}

export const SUPPORTED_LANGUAGES = [
  { code: "en-IN", label: "Hinglish / English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "hi-IN", label: "हिन्दी (Hindi)" },
  { code: "ta-IN", label: "தமிழ் (Tamil)" },
  { code: "te-IN", label: "తెలుగు (Telugu)" },
  { code: "kn-IN", label: "ಕನ್ನಡ (Kannada)" },
  { code: "ml-IN", label: "മലയാളം (Malayalam)" },
  { code: "mr-IN", label: "मराठी (Marathi)" },
  { code: "bn-IN", label: "বাংলা (Bengali)" },
  { code: "gu-IN", label: "ગુજરાતી (Gujarati)" },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ (Punjabi)" },
  { code: "es-ES", label: "Español (Spanish)" },
  { code: "fr-FR", label: "Français (French)" },
  { code: "de-DE", label: "Deutsch (German)" },
  { code: "ja-JP", label: "日本語 (Japanese)" },
  { code: "auto", label: "Auto-Detect (Whisper)" },
];

export interface CaptureCallbacks {
  onInterimText: (text: string, speakerHint: "mic" | "tab") => void;
  onFinalSegment: (payload: {
    text: string;
    startMs: number;
    source: "mic" | "tab" | "ws";
    latencyMs: number;
    engine: string;
  }) => void;
  onStatusChange: (status: {
    wsConnected: boolean;
    cloudSttAvailable: boolean;
    speechApiActive: boolean;
    engineLabel: string;
    lastLatencyMs: number;
    warning?: string;
  }) => void;
  onAudioLevels: (levels: { mic: number; tab: number }) => void;
  onStopped: (audioBlob: Blob | null) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [idx: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [idx: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export async function listAudioInputDevices(): Promise<
  Array<{ deviceId: string; label: string }>
> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === "audioinput")
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

export class VinxaAudioEngine {
  private audioCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private tabStream: MediaStream | null = null;
  private mixedDestination: MediaStreamAudioDestinationNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private tabAnalyser: AnalyserNode | null = null;
  private fullRecorder: MediaRecorder | null = null;
  private chunkRecorder: MediaRecorder | null = null;
  private fullChunks: Blob[] = [];
  private ws: WebSocket | null = null;
  private recognition: SpeechRecognitionLike | null = null;
  private rafId: number | null = null;
  private startedAt = 0;
  private paused = false;
  private stopped = false;
  private micLevel = 0;
  private tabLevel = 0;
  private cloudSttAvailable = false;
  private speechApiActive = false;
  private wsConnected = false;
  private lastInterimAt = 0;
  private callbacks: CaptureCallbacks;
  private sourceMode: AudioSourceMode = "mic";
  private language = "en-US";
  private apiKeys: ApiKeysConfig = {};

  constructor(callbacks: CaptureCallbacks) {
    this.callbacks = callbacks;
  }

  async start(opts: {
    meetingId: string;
    sourceMode: AudioSourceMode;
    language: string;
    apiKeys: ApiKeysConfig;
    deviceId?: string;
    preferScreenAudio?: boolean;
  }) {
    this.stopped = false;
    this.paused = false;
    this.fullChunks = [];
    this.startedAt = Date.now();
    this.sourceMode = opts.sourceMode;
    this.language = opts.language;
    this.apiKeys = opts.apiKeys;

    const warnings: string[] = [];

    // 1. Capture requested audio streams
    if (opts.sourceMode === "mic" || opts.sourceMode === "both") {
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: opts.deviceId ? { exact: opts.deviceId } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    }

    if (opts.sourceMode === "tab" || opts.sourceMode === "both") {
      const displayConstraints = {
        video: opts.preferScreenAudio
          ? { displaySurface: "monitor" }
          : { displaySurface: "browser" },
        audio: true,
        systemAudio: "include",
      } as DisplayMediaStreamOptions;
      this.tabStream = await navigator.mediaDevices.getDisplayMedia(
        displayConstraints
      );
      if (this.tabStream.getAudioTracks().length === 0) {
        this.cleanupStreams();
        throw new Error(
          opts.preferScreenAudio
            ? 'No system audio detected. Select "Entire Screen" and check "Also share system audio".'
            : 'No audio track detected. Select the meeting tab (or Entire Screen) and check "Also share tab/system audio".'
        );
      }
      // Listen if user stops sharing tab from browser chrome bar
      this.tabStream.getTracks().forEach((track) => {
        track.onended = () => {
          if (!this.stopped) {
            this.stop();
          }
        };
      });
    }

    // 2. Build Web Audio API mixer + dual analysers
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    this.audioCtx = new AudioCtx();
    this.mixedDestination = this.audioCtx.createMediaStreamDestination();

    if (this.micStream) {
      const micSource = this.audioCtx.createMediaStreamSource(this.micStream);
      this.micAnalyser = this.audioCtx.createAnalyser();
      this.micAnalyser.fftSize = 256;
      micSource.connect(this.micAnalyser);
      micSource.connect(this.mixedDestination);
    }

    if (this.tabStream) {
      const audioOnlyTab = new MediaStream(this.tabStream.getAudioTracks());
      const tabSource = this.audioCtx.createMediaStreamSource(audioOnlyTab);
      this.tabAnalyser = this.audioCtx.createAnalyser();
      this.tabAnalyser.fftSize = 256;
      tabSource.connect(this.tabAnalyser);
      tabSource.connect(this.mixedDestination);
    }

    // 3. Connect WebSocket streaming endpoint (/ws)
    this.connectWebSocket(opts.meetingId, opts.language, opts.apiKeys);

    // 4. Start full-session MediaRecorder for instant post-call playback & jump-to-moment
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";

    this.fullRecorder = new MediaRecorder(this.mixedDestination.stream, {
      mimeType,
    });
    this.fullRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.fullChunks.push(ev.data);
      }
    };
    this.fullRecorder.start(1000);

    // 5. Start 1500ms chunked MediaRecorder for WebSocket STT streaming (essential for Tab Audio & Whisper)
    const wsTargetStream =
      opts.sourceMode === "tab" && this.tabStream
        ? new MediaStream(this.tabStream.getAudioTracks())
        : this.mixedDestination.stream;

    this.startChunkStreaming(wsTargetStream, mimeType);

    // 6. Start Chrome/Edge Web Speech API for ultra-low-latency (<500ms) live mic transcription
    if (opts.sourceMode === "mic" || opts.sourceMode === "both") {
      const startedSpeech = this.startWebSpeech(opts.language);
      if (!startedSpeech) {
        warnings.push(
          "Web Speech API unavailable in this browser; relying on WebSocket STT."
        );
      }
    }

    // 7. Start 60fps audio level meter loop
    this.startMeterLoop();

    this.emitStatus(
      warnings.length > 0 ? warnings.join(" ") : undefined,
      0
    );
  }

  private connectWebSocket(
    meetingId: string,
    language: string,
    apiKeys: ApiKeysConfig
  ) {
    try {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      this.ws = ws;

      ws.onopen = () => {
        this.wsConnected = true;
        ws.send(
          JSON.stringify({
            type: "session_start",
            meetingId,
            language,
            apiKeys,
          })
        );
        this.emitStatus();
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string);
          if (msg.type === "connected" || msg.type === "session_ready") {
            this.cloudSttAvailable = Boolean(msg.cloudSttAvailable);
            this.emitStatus();
          } else if (msg.type === "transcript_chunk" && msg.text) {
            this.callbacks.onFinalSegment({
              text: msg.text,
              startMs: msg.startMs ?? Date.now() - this.startedAt,
              source: this.sourceMode === "tab" ? "tab" : "ws",
              latencyMs: msg.latencyMs ?? 650,
              engine: msg.engine || "whisper-ws",
            });
            this.emitStatus(undefined, msg.latencyMs ?? 650);
          } else if (msg.type === "stt_status" && msg.status === "no_cloud_key") {
            this.cloudSttAvailable = false;
            if (this.sourceMode === "tab") {
              this.emitStatus(
                "Tab audio is streaming over WebSocket. Add a free Groq or OpenAI key in Settings to transcribe remote tab audio, or switch to Mic + Tab.",
                0
              );
            }
          }
        } catch {
          // ignore malformed ws message
        }
      };

      ws.onclose = () => {
        this.wsConnected = false;
        this.emitStatus();
      };
    } catch {
      this.wsConnected = false;
    }
  }

  private startChunkStreaming(stream: MediaStream, mimeType: string) {
    const startSlice = () => {
      if (this.stopped) return;
      const sliceRecorder = new MediaRecorder(stream, { mimeType });
      this.chunkRecorder = sliceRecorder;
      const sliceStartMs = Date.now() - this.startedAt;
      const parts: Blob[] = [];

      sliceRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) parts.push(ev.data);
      };

      sliceRecorder.onstop = async () => {
        if (
          !this.paused &&
          parts.length > 0 &&
          this.ws &&
          this.ws.readyState === WebSocket.OPEN
        ) {
          // Only transmit to Whisper WS if cloud STT is configured AND
          // either we're capturing tab audio or user prefers cloud STT
          const shouldSendCloud =
            this.cloudSttAvailable &&
            (this.sourceMode === "tab" ||
              !this.speechApiActive ||
              this.tabLevel > this.micLevel + 0.04);

          if (shouldSendCloud) {
            const blob = new Blob(parts, { type: mimeType });
            const buf = await blob.arrayBuffer();
            const base64 = this.arrayBufferToBase64(buf);
            const activeSource =
              this.tabLevel > this.micLevel ? "tab" : "mic";
            this.ws.send(
              JSON.stringify({
                type: "audio_chunk",
                chunkId: `chunk-${Date.now()}`,
                dataBase64: base64,
                mimeType,
                startMs: sliceStartMs,
                timestamp: formatDuration(sliceStartMs),
                speakerId: activeSource === "tab" ? "speaker_2" : "speaker_1",
                speakerLabel:
                  activeSource === "tab" ? "Remote (Tab)" : "Speaker 1",
                language: this.language,
                apiKeys: this.apiKeys,
              })
            );
          }
        }
        if (!this.stopped) {
          startSlice();
        }
      };

      sliceRecorder.start();
      setTimeout(() => {
        if (sliceRecorder.state === "recording") {
          sliceRecorder.stop();
        }
      }, 1500);
    };

    startSlice();
  }

  private startWebSpeech(language: string): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language === "auto" ? "en-US" : language;
    this.recognition = recognition;
    this.speechApiActive = true;

    recognition.onresult = (event) => {
      if (this.paused || this.stopped) return;
      const now = Date.now();
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript?.trim() || "";
        if (!transcript) continue;

        if (result.isFinal) {
          const latencyMs =
            this.lastInterimAt > 0
              ? Math.min(1800, Math.max(120, now - this.lastInterimAt))
              : 320;
          this.lastInterimAt = 0;
          this.callbacks.onInterimText("", "mic");
          this.callbacks.onFinalSegment({
            text: transcript,
            startMs: Math.max(0, now - this.startedAt - 600),
            source:
              this.sourceMode === "both" && this.tabLevel > this.micLevel + 0.05
                ? "tab"
                : "mic",
            latencyMs,
            engine: "web-speech-live",
          });
          this.emitStatus(undefined, latencyMs);
        } else {
          if (this.lastInterimAt === 0) this.lastInterimAt = now;
          interim += (interim ? " " : "") + transcript;
        }
      }

      if (interim) {
        const speakerHint =
          this.sourceMode === "both" && this.tabLevel > this.micLevel + 0.05
            ? "tab"
            : "mic";
        this.callbacks.onInterimText(interim, speakerHint);
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === "not-allowed") {
        this.speechApiActive = false;
        this.emitStatus("Microphone permission denied for live speech.", 0);
      }
    };

    recognition.onend = () => {
      if (!this.stopped && !this.paused) {
        try {
          recognition.start();
        } catch {
          // ignore rapid restart errors
        }
      }
    };

    try {
      recognition.start();
      return true;
    } catch {
      this.speechApiActive = false;
      return false;
    }
  }

  private startMeterLoop() {
    const micData = this.micAnalyser
      ? new Uint8Array(this.micAnalyser.frequencyBinCount)
      : null;
    const tabData = this.tabAnalyser
      ? new Uint8Array(this.tabAnalyser.frequencyBinCount)
      : null;

    const tick = () => {
      if (this.stopped) return;
      if (this.micAnalyser && micData && !this.paused) {
        this.micAnalyser.getByteTimeDomainData(micData);
        this.micLevel = this.computeRms(micData);
      } else {
        this.micLevel = 0;
      }

      if (this.tabAnalyser && tabData && !this.paused) {
        this.tabAnalyser.getByteTimeDomainData(tabData);
        this.tabLevel = this.computeRms(tabData);
      } else {
        this.tabLevel = 0;
      }

      this.callbacks.onAudioLevels({
        mic: this.micLevel,
        tab: this.tabLevel,
      });

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private computeRms(data: Uint8Array): number {
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const normalized = (data[i] - 128) / 128;
      sum += normalized * normalized;
    }
    return Math.min(1, Math.sqrt(sum / data.length) * 3.2);
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  private emitStatus(warning?: string, latencyMs = 340) {
    let engineLabel = "Web Speech Live";
    if (this.cloudSttAvailable && this.speechApiActive) {
      engineLabel = "Hybrid (Web Speech + Whisper WS)";
    } else if (this.cloudSttAvailable) {
      engineLabel = "Whisper WebSocket Stream";
    } else if (this.sourceMode === "tab") {
      engineLabel = "WebSocket Tab Stream";
    }

    this.callbacks.onStatusChange({
      wsConnected: this.wsConnected,
      cloudSttAvailable: this.cloudSttAvailable,
      speechApiActive: this.speechApiActive,
      engineLabel,
      lastLatencyMs: latencyMs,
      warning,
    });
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      try {
        this.recognition?.stop();
      } catch {
        // ignore
      }
      if (this.fullRecorder?.state === "recording") {
        this.fullRecorder.pause();
      }
    } else {
      try {
        this.recognition?.start();
      } catch {
        // ignore
      }
      if (this.fullRecorder?.state === "paused") {
        this.fullRecorder.resume();
      }
    }
  }

  async stop(): Promise<Blob | null> {
    if (this.stopped) return null;
    this.stopped = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    try {
      this.recognition?.abort();
    } catch {
      // ignore
    }

    if (this.chunkRecorder && this.chunkRecorder.state === "recording") {
      try {
        this.chunkRecorder.stop();
      } catch {
        // ignore
      }
    }

    const audioBlob = await new Promise<Blob | null>((resolve) => {
      if (!this.fullRecorder || this.fullRecorder.state === "inactive") {
        resolve(
          this.fullChunks.length > 0
            ? new Blob(this.fullChunks, { type: "audio/webm" })
            : null
        );
        return;
      }
      this.fullRecorder.onstop = () => {
        resolve(
          this.fullChunks.length > 0
            ? new Blob(this.fullChunks, { type: "audio/webm" })
            : null
        );
      };
      try {
        this.fullRecorder.stop();
      } catch {
        resolve(null);
      }
    });

    this.cleanupStreams();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.close();
    }
    this.callbacks.onStopped(audioBlob);
    return audioBlob;
  }

  private cleanupStreams() {
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.tabStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    this.tabStream = null;
    if (this.audioCtx && this.audioCtx.state !== "closed") {
      this.audioCtx.close().catch(() => {});
    }
    this.audioCtx = null;
  }
}
