import crypto from "node:crypto";
import { redactTranscriptLines } from "./privacy";
import type {
  ActionItem,
  ApiKeysConfig,
  CitedItem,
  LiveRunningNotes,
  Meeting,
  MeetingNotes,
  MeetingTemplateId,
  QAResponse,
  TemplateSection,
  TranscriptLine,
} from "./types";

export const MEETING_TEMPLATES: Array<{
  id: MeetingTemplateId;
  label: string;
  description: string;
}> = [
  { id: "general", label: "General Sync", description: "Summary, Decisions & Actions" },
  { id: "sales", label: "Sales (MEDDIC)", description: "Pain Points, Budget & Objections" },
  { id: "standup", label: "Tech Standup", description: "Done, Next & Blockers" },
  { id: "interview", label: "Candidate Interview", description: "Strengths, Signals & Fit" },
  { id: "one_on_one", label: "1-on-1 Check-in", description: "Wins, Feedback & Growth" },
];

function formatTranscriptForPrompt(lines: TranscriptLine[]): string {
  return lines
    .map((l) => `[${l.timestamp}] ${l.speakerLabel}: ${l.text}`)
    .join("\n");
}

function safeParseJson<T>(raw: string): T | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

/** Agent 1: Cleaner Agent — normalizes transcription slips, filler words & custom glossary */
export function runCleanerAgent(
  lines: TranscriptLine[],
  customGlossary?: string
): TranscriptLine[] {
  const glossaryTerms = (customGlossary || "Vinxa, Gnani, Velloe")
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  return lines
    .filter((l) => l.text.trim().length > 0)
    .map((l) => {
      let cleaned = l.text
        .trim()
        .replace(/\s+/g, " ")
        .replace(/\b(um+|uh+|ah+)\b,?\s*/gi, "")
        .replace(/\b(vinsha|vinga|veneza|wingsha)\b/gi, "Vinxa")
        .replace(/\b(gani's|ghani's)\b/gi, "Gnani's");

      for (const term of glossaryTerms) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        cleaned = cleaned.replace(new RegExp(`\\b${escaped}\\b`, "gi"), term);
      }

      if (cleaned.length > 0) {
        cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
      }
      return { ...l, text: cleaned };
    });
}

/** Live Agent: Generates running notes every 45 seconds during an active call */
export function generateLiveRunningNotes(
  lines: TranscriptLine[],
  title: string
): LiveRunningNotes {
  const clean = runCleanerAgent(lines);
  if (clean.length === 0) {
    return {
      summary: "Listening to conversation...",
      decidedSoFar: [],
      ownersSoFar: [],
      updatedAt: new Date().toISOString(),
    };
  }

  const recent = clean.slice(-6);
  const decisionRe =
    /\b(decided|decision|agree|agreed|approved|finalize|finalized|move|lock in|locked in|shipping|ship|theek hai)\b/i;
  const actionRe =
    /\b(will|i'll|we'll|send|create|share|update|fix|follow up|prepare|push|karna|bhej)\b/i;

  const decidedSoFar = recent
    .filter((l) => decisionRe.test(l.text))
    .map((l) => `${l.text} (${l.timestamp})`)
    .slice(0, 3);

  const ownersSoFar = recent
    .filter((l) => actionRe.test(l.text))
    .map((l) => `${l.speakerLabel}: ${l.text} (${l.timestamp})`)
    .slice(0, 3);

  const summary =
    recent.length >= 2
      ? `${title}: ${recent
          .slice(-2)
          .map((l) => `${l.speakerLabel} noted "${l.text}"`)
          .join(" ")}`
      : `${recent[0].speakerLabel}: "${recent[0].text}"`;

  return {
    summary,
    decidedSoFar,
    ownersSoFar,
    updatedAt: new Date().toISOString(),
  };
}

