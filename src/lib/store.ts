import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Meeting, WebhookLogEntry } from "./types";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "vinxa-data")
  : path.join(process.cwd(), "data");
const MEETINGS_FILE = path.join(DATA_DIR, "meetings.json");
const WEBHOOK_LOGS_FILE = path.join(DATA_DIR, "webhook-logs.json");
const AUDIO_DIR = path.join(DATA_DIR, "audio");

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(AUDIO_DIR)) fs.mkdirSync(AUDIO_DIR, { recursive: true });
}

function createSeedMeetings(): Meeting[] {
  const now = Date.now();
  return [
    {
      id: "mtg-budget-release",
      shareId: "budget-mobile-release",
      title: "Quarterly Budget & Mobile Release",
      createdAt: new Date(now - 1000 * 60 * 60 * 3).toISOString(),
      endedAt: new Date(now - 1000 * 60 * 60 * 2.7).toISOString(),
      consentGivenAt: new Date(now - 1000 * 60 * 60 * 3).toISOString(),
      durationMs: 185000,
      sourceMode: "both",
      language: "en-IN",
      speakers: {
        speaker_1: "Amit (Lead)",
        speaker_2: "Priya (Marketing)",
        speaker_3: "Rahul (QA)",
      },
      transcript: [
        {
          id: "l-b1",
          speakerId: "speaker_1",
          speakerLabel: "Amit (Lead)",
          text: "Priya, can you start with the budget update?",
          timestamp: "00:00:04",
          startMs: 4000,
          source: "mic",
          isFinal: true,
        },
        {
          id: "l-b2",
          speakerId: "speaker_2",
          speakerLabel: "Priya (Marketing)",
          text: "Sure. Marketing budget 12 lakh hai, we are on track. I'll share the budget sheet by Friday.",
          timestamp: "00:00:12",
          startMs: 12000,
          source: "tab",
          isFinal: true,
        },
        {
          id: "l-b3",
          speakerId: "speaker_3",
          speakerLabel: "Rahul (QA)",
          text: "Release ek week slip hoga, QA found two crash bugs. I will send the QA report by Thursday.",
          timestamp: "00:00:35",
          startMs: 35000,
          source: "tab",
          isFinal: true,
          isHighlighted: true,
          highlightTag: "Risk",
        },
        {
          id: "l-b4",
          speakerId: "speaker_1",
          speakerLabel: "Amit (Lead)",
          text: "Okay, we decided to move the mobile release to the 28th. If finance needs me, my number is 9876543210.",
          timestamp: "00:00:48",
          startMs: 48000,
          source: "mic",
          isFinal: true,
          isHighlighted: true,
          highlightTag: "Decision",
        },
      ],
      highlights: [
        {
          id: "hl-b1",
          lineId: "l-b4",
          timestamp: "00:00:48",
          startMs: 48000,
          label: "Move mobile release to the 28th",
          tag: "Decision",
          snippet:
            "Okay, we decided to move the mobile release to the 28th.",
          speakerLabel: "Amit (Lead)",
          createdAt: new Date(now - 1000 * 60 * 60 * 2.8).toISOString(),
        },
        {
          id: "hl-b2",
          lineId: "l-b3",
          timestamp: "00:00:35",
          startMs: 35000,
          label: "QA crash bugs & Thursday report",
          tag: "Action",
          snippet:
            "Release ek week slip hoga, QA found two crash bugs. I will send the QA report by Thursday.",
          speakerLabel: "Rahul (QA)",
          createdAt: new Date(now - 1000 * 60 * 60 * 2.85).toISOString(),
        },
      ],
      notes: {
        summary:
          "Budget is on track at 12 lakh; mobile release moves to the 28th due to two QA crash bugs identified during testing.",
        attendees: ["Amit (Lead)", "Priya (Marketing)", "Rahul (QA)"],
        agenda: ["1. Budget update", "2. Mobile release readiness"],
        detailedMinutes: [
          {
            text: "Priya reported the marketing budget is 12 lakh and on track.",
            timestamp: "00:00:12",
            startMs: 12000,
            lineId: "l-b2",
            speakerLabel: "Priya (Marketing)",
          },
          {
            text: "Rahul flagged two crash bugs causing a one-week release slip.",
            timestamp: "00:00:35",
            startMs: 35000,
            lineId: "l-b3",
            speakerLabel: "Rahul (QA)",
          },
          {
            text: "Amit approved moving the mobile release date to the 28th.",
            timestamp: "00:00:48",
            startMs: 48000,
            lineId: "l-b4",
            speakerLabel: "Amit (Lead)",
          },
        ],
        keyTopics: ["Budget", "Mobile Release", "QA", "Crash Bugs"],
        decisions: ["Move the mobile release to the 28th"],
        decisionItems: [
          {
            text: "Move the mobile release to the 28th",
            timestamp: "00:00:48",
            startMs: 48000,
            lineId: "l-b4",
            speakerLabel: "Amit (Lead)",
          },
        ],
        risks: [
          {
            text: "Two QA crash bugs delaying the mobile release by one week.",
            timestamp: "00:00:35",
            startMs: 35000,
            lineId: "l-b3",
            speakerLabel: "Rahul (QA)",
          },
        ],
        openQuestions: [
          {
            text: "Priya, can you start with the budget update?",
            timestamp: "00:00:04",
            startMs: 4000,
            lineId: "l-b1",
            speakerLabel: "Amit (Lead)",
          },
        ],
        actionItems: [
          {
            id: "ai-b1",
            title: "Send the QA report",
            assignee: "Rahul (QA)",
            priority: "High",
            due: "Thursday",
            timestamp: "00:00:35",
            startMs: 35000,
            lineId: "l-b3",
            completed: false,
            dispatchedTo: [],
          },
          {
            id: "ai-b2",
            title: "Share the budget sheet",
            assignee: "Priya (Marketing)",
            priority: "Medium",
            due: "Friday",
            timestamp: "00:00:12",
            startMs: 12000,
            lineId: "l-b2",
            completed: false,
            dispatchedTo: [],
          },
        ],
        privacyRedactions: 1,
        agentPipeline: [
          "Cleaner",
          "Summary",
          "Speakers",
          "Decisions",
          "Actions",
          "Topics",
          "Risks",
          "Privacy",
        ],
        generatedBy: "8-agent-local",
        generatedAt: new Date(now - 1000 * 60 * 60 * 2.7).toISOString(),
      },
    },
    {
      id: "mtg-pricing-sync",
      shareId: "pricing-q4-sync",
      title: "Q4 Pricing & Enterprise Tier Sync",
      createdAt: new Date(now - 1000 * 60 * 60 * 26).toISOString(),
      endedAt: new Date(now - 1000 * 60 * 60 * 25.5).toISOString(),
      consentGivenAt: new Date(now - 1000 * 60 * 60 * 26).toISOString(),
      durationMs: 245000,
      sourceMode: "both",
      language: "en-IN",
      speakers: {
        speaker_1: "Lucky (Product)",
        speaker_2: "Riya (Growth)",
      },
      transcript: [
        {
          id: "l-p1",
          speakerId: "speaker_1",
          speakerLabel: "Lucky (Product)",
          text: "Let's finalize the Q4 pricing tiers before the sales deck goes out today.",
          timestamp: "00:00:08",
          startMs: 8000,
          source: "mic",
          isFinal: true,
        },
        {
          id: "l-p2",
          speakerId: "speaker_2",
          speakerLabel: "Riya (Growth)",
          text: "Customer interviews showed teams balked at per-minute billing. They strongly prefer flat per-seat pricing.",
          timestamp: "00:00:24",
          startMs: 24000,
          source: "tab",
          isFinal: true,
        },
        {
          id: "l-p3",
          speakerId: "speaker_1",
          speakerLabel: "Lucky (Product)",
          text: "Agreed. Let's lock in ₹499 per month for Pro and ₹399 per user/month for Team, with ₹0 Free tier.",
          timestamp: "00:00:49",
          startMs: 49000,
          source: "mic",
          isFinal: true,
          isHighlighted: true,
          highlightTag: "Decision",
        },
        {
          id: "l-p4",
          speakerId: "speaker_1",
          speakerLabel: "Lucky (Product)",
          text: "I will update the billing page and create a Jira ticket for Stripe metered fallback by Friday.",
          timestamp: "00:01:44",
          startMs: 104000,
          source: "mic",
          isFinal: true,
        },
      ],
      highlights: [
        {
          id: "hl-p1",
          lineId: "l-p3",
          timestamp: "00:00:49",
          startMs: 49000,
          label: "Final Pro (₹499) & Team (₹399/user) Pricing",
          tag: "Decision",
          snippet:
            "Agreed. Let's lock in ₹499 per month for Pro and ₹399 per user/month for Team, with ₹0 Free tier.",
          speakerLabel: "Lucky (Product)",
          createdAt: new Date(now - 1000 * 60 * 60 * 25.8).toISOString(),
        },
      ],
      notes: {
        summary:
          "Product and growth finalized Q4 pricing tiers (Free ₹0, Pro ₹499/mo, Team ₹399/user/mo) based on customer feedback.",
        attendees: ["Lucky (Product)", "Riya (Growth)"],
        agenda: ["1. Customer pricing feedback", "2. Final Q4 tier structure"],
        detailedMinutes: [
          {
            text: "Riya shared that teams prefer flat per-seat billing over per-minute pricing.",
            timestamp: "00:00:24",
            startMs: 24000,
            lineId: "l-p2",
            speakerLabel: "Riya (Growth)",
          },
          {
            text: "Locked in ₹499 Pro, ₹399/user Team, and ₹0 Free tier.",
            timestamp: "00:00:49",
            startMs: 49000,
            lineId: "l-p3",
            speakerLabel: "Lucky (Product)",
          },
        ],
        keyTopics: ["Pricing", "Billing", "Pro", "Team", "Stripe"],
        decisions: [
          "Lock in ₹499/month for Pro, ₹399/user/month for Team, and ₹0 Free tier.",
        ],
        decisionItems: [
          {
            text: "Lock in ₹499/month for Pro, ₹399/user/month for Team, and ₹0 Free tier.",
            timestamp: "00:00:49",
            startMs: 49000,
            lineId: "l-p3",
            speakerLabel: "Lucky (Product)",
          },
        ],
        risks: [],
        openQuestions: [],
        actionItems: [
          {
            id: "ai-p1",
            title: "Update billing page and create Jira ticket for Stripe fallback",
            assignee: "Lucky (Product)",
            priority: "High",
            due: "Friday",
            timestamp: "00:01:44",
            startMs: 104000,
            lineId: "l-p4",
            completed: false,
            dispatchedTo: [],
          },
        ],
        privacyRedactions: 0,
        agentPipeline: [
          "Cleaner",
          "Summary",
          "Speakers",
          "Decisions",
          "Actions",
          "Topics",
          "Risks",
          "Privacy",
        ],
        generatedBy: "8-agent-local",
        generatedAt: new Date(now - 1000 * 60 * 60 * 25.5).toISOString(),
      },
    },
  ];
}

