"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bookmark,
  Bot,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  EyeOff,
  FileText,
  Globe,
  Headphones,
  HelpCircle,
  Languages,
  ListChecks,
  Loader2,
  Mail,
  Maximize2,
  Menu,
  MessageSquareShare,
  Mic,
  Minimize2,
  Monitor,
  Pause,
  Pencil,
  PhoneCall,
  PictureInPicture2,
  Play,
  Plus,
  Printer,
  QrCode,
  Radio,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  Users,
  Video,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import {
  formatDuration,
  SUPPORTED_LANGUAGES,
  VinxaAudioEngine,
} from "@/lib/audio-capture";
import {
  buildFollowUpEmail,
  buildSlackDigest,
  computeMeetingStats,
} from "@/lib/analytics";
import type {
  ActionItem,
  ApiKeysConfig,
  AudioSourceMode,
  CitedItem,
  HighlightMoment,
  LiveRunningNotes,
  Meeting,
  MeetingTemplateId,
  TranscriptLine,
  WebhookConfig,
} from "@/lib/types";
import { WaveformVisualizer } from "./WaveformVisualizer";
import { SettingsModal } from "./SettingsModal";
import { AskPastMeetingsDrawer } from "./AskPastMeetingsDrawer";
import { ShareQrModal } from "./ShareQrModal";
import { MeetingConnectorModal } from "./MeetingConnectorModal";
import { ConsentModal } from "./ConsentModal";
import {
  AgentsOverviewModal,
  PrivacyDashboardModal,
} from "./AgentsPrivacyViews";
import { IntegratedCallPanel } from "./IntegratedCallPanel";
import { UpcomingCallsModal } from "./UpcomingCallsModal";

const CLIENT_MEETING_TEMPLATES: Array<{
  id: MeetingTemplateId;
  label: string;
}> = [
  { id: "general", label: "General Sync" },
  { id: "sales", label: "Sales (MEDDIC)" },
  { id: "standup", label: "Tech Standup" },
  { id: "interview", label: "Interview" },
  { id: "one_on_one", label: "1-on-1" },
];

const SPEAKER_PALETTE: Record<string, { badge: string; dot: string; bar: string }> = {
  speaker_1: {
    badge: "border-zinc-700/80 bg-zinc-900 text-zinc-100",
    dot: "bg-emerald-400",
    bar: "bg-emerald-500",
  },
  speaker_2: {
    badge: "border-zinc-700/80 bg-zinc-900 text-zinc-200",
    dot: "bg-slate-300",
    bar: "bg-slate-400",
  },
  speaker_3: {
    badge: "border-zinc-700/80 bg-zinc-900 text-zinc-200",
    dot: "bg-zinc-400",
    bar: "bg-zinc-500",
  },
};

const EIGHT_AGENTS = [
  "Cleaner",
  "Summary",
  "Speakers",
  "Decisions",
  "Actions",
  "Topics",
  "Risks",
  "Privacy",
];

const DEMO_CONVERSATION: Array<{
  speakerId: string;
  text: string;
  highlightTag?: HighlightMoment["tag"];
}> = [
  {
    speakerId: "speaker_1",
    text: "Priya, can you start with the Q4 budget update and mobile release status?",
  },
  {
    speakerId: "speaker_2",
    text: "Sure. Marketing budget 12 lakh hai, we are on track. I will share the budget sheet by Friday.",
  },
  {
    speakerId: "speaker_1",
    text: "Rahul flagged that release ek week slip hoga because QA found two crash bugs. He will send the QA report by Thursday.",
    highlightTag: "Action",
  },
  {
    speakerId: "speaker_2",
    text: "Agreed, let's lock the decision: move the mobile release to the 28th. If finance needs me, my number is 9876543210.",
    highlightTag: "Decision",
  },
];

const INITIAL_SSR_MEETING: Meeting = {
  id: "mtg-draft",
  shareId: "live-session",
  title: "Live Meeting",
  createdAt: "2026-01-01T00:00:00.000Z",
  durationMs: 0,
  sourceMode: "mic",
  language: "en-IN",
  speakers: {
    speaker_1: "Amit (Host)",
    speaker_2: "Priya (Guest)",
  },
  transcript: [],
  highlights: [],
  liveNotes: null,
  notes: null,
};

function createEmptyMeeting(): Meeting {
  const id = `mtg-${Math.random().toString(36).slice(2, 10)}`;
  const shareId = Math.random().toString(36).slice(2, 10);
  return {
    id,
    shareId,
    title: `Live Meeting · ${new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })}`,
    createdAt: new Date().toISOString(),
    durationMs: 0,
    sourceMode: "mic",
    language: "en-IN",
    speakers: {
      speaker_1: "Amit (Host)",
      speaker_2: "Priya (Guest)",
    },
    transcript: [],
    highlights: [],
    liveNotes: null,
    notes: null,
  };
}