function buildTemplateSections(
  templateId: MeetingTemplateId,
  lines: TranscriptLine[],
  decisions: CitedItem[],
  actions: ActionItem[],
  risks: CitedItem[]
): TemplateSection[] {
  if (templateId === "sales") {
    const budgetHits = lines
      .filter((l) => /\b(budget|pricing|price|cost|lakh|seat|tier|\$|₹)\b/i.test(l.text))
      .map((l) => `${l.text} (${l.timestamp})`);
    const painHits = lines
      .filter((l) => /\b(problem|pain|issue|slip|bug|need|manual|slow|challenge)\b/i.test(l.text))
      .map((l) => `${l.text} (${l.timestamp})`);
    return [
      {
        heading: "Buyer Pain & Requirements",
        bullets: painHits.length > 0 ? painHits : ["No explicit pain points flagged."],
      },
      {
        heading: "Budget & Commercial Signals",
        bullets: budgetHits.length > 0 ? budgetHits : ["No budget figures mentioned."],
      },
      {
        heading: "Agreed Next Steps",
        bullets: actions.map((a) => `${a.title} (${a.assignee})`),
      },
    ];
  }

  if (templateId === "standup") {
    const doneHits = lines
      .filter((l) => /\b(completed|finished|shipped|fixed|verified|on track|done)\b/i.test(l.text))
      .map((l) => `${l.speakerLabel}: ${l.text} (${l.timestamp})`);
    return [
      {
        heading: "Progress & Completed",
        bullets: doneHits.length > 0 ? doneHits : ["Status updates shared in transcript."],
      },
      {
        heading: "Blockers & Risks",
        bullets:
          risks.length > 0
            ? risks.map((r) => `${r.text} (${r.timestamp})`)
            : ["No active blockers reported."],
      },
      {
        heading: "Today's Owners",
        bullets: actions.map((a) => `${a.assignee}: ${a.title}`),
      },
    ];
  }

  if (templateId === "interview") {
    return [
      {
        heading: "Candidate Signals & Highlights",
        bullets: lines.slice(0, 3).map((l) => `${l.speakerLabel}: ${l.text} (${l.timestamp})`),
      },
      {
        heading: "Concerns / Follow-Up Probes",
        bullets:
          risks.length > 0
            ? risks.map((r) => `${r.text} (${r.timestamp})`)
            : ["No concerns flagged."],
      },
      {
        heading: "Panel Decision & Debrief Next Steps",
        bullets: decisions.map((d) => `${d.text} (${d.timestamp})`),
      },
    ];
  }

  if (templateId === "one_on_one") {
    return [
      {
        heading: "Wins & Momentum",
        bullets: lines.slice(0, 2).map((l) => `${l.text} (${l.timestamp})`),
      },
      {
        heading: "Coaching & Support Commitments",
        bullets: actions.map((a) => `${a.title} — ${a.assignee}`),
      },
    ];
  }

  return [];
}

