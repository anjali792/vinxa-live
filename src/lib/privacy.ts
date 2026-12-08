import type { Meeting, TranscriptLine } from "./types";

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_RE =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}\b/g;
const PASSWORD_PHRASE_RE =
  /\b(password|passcode|pin|otp|secret|api\s*key|token)\s*(?:is|:|=)\s*([^\s,;]+)/gi;
const API_KEY_RE = /\b(?:sk-|gsk_|AIza|ghp_|xoxb-)[A-Za-z0-9_-]{8,}\b/g;

export function redactSensitiveText(input: string): {
  redacted: string;
  count: number;
  findings: string[];
} {
  let count = 0;
  const findings: string[] = [];

  let text = input.replace(PASSWORD_PHRASE_RE, (_m, label) => {
    count += 1;
    findings.push(`${label} secret`);
    return `${label} is [REDACTED]`;
  });

  text = text.replace(API_KEY_RE, () => {
    count += 1;
    findings.push("API token");
    return "[REDACTED]";
  });

  text = text.replace(EMAIL_RE, () => {
    count += 1;
    findings.push("email");
    return "[REDACTED]";
  });

  text = text.replace(PHONE_RE, (match) => {
    const digits = match.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) return match;
    count += 1;
    findings.push("phone number");
    return "[REDACTED]";
  });

  return { redacted: text, count, findings };
}

export function redactTranscriptLines(lines: TranscriptLine[]): {
  lines: TranscriptLine[];
  totalRedacted: number;
  findings: string[];
} {
  let totalRedacted = 0;
  const allFindings: string[] = [];

  const redactedLines = lines.map((line) => {
    const res = redactSensitiveText(line.text);
    totalRedacted += res.count;
    allFindings.push(...res.findings);
    return {
      ...line,
      text: res.redacted,
    };
  });

  return {
    lines: redactedLines,
    totalRedacted,
    findings: Array.from(new Set(allFindings)),
  };
}

export function createRedactedMeetingForShare(meeting: Meeting): {
  meeting: Meeting;
  totalRedacted: number;
} {
  const { lines, totalRedacted } = redactTranscriptLines(meeting.transcript);
  let extra = 0;

  const redactStr = (s: string) => {
    const r = redactSensitiveText(s);
    extra += r.count;
    return r.redacted;
  };

  const highlights = meeting.highlights.map((h) => ({
    ...h,
    snippet: redactStr(h.snippet),
    label: redactStr(h.label),
  }));

  const notes = meeting.notes
    ? {
        ...meeting.notes,
        summary: redactStr(meeting.notes.summary),
        decisions: meeting.notes.decisions.map(redactStr),
        decisionItems: (meeting.notes.decisionItems || []).map((d) => ({
          ...d,
          text: redactStr(d.text),
        })),
        detailedMinutes: (meeting.notes.detailedMinutes || []).map((m) => ({
          ...m,
          text: redactStr(m.text),
        })),
        risks: (meeting.notes.risks || []).map((r) => ({
          ...r,
          text: redactStr(r.text),
        })),
        openQuestions: (meeting.notes.openQuestions || []).map((q) => ({
          ...q,
          text: redactStr(q.text),
        })),
        actionItems: meeting.notes.actionItems.map((a) => ({
          ...a,
          title: redactStr(a.title),
        })),
        privacyRedactions: totalRedacted + extra,
      }
    : null;

  return {
    meeting: {
      ...meeting,
      transcript: lines,
      highlights,
      notes,
    },
    totalRedacted: totalRedacted + extra,
  };
}
