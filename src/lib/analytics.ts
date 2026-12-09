import { formatDuration } from "./audio-capture";
import type { Meeting } from "./types";

export interface SpeakerStat {
  speakerId: string;
  speakerLabel: string;
  wordCount: number;
  lineCount: number;
  percentage: number;
}

export interface MeetingAnalytics {
  totalWords: number;
  wpm: number;
  speakerStats: SpeakerStat[];
  decisionCount: number;
  actionCount: number;
  completedActionCount: number;
  highlightCount: number;
  clarityScore: number;
  sentiment: "Positive" | "Balanced" | "Risk-Alert";
  fillerWordsCount: number;
  balanceAdvice: string;
}

export function computeMeetingStats(meeting: Meeting): MeetingAnalytics {
  const counts = new Map<
    string,
    { label: string; words: number; lines: number }
  >();
  let totalWords = 0;
  let fillerWordsCount = 0;
  let positiveHits = 0;
  let riskHits = 0;

  const fillerRe = /\b(um+|uh+|ah+|basically|literally|like)\b/gi;
  const posRe =
    /\b(great|awesome|agreed|on track|approved|ready|good|clean|fast|ship)\b/gi;
  const riskRe =
    /\b(bug|crash|slip|delay|blocker|problem|risk|issue|concern|fail)\b/gi;

  for (const line of meeting.transcript) {
    const words = line.text.trim().split(/\s+/).filter(Boolean).length;
    totalWords += words;
    fillerWordsCount += (line.text.match(fillerRe) || []).length;
    positiveHits += (line.text.match(posRe) || []).length;
    riskHits += (line.text.match(riskRe) || []).length;

    const prev = counts.get(line.speakerId) || {
      label: line.speakerLabel,
      words: 0,
      lines: 0,
    };
    prev.words += words;
    prev.lines += 1;
    prev.label = line.speakerLabel;
    counts.set(line.speakerId, prev);
  }

  const speakerStats: SpeakerStat[] = Array.from(counts.entries()).map(
    ([speakerId, info]) => ({
      speakerId,
      speakerLabel: info.label,
      wordCount: info.words,
      lineCount: info.lines,
      percentage:
        totalWords > 0 ? Math.round((info.words / totalWords) * 100) : 0,
    })
  );

  const minutes = Math.max(0.25, (meeting.durationMs || 60000) / 60000);
  const wpm = totalWords > 0 ? Math.round(totalWords / minutes) : 0;

  const actionItems = meeting.notes?.actionItems || [];
  const decisionCount = meeting.notes?.decisions.length || 0;
  const topSpeakerShare =
    speakerStats.length > 1
      ? Math.max(...speakerStats.map((s) => s.percentage))
      : 100;

  const balanceAdvice =
    speakerStats.length <= 1
      ? "Single speaker captured"
      : topSpeakerShare > 75
      ? "Monologue alert — encourage guest turn-taking"
      : "Healthy interactive dialogue";

  let clarityScore = 50;
  if (totalWords > 20) clarityScore += 15;
  if (decisionCount > 0) clarityScore += 15;
  if (actionItems.length > 0) clarityScore += 15;
  if (speakerStats.length > 1 && topSpeakerShare <= 75) clarityScore += 5;
  clarityScore = Math.min(99, clarityScore);

  const sentiment: MeetingAnalytics["sentiment"] =
    riskHits > positiveHits
      ? "Risk-Alert"
      : positiveHits >= 2
      ? "Positive"
      : "Balanced";

  return {
    totalWords,
    wpm,
    speakerStats,
    decisionCount,
    actionCount: actionItems.length,
    completedActionCount: actionItems.filter((a) => a.completed).length,
    highlightCount: meeting.highlights.length,
    clarityScore,
    sentiment,
    fillerWordsCount,
    balanceAdvice,
  };
}

export function buildFollowUpEmail(meeting: Meeting, shareUrl: string): {
  subject: string;
  body: string;
} {
  const subject = `Meeting Notes: ${meeting.title}`;
  const summary =
    meeting.notes?.summary || "Summary will appear once notes are generated.";
  const decisions =
    meeting.notes?.decisions.map((d) => `• ${d}`).join("\n") ||
    "• None recorded";
  const actions =
    meeting.notes?.actionItems
      .map(
        (a) =>
          `• [${a.completed ? "Done" : "Open"}] ${a.title} — ${a.assignee}${
            a.due ? ` (Due: ${a.due})` : ""
          }`
      )
      .join("\n") || "• None recorded";

  const body = [
    `Hi team,`,
    ``,
    `Here are the notes from "${meeting.title}" (${formatDuration(
      meeting.durationMs
    )}):`,
    ``,
    `SUMMARY`,
    summary,
    ``,
    `KEY DECISIONS`,
    decisions,
    ``,
    `ACTION ITEMS`,
    actions,
    ``,
    `Full read-only transcript & highlights: ${shareUrl}`,
  ].join("\n");

  return { subject, body };
}

export function buildSlackDigest(meeting: Meeting, shareUrl: string): string {
  const decisions =
    meeting.notes?.decisions.map((d) => `> • ${d}`).join("\n") ||
    "> • No formal decisions captured";
  const actions =
    meeting.notes?.actionItems
      .map(
        (a) =>
          `• ${a.completed ? ":white_check_mark:" : ":arrow_forward:"} *${
            a.title
          }* _(${a.assignee})_`
      )
      .join("\n") || "• No action items";

  return [
    `:memo: *${meeting.title}* (${formatDuration(meeting.durationMs)})`,
    meeting.notes?.summary || "",
    ``,
    `*Decisions*`,
    decisions,
    ``,
    `*Action Items*`,
    actions,
    ``,
    `:link: <${shareUrl}|Open Read-Only Notes & Transcript>`,
  ].join("\n");
}