/** 8-Agent Pipeline: Cleaner -> 7 parallel specialist agents */
export async function generateMeetingNotes(
  transcript: TranscriptLine[],
  title: string,
  keys?: ApiKeysConfig,
  templateId: MeetingTemplateId = "general",
  customGlossary?: string
): Promise<MeetingNotes> {
  const cleanedLines = runCleanerAgent(transcript, customGlossary);
  if (cleanedLines.length === 0) {
    return {
      summary: "No speech was captured during this session.",
      attendees: [],
      agenda: [],
      detailedMinutes: [],
      keyTopics: [],
      decisions: [],
      decisionItems: [],
      risks: [],
      openQuestions: [],
      actionItems: [],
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
      generatedAt: new Date().toISOString(),
    };
  }

  const formatted = formatTranscriptForPrompt(cleanedLines);
  const systemPrompt = `You are Vinxa's 8-Agent Meeting Synthesis Pipeline (Cleaner -> Summary, Speakers, Decisions, Actions, Topics, Risks, Privacy).
Return ONLY valid JSON matching this schema. Cite exact timestamps (e.g. "00:00:35") from the transcript for items, and omit anything not grounded in the transcript (never guess):
{
  "summary": "2-4 sentence executive summary",
  "attendees": ["Speaker Name 1", "Speaker Name 2"],
  "agenda": ["1. First topic discussed", "2. Second topic discussed"],
  "detailedMinutes": [{ "text": "Concise minute point", "timestamp": "00:00:12", "speakerLabel": "Name" }],
  "keyTopics": ["Topic 1", "Topic 2"],
  "decisions": ["Decision text"],
  "decisionItems": [{ "text": "Decision text", "timestamp": "00:00:26", "speakerLabel": "Name" }],
  "risks": [{ "text": "Risk or blocker noted", "timestamp": "00:00:17", "speakerLabel": "Name" }],
  "openQuestions": [{ "text": "Unresolved question", "timestamp": "00:00:40", "speakerLabel": "Name" }],
  "actionItems": [
    {
      "title": "Specific task",
      "assignee": "Owner name",
      "priority": "High" | "Medium" | "Low",
      "due": "Optional deadline e.g. Thursday",
      "timestamp": "00:00:35"
    }
  ]
}`;

  const geminiKey = keys?.geminiApiKey || process.env.GEMINI_API_KEY;
  const groqKey = keys?.groqApiKey || process.env.GROQ_API_KEY;
  const openaiKey = keys?.openaiApiKey || process.env.OPENAI_API_KEY;

  const privacyStats = redactTranscriptLines(cleanedLines);

  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `${systemPrompt}\n\nMeeting Title: ${title}\n\nTranscript:\n${formatted}`,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
            },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const parsed = safeParseJson<Partial<MeetingNotes>>(text);
        if (parsed?.summary) {
          return normalizeNotes(
            parsed,
            cleanedLines,
            privacyStats.totalRedacted,
            "gemini",
            templateId
          );
        }
      }
    } catch {
      // fall through
    }
  }

  if (groqKey || openaiKey) {
    const isGroq = Boolean(groqKey);
    const endpoint = isGroq
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://api.openai.com/v1/chat/completions";
    const model = isGroq ? "llama-3.3-70b-versatile" : "gpt-4o-mini";
    const apiKey = groqKey || openaiKey || "";

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content: `Meeting Title: ${title}\n\nTranscript:\n${formatted}`,
            },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content || "";
        const parsed = safeParseJson<Partial<MeetingNotes>>(text);
        if (parsed?.summary) {
          return normalizeNotes(
            parsed,
            cleanedLines,
            privacyStats.totalRedacted,
            isGroq ? "groq" : "openai",
            templateId
          );
        }
      }
    } catch {
      // fall through
    }
  }

  return await runLocalEightAgentPipeline(cleanedLines, title, templateId);
}

function attachLineRef(
  timestamp: string | undefined,
  lines: TranscriptLine[]
): { startMs?: number; lineId?: string } {
  if (!timestamp) return {};
  const match = lines.find((l) => l.timestamp === timestamp);
  return match ? { startMs: match.startMs, lineId: match.id } : {};
}

function normalizeNotes(
  raw: Partial<MeetingNotes>,
  lines: TranscriptLine[],
  privacyRedactions: number,
  provider: MeetingNotes["generatedBy"],
  templateId: MeetingTemplateId = "general"
): MeetingNotes {
  const attendees =
    raw.attendees && raw.attendees.length > 0
      ? raw.attendees
      : Array.from(new Set(lines.map((l) => l.speakerLabel)));

  return {
    summary: raw.summary || "",
    attendees,
    agenda: raw.agenda || [],
    detailedMinutes: (raw.detailedMinutes || []).map((m) => ({
      ...m,
      ...attachLineRef(m.timestamp, lines),
    })),
    keyTopics: (raw.keyTopics || []).slice(0, 6),
    decisions: raw.decisions || [],
    decisionItems: (raw.decisionItems || []).map((d) => ({
      ...d,
      ...attachLineRef(d.timestamp, lines),
    })),
    risks: (raw.risks || []).map((r) => ({
      ...r,
      ...attachLineRef(r.timestamp, lines),
    })),
    openQuestions: (raw.openQuestions || []).map((q) => ({
      ...q,
      ...attachLineRef(q.timestamp, lines),
    })),
    actionItems: (raw.actionItems || []).map((item) => ({
      id: crypto.randomUUID(),
      title: item.title,
      assignee: item.assignee || "Team",
      priority:
        item.priority === "High" || item.priority === "Low"
          ? item.priority
          : "Medium",
      due: item.due,
      timestamp: item.timestamp,
      ...attachLineRef(item.timestamp, lines),
      completed: false,
      dispatchedTo: [],
    })),
    privacyRedactions,
    templateId,
    templateSections: buildTemplateSections(
      templateId,
      lines,
      raw.decisionItems || [],
      (raw.actionItems || []).map((item) => ({
        id: "tmp",
        title: item.title,
        assignee: item.assignee || "Team",
        priority: "Medium",
        completed: false,
      })),
      raw.risks || []
    ),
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
    generatedBy: provider,
    generatedAt: new Date().toISOString(),
  };
}

