export type AudioSourceMode = "mic" | "tab" | "both";

export type MeetingTemplateId =
  | "general"
  | "sales"
  | "standup"
  | "interview"
  | "one_on_one";

export interface ScheduledCall {
  id: string;
  title: string;
  timeLabel: string;
  platform: "Vinxa Call" | "Google Meet" | "Zoom" | "MS Teams";
  urlOrRoom: string;
  templateId: MeetingTemplateId;
}

export type SpeakerRole = "speaker_1" | "speaker_2" | "speaker_3" | "remote";

export interface TranscriptLine {
  id: string;
  speakerId: string;
  speakerLabel: string;
  text: string;
  timestamp: string; // formatted e.g. "00:01:23"
  startMs: number;
  endMs?: number;
  language?: string;
  source?: "mic" | "tab" | "ws" | "demo";
  isFinal: boolean;
  isHighlighted?: boolean;
  highlightTag?: string;
}

export interface HighlightMoment {
  id: string;
  lineId?: string;
  timestamp: string;
  startMs: number;
  label: string;
  tag: "Decision" | "Important" | "Action" | "Question" | "Custom";
  snippet: string;
  speakerLabel: string;
  createdAt: string;
}

export interface ActionItem {
  id: string;
  title: string;
  assignee: string;
  priority: "High" | "Medium" | "Low";
  due?: string;
  timestamp?: string;
  startMs?: number;
  lineId?: string;
  completed: boolean;
  dispatchedTo?: Array<{
    provider: "jira" | "azure_devops" | "linear" | "notion" | "webhook";
    status: "sent" | "failed";
    sentAt: string;
    targetUrl?: string;
    externalKey?: string;
  }>;
}

export interface CitedItem {
  text: string;
  timestamp?: string;
  startMs?: number;
  lineId?: string;
  speakerLabel?: string;
}

export interface LiveRunningNotes {
  summary: string;
  decidedSoFar: string[];
  ownersSoFar: string[];
  updatedAt: string;
}

export interface TemplateSection {
  heading: string;
  bullets: string[];
}

export interface MeetingNotes {
  templateId?: MeetingTemplateId;
  summary: string;
  attendees: string[];
  agenda: string[];
  detailedMinutes: CitedItem[];
  keyTopics: string[];
  decisions: string[];
  decisionItems?: CitedItem[];
  risks: CitedItem[];
  openQuestions: CitedItem[];
  actionItems: ActionItem[];
  templateSections?: TemplateSection[];
  privacyRedactions?: number;
  agentPipeline?: string[];
  generatedBy: "gemini" | "openai" | "groq" | "8-agent-local";
  generatedAt: string;
}

export interface Meeting {
  id: string;
  shareId: string;
  title: string;
  templateId?: MeetingTemplateId;
  createdAt: string;
  endedAt?: string;
  consentGivenAt?: string;
  durationMs: number;
  sourceMode: AudioSourceMode;
  language: string;
  speakers: Record<string, string>;
  transcript: TranscriptLine[];
  highlights: HighlightMoment[];
  liveNotes?: LiveRunningNotes | null;
  notes: MeetingNotes | null;
  hasAudio?: boolean;
  audioUrl?: string;
}

export interface WebhookConfig {
  jiraWebhookUrl: string;
  azureDevOpsWebhookUrl: string;
  customWebhookUrl: string;
  projectKey: string;
}

export interface ApiKeysConfig {
  groqApiKey?: string;
  openaiApiKey?: string;
  geminiApiKey?: string;
  deepgramApiKey?: string;
}

export interface WebhookLogEntry {
  id: string;
  provider: "jira" | "azure_devops" | "linear" | "notion" | "webhook";
  url: string;
  actionItemTitle: string;
  statusCode: number;
  ok: boolean;
  payload: Record<string, unknown>;
  responsePreview: string;
  createdAt: string;
}

export interface QAResponse {
  answer: string;
  provider: string;
  agentUsed?: string;
  citations: Array<{
    meetingId: string;
    meetingTitle: string;
    shareId: string;
    lineId?: string;
    timestamp: string;
    speakerLabel: string;
    snippet: string;
  }>;
}