export function readMeetings(): Meeting[] {
  ensureDirs();
  if (!fs.existsSync(MEETINGS_FILE)) {
    const seed = createSeedMeetings();
    fs.writeFileSync(MEETINGS_FILE, JSON.stringify(seed, null, 2), "utf-8");
    return seed;
  }
  try {
    const raw = fs.readFileSync(MEETINGS_FILE, "utf-8");
    return JSON.parse(raw) as Meeting[];
  } catch {
    return [];
  }
}

export function writeMeetings(meetings: Meeting[]) {
  ensureDirs();
  const tmpFile = `${MEETINGS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(meetings, null, 2), "utf-8");
  fs.renameSync(tmpFile, MEETINGS_FILE);
}

export function getMeetingById(id: string): Meeting | undefined {
  return readMeetings().find((m) => m.id === id);
}

export function getMeetingByShareId(shareId: string): Meeting | undefined {
  return readMeetings().find((m) => m.shareId === shareId);
}

export function upsertMeeting(meeting: Meeting): Meeting {
  const meetings = readMeetings();
  const idx = meetings.findIndex((m) => m.id === meeting.id);
  const nextMeeting: Meeting = {
    ...meeting,
    shareId: meeting.shareId || Math.random().toString(36).slice(2, 10),
  };
  if (idx >= 0) {
    meetings[idx] = nextMeeting;
  } else {
    meetings.unshift(nextMeeting);
  }
  writeMeetings(meetings);
  return nextMeeting;
}

export function deleteMeeting(id: string): boolean {
  const meetings = readMeetings();
  const filtered = meetings.filter((m) => m.id !== id);
  if (filtered.length === meetings.length) return false;
  writeMeetings(filtered);
  const audioPath = path.join(AUDIO_DIR, `${id}.webm`);
  if (fs.existsSync(audioPath)) {
    fs.unlinkSync(audioPath);
  }
  return true;
}

export function saveMeetingAudio(id: string, buffer: Buffer): string {
  ensureDirs();
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const audioPath = path.join(AUDIO_DIR, `${safeId}.webm`);
  fs.writeFileSync(audioPath, buffer);
  const meetings = readMeetings();
  const idx = meetings.findIndex((m) => m.id === safeId);
  if (idx >= 0) {
    meetings[idx].hasAudio = true;
    meetings[idx].audioUrl = `/api/meetings/${safeId}/audio`;
    writeMeetings(meetings);
  }
  return `/api/meetings/${safeId}/audio`;
}

export function getMeetingAudioPath(id: string): string | null {
  ensureDirs();
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const audioPath = path.join(AUDIO_DIR, `${safeId}.webm`);
  return fs.existsSync(audioPath) ? audioPath : null;
}

export function readWebhookLogs(): WebhookLogEntry[] {
  ensureDirs();
  if (!fs.existsSync(WEBHOOK_LOGS_FILE)) return [];
  try {
    return JSON.parse(
      fs.readFileSync(WEBHOOK_LOGS_FILE, "utf-8")
    ) as WebhookLogEntry[];
  } catch {
    return [];
  }
}

export function appendWebhookLog(entry: WebhookLogEntry) {
  ensureDirs();
  const logs = readWebhookLogs();
  logs.unshift(entry);
  fs.writeFileSync(
    WEBHOOK_LOGS_FILE,
    JSON.stringify(logs.slice(0, 50), null, 2),
    "utf-8"
  );
}