/** Runs the 7 specialist local agents in parallel after the Cleaner agent */
async function runLocalEightAgentPipeline(
  lines: TranscriptLine[],
  title: string,
  templateId: MeetingTemplateId = "general"
): Promise<MeetingNotes> {
  const decisionRe =
    /\b(decided|decision|agree|agreed|approved|finalize|finalized|let's go with|we will use|locked in|confirmed|settled on|move the release|theek hai|final)\b/i;
  const actionRe =
    /\b(will|need to|have to|should|going to|i'll|we'll|send|create|update|prepare|share|follow up|schedule|deploy|build|fix|ship|review|assign|jira|ticket|committed|bhej|karna)\b/i;
  const riskRe =
    /\b(risk|slip|slipped|slipping|bug|crash|blocker|issue|delay|problem|concern|failed|fail|warning|latency)\b/i;
  const questionRe = /(\?$|^(?:what|who|when|where|why|how|can|should|is|are|kaun|kya)\b)/i;
  const highPriorityRe =
    /\b(urgent|asap|today|eod|blocker|critical|immediately|tomorrow|crash)\b/i;
  const dueRe =
    /\b(by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|eod|end of day|next week)|monday|tuesday|wednesday|thursday|friday|tomorrow|today|28th)\b/i;

  const [
    speakersResult,
    decisionsResult,
    actionsResult,
    topicsResult,
    risksResult,
    privacyResult,
  ] = await Promise.all([
    // Agent 2: Speakers Agent
    Promise.resolve(Array.from(new Set(lines.map((l) => l.speakerLabel)))),

    // Agent 3: Decisions Agent
    Promise.resolve(
      lines
        .filter((l) => decisionRe.test(l.text))
        .map<CitedItem>((l) => ({
          text: l.text,
          timestamp: l.timestamp,
          startMs: l.startMs,
          lineId: l.id,
          speakerLabel: l.speakerLabel,
        }))
    ),

    // Agent 4: Actions Agent
    Promise.resolve(
      (() => {
        const items: ActionItem[] = [];
        const seen = new Set<string>();
        for (const line of lines) {
          const text = line.text.trim();
          if (text.length < 8 || text.endsWith("?") || !actionRe.test(text))
            continue;
          const cleaned = text.replace(
            /^(yeah|okay|ok|so|alright|sure|agreed)[.,]?\s*/i,
            ""
          );
          const key = cleaned.toLowerCase().slice(0, 44);
          if (seen.has(key) || items.length >= 8) continue;
          seen.add(key);
          const dueMatch = cleaned.match(dueRe);
          const rawDue = dueMatch
            ? dueMatch[0].replace(/^by\s+/i, "").trim()
            : undefined;
          const namedOwnerMatch = cleaned.match(
            /^([A-Z][a-z]{2,15})\s+(?:flagged|will|needs to|committed|promised)/
          );
          const assignee = namedOwnerMatch
            ? namedOwnerMatch[1]
            : line.speakerLabel;
          items.push({
            id: crypto.randomUUID(),
            title:
              cleaned.length > 120 ? `${cleaned.slice(0, 117)}...` : cleaned,
            assignee,
            priority: highPriorityRe.test(cleaned) ? "High" : "Medium",
            due: rawDue,
            timestamp: line.timestamp,
            startMs: line.startMs,
            lineId: line.id,
            completed: false,
            dispatchedTo: [],
          });
        }
        return items;
      })()
    ),

    // Agent 5: Topics & Agenda Agent
    Promise.resolve(
      (() => {
        const wordCounts = new Map<string, number>();
        const stop = new Set([
          "about",
          "after",
          "again",
          "because",
          "before",
          "could",
          "going",
          "have",
          "just",
          "like",
          "maybe",
          "need",
          "really",
          "right",
          "should",
          "something",
          "that",
          "their",
          "there",
          "these",
          "they",
          "thing",
          "think",
          "this",
          "those",
          "very",
          "want",
          "what",
          "when",
          "where",
          "which",
          "with",
          "would",
          "your",
          "yeah",
          "okay",
          "actually",
          "sure",
          "will",
          "lakh",
          "hoga",
          "found",
          "start",
          "send",
          "share",
          "move",
        ]);
        for (const l of lines) {
          const words = l.text.toLowerCase().match(/[a-z]{4,}/g) || [];
          for (const w of words) {
            if (!stop.has(w)) wordCounts.set(w, (wordCounts.get(w) || 0) + 1);
          }
        }
        const keyTopics = Array.from(wordCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([w]) => w.charAt(0).toUpperCase() + w.slice(1));

        const agenda = keyTopics
          .slice(0, 4)
          .map((t, idx) => `${idx + 1}. ${t} update & alignment`);

        const detailedMinutes: CitedItem[] = lines.slice(0, 8).map((l) => ({
          text: `${l.speakerLabel}: ${l.text}`,
          timestamp: l.timestamp,
          startMs: l.startMs,
          lineId: l.id,
          speakerLabel: l.speakerLabel,
        }));

        return { keyTopics, agenda, detailedMinutes };
      })()
    ),

    // Agent 6: Risks & Open Questions Agent
    Promise.resolve({
      risks: lines
        .filter((l) => riskRe.test(l.text))
        .map<CitedItem>((l) => ({
          text: l.text,
          timestamp: l.timestamp,
          startMs: l.startMs,
          lineId: l.id,
          speakerLabel: l.speakerLabel,
        })),
      openQuestions: lines
        .filter((l) => questionRe.test(l.text.trim()))
        .map<CitedItem>((l) => ({
          text: l.text,
          timestamp: l.timestamp,
          startMs: l.startMs,
          lineId: l.id,
          speakerLabel: l.speakerLabel,
        })),
    }),

    // Agent 7: Privacy Agent
    Promise.resolve(redactTranscriptLines(lines)),
  ]);

  // Agent 1 (Summary Agent synthesizing outputs)
  const lead = lines
    .slice(0, 2)
    .map((l) => `${l.speakerLabel}: "${l.text}"`)
    .join(" ");
  const summary = `${title} included ${speakersResult.join(", ")} across ${
    lines.length
  } timestamped turns. ${lead}${
    decisionsResult.length > 0
      ? ` ${decisionsResult.length} decision(s) and ${actionsResult.length} action item(s) were recorded.`
      : ""
  }`;

  const templateSections = buildTemplateSections(
    templateId,
    lines,
    decisionsResult,
    actionsResult,
    risksResult.risks
  );

  return {
    templateId,
    summary,
    attendees: speakersResult,
    agenda: topicsResult.agenda,
    detailedMinutes: topicsResult.detailedMinutes,
    keyTopics: topicsResult.keyTopics,
    decisions:
      decisionsResult.length > 0
        ? decisionsResult.map((d) => d.text)
        : ["No explicit decision captured in this session."],
    decisionItems: decisionsResult,
    risks: risksResult.risks,
    openQuestions: risksResult.openQuestions,
    actionItems: actionsResult,
    templateSections,
    privacyRedactions: privacyResult.totalRedacted,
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
    generatedAt: new Date().toISOString(),
  };
}