export function LiveStudio({
  initialMeetingId,
  initialRoomId,
}: {
  initialMeetingId?: string;
  initialRoomId?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [activeMeeting, setActiveMeeting] =
    useState<Meeting>(INITIAL_SSR_MEETING);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [agentStepIndex, setAgentStepIndex] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string>("speaker_1");
  const [interimLine, setInterimLine] = useState<{
    text: string;
    speakerId: string;
  } | null>(null);

  const [audioLevels, setAudioLevels] = useState({ mic: 0, tab: 0 });
  const [engineStatus, setEngineStatus] = useState({
    wsConnected: false,
    cloudSttAvailable: false,
    speechApiActive: false,
    engineLabel: "Ready (Chrome / Edge · Indic + Global)",
    lastLatencyMs: 0,
    warning: undefined as string | undefined,
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [flashedLineId, setFlashedLineId] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [qaPrefill, setQaPrefill] = useState<string | undefined>(undefined);
  const [qrOpen, setQrOpen] = useState(false);
  const [connectorOpen, setConnectorOpen] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [upcomingOpen, setUpcomingOpen] = useState(false);
  const [customGlossary, setCustomGlossary] = useState("Vinxa, Gnani, Velloe");
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editingLineText, setEditingLineText] = useState("");
  const [consentPending, setConsentPending] = useState<{
    title?: string;
    sourceMode?: AudioSourceMode;
    preferScreenAudio?: boolean;
    deviceId?: string;
    openFloatingOverlay?: boolean;
  } | null>(null);

  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [activeCallRoomId, setActiveCallRoomId] = useState<string | null>(null);
  const [callSetupOpen, setCallSetupOpen] = useState(Boolean(initialRoomId));
  const [callRoomDraft, setCallRoomDraft] = useState(
    initialRoomId || "team-sync"
  );
  const [callerName, setCallerName] = useState(
    initialRoomId ? "Guest" : "Amit (Host)"
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [stageMode, setStageMode] = useState(false);
  const [editingSpeakers, setEditingSpeakers] = useState(false);
  const [rightTab, setRightTab] = useState<"notes" | "kit">("notes");
  const [newActionText, setNewActionText] = useState("");
  const [translatedNotes, setTranslatedNotes] = useState<{
    lang: string;
    summary: string;
    decisions: string[];
  } | null>(null);
  const [translating, setTranslating] = useState(false);

  const [apiKeys, setApiKeys] = useState<ApiKeysConfig>({});
  const [webhookConfig, setWebhookConfig] = useState<WebhookConfig>({
    jiraWebhookUrl: "",
    azureDevOpsWebhookUrl: "",
    customWebhookUrl: "",
    projectKey: "VINXA",
  });

  const engineRef = useRef<VinxaAudioEngine | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const simAbortRef = useRef<boolean>(false);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const activeSpeakerRef = useRef(activeSpeakerId);
  const activeMeetingRef = useRef(activeMeeting);

  activeSpeakerRef.current = activeSpeakerId;
  activeMeetingRef.current = activeMeeting;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  useEffect(() => {
    setMounted(true);
    if (!initialMeetingId) {
      setActiveMeeting(createEmptyMeeting());
    }
    if (!initialRoomId) {
      setCallRoomDraft(Math.random().toString(36).slice(2, 8));
    }
    try {
      const savedKeys = localStorage.getItem("vinxa_api_keys");
      if (savedKeys) setApiKeys(JSON.parse(savedKeys));
      const savedWebhooks = localStorage.getItem("vinxa_webhooks");
      if (savedWebhooks) setWebhookConfig(JSON.parse(savedWebhooks));
      const savedGlossary = localStorage.getItem("vinxa_glossary");
      if (savedGlossary) setCustomGlossary(savedGlossary);
    } catch {
      // ignore storage errors
    }

    fetch("/api/meetings")
      .then((r) => r.json())
      .then((data) => {
        const list = (data.meetings || []) as Meeting[];
        setMeetings(list);
        if (initialMeetingId) {
          const found = list.find((m) => m.id === initialMeetingId);
          if (found) setActiveMeeting(found);
        }
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      const qRoom = new URLSearchParams(window.location.search).get("room");
      if (qRoom) {
        setCallRoomDraft(qRoom);
        setCallerName("Guest");
        setCallSetupOpen(true);
      }
    }
  }, [initialMeetingId, initialRoomId]);

  useEffect(() => {
    if (isRecording || isSimulating) {
      transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [
    activeMeeting.transcript.length,
    interimLine?.text,
    isRecording,
    isSimulating,
  ]);

  const jumpToLine = useCallback((lineId?: string, startMs?: number) => {
    if (lineId) {
      const el = document.getElementById(`line-${lineId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setFlashedLineId(lineId);
        setTimeout(() => setFlashedLineId(null), 2000);
      }
    }
    if (typeof startMs === "number" && audioPlayerRef.current) {
      audioPlayerRef.current.currentTime = Math.max(0, startMs / 1000);
      audioPlayerRef.current.play().catch(() => {});
    }
  }, []);

  const persistMeeting = useCallback(async (meeting: Meeting) => {
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(meeting),
      });
      if (res.ok) {
        const data = (await res.json()) as { meeting: Meeting };
        setMeetings((prev) => {
          const exists = prev.some((m) => m.id === data.meeting.id);
          return exists
            ? prev.map((m) => (m.id === data.meeting.id ? data.meeting : m))
            : [data.meeting, ...prev];
        });
        return data.meeting;
      }
    } catch {
      // ignore
    }
    return meeting;
  }, []);

  // Live Running Notes Agent (runs every 45 seconds during active recording, or on demand)
  const refreshLiveNotes = useCallback(async () => {
    const m = activeMeetingRef.current;
    if (m.transcript.length === 0) return;
    try {
      const res = await fetch("/api/live-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: m.title,
          transcript: m.transcript,
        }),
      });
      if (res.ok) {
        const { liveNotes } = (await res.json()) as {
          liveNotes: LiveRunningNotes;
        };
        setActiveMeeting((prev) => ({ ...prev, liveNotes }));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isRecording && !isSimulating) return;
    const id = setInterval(() => {
      refreshLiveNotes();
    }, 45000);
    return () => clearInterval(id);
  }, [isRecording, isSimulating, refreshLiveNotes]);

  const generateNotesForMeeting = useCallback(
    async (meeting: Meeting) => {
      setIsSummarizing(true);
      setAgentStepIndex(1);
      setTranslatedNotes(null);

      // Animate Cleaner -> 7 Specialist Agents in parallel
      const animTimer = setInterval(() => {
        setAgentStepIndex((idx) => (idx < EIGHT_AGENTS.length ? idx + 1 : idx));
      }, 180);

      try {
        const saved = await persistMeeting(meeting);
        const res = await fetch("/api/summarize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            meetingId: saved.id,
            title: saved.title,
            transcript: saved.transcript,
            apiKeys,
            templateId: saved.templateId || "general",
            customGlossary,
          }),
        });
        if (res.ok) {
          const { notes } = await res.json();
          const updated: Meeting = { ...saved, notes };
          setAgentStepIndex(EIGHT_AGENTS.length);
          setActiveMeeting(updated);
          setMeetings((prev) =>
            prev.map((m) => (m.id === updated.id ? updated : m))
          );
          showToast("8 AI Agents finished: complete notes ready!");
        }
      } finally {
        clearInterval(animTimer);
        setIsSummarizing(false);
      }
    },
    [apiKeys, customGlossary, persistMeeting, showToast]
  );

  const highlightCurrentMoment = useCallback(
    (
      tag: HighlightMoment["tag"] = "Important",
      targetLine?: TranscriptLine
    ) => {
      const m = activeMeetingRef.current;
      const line = targetLine || m.transcript[m.transcript.length - 1];
      const ms = line ? line.startMs : elapsedMs;
      const ts = line ? line.timestamp : formatDuration(elapsedMs);
      const snippet = line ? line.text : "Highlighted live moment";
      const speakerLabel = line
        ? line.speakerLabel
        : m.speakers[activeSpeakerRef.current] || "Speaker 1";

      const hl: HighlightMoment = {
        id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        lineId: line?.id,
        timestamp: ts,
        startMs: ms,
        label:
          snippet.length > 52 ? `${snippet.slice(0, 49)}...` : snippet,
        tag,
        snippet,
        speakerLabel,
        createdAt: new Date().toISOString(),
      };

      setActiveMeeting((prev) => {
        const nextTranscript = line
          ? prev.transcript.map((l) =>
              l.id === line.id
                ? { ...l, isHighlighted: true, highlightTag: tag }
                : l
            )
          : prev.transcript;
        const next = {
          ...prev,
          transcript: nextTranscript,
          highlights: [hl, ...prev.highlights],
        };
        if (!isRecording && !isSimulating) {
          persistMeeting(next);
        }
        return next;
      });
      showToast(`Pinned "${tag}" at ${ts}`);
    },
    [elapsedMs, isRecording, isSimulating, persistMeeting, showToast]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isRecording && !isSimulating) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        setActiveSpeakerId((prev) =>
          prev === "speaker_1" ? "speaker_2" : "speaker_1"
        );
      } else if (e.key.toLowerCase() === "h") {
        e.preventDefault();
        highlightCurrentMoment("Important");
      } else if (e.key.toLowerCase() === "d") {
        e.preventDefault();
        highlightCurrentMoment("Decision");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isRecording, isSimulating, highlightCurrentMoment]);

  const openFloatingCompanion = useCallback(async () => {
    try {
      const pipWin = window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: {
            width: number;
            height: number;
          }) => Promise<Window>;
        };
      };
      if (pipWin.documentPictureInPicture) {
        const win = await pipWin.documentPictureInPicture.requestWindow({
          width: 390,
          height: 520,
        });
        win.document.body.style.margin = "0";
        win.document.body.style.background = "#09090b";
        const frame = win.document.createElement("iframe");
        frame.src = `${window.location.origin}/companion`;
        frame.style.width = "100%";
        frame.style.height = "100vh";
        frame.style.border = "0";
        win.document.body.appendChild(frame);
        return;
      }
    } catch {
      // fallback to popup
    }
    window.open(
      "/companion",
      "vinxa_floating_companion",
      "popup=yes,width=390,height=520"
    );
  }, []);

  const executeRecordingAfterConsent = async (overrides?: {
    title?: string;
    sourceMode?: AudioSourceMode;
    preferScreenAudio?: boolean;
    deviceId?: string;
    openFloatingOverlay?: boolean;
  }) => {
    if (overrides?.openFloatingOverlay) {
      openFloatingCompanion();
    }

    let workingMeeting = activeMeeting;
    const chosenMode = overrides?.sourceMode || activeMeeting.sourceMode;
    const consentTs = new Date().toISOString();

    if (workingMeeting.notes || workingMeeting.endedAt || overrides?.title) {
      workingMeeting = {
        ...createEmptyMeeting(),
        title: overrides?.title || activeMeeting.title,
        sourceMode: chosenMode,
        language: activeMeeting.language,
        speakers: activeMeeting.speakers,
        consentGivenAt: consentTs,
      };
    } else {
      workingMeeting = { ...workingMeeting, consentGivenAt: consentTs };
    }
    setActiveMeeting(workingMeeting);

    setElapsedMs(0);
    setInterimLine(null);
    setTranslatedNotes(null);

    const engine = new VinxaAudioEngine({
      onInterimText: (text, speakerHint) => {
        if (!text) {
          setInterimLine(null);
          return;
        }
        const spk =
          workingMeeting.sourceMode === "both"
            ? speakerHint === "tab"
              ? "speaker_2"
              : "speaker_1"
            : activeSpeakerRef.current;
        setInterimLine({ text, speakerId: spk });
      },
      onFinalSegment: (seg) => {
        const spk =
          workingMeeting.sourceMode === "both"
            ? seg.source === "tab"
              ? "speaker_2"
              : "speaker_1"
            : activeSpeakerRef.current;
        const currSpeakers = activeMeetingRef.current.speakers;
        const newLine: TranscriptLine = {
          id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          speakerId: spk,
          speakerLabel: currSpeakers[spk] || "Speaker 1",
          text: seg.text,
          timestamp: formatDuration(seg.startMs),
          startMs: seg.startMs,
          language: activeMeetingRef.current.language,
          source: seg.source,
          isFinal: true,
        };
        setActiveMeeting((prev) => ({
          ...prev,
          transcript: [...prev.transcript, newLine],
        }));
      },
      onStatusChange: (status) => {
        setEngineStatus((prev) => ({ ...prev, ...status }));
      },
      onAudioLevels: (levels) => setAudioLevels(levels),
      onStopped: async (audioBlob) => {
        if (timerRef.current) clearInterval(timerRef.current);
        setIsRecording(false);
        setIsPaused(false);
        setInterimLine(null);

        const finalized: Meeting = {
          ...activeMeetingRef.current,
          endedAt: new Date().toISOString(),
          durationMs: Date.now() - startedAtLocal,
        };
        setActiveMeeting(finalized);

        await generateNotesForMeeting(finalized);

        if (audioBlob && audioBlob.size > 0) {
          try {
            const buf = await audioBlob.arrayBuffer();
            const res = await fetch(`/api/meetings/${finalized.id}/audio`, {
              method: "POST",
              headers: { "Content-Type": "audio/webm" },
              body: buf,
            });
            if (res.ok) {
              const data = await res.json();
              setActiveMeeting((prev) => ({
                ...prev,
                hasAudio: true,
                audioUrl: data.audioUrl,
              }));
            }
          } catch {
            // optional
          }
        }
      },
    });

    const startedAtLocal = Date.now();
    try {
      await engine.start({
        meetingId: workingMeeting.id,
        sourceMode: workingMeeting.sourceMode,
        language: workingMeeting.language,
        apiKeys,
        deviceId: overrides?.deviceId ?? (selectedDeviceId || undefined),
        preferScreenAudio: overrides?.preferScreenAudio,
      });
      engineRef.current = engine;
      setIsRecording(true);
      setIsPaused(false);

      timerRef.current = setInterval(() => {
        setElapsedMs((prev) => prev + 250);
      }, 250);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not start audio capture"
      );
    }
  };

  const stopRecording = useCallback(async () => {
    if (isSimulating) {
      simAbortRef.current = true;
      setIsSimulating(false);
      setInterimLine(null);
      const finalized: Meeting = {
        ...activeMeetingRef.current,
        endedAt: new Date().toISOString(),
        durationMs: elapsedMs,
      };
      setActiveMeeting(finalized);
      await generateNotesForMeeting(finalized);
      return;
    }

    if (engineRef.current) {
      await engineRef.current.stop();
      engineRef.current = null;
    }
  }, [elapsedMs, generateNotesForMeeting, isSimulating]);

  const togglePause = () => {
    if (!engineRef.current) return;
    const next = !isPaused;
    setIsPaused(next);
    engineRef.current.setPaused(next);
  };

  const runLiveDemoSimulation = async () => {
    const fresh: Meeting = {
      ...createEmptyMeeting(),
      title: "Hinglish Budget & Mobile Release Demo",
      sourceMode: "both",
      language: "en-IN",
      consentGivenAt: new Date().toISOString(),
      speakers: {
        speaker_1: "Amit (Lead)",
        speaker_2: "Priya (Marketing)",
      },
    };
    setActiveMeeting(fresh);
    setElapsedMs(0);
    setTranslatedNotes(null);
    setIsSimulating(true);
    simAbortRef.current = false;
    setEngineStatus({
      wsConnected: true,
      cloudSttAvailable: false,
      speechApiActive: true,
      engineLabel: "Indic + Hinglish Stream (<350ms)",
      lastLatencyMs: 310,
      warning: undefined,
    });

    let currentMs = 1500;

    for (let tIdx = 0; tIdx < DEMO_CONVERSATION.length; tIdx++) {
      const turn = DEMO_CONVERSATION[tIdx];
      if (simAbortRef.current) break;
      setActiveSpeakerId(turn.speakerId);
      const words = turn.text.split(" ");
      let built = "";

      for (let i = 0; i < words.length; i++) {
        if (simAbortRef.current) break;
        built += (built ? " " : "") + words[i];
        setInterimLine({ text: built, speakerId: turn.speakerId });
        setAudioLevels({
          mic:
            turn.speakerId === "speaker_1"
              ? 0.35 + Math.random() * 0.45
              : 0.05,
          tab:
            turn.speakerId === "speaker_2"
              ? 0.35 + Math.random() * 0.45
              : 0.05,
        });
        currentMs += 130;
        setElapsedMs(currentMs);
        await new Promise((r) => setTimeout(r, 95));
      }

      if (simAbortRef.current) break;
      setInterimLine(null);

      const line: TranscriptLine = {
        id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        speakerId: turn.speakerId,
        speakerLabel: fresh.speakers[turn.speakerId],
        text: turn.text,
        timestamp: formatDuration(currentMs),
        startMs: currentMs,
        source: turn.speakerId === "speaker_1" ? "mic" : "tab",
        isFinal: true,
        isHighlighted: Boolean(turn.highlightTag),
        highlightTag: turn.highlightTag,
      };

      setActiveMeeting((prev) => {
        const nextHighlights = turn.highlightTag
          ? [
              {
                id: `hl-${Date.now()}`,
                lineId: line.id,
                timestamp: line.timestamp,
                startMs: line.startMs,
                label:
                  turn.text.length > 52
                    ? `${turn.text.slice(0, 49)}...`
                    : turn.text,
                tag: turn.highlightTag,
                snippet: turn.text,
                speakerLabel: line.speakerLabel,
                createdAt: new Date().toISOString(),
              },
              ...prev.highlights,
            ]
          : prev.highlights;
        return {
          ...prev,
          transcript: [...prev.transcript, line],
          highlights: nextHighlights,
        };
      });

      if (tIdx === 1) {
        setTimeout(() => refreshLiveNotes(), 150);
      }

      setAudioLevels({ mic: 0.04, tab: 0.04 });
      await new Promise((r) => setTimeout(r, 500));
    }

    if (!simAbortRef.current) {
      setIsSimulating(false);
      setInterimLine(null);
      const finalized: Meeting = {
        ...activeMeetingRef.current,
        endedAt: new Date().toISOString(),
        durationMs: currentMs,
      };
      setActiveMeeting(finalized);
      await generateNotesForMeeting(finalized);
    }
  };

  const handleDispatchWebhook = async (
    provider: "jira" | "azure_devops" | "linear" | "notion" | "webhook",
    items: ActionItem[]
  ) => {
    if (items.length === 0) return;
    const key =
      items.length === 1 ? `${items[0].id}-${provider}` : `all-${provider}`;
    setDispatchingId(key);
    try {
      const shareUrl = `${window.location.origin}/share/${activeMeeting.shareId}`;
      const webhookUrl =
        provider === "jira"
          ? webhookConfig.jiraWebhookUrl
          : provider === "azure_devops"
          ? webhookConfig.azureDevOpsWebhookUrl
          : webhookConfig.customWebhookUrl;

      const res = await fetch("/api/webhooks/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          webhookUrl,
          projectKey: webhookConfig.projectKey,
          meetingId: activeMeeting.id,
          meetingTitle: activeMeeting.title,
          shareUrl,
          actionItems: items,
        }),
      });
      const data = await res.json();
      if (data.meeting) {
        setActiveMeeting(data.meeting);
      }
      const successCount = (data.results || []).filter(
        (r: { ok: boolean }) => r.ok
      ).length;
      showToast(
        `Dispatched ${successCount}/${items.length} item(s) to ${
          provider === "azure_devops"
            ? "Azure DevOps"
            : provider === "jira"
            ? "Jira"
            : provider === "linear"
            ? "Linear"
            : provider === "notion"
            ? "Notion"
            : "Webhook"
        }`
      );
    } catch {
      showToast("Webhook dispatch failed");
    } finally {
      setDispatchingId(null);
    }
  };

  const toggleActionCompleted = async (itemId: string) => {
    if (!activeMeeting.notes) return;
    const updated: Meeting = {
      ...activeMeeting,
      notes: {
        ...activeMeeting.notes,
        actionItems: activeMeeting.notes.actionItems.map((a) =>
          a.id === itemId ? { ...a, completed: !a.completed } : a
        ),
      },
    };
    setActiveMeeting(updated);
    await persistMeeting(updated);
  };

  const addManualActionItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActionText.trim()) return;
    const item: ActionItem = {
      id: `ai-${Date.now()}`,
      title: newActionText.trim(),
      assignee: activeMeeting.speakers[activeSpeakerId] || "Team",
      priority: "Medium",
      timestamp: formatDuration(elapsedMs),
      completed: false,
      dispatchedTo: [],
    };
    const updated: Meeting = {
      ...activeMeeting,
      notes: activeMeeting.notes
        ? {
            ...activeMeeting.notes,
            actionItems: [item, ...activeMeeting.notes.actionItems],
          }
        : {
            summary: "Manual notes started.",
            attendees: Object.values(activeMeeting.speakers),
            agenda: [],
            detailedMinutes: [],
            keyTopics: [],
            decisions: [],
            risks: [],
            openQuestions: [],
            actionItems: [item],
            generatedBy: "8-agent-local",
            generatedAt: new Date().toISOString(),
          },
    };
    setActiveMeeting(updated);
    setNewActionText("");
    await persistMeeting(updated);
    showToast("Action item added");
  };

  const handleTranslateNotes = async (targetLanguage: string) => {
    if (!activeMeeting.notes || targetLanguage === "Original") {
      setTranslatedNotes(null);
      return;
    }
    setTranslating(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: activeMeeting.notes.summary,
          decisions: activeMeeting.notes.decisions,
          targetLanguage,
          apiKeys,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setTranslatedNotes({
          lang: targetLanguage,
          summary: data.summary,
          decisions: data.decisions || activeMeeting.notes.decisions,
        });
      }
    } finally {
      setTranslating(false);
    }
  };

  const copyShareLink = async () => {
    await persistMeeting(activeMeeting);
    const url = `${window.location.origin}/share/${activeMeeting.shareId}`;
    await navigator.clipboard.writeText(url);
    setCopiedShare(true);
    showToast("Privacy-redacted share link copied!");
    setTimeout(() => setCopiedShare(false), 2500);
  };

  const openQrModal = async () => {
    await persistMeeting(activeMeeting);
    setQrOpen(true);
  };

  const downloadMarkdown = () => {
    const m = activeMeeting;
    const lines = [
      `# ${m.title}`,
      `Date: ${new Date(m.createdAt).toLocaleString()} | Language: ${m.language}`,
      "",
      ...(m.notes
        ? [
            "## Executive Summary",
            m.notes.summary,
            "",
            ...(m.notes.attendees?.length
              ? [`**Attendees:** ${m.notes.attendees.join(", ")}`, ""]
              : []),
            ...(m.notes.agenda?.length
              ? ["## Agenda", ...m.notes.agenda.map((a) => `- ${a}`), ""]
              : []),
            "## Key Decisions",
            ...m.notes.decisions.map((d) => `- ${d}`),
            "",
            "## Action Items",
            ...m.notes.actionItems.map(
              (a) =>
                `- [${a.completed ? "x" : " "}] **${a.title}** (${a.assignee}${
                  a.due ? ` · Due ${a.due}` : ""
                }${a.timestamp ? ` · ${a.timestamp}` : ""})`
            ),
            "",
          ]
        : []),
      "## Transcript",
      ...m.transcript.map(
        (t) => `- **[${t.timestamp}] ${t.speakerLabel}:** ${t.text}`
      ),
    ].join("\n");

    const blob = new Blob([lines], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${m.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
  };

  const filteredTranscript = useMemo(() => {
    if (!searchQuery.trim()) return activeMeeting.transcript;
    const q = searchQuery.toLowerCase();
    return activeMeeting.transcript.filter(
      (l) =>
        l.text.toLowerCase().includes(q) ||
        l.speakerLabel.toLowerCase().includes(q)
    );
  }, [activeMeeting.transcript, searchQuery]);

  const analytics = useMemo(
    () => computeMeetingStats(activeMeeting),
    [activeMeeting]
  );

  const shareUrl = mounted
    ? `${window.location.origin}/share/${activeMeeting.shareId}`
    : `/share/${activeMeeting.shareId}`;

  const emailDraft = useMemo(
    () => buildFollowUpEmail(activeMeeting, shareUrl),
    [activeMeeting, shareUrl]
  );

  const slackDraft = useMemo(
    () => buildSlackDigest(activeMeeting, shareUrl),
    [activeMeeting, shareUrl]
  );

  const handleSpeakerNameChange = (speakerId: string, name: string) => {
    setActiveMeeting((prev) => ({
      ...prev,
      speakers: { ...prev.speakers, [speakerId]: name },
      transcript: prev.transcript.map((l) =>
        l.speakerId === speakerId ? { ...l, speakerLabel: name } : l
      ),
    }));
  };

  const handleDeleteMeeting = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await fetch(`/api/meetings/${id}`, { method: "DELETE" });
    setMeetings((prev) => prev.filter((m) => m.id !== id));
    if (activeMeeting.id === id) {
      setActiveMeeting(createEmptyMeeting());
    }
    showToast("Meeting and audio deleted permanently");
  };

  const handleDeleteAllMeetings = async () => {
    for (const m of meetings) {
      await fetch(`/api/meetings/${m.id}`, { method: "DELETE" });
    }
    setMeetings([]);
    setActiveMeeting(createEmptyMeeting());
    setPrivacyOpen(false);
    showToast("All stored meetings deleted permanently");
  };

  const liveBusy = isRecording || isSimulating || Boolean(activeCallRoomId);
  const lastLines = activeMeeting.transcript.slice(-4);

  const startIntegratedCall = (roomInput: string, nameInput: string) => {
    const cleanedRoom =
      roomInput
        .trim()
        .replace(/^https?:\/\/[^/]+\/call\//i, "")
        .replace(/^.*room=/i, "")
        .replace(/[^a-zA-Z0-9_-]/g, "") ||
      Math.random().toString(36).slice(2, 8);
    const fresh: Meeting = {
      ...createEmptyMeeting(),
      title: `Live Call · ${cleanedRoom}`,
      sourceMode: "both",
      language: activeMeeting.language,
      consentGivenAt: new Date().toISOString(),
      speakers: {
        speaker_1: nameInput.trim() || "Host",
        speaker_2: "Remote Caller",
      },
    };
    setActiveMeeting(fresh);
    setElapsedMs(0);
    setTranslatedNotes(null);
    setCallSetupOpen(false);
    setActiveCallRoomId(cleanedRoom);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setElapsedMs((prev) => prev + 500);
    }, 500);
  };

  // Sync live state (including 45s Live Agent Notes!) to Floating Companion
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("vinxa_live_sync");
    channel.postMessage({
      type: "STATE_UPDATE",
      payload: {
        title: activeMeeting.title,
        isRecording: liveBusy,
        elapsedMs,
        activeSpeakerLabel:
          activeMeeting.speakers[activeSpeakerId] || "Speaker 1",
        lines: activeMeeting.transcript,
        interimText: interimLine?.text || "",
        liveNotes: activeMeeting.liveNotes,
        shareId: activeMeeting.shareId,
      },
    });
    return () => channel.close();
  }, [
    activeMeeting.title,
    activeMeeting.speakers,
    activeMeeting.transcript,
    activeMeeting.liveNotes,
    activeMeeting.shareId,
    activeSpeakerId,
    elapsedMs,
    interimLine?.text,
    liveBusy,
  ]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("vinxa_live_sync");
    channel.onmessage = (ev) => {
      if (ev.data?.type === "COMPANION_READY") {
        channel.postMessage({
          type: "STATE_UPDATE",
          payload: {
            title: activeMeetingRef.current.title,
            isRecording: isRecording || isSimulating,
            elapsedMs,
            activeSpeakerLabel:
              activeMeetingRef.current.speakers[activeSpeakerRef.current] ||
              "Speaker 1",
            lines: activeMeetingRef.current.transcript,
            interimText: "",
            liveNotes: activeMeetingRef.current.liveNotes,
            shareId: activeMeetingRef.current.shareId,
          },
        });
      } else if (ev.data?.type === "COMPANION_ACTION") {
        const action = ev.data.action;
        if (action === "SWITCH_SPEAKER") {
          setActiveSpeakerId((p) =>
            p === "speaker_1" ? "speaker_2" : "speaker_1"
          );
        } else if (action === "PIN_HIGHLIGHT") {
          highlightCurrentMoment("Important");
        } else if (action === "PIN_DECISION") {
          highlightCurrentMoment("Decision");
        } else if (action === "STOP_RECORDING") {
          stopRecording();
        }
      }
    };
    return () => channel.close();
  }, [
    elapsedMs,
    highlightCurrentMoment,
    isRecording,
    isSimulating,
    stopRecording,
  ]);

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-obsidian-950 text-zinc-100">
      {/* Top Navbar */}
      <header className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 bg-obsidian-900 px-5 py-3 print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            title="Toggle Meetings, Agents & Privacy Menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-obsidian-950 text-zinc-300 hover:border-zinc-700 lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
            <Radio className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-white">
                Vinxa Live
              </span>
              <span className="rounded-md border border-zinc-800 bg-obsidian-950 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                No Bot · 8 AI Agents
              </span>
              {liveBusy && (
                <span className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                  <span className="h-1.5 w-1.5 animate-ping rounded-full bg-red-400" />
                  LIVE
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500">
              Indic + Hinglish streaming · Separate streams · Auto PII redaction
            </p>
          </div>
        </div>

        {/* Source & Language Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-zinc-800 bg-obsidian-950/90 p-1">
            {(
              [
                { mode: "mic", label: "Mic", icon: Mic },
                { mode: "tab", label: "Shared Tab", icon: Monitor },
                { mode: "both", label: "Mic + Tab", icon: Headphones },
              ] as const
            ).map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                disabled={liveBusy}
                onClick={() =>
                  setActiveMeeting((prev) => ({ ...prev, sourceMode: mode }))
                }
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
                  activeMeeting.sourceMode === mode
                    ? "bg-emerald-500/15 text-emerald-300 shadow-inner"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-obsidian-950/90 px-2.5 py-1.5">
            <Globe className="h-3.5 w-3.5 text-zinc-400" />
            <select
              disabled={liveBusy}
              value={activeMeeting.language}
              onChange={(e) =>
                setActiveMeeting((prev) => ({
                  ...prev,
                  language: e.target.value,
                }))
              }
              className="bg-transparent text-xs font-medium text-zinc-200 focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option
                  key={l.code}
                  value={l.code}
                  className="bg-obsidian-900 text-zinc-100"
                >
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <button
            disabled={liveBusy}
            onClick={() => {
              if (!callRoomDraft) {
                setCallRoomDraft(Math.random().toString(36).slice(2, 8));
              }
              setCallSetupOpen(true);
            }}
            title="Start or join a built-in WebRTC Voice/Video Call right inside this Studio"
            className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <PhoneCall className="h-3.5 w-3.5" />
            Call Room
          </button>

          <button
            disabled={liveBusy}
            onClick={() => setConnectorOpen(true)}
            title="Connect to Google Meet, Zoom, Teams, or any call"
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-obsidian-950 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/40 hover:text-white disabled:opacity-50"
          >
            <Video className="h-3.5 w-3.5 text-emerald-400" />
            External Call
          </button>

          <button
            onClick={openFloatingCompanion}
            title="Float compact live overlay on top of Google Meet / Zoom / Teams"
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-obsidian-950 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:text-white"
          >
            <PictureInPicture2 className="h-3.5 w-3.5 text-zinc-400" />
            Mini Overlay
          </button>

          <button
            onClick={() => setStageMode(true)}
            title="Open Big Stage Caption Mode"
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-obsidian-950 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5 text-zinc-400" />
            Stage Mode
          </button>

          <button
            onClick={() => {
              setQaPrefill(undefined);
              setQaOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-obsidian-950 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/40 hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Ask @Agent
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-obsidian-950/90 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
          >
            <Settings className="h-3.5 w-3.5" />
            Integrations
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar: 4-Section Nav + Past Meetings (responsive drawer on compact screens) */}
        <aside
          className={`${
            mobileMenuOpen
              ? "fixed inset-y-0 left-0 z-40 flex w-72 bg-obsidian-900 shadow-2xl"
              : "hidden"
          } shrink-0 flex-col border-r border-zinc-800/80 bg-obsidian-900/95 lg:static lg:flex lg:w-64 lg:bg-obsidian-900/50 print:hidden`}
        >
          <div className="flex items-center justify-between border-b border-zinc-800/70 px-4 py-3 lg:hidden">
            <span className="text-xs font-semibold text-white">
              Vinxa Navigation
            </span>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {/* Core 4 Navigation Items matching video */}
          <div className="space-y-1 border-b border-zinc-800/70 p-3">
            <button
              disabled={liveBusy}
              onClick={() => {
                setActiveMeeting(createEmptyMeeting());
                setElapsedMs(0);
                setTranslatedNotes(null);
                setMobileMenuOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Record Meeting
            </button>
            <button
              disabled={liveBusy}
              onClick={() => {
                setMobileMenuOpen(false);
                setCallSetupOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-obsidian-850 hover:text-white disabled:opacity-50"
            >
              <PhoneCall className="h-3.5 w-3.5 text-emerald-400" />
              Start / Join Call Room
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setUpcomingOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-obsidian-850 hover:text-white"
            >
              <CalendarClock className="h-3.5 w-3.5 text-zinc-400" />
              Today&apos;s Calls
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setQaPrefill(undefined);
                setQaOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-obsidian-850 hover:text-white"
            >
              <Search className="h-3.5 w-3.5 text-zinc-400" />
              Meetings &amp; Search
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setAgentsOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-obsidian-850 hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                <Bot className="h-3.5 w-3.5 text-zinc-400" />
                AI Agents
              </span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                8
              </span>
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setPrivacyOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-obsidian-850 hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Privacy
              </span>
              <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                Redacted
              </span>
            </button>
          </div>

          <div className="px-4 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Recent Meetings ({meetings.length})
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4">
            {meetings.map((m) => {
              const selected = m.id === activeMeeting.id;
              return (
                <div
                  key={m.id}
                  onClick={() => {
                    if (liveBusy) return;
                    setActiveMeeting(m);
                    setElapsedMs(m.durationMs || 0);
                    setTranslatedNotes(null);
                  }}
                  className={`group flex cursor-pointer items-start justify-between rounded-xl border p-2.5 transition ${
                    selected
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "border-transparent hover:border-zinc-800 hover:bg-obsidian-850"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-zinc-200">
                      {m.title}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-zinc-500">
                      <span>{formatDuration(m.durationMs)}</span>
                      <span>·</span>
                      <span>{m.transcript.length} lines</span>
                      {m.highlights.length > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-amber-400">
                            ★ {m.highlights.length}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={(e) => handleDeleteMeeting(m.id, e)}
                    title="Delete meeting permanently"
                    className="ml-1 rounded p-1 text-zinc-600 opacity-0 transition hover:bg-zinc-800 hover:text-red-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center + Right Workspace */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Session Control Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-obsidian-900/40 px-5 py-3 print:hidden">
            <div className="flex min-w-[220px] flex-1 items-center gap-3">
              <input
                type="text"
                value={activeMeeting.title}
                onChange={(e) =>
                  setActiveMeeting((prev) => ({
                    ...prev,
                    title: e.target.value,
                  }))
                }
                className="w-full max-w-md rounded-lg border border-transparent bg-transparent px-2 py-1 text-base font-semibold text-white hover:border-zinc-800 focus:border-emerald-500/50 focus:bg-obsidian-900 focus:outline-none"
              />
              <span className="hidden rounded-lg border border-zinc-800 bg-obsidian-900 px-2.5 py-1 font-mono text-xs text-zinc-300 sm:inline-block">
                {formatDuration(elapsedMs)}
              </span>
              <select
                disabled={liveBusy}
                value={activeMeeting.templateId || "general"}
                onChange={(e) => {
                  const nextTpl = e.target.value as MeetingTemplateId;
                  const updated = { ...activeMeeting, templateId: nextTpl };
                  setActiveMeeting(updated);
                  if (updated.notes && updated.transcript.length > 0) {
                    generateNotesForMeeting(updated);
                  }
                }}
                title="Choose AI Note Template"
                className="rounded-lg border border-zinc-800 bg-obsidian-900 px-2.5 py-1 text-xs font-medium text-zinc-200 focus:border-emerald-500/50 focus:outline-none disabled:opacity-50"
              >
                {CLIENT_MEETING_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    Template: {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!liveBusy ? (
                <>
                  <button
                    onClick={runLiveDemoSimulation}
                    className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-obsidian-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
                  >
                    <Play className="h-3.5 w-3.5 text-emerald-400" />
                    Simulate Hinglish Demo
                  </button>
                  <button
                    onClick={() => setConsentPending({})}
                    className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-sm transition hover:bg-emerald-400"
                  >
                    <span className="h-2 w-2 rounded-full bg-red-600" />
                    Start Recording
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() =>
                      setActiveSpeakerId((p) =>
                        p === "speaker_1" ? "speaker_2" : "speaker_1"
                      )
                    }
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      SPEAKER_PALETTE[activeSpeakerId]?.badge ||
                      SPEAKER_PALETTE.speaker_1.badge
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    {activeMeeting.speakers[activeSpeakerId] || "Speaker 1"}
                    <kbd className="ml-1 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px]">
                      S
                    </kbd>
                  </button>

                  {/* Quick Live Tagging Buttons */}
                  <div className="flex items-center rounded-xl border border-zinc-800 bg-obsidian-950 p-0.5">
                    <button
                      onClick={() => highlightCurrentMoment("Important")}
                      title="Highlight Important (H)"
                      className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      <Bookmark className="h-3.5 w-3.5 text-amber-400" />
                      Pin
                      <kbd className="rounded bg-zinc-900 px-1 font-mono text-[10px] text-zinc-400">
                        H
                      </kbd>
                    </button>
                    <button
                      onClick={() => highlightCurrentMoment("Decision")}
                      title="Mark Decision (D)"
                      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      Decision
                    </button>
                    <button
                      onClick={() => highlightCurrentMoment("Action")}
                      title="Mark Action"
                      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                    >
                      <Zap className="h-3.5 w-3.5 text-zinc-300" />
                      Action
                    </button>
                    <button
                      onClick={() => highlightCurrentMoment("Question")}
                      title="Mark Question"
                      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-400 hover:bg-zinc-800"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {isRecording && (
                    <button
                      onClick={togglePause}
                      className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-obsidian-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      {isPaused ? (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          Resume
                        </>
                      ) : (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          Pause
                        </>
                      )}
                    </button>
                  )}

                  {!activeCallRoomId && (
                    <button
                      onClick={stopRecording}
                      className="flex items-center gap-1.5 rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-red-500/20 hover:bg-red-400"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      Stop &amp; Write Notes
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {engineStatus.warning && (
            <div className="border-b border-amber-500/30 bg-amber-500/10 px-5 py-2 text-xs text-amber-200">
              {engineStatus.warning}
            </div>
          )}

          {/* Split Workspace: Transcript (Left) & Notes/Share (Right) */}
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
            {/* Left: Integrated Call + Waveform + Analytics + Transcript */}
            <section className="flex min-h-0 flex-col border-b border-zinc-800/80 lg:col-span-6 lg:border-b-0 lg:border-r">
              <div className="space-y-3 border-b border-zinc-800/60 p-4 print:hidden">
                {activeCallRoomId ? (
                  <IntegratedCallPanel
                    roomId={activeCallRoomId}
                    displayName={callerName}
                    language={activeMeeting.language}
                    onInterimLine={(speakerLabel, text) => {
                      if (!text) {
                        setInterimLine(null);
                      } else {
                        setInterimLine({
                          text,
                          speakerId:
                            speakerLabel === callerName
                              ? "speaker_1"
                              : "speaker_2",
                        });
                      }
                    }}
                    onTranscriptLine={(line) => {
                      setActiveMeeting((prev) => ({
                        ...prev,
                        speakers: {
                          ...prev.speakers,
                          [line.speakerId]: line.speakerLabel,
                        },
                        transcript: [...prev.transcript, line],
                      }));
                    }}
                    onEndCall={async (audioBlob, speakers) => {
                      if (timerRef.current) clearInterval(timerRef.current);
                      setActiveCallRoomId(null);
                      setInterimLine(null);
                      const finalized: Meeting = {
                        ...activeMeetingRef.current,
                        speakers,
                        endedAt: new Date().toISOString(),
                        durationMs: elapsedMs,
                      };
                      setActiveMeeting(finalized);
                      await generateNotesForMeeting(finalized);
                      if (audioBlob && audioBlob.size > 0) {
                        try {
                          const buf = await audioBlob.arrayBuffer();
                          const res = await fetch(
                            `/api/meetings/${finalized.id}/audio`,
                            {
                              method: "POST",
                              headers: { "Content-Type": "audio/webm" },
                              body: buf,
                            }
                          );
                          if (res.ok) {
                            const data = await res.json();
                            setActiveMeeting((prev) => ({
                              ...prev,
                              hasAudio: true,
                              audioUrl: data.audioUrl,
                            }));
                          }
                        } catch {
                          // optional
                        }
                      }
                    }}
                  />
                ) : activeMeeting.audioUrl && !liveBusy ? (
                  <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-obsidian-900 p-2.5">
                    <Volume2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <audio
                      ref={audioPlayerRef}
                      controls
                      src={activeMeeting.audioUrl}
                      className="h-8 w-full"
                    />
                  </div>
                ) : (
                  <WaveformVisualizer
                    micLevel={audioLevels.mic}
                    tabLevel={audioLevels.tab}
                    isRecording={liveBusy}
                    isPaused={isPaused}
                    sourceMode={activeMeeting.sourceMode}
                  />
                )}

                {analytics.totalWords > 0 && (
                  <div className="rounded-xl border border-zinc-800/80 bg-obsidian-900/70 p-2.5">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="flex items-center gap-1.5 font-medium text-zinc-300">
                        <BarChart3 className="h-3.5 w-3.5 text-emerald-400" />
                        You vs Meeting · Separate Streams
                      </span>
                      <div className="flex items-center gap-3 font-mono text-[10px] text-zinc-400">
                        <span>{analytics.totalWords} words</span>
                        <span className="flex items-center gap-1 text-emerald-400">
                          <Activity className="h-3 w-3" />
                          {analytics.wpm} WPM
                        </span>
                      </div>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                      {analytics.speakerStats.map((s) => (
                        <div
                          key={s.speakerId}
                          style={{ width: `${s.percentage}%` }}
                          className={`h-full transition-all ${
                            SPEAKER_PALETTE[s.speakerId]?.bar || "bg-slate-400"
                          }`}
                          title={`${s.speakerLabel}: ${s.percentage}%`}
                        />
                      ))}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-[10px] text-zinc-400">
                      {analytics.speakerStats.map((s) => (
                        <span key={s.speakerId} className="flex items-center gap-1">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              SPEAKER_PALETTE[s.speakerId]?.dot || "bg-slate-400"
                            }`}
                          />
                          {s.speakerLabel}:{" "}
                          <strong className="text-zinc-200">
                            {s.percentage}%
                          </strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium ${
                        liveBusy
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                          : "border-zinc-800 bg-obsidian-900 text-zinc-400"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          liveBusy
                            ? "animate-ping bg-emerald-400"
                            : "bg-zinc-600"
                        }`}
                      />
                      {engineStatus.engineLabel}
                    </span>
                    {engineStatus.lastLatencyMs > 0 && (
                      <span className="rounded-full border border-zinc-800 bg-obsidian-900 px-2.5 py-0.5 font-mono text-emerald-400">
                        ~{(engineStatus.lastLatencyMs / 1000).toFixed(1)}s lag
                      </span>
                    )}
                    <button
                      onClick={() => setEditingSpeakers((v) => !v)}
                      className="rounded-full border border-zinc-800 bg-obsidian-900 px-2.5 py-0.5 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    >
                      Rename Speakers
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter transcript..."
                      className="w-44 rounded-lg border border-zinc-800 bg-obsidian-900 py-1 pl-8 pr-2.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-emerald-500/50 focus:outline-none"
                    />
                  </div>
                </div>

                {editingSpeakers && (
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-800 bg-obsidian-900 p-2.5">
                    {(["speaker_1", "speaker_2"] as const).map((spk) => (
                      <div key={spk} className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${SPEAKER_PALETTE[spk].dot}`}
                        />
                        <input
                          type="text"
                          value={activeMeeting.speakers[spk] || spk}
                          onChange={(e) =>
                            handleSpeakerNameChange(spk, e.target.value)
                          }
                          className="w-full rounded border border-zinc-800 bg-obsidian-950 px-2 py-1 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Transcript Feed */}
              <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                {filteredTranscript.length === 0 && !interimLine ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <div className="mb-3 rounded-2xl border border-zinc-800 bg-obsidian-900 p-4">
                      <Mic className="h-6 w-6 text-emerald-400" />
                    </div>
                    <p className="text-sm font-semibold text-zinc-100">
                      Open a tab, start talking — never miss a word
                    </p>
                    <p className="mt-1.5 max-w-sm text-xs text-zinc-400">
                      Supports Hinglish &amp; 10 Indian languages, consent-first
                      capture, 45s live running notes, and 8 specialist AI
                      agents when you press Stop.
                    </p>
                  </div>
                ) : (
                  <>
                    {filteredTranscript.map((line) => {
                      const style =
                        SPEAKER_PALETTE[line.speakerId] ||
                        SPEAKER_PALETTE.speaker_1;
                      return (
                        <div
                          key={line.id}
                          id={`line-${line.id}`}
                          className={`group rounded-xl border p-3 transition ${
                            flashedLineId === line.id
                              ? "animate-flash-highlight border-emerald-400"
                              : line.isHighlighted
                              ? "border-amber-500/35 bg-amber-500/5"
                              : "border-zinc-800/70 bg-obsidian-900/50 hover:border-zinc-700"
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                                />
                                {line.speakerLabel}
                              </span>
                              <button
                                onClick={() =>
                                  jumpToLine(line.id, line.startMs)
                                }
                                title="Jump to timestamp"
                                className="font-mono text-[11px] text-zinc-500 hover:text-emerald-400"
                              >
                                {line.timestamp}
                              </button>
                              {line.source === "tab" && (
                                <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                                  Tab Stream
                                </span>
                              )}
                              {line.highlightTag && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                                  ★ {line.highlightTag}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                              <button
                                onClick={() => {
                                  setEditingLineId(line.id);
                                  setEditingLineText(line.text);
                                }}
                                title="Edit transcript line"
                                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  highlightCurrentMoment("Important", line)
                                }
                                title="Pin highlight"
                                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-amber-300"
                              >
                                <Bookmark className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  highlightCurrentMoment("Decision", line)
                                }
                                title="Mark as Decision"
                                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-emerald-300"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          {editingLineId === line.id ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const nextTranscript =
                                  activeMeeting.transcript.map((l) =>
                                    l.id === line.id
                                      ? { ...l, text: editingLineText.trim() || l.text }
                                      : l
                                  );
                                const updated = {
                                  ...activeMeeting,
                                  transcript: nextTranscript,
                                };
                                setActiveMeeting(updated);
                                setEditingLineId(null);
                                await persistMeeting(updated);
                                showToast("Transcript line updated");
                              }}
                              className="mt-1 flex gap-2"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={editingLineText}
                                onChange={(e) =>
                                  setEditingLineText(e.target.value)
                                }
                                className="flex-1 rounded-lg border border-emerald-500/50 bg-obsidian-950 px-2.5 py-1 text-xs text-white focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingLineId(null)}
                                className="rounded-lg border border-zinc-700 px-2 py-1 text-[11px] text-zinc-300"
                              >
                                Cancel
                              </button>
                            </form>
                          ) : (
                            <p className="text-sm leading-relaxed text-zinc-100">
                              {line.text}
                            </p>
                          )}
                        </div>
                      );
                    })}

                    {interimLine && (
                      <div className="rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/5 p-3">
                        <div className="mb-1 flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-emerald-300">
                            {activeMeeting.speakers[interimLine.speakerId] ||
                              "Speaker"}
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                            streaming live...
                          </span>
                        </div>
                        <p className="text-sm italic text-zinc-200">
                          {interimLine.text}
                        </p>
                      </div>
                    )}
                    <div ref={transcriptEndRef} />
                  </>
                )}
              </div>
            </section>

            {/* Right: Share Link, Live Running Notes (45s), 8-Agent Notes & Kit */}
            <section className="flex min-h-0 flex-col overflow-y-auto bg-obsidian-900/25 p-4 lg:col-span-6">
              {/* Shareable Read-Only Link Card */}
              <div className="mb-4 rounded-2xl border border-zinc-800 bg-obsidian-900 p-3.5 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-white">
                        Shareable Read-Only Notes
                      </p>
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300">
                        <EyeOff className="h-2.5 w-2.5" />
                        PII Redacted
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-zinc-400">
                      /share/{activeMeeting.shareId}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={copyShareLink}
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-obsidian-950 hover:bg-emerald-400"
                    >
                      {copiedShare ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <ClipboardCopy className="h-3.5 w-3.5" />
                      )}
                      {copiedShare ? "Copied" : "Copy Link"}
                    </button>
                    <button
                      onClick={openQrModal}
                      title="Show QR Code for Mobile Scan"
                      className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-obsidian-950 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      QR
                    </button>
                    <a
                      href={`/share/${activeMeeting.shareId}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => persistMeeting(activeMeeting)}
                      className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-obsidian-950 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      onClick={downloadMarkdown}
                      title="Export Markdown"
                      className="rounded-lg border border-zinc-700 bg-obsidian-950 p-1.5 text-zinc-300 hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => window.print()}
                      title="Export PDF / Print"
                      className="rounded-lg border border-zinc-700 bg-obsidian-950 p-1.5 text-zinc-300 hover:text-white"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Running Notes Card (active during calls / 45s cadence) */}
              {(liveBusy || activeMeeting.liveNotes) && (
                <div className="mb-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      Live Agent Notes (45s Running Summary)
                    </span>
                    <button
                      onClick={refreshLiveNotes}
                      className="rounded border border-emerald-500/30 bg-obsidian-950 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/15"
                    >
                      Refresh Now
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-200">
                    {activeMeeting.liveNotes?.summary ||
                      "Live agent updates running notes automatically every 45 seconds..."}
                  </p>
                </div>
              )}

              {/* Right Panel Sub-Tabs */}
              <div className="mb-4 flex rounded-xl border border-zinc-800 bg-obsidian-900 p-1 print:hidden">
                <button
                  onClick={() => setRightTab("notes")}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                    rightTab === "notes"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  8-Agent Meeting Notes
                </button>
                <button
                  onClick={() => setRightTab("kit")}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                    rightTab === "kit"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <MessageSquareShare className="h-3.5 w-3.5" />
                  Email, Slack &amp; Translate
                </button>
              </div>

              {rightTab === "notes" ? (
                <div className="space-y-4">
                  {/* Highlighted Moments */}
                  {activeMeeting.highlights.length > 0 && (
                    <div className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-4">
                      <div className="mb-2.5 flex items-center justify-between">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                          <Bookmark className="h-3.5 w-3.5" />
                          Highlighted Moments ({activeMeeting.highlights.length})
                        </h3>
                        <span className="text-[11px] text-zinc-500">
                          Click to jump
                        </span>
                      </div>
                      <div className="space-y-2">
                        {activeMeeting.highlights.map((hl) => (
                          <button
                            key={hl.id}
                            onClick={() => jumpToLine(hl.lineId, hl.startMs)}
                            className="w-full rounded-xl border border-amber-500/20 bg-obsidian-950 p-2.5 text-left transition hover:border-amber-400/50"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-amber-300">
                                {hl.tag} · {hl.speakerLabel}
                              </span>
                              <span className="font-mono text-emerald-400">
                                {hl.timestamp}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-zinc-300">
                              {hl.snippet}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 8-Agent Progress OR Structured Notes */}
                  {isSummarizing ? (
                    <div className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-5">
                      <div className="mb-3 flex items-center gap-2.5">
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                        <p className="text-xs font-semibold text-white">
                          Running 8 Specialist AI Agents (Cleaner → 7 Parallel
                          Specialists)
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {EIGHT_AGENTS.map((agent, idx) => {
                          const done = idx < agentStepIndex;
                          return (
                            <div
                              key={agent}
                              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] ${
                                done
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                                  : "border-zinc-800 bg-obsidian-950 text-zinc-500"
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              <span>{agent}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : activeMeeting.notes ? (
                    <>
                      {/* Meeting Intelligence Scoreboard (Clarity, Sentiment, Coaching) */}
                      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-zinc-800 bg-obsidian-900 p-3">
                        <div className="rounded-xl bg-obsidian-950 p-2.5">
                          <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                            <TrendingUp className="h-3 w-3 text-emerald-400" />
                            Clarity Score
                          </p>
                          <p className="mt-1 font-mono text-base font-bold text-white">
                            {analytics.clarityScore}
                            <span className="text-xs font-normal text-zinc-500">
                              /100
                            </span>
                          </p>
                        </div>
                        <div className="rounded-xl bg-obsidian-950 p-2.5">
                          <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                            Call Tone
                          </p>
                          <p
                            className={`mt-1 text-xs font-semibold ${
                              analytics.sentiment === "Risk-Alert"
                                ? "text-amber-300"
                                : analytics.sentiment === "Positive"
                                ? "text-emerald-300"
                                : "text-zinc-200"
                            }`}
                          >
                            {analytics.sentiment}
                          </p>
                          <p className="text-[10px] text-zinc-500">
                            {analytics.fillerWordsCount} filler(s) cleaned
                          </p>
                        </div>
                        <div className="rounded-xl bg-obsidian-950 p-2.5">
                          <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                            Turn Coach
                          </p>
                          <p className="mt-1 line-clamp-2 text-[11px] font-medium text-zinc-200">
                            {analytics.balanceAdvice}
                          </p>
                        </div>
                      </div>

                      {/* Template-Specific Sections (Sales MEDDIC / Standup / Interview / 1-on-1) */}
                      {activeMeeting.notes.templateSections &&
                        activeMeeting.notes.templateSections.length > 0 && (
                          <div className="space-y-2.5 rounded-2xl border border-emerald-500/20 bg-obsidian-900 p-4">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                              {
                                CLIENT_MEETING_TEMPLATES.find(
                                  (t) =>
                                    t.id ===
                                    (activeMeeting.notes?.templateId ||
                                      "general")
                                )?.label
                              }{" "}
                              Framework
                            </p>
                            {activeMeeting.notes.templateSections.map(
                              (sec, idx) => (
                                <div
                                  key={idx}
                                  className="rounded-xl bg-obsidian-950 p-3"
                                >
                                  <p className="mb-1.5 text-xs font-semibold text-white">
                                    {sec.heading}
                                  </p>
                                  <ul className="space-y-1 text-xs text-zinc-300">
                                    {sec.bullets.map((b, bIdx) => (
                                      <li key={bIdx}>• {b}</li>
                                    ))}
                                  </ul>
                                </div>
                              )
                            )}
                          </div>
                        )}

                      {/* Summary, Attendees & Agenda */}
                      <div className="space-y-3 rounded-2xl border border-zinc-800 bg-obsidian-900 p-4">
                        <div className="flex items-center justify-between">
                          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                            <FileText className="h-3.5 w-3.5" />
                            Summary &amp; Agenda
                          </h3>
                          <span className="rounded bg-obsidian-950 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                            {activeMeeting.notes.generatedBy}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-zinc-200">
                          {translatedNotes
                            ? translatedNotes.summary
                            : activeMeeting.notes.summary}
                        </p>

                        {activeMeeting.notes.attendees &&
                          activeMeeting.notes.attendees.length > 0 && (
                            <p className="text-[11px] text-zinc-400">
                              <strong className="text-zinc-200">
                                Attendees:
                              </strong>{" "}
                              {activeMeeting.notes.attendees.join(" · ")}
                            </p>
                          )}

                        {activeMeeting.notes.agenda &&
                          activeMeeting.notes.agenda.length > 0 && (
                            <div className="rounded-xl bg-obsidian-950 p-3">
                              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                                Agenda as Discussed
                              </p>
                              <ul className="space-y-0.5 text-xs text-zinc-300">
                                {activeMeeting.notes.agenda.map((ag, idx) => (
                                  <li key={idx}>{ag}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                        {activeMeeting.notes.keyTopics.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {activeMeeting.notes.keyTopics.map((topic) => (
                              <span
                                key={topic}
                                className="rounded-full border border-zinc-800 bg-obsidian-950 px-2.5 py-0.5 text-[11px] text-zinc-300"
                              >
                                #{topic}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Decisions with Timestamp Citations */}
                      <div className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-4">
                        <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          Decisions ({activeMeeting.notes.decisions.length})
                        </h3>
                        <ul className="space-y-2">
                          {(translatedNotes
                            ? translatedNotes.decisions.map(
                                (d): CitedItem => ({ text: d })
                              )
                            : activeMeeting.notes.decisionItems &&
                              activeMeeting.notes.decisionItems.length > 0
                            ? activeMeeting.notes.decisionItems
                            : activeMeeting.notes.decisions.map(
                                (d): CitedItem => ({ text: d })
                              )
                          ).map((d, idx) => (
                            <li
                              key={idx}
                              className="flex items-start justify-between gap-2 rounded-lg bg-obsidian-950 p-2.5 text-xs text-zinc-200"
                            >
                              <span className="flex items-start gap-2">
                                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                                <span>{d.text}</span>
                              </span>
                              {"timestamp" in d && d.timestamp && (
                                <button
                                  onClick={() => jumpToLine(d.lineId, d.startMs)}
                                  className="shrink-0 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300 hover:bg-emerald-500/25"
                                >
                                  {d.timestamp}
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Action Items Table (Task, Owner, Due, When) + Webhooks */}
                      <div className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                            <ListChecks className="h-3.5 w-3.5 text-emerald-400" />
                            Action Items (
                            {activeMeeting.notes.actionItems.length})
                          </h3>
                          {activeMeeting.notes.actionItems.length > 0 && (
                            <div className="flex items-center gap-1.5">
                              <button
                                disabled={Boolean(dispatchingId)}
                                onClick={() =>
                                  handleDispatchWebhook(
                                    "jira",
                                    activeMeeting.notes?.actionItems || []
                                  )
                                }
                                className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-obsidian-950 px-2.5 py-1 text-[10px] font-medium text-zinc-200 hover:border-zinc-500"
                              >
                                <Send className="h-2.5 w-2.5 text-zinc-400" />
                                All → Jira
                              </button>
                              <button
                                disabled={Boolean(dispatchingId)}
                                onClick={() =>
                                  handleDispatchWebhook(
                                    "azure_devops",
                                    activeMeeting.notes?.actionItems || []
                                  )
                                }
                                className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-obsidian-950 px-2.5 py-1 text-[10px] font-medium text-zinc-200 hover:border-zinc-500"
                              >
                                <Send className="h-2.5 w-2.5 text-zinc-400" />
                                All → Azure DevOps
                              </button>
                            </div>
                          )}
                        </div>

                        <form
                          onSubmit={addManualActionItem}
                          className="mb-3 flex gap-1.5 print:hidden"
                        >
                          <input
                            type="text"
                            value={newActionText}
                            onChange={(e) => setNewActionText(e.target.value)}
                            placeholder="Add action item..."
                            className="flex-1 rounded-lg border border-zinc-800 bg-obsidian-950 px-2.5 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-emerald-500/50 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-lg border border-zinc-700 bg-obsidian-950 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:border-emerald-500/50"
                          >
                            + Add
                          </button>
                        </form>

                        {activeMeeting.notes.actionItems.length === 0 ? (
                          <p className="text-xs text-zinc-500">
                            No explicit action items extracted.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {activeMeeting.notes.actionItems.map((item) => (
                              <div
                                key={item.id}
                                className="rounded-xl border border-zinc-800 bg-obsidian-950 p-3"
                              >
                                <div className="flex items-start gap-2.5">
                                  <input
                                    type="checkbox"
                                    checked={item.completed}
                                    onChange={() =>
                                      toggleActionCompleted(item.id)
                                    }
                                    className="mt-0.5 h-4 w-4 rounded border-zinc-700 bg-obsidian-900 accent-emerald-500"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <p
                                        className={`text-xs font-medium ${
                                          item.completed
                                            ? "text-zinc-500 line-through"
                                            : "text-zinc-100"
                                        }`}
                                      >
                                        {item.title}
                                      </p>
                                      {item.timestamp && (
                                        <button
                                          onClick={() =>
                                            jumpToLine(item.lineId, item.startMs)
                                          }
                                          className="shrink-0 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300 hover:bg-emerald-500/25"
                                        >
                                          {item.timestamp}
                                        </button>
                                      )}
                                    </div>
                                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px]">
                                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                                        Owner: {item.assignee}
                                      </span>
                                      <span
                                        className={`rounded px-1.5 py-0.5 font-medium ${
                                          item.priority === "High"
                                            ? "bg-red-500/15 text-red-300"
                                            : "bg-zinc-800 text-zinc-400"
                                        }`}
                                      >
                                        {item.priority}
                                      </span>
                                      {item.due && (
                                        <span className="text-zinc-400">
                                          Due: {item.due}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/70 pt-2 print:hidden">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      disabled={
                                        dispatchingId === `${item.id}-jira`
                                      }
                                      onClick={() =>
                                        handleDispatchWebhook("jira", [item])
                                      }
                                      className="rounded border border-zinc-800 bg-obsidian-900 px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:border-zinc-600 hover:text-white"
                                    >
                                      Send to Jira
                                    </button>
                                    <button
                                      disabled={
                                        dispatchingId ===
                                        `${item.id}-azure_devops`
                                      }
                                      onClick={() =>
                                        handleDispatchWebhook(
                                          "azure_devops",
                                          [item]
                                        )
                                      }
                                      className="rounded border border-zinc-800 bg-obsidian-900 px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:border-zinc-600 hover:text-white"
                                    >
                                      Send to ADO
                                    </button>
                                    <button
                                      disabled={
                                        dispatchingId === `${item.id}-linear`
                                      }
                                      onClick={() =>
                                        handleDispatchWebhook("linear", [item])
                                      }
                                      className="rounded border border-zinc-800 bg-obsidian-900 px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:border-zinc-600 hover:text-white"
                                    >
                                      Linear
                                    </button>
                                    <button
                                      disabled={
                                        dispatchingId === `${item.id}-notion`
                                      }
                                      onClick={() =>
                                        handleDispatchWebhook("notion", [item])
                                      }
                                      className="rounded border border-zinc-800 bg-obsidian-900 px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:border-zinc-600 hover:text-white"
                                    >
                                      Notion
                                    </button>
                                  </div>
                                  {item.dispatchedTo &&
                                    item.dispatchedTo.length > 0 && (
                                      <span className="text-[10px] text-emerald-400">
                                        ✓ Sent (
                                        {item.dispatchedTo
                                          .map((d) =>
                                            d.provider === "azure_devops"
                                              ? "ADO"
                                              : d.provider
                                          )
                                          .join(", ")}
                                        )
                                      </span>
                                    )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Risks & Open Questions */}
                      {((activeMeeting.notes.risks &&
                        activeMeeting.notes.risks.length > 0) ||
                        (activeMeeting.notes.openQuestions &&
                          activeMeeting.notes.openQuestions.length > 0)) && (
                        <div className="space-y-3 rounded-2xl border border-zinc-800 bg-obsidian-900 p-4">
                          {activeMeeting.notes.risks &&
                            activeMeeting.notes.risks.length > 0 && (
                              <div>
                                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Risks &amp; Blockers
                                </h3>
                                <div className="space-y-1.5">
                                  {activeMeeting.notes.risks.map((r, i) => (
                                    <div
                                      key={i}
                                      className="flex items-start justify-between gap-2 rounded-lg bg-obsidian-950 p-2.5 text-xs text-zinc-200"
                                    >
                                      <span>{r.text}</span>
                                      {r.timestamp && (
                                        <button
                                          onClick={() =>
                                            jumpToLine(r.lineId, r.startMs)
                                          }
                                          className="shrink-0 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300"
                                        >
                                          {r.timestamp}
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                          {activeMeeting.notes.openQuestions &&
                            activeMeeting.notes.openQuestions.length > 0 && (
                              <div>
                                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                                  <HelpCircle className="h-3.5 w-3.5 text-zinc-400" />
                                  Open Questions
                                </h3>
                                <div className="space-y-1.5">
                                  {activeMeeting.notes.openQuestions.map(
                                    (q, i) => (
                                      <div
                                        key={i}
                                        className="flex items-start justify-between gap-2 rounded-lg bg-obsidian-950 p-2.5 text-xs text-zinc-300"
                                      >
                                        <span>{q.text}</span>
                                        {q.timestamp && (
                                          <button
                                            onClick={() =>
                                              jumpToLine(q.lineId, q.startMs)
                                            }
                                            className="shrink-0 rounded bg-obsidian-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-emerald-300"
                                          >
                                            {q.timestamp}
                                          </button>
                                        )}
                                      </div>
                                    )
                                  )}
                                </div>
                              </div>
                            )}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-zinc-800 bg-obsidian-900/50 p-6 text-center">
                      <p className="text-xs font-medium text-zinc-300">
                        8 AI Agents run automatically when you press Stop
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Cleaner runs first, then Summary, Speakers, Decisions,
                        Actions, Topics, Risks &amp; Privacy run in parallel.
                      </p>
                      {activeMeeting.transcript.length > 0 && !liveBusy && (
                        <button
                          onClick={() => generateNotesForMeeting(activeMeeting)}
                          className="mt-3 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-obsidian-950 hover:bg-emerald-400"
                        >
                          Run 8 AI Agents Now
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* Follow-Up Kit Tab */
                <div className="space-y-4">
                  <div className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                        <Languages className="h-3.5 w-3.5" />
                        Translate Summary &amp; Decisions
                      </h3>
                      {translating && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        "Original",
                        "Hindi",
                        "Tamil",
                        "Telugu",
                        "Marathi",
                        "Bengali",
                        "Spanish",
                      ].map((lang) => (
                        <button
                          key={lang}
                          disabled={!activeMeeting.notes || translating}
                          onClick={() => handleTranslateNotes(lang)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition disabled:opacity-50 ${
                            (translatedNotes?.lang || "Original") === lang
                              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                              : "border-zinc-800 bg-obsidian-950 text-zinc-300 hover:border-zinc-700"
                          }`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                    {translatedNotes && (
                      <div className="mt-3 rounded-xl border border-emerald-500/20 bg-obsidian-950 p-3 text-xs text-zinc-200">
                        <p className="mb-1 text-[10px] font-semibold uppercase text-emerald-400">
                          {translatedNotes.lang}
                        </p>
                        <p>{translatedNotes.summary}</p>
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                        <Mail className="h-3.5 w-3.5 text-emerald-400" />
                        Follow-Up Email Draft
                      </h3>
                      <div className="flex gap-1.5">
                        <button
                          onClick={async () => {
                            await navigator.clipboard.writeText(
                              `Subject: ${emailDraft.subject}\n\n${emailDraft.body}`
                            );
                            showToast("Follow-up email copied!");
                          }}
                          className="rounded-lg border border-zinc-700 bg-obsidian-950 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-zinc-500"
                        >
                          Copy Email
                        </button>
                        <a
                          href={`mailto:?subject=${encodeURIComponent(
                            emailDraft.subject
                          )}&body=${encodeURIComponent(emailDraft.body)}`}
                          className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
                        >
                          Open Mail
                        </a>
                      </div>
                    </div>
                    <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded-xl border border-zinc-800 bg-obsidian-950 p-3 font-sans text-[11px] leading-relaxed text-zinc-300">
                      {emailDraft.body}
                    </pre>
                  </div>

                  <div className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                        <MessageSquareShare className="h-3.5 w-3.5 text-emerald-400" />
                        Slack / Teams Digest
                      </h3>
                      <button
                        onClick={async () => {
                          await navigator.clipboard.writeText(slackDraft);
                          showToast("Slack digest copied!");
                        }}
                        className="rounded-lg border border-zinc-700 bg-obsidian-950 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-zinc-500"
                      >
                        Copy Digest
                      </button>
                    </div>
                    <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded-xl border border-zinc-800 bg-obsidian-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                      {slackDraft}
                    </pre>
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>
      </div>

      {/* Fullscreen Stage Caption Mode Overlay */}
      {stageMode && (
        <div className="fixed inset-0 z-50 flex flex-col bg-obsidian-950/95 p-6 backdrop-blur-xl sm:p-10">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-3">
              <span className="flex h-3 w-3 rounded-full bg-emerald-400 shadow-[0_0_12px_#10b981]" />
              <span className="text-base font-bold text-white">
                {activeMeeting.title}
              </span>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 font-mono text-xs text-emerald-300">
                {formatDuration(elapsedMs)} ·{" "}
                {engineStatus.lastLatencyMs || 310}ms lag
              </span>
            </div>

            <div className="flex items-center gap-2">
              {liveBusy ? (
                <>
                  <button
                    onClick={() =>
                      setActiveSpeakerId((p) =>
                        p === "speaker_1" ? "speaker_2" : "speaker_1"
                      )
                    }
                    className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300"
                  >
                    Switch Speaker (S):{" "}
                    {activeMeeting.speakers[activeSpeakerId]}
                  </button>
                  <button
                    onClick={() => highlightCurrentMoment("Decision")}
                    className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-300"
                  >
                    Pin Moment (H)
                  </button>
                  <button
                    onClick={stopRecording}
                    className="rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white"
                  >
                    Stop &amp; Write Notes
                  </button>
                </>
              ) : (
                <button
                  onClick={runLiveDemoSimulation}
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-obsidian-950"
                >
                  Run Hinglish Stage Demo
                </button>
              )}
              <button
                onClick={() => setStageMode(false)}
                className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-obsidian-900 px-3 py-2 text-xs text-zinc-200 hover:bg-zinc-800"
              >
                <Minimize2 className="h-4 w-4" />
                Exit Stage Mode
              </button>
            </div>
          </div>

          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center space-y-6 py-8">
            {lastLines.length === 0 && !interimLine ? (
              <p className="text-center text-2xl font-medium text-zinc-500">
                Waiting for live speech... Start recording or click &ldquo;Run
                Hinglish Stage Demo&rdquo;.
              </p>
            ) : (
              <>
                {lastLines.map((line, i) => (
                  <div
                    key={line.id}
                    className={`rounded-2xl border p-5 transition ${
                      i === lastLines.length - 1 && !interimLine
                        ? "border-emerald-500/40 bg-obsidian-900 shadow-2xl"
                        : "border-zinc-800/60 bg-obsidian-900/40 opacity-75"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center gap-2.5 text-sm">
                      <span
                        className={`font-bold ${
                          line.speakerId === "speaker_2"
                            ? "text-zinc-300"
                            : "text-emerald-400"
                        }`}
                      >
                        {line.speakerLabel}
                      </span>
                      <span className="font-mono text-xs text-zinc-500">
                        {line.timestamp}
                      </span>
                      {line.highlightTag && (
                        <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">
                          ★ {line.highlightTag}
                        </span>
                      )}
                    </div>
                    <p className="text-2xl font-medium leading-snug text-white sm:text-3xl">
                      {line.text}
                    </p>
                  </div>
                ))}

                {interimLine && (
                  <div className="rounded-2xl border border-dashed border-emerald-400/50 bg-emerald-500/10 p-5">
                    <div className="mb-1.5 flex items-center gap-2 text-sm">
                      <span className="font-bold text-emerald-300">
                        {activeMeeting.speakers[interimLine.speakerId]}
                      </span>
                      <span className="font-mono text-xs uppercase text-emerald-400">
                        live...
                      </span>
                    </div>
                    <p className="text-2xl font-medium italic leading-snug text-emerald-100 sm:text-3xl">
                      {interimLine.text}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-500/40 bg-obsidian-900 px-4 py-2.5 text-xs font-medium text-emerald-200 shadow-2xl">
          {toast}
        </div>
      )}

      {/* Modals & Drawers */}
      <ConsentModal
        open={Boolean(consentPending)}
        meetingTitle={consentPending?.title || activeMeeting.title}
        onCancel={() => setConsentPending(null)}
        onConfirm={async () => {
          const pending = consentPending || {};
          setConsentPending(null);
          await executeRecordingAfterConsent(pending);
        }}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKeys={apiKeys}
        webhookConfig={webhookConfig}
        customGlossary={customGlossary}
        onSave={(nextKeys, nextWebhooks, nextGlossary) => {
          setApiKeys(nextKeys);
          setWebhookConfig(nextWebhooks);
          setCustomGlossary(nextGlossary);
          localStorage.setItem("vinxa_api_keys", JSON.stringify(nextKeys));
          localStorage.setItem("vinxa_webhooks", JSON.stringify(nextWebhooks));
          localStorage.setItem("vinxa_glossary", nextGlossary);
          showToast("Configuration saved");
        }}
      />

      <UpcomingCallsModal
        open={upcomingOpen}
        onClose={() => setUpcomingOpen(false)}
        onLaunchCall={(call) => {
          setActiveMeeting((prev) => ({
            ...prev,
            title: call.title,
            templateId: call.templateId,
          }));
          if (call.platform === "Vinxa Call") {
            setCallRoomDraft(call.urlOrRoom || "team-sync");
            setCallSetupOpen(true);
          } else {
            if (call.urlOrRoom) {
              window.open(call.urlOrRoom, "_blank", "noopener,noreferrer");
            }
            setConsentPending({
              title: call.title,
              sourceMode: "both",
              preferScreenAudio: call.platform !== "Google Meet",
              openFloatingOverlay: true,
            });
          }
        }}
      />

      <AskPastMeetingsDrawer
        open={qaOpen}
        onClose={() => setQaOpen(false)}
        apiKeys={apiKeys}
        initialQuestion={qaPrefill}
        onSelectMeeting={(meetingId, lineId) => {
          const found = meetings.find((m) => m.id === meetingId);
          if (found) {
            setActiveMeeting(found);
            setElapsedMs(found.durationMs || 0);
            setTimeout(() => jumpToLine(lineId), 150);
          }
        }}
      />

      <ShareQrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        shareUrl={shareUrl}
        meetingTitle={activeMeeting.title}
      />

      <MeetingConnectorModal
        open={connectorOpen}
        onClose={() => setConnectorOpen(false)}
        selectedDeviceId={selectedDeviceId}
        onSelectDevice={setSelectedDeviceId}
        onConnectAndStart={(opts) => {
          setConsentPending({
            title: opts.title,
            sourceMode: opts.sourceMode,
            preferScreenAudio: opts.preferScreenAudio,
            deviceId: opts.deviceId,
            openFloatingOverlay: opts.openFloatingOverlay,
          });
        }}
      />

      <AgentsOverviewModal
        open={agentsOpen}
        onClose={() => setAgentsOpen(false)}
        onOpenQa={(prefill) => {
          setQaPrefill(prefill);
          setQaOpen(true);
        }}
      />

      <PrivacyDashboardModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        activeMeeting={activeMeeting}
        meetings={meetings}
        onDeleteAllMeetings={handleDeleteAllMeetings}
      />

      {/* Start or Join Call Room Modal (Integrated directly in Studio) */}
      {callSetupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-800 bg-obsidian-900 p-6 shadow-2xl">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <PhoneCall className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">
                  Start or Join Live Call
                </h2>
                <p className="text-xs text-zinc-400">
                  Video + Voice + Live AI Notes right inside this Studio
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Your Name
                </label>
                <input
                  type="text"
                  value={callerName}
                  onChange={(e) => setCallerName(e.target.value)}
                  placeholder="Amit"
                  className="w-full rounded-xl border border-zinc-800 bg-obsidian-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Room Code or Invite Link (keep as-is to start new, or paste
                  someone&apos;s code to join)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={callRoomDraft}
                    onChange={(e) => setCallRoomDraft(e.target.value)}
                    placeholder="e.g. team-sync"
                    className="flex-1 rounded-xl border border-zinc-800 bg-obsidian-950 px-3 py-2 font-mono text-xs text-emerald-300 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setCallRoomDraft(Math.random().toString(36).slice(2, 8))
                    }
                    className="rounded-xl border border-zinc-700 bg-obsidian-950 px-3 py-2 text-[11px] text-zinc-300 hover:border-zinc-500"
                  >
                    New Code
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-3 text-[11px] text-zinc-400">
                <p>
                  • Everyone agreed to record &amp; transcribe? Clicking{" "}
                  <strong className="text-zinc-200">Join Call</strong> confirms
                  consent and starts your mic/camera inside this workspace.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setCallSetupOpen(false)}
                className="rounded-xl border border-zinc-700 bg-obsidian-950 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                onClick={() => startIntegratedCall(callRoomDraft, callerName)}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                Everyone Agreed, Join Call
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