/** Supports direct `@agent` calls like `@actions what did Rahul commit to?` */
export async function answerPastMeetingsQuestion(
  rawQuestion: string,
  meetings: Meeting[],
  keys?: ApiKeysConfig
): Promise<QAResponse> {
  const mentionMatch = rawQuestion
    .trim()
    .match(/^@(actions|decisions|risks|summary|speakers|privacy)\b\s*(.*)$/i);
  const agentTag = mentionMatch ? mentionMatch[1].toLowerCase() : "helper";
  const question = (mentionMatch ? mentionMatch[2] : rawQuestion).trim() || rawQuestion;

  const tokens = question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);

  // Direct specialist agent answer paths
  if (agentTag === "actions") {
    const actionMatches: QAResponse["citations"] = [];
    const lines: string[] = [];
    for (const m of meetings) {
      for (const a of m.notes?.actionItems || []) {
        const hay = `${a.title} ${a.assignee} ${a.due || ""}`.toLowerCase();
        if (tokens.length === 0 || tokens.some((t) => hay.includes(t))) {
          const duePhrase = a.due
            ? /^by\s+/i.test(a.due)
              ? ` ${a.due}`
              : ` by ${a.due}`
            : "";
          lines.push(
            `${a.assignee} committed to "${a.title}"${duePhrase}${
              a.timestamp ? ` (${a.timestamp})` : ""
            }.`
          );
          actionMatches.push({
            meetingId: m.id,
            meetingTitle: m.title,
            shareId: m.shareId,
            lineId: a.lineId,
            timestamp: a.timestamp || "00:00:00",
            speakerLabel: a.assignee,
            snippet: a.title,
          });
        }
      }
    }
    if (lines.length > 0) {
      return {
        answer: lines.slice(0, 3).join(" "),
        provider: "Actions agent",
        agentUsed: "@actions",
        citations: actionMatches.slice(0, 5),
      };
    }
  }

  if (agentTag === "decisions") {
    const decMatches: QAResponse["citations"] = [];
    const lines: string[] = [];
    for (const m of meetings) {
      const items = m.notes?.decisionItems || [];
      for (const d of items) {
        const hay = `${d.text} ${d.speakerLabel || ""}`.toLowerCase();
        if (tokens.length === 0 || tokens.some((t) => hay.includes(t))) {
          lines.push(
            `In "${m.title}": ${d.text} (${d.timestamp || "00:00:00"}).`
          );
          decMatches.push({
            meetingId: m.id,
            meetingTitle: m.title,
            shareId: m.shareId,
            lineId: d.lineId,
            timestamp: d.timestamp || "00:00:00",
            speakerLabel: d.speakerLabel || "Team",
            snippet: d.text,
          });
        }
      }
    }
    if (lines.length > 0) {
      return {
        answer: lines.slice(0, 3).join(" "),
        provider: "Decisions agent",
        agentUsed: "@decisions",
        citations: decMatches.slice(0, 5),
      };
    }
  }

  if (agentTag === "risks") {
    const riskMatches: QAResponse["citations"] = [];
    const lines: string[] = [];
    for (const m of meetings) {
      for (const r of m.notes?.risks || []) {
        lines.push(`In "${m.title}": ${r.text} (${r.timestamp || "00:00:00"}).`);
        riskMatches.push({
          meetingId: m.id,
          meetingTitle: m.title,
          shareId: m.shareId,
          lineId: r.lineId,
          timestamp: r.timestamp || "00:00:00",
          speakerLabel: r.speakerLabel || "Team",
          snippet: r.text,
        });
      }
    }
    if (lines.length > 0) {
      return {
        answer: lines.slice(0, 3).join(" "),
        provider: "Risks agent",
        agentUsed: "@risks",
        citations: riskMatches.slice(0, 5),
      };
    }
  }

  if (agentTag === "privacy") {
    const total = meetings.reduce(
      (sum, m) => sum + (m.notes?.privacyRedactions || 0),
      0
    );
    return {
      answer: `Privacy Agent has scanned ${meetings.length} meeting(s) and automatically redacted ${total} sensitive item(s) (phone numbers, emails, passwords, API keys) from shareable links.`,
      provider: "Privacy agent",
      agentUsed: "@privacy",
      citations: [],
    };
  }

  // General search + LLM synthesis across all meetings
  interface ScoredMatch {
    meeting: Meeting;
    line: TranscriptLine;
    score: number;
  }

  const matches: ScoredMatch[] = [];
  for (const meeting of meetings) {
    for (const line of meeting.transcript) {
      const hay = `${meeting.title} ${line.text} ${line.speakerLabel}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 2;
      }
      if (line.isHighlighted) score += 0.5;
      if (score > 0) {
        matches.push({ meeting, line, score });
      }
    }
  }

  matches.sort((a, b) => b.score - a.score);
  const topMatches = matches.slice(0, 8);
  const uniqueCitations = new Map<string, QAResponse["citations"][number]>();
  for (const m of topMatches) {
    const key = `${m.meeting.id}:${m.line.id}`;
    if (!uniqueCitations.has(key)) {
      uniqueCitations.set(key, {
        meetingId: m.meeting.id,
        meetingTitle: m.meeting.title,
        shareId: m.meeting.shareId,
        lineId: m.line.id,
        timestamp: m.line.timestamp,
        speakerLabel: m.line.speakerLabel,
        snippet: m.line.text,
      });
    }
  }
  const citations = Array.from(uniqueCitations.values()).slice(0, 5);

  const geminiKey = keys?.geminiApiKey || process.env.GEMINI_API_KEY;
  const groqKey = keys?.groqApiKey || process.env.GROQ_API_KEY;
  const openaiKey = keys?.openaiApiKey || process.env.OPENAI_API_KEY;

  if (citations.length > 0 && (geminiKey || groqKey || openaiKey)) {
    const contextBlock = topMatches
      .map(
        (m) =>
          `Meeting "${m.meeting.title}" [${m.line.timestamp}] ${m.line.speakerLabel}: ${m.line.text}`
      )
      .join("\n");

    const prompt = `Answer concisely as the ${agentTag} agent using ONLY the excerpts below. Cite the timestamp.\n\nQuestion: ${question}\n\nExcerpts:\n${contextBlock}`;

    if (geminiKey) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
            geminiKey
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.2 },
            }),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string }> };
            }>;
          };
          const answer = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (answer) {
            return {
              answer,
              provider: "gemini",
              agentUsed: `@${agentTag}`,
              citations,
            };
          }
        }
      } catch {
        // fallback
      }
    }

    if (groqKey || openaiKey) {
      const isGroq = Boolean(groqKey);
      try {
        const res = await fetch(
          isGroq
            ? "https://api.groq.com/openai/v1/chat/completions"
            : "https://api.openai.com/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${groqKey || openaiKey}`,
            },
            body: JSON.stringify({
              model: isGroq ? "llama-3.3-70b-versatile" : "gpt-4o-mini",
              temperature: 0.2,
              messages: [{ role: "user", content: prompt }],
            }),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const answer = data.choices?.[0]?.message?.content?.trim();
          if (answer) {
            return {
              answer,
              provider: isGroq ? "groq" : "openai",
              agentUsed: `@${agentTag}`,
              citations,
            };
          }
        }
      } catch {
        // fallback
      }
    }
  }

  if (citations.length === 0) {
    return {
      answer:
        "No matching moment found across your meetings. Rather than guess, try @actions, @decisions, @risks, or ask about budget, pricing, or release.",
      provider: "Helper agent",
      agentUsed: `@${agentTag}`,
      citations: [],
    };
  }

  const lead = citations[0];
  return {
    answer: `In "${lead.meetingTitle}" at ${lead.timestamp}, ${lead.speakerLabel} said: "${lead.snippet}"`,
    provider: `${agentTag === "helper" ? "Helper" : agentTag} agent`,
    agentUsed: `@${agentTag}`,
    citations,
  };
}
