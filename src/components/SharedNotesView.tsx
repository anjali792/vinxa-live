"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  EyeOff,
  FileText,
  HelpCircle,
  ListChecks,
  Lock,
  Printer,
  QrCode,
  Radio,
  Search,
  Users,
  Volume2,
} from "lucide-react";
import { formatDuration } from "@/lib/audio-capture";
import { computeMeetingStats } from "@/lib/analytics";
import type { CitedItem, Meeting } from "@/lib/types";
import { ShareQrModal } from "./ShareQrModal";

export function SharedNotesView({
  meeting,
  redactedCount = 0,
}: {
  meeting: Meeting;
  redactedCount?: number;
}) {
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState("");
  const [flashedLineId, setFlashedLineId] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const filteredTranscript = useMemo(() => {
    if (!search.trim()) return meeting.transcript;
    const q = search.toLowerCase();
    return meeting.transcript.filter(
      (l) =>
        l.text.toLowerCase().includes(q) ||
        l.speakerLabel.toLowerCase().includes(q)
    );
  }, [meeting.transcript, search]);

  const analytics = useMemo(() => computeMeetingStats(meeting), [meeting]);

  const shareUrl = mounted
    ? window.location.href
    : `/share/${meeting.shareId}`;

  const jumpTo = (lineId?: string, startMs?: number) => {
    if (lineId) {
      const el = document.getElementById(`share-line-${lineId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setFlashedLineId(lineId);
        setTimeout(() => setFlashedLineId(null), 2000);
      }
    }
    if (typeof startMs === "number" && audioRef.current) {
      audioRef.current.currentTime = Math.max(0, startMs / 1000);
      audioRef.current.play().catch(() => {});
    }
  };

  const downloadMarkdown = () => {
    const lines = [
      `# ${meeting.title}`,
      `Shared via Vinxa Web · ${new Date(meeting.createdAt).toLocaleString()}`,
      "",
      ...(meeting.notes
        ? [
            "## Executive Summary",
            meeting.notes.summary,
            "",
            ...(meeting.notes.attendees?.length
              ? [`**Attendees:** ${meeting.notes.attendees.join(", ")}`, ""]
              : []),
            ...(meeting.notes.agenda?.length
              ? ["## Agenda", ...meeting.notes.agenda.map((a) => `- ${a}`), ""]
              : []),
            "## Key Decisions",
            ...meeting.notes.decisions.map((d) => `- ${d}`),
            "",
            "## Action Items",
            ...meeting.notes.actionItems.map(
              (a) =>
                `- [${a.completed ? "x" : " "}] **${a.title}** (${a.assignee}${
                  a.due ? ` · Due ${a.due}` : ""
                }${a.timestamp ? ` · ${a.timestamp}` : ""})`
            ),
            "",
          ]
        : []),
      "## Transcript",
      ...meeting.transcript.map(
        (t) => `- **[${t.timestamp}] ${t.speakerLabel}:** ${t.text}`
      ),
    ].join("\n");

    const blob = new Blob([lines], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${meeting.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
  };

  return (
    <div className="relative min-h-screen bg-obsidian-950 text-zinc-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-zinc-800/90 bg-obsidian-900/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
            >
              <Radio className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">Vinxa Web</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  <Lock className="h-2.5 w-2.5" />
                  Read-Only Shared Notes
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setQrOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-obsidian-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50"
            >
              <QrCode className="h-3.5 w-3.5 text-emerald-400" />
              QR
            </button>
            <button
              onClick={downloadMarkdown}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-obsidian-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50"
            >
              <Download className="h-3.5 w-3.5" />
              Markdown
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-obsidian-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50"
            >
              <Printer className="h-3.5 w-3.5" />
              PDF / Print
            </button>
            <Link
              href="/"
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-obsidian-950 hover:bg-emerald-400"
            >
              Open Studio
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl space-y-6 px-5 py-8">
        {/* Privacy Agent Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-2.5 text-xs text-emerald-200">
          <span className="flex items-center gap-2">
            <EyeOff className="h-4 w-4 text-emerald-400" />
            <strong>Privacy Agent Active:</strong> Phone numbers, emails, and
            passwords are masked as{" "}
            <code className="rounded bg-obsidian-950 px-1.5 py-0.5 text-zinc-200">
              [REDACTED]
            </code>{" "}
            on shared links.
          </span>
          <span className="font-mono text-[11px] text-emerald-300">
            {redactedCount} item(s) redacted
          </span>
        </div>

        {/* Title, Metadata & Talk-Time Stats */}
        <div className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-6">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {meeting.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-zinc-400">
            <span className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-emerald-400" />
              {mounted
                ? new Date(meeting.createdAt).toLocaleString()
                : meeting.createdAt.slice(0, 16).replace("T", " ")}
            </span>
            <span className="flex items-center gap-1.5 font-mono">
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              {formatDuration(meeting.durationMs)}
            </span>
            <span className="rounded bg-obsidian-950 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {meeting.language}
            </span>
            <span className="flex items-center gap-1 font-mono text-emerald-300">
              <Activity className="h-3.5 w-3.5" />
              {analytics.wpm} WPM · {analytics.totalWords} words
            </span>
          </div>

          {analytics.speakerStats.length > 0 && (
            <div className="mt-4 rounded-xl border border-zinc-800/80 bg-obsidian-950 p-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-medium text-zinc-300">
                  <BarChart3 className="h-3.5 w-3.5 text-emerald-400" />
                  Speaker Talk-Time Share
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                {analytics.speakerStats.map((s) => (
                  <div
                    key={s.speakerId}
                    style={{ width: `${s.percentage}%` }}
                    className={
                      s.speakerId === "speaker_2"
                        ? "bg-slate-400"
                        : "bg-emerald-500"
                    }
                  />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-zinc-400">
                {analytics.speakerStats.map((s) => (
                  <span key={s.speakerId}>
                    <strong className="text-zinc-200">{s.speakerLabel}</strong>:{" "}
                    {s.percentage}% ({s.wordCount} words)
                  </span>
                ))}
              </div>
            </div>
          )}

          {meeting.audioUrl && (
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-3 print:hidden">
              <Volume2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <audio
                ref={audioRef}
                controls
                src={meeting.audioUrl}
                className="h-9 w-full"
              />
            </div>
          )}
        </div>

        {/* Highlights Strip */}
        {meeting.highlights.length > 0 && (
          <section className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5">
            <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <Bookmark className="h-4 w-4" />
              Highlighted Moments ({meeting.highlights.length}) — Click to Jump
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {meeting.highlights.map((hl) => (
                <button
                  key={hl.id}
                  onClick={() => jumpTo(hl.lineId, hl.startMs)}
                  className="rounded-xl border border-amber-500/20 bg-obsidian-900 p-3 text-left transition hover:border-amber-400/50"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-amber-300">
                      {hl.tag} · {hl.speakerLabel}
                    </span>
                    <span className="font-mono text-emerald-400">
                      {hl.timestamp}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-300">{hl.snippet}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Complete Structured Meeting Notes */}
        {meeting.notes && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-5 space-y-4">
                <div>
                  <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    <FileText className="h-4 w-4" />
                    Executive Summary
                  </h2>
                  <p className="text-sm leading-relaxed text-zinc-200">
                    {meeting.notes.summary}
                  </p>
                </div>

                {meeting.notes.attendees && meeting.notes.attendees.length > 0 && (
                  <div>
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <Users className="h-3.5 w-3.5" />
                      Attendees
                    </h3>
                    <p className="text-xs text-zinc-200">
                      {meeting.notes.attendees.join(" · ")}
                    </p>
                  </div>
                )}

                {meeting.notes.agenda && meeting.notes.agenda.length > 0 && (
                  <div>
                    <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Agenda as Discussed
                    </h3>
                    <ul className="space-y-1 text-xs text-zinc-300">
                      {meeting.notes.agenda.map((ag, idx) => (
                        <li key={idx}>{ag}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    Decisions
                  </h3>
                  <ul className="space-y-2">
                    {(meeting.notes.decisionItems &&
                    meeting.notes.decisionItems.length > 0
                      ? meeting.notes.decisionItems
                      : meeting.notes.decisions.map(
                          (d): CitedItem => ({ text: d })
                        )
                    ).map((d, idx) => (
                      <li
                        key={idx}
                        className="flex items-start justify-between gap-2 rounded-xl bg-obsidian-950 p-3 text-xs text-zinc-200"
                      >
                        <span className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                          <span>{d.text}</span>
                        </span>
                        {"timestamp" in d && d.timestamp && (
                          <button
                            onClick={() => jumpTo(d.lineId, d.startMs)}
                            className="shrink-0 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300 hover:bg-emerald-500/25"
                          >
                            {d.timestamp}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* Action Items Table + Risks & Questions */}
              <div className="space-y-6">
                <section className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-5">
                  <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    <ListChecks className="h-4 w-4" />
                    Action Items ({meeting.notes.actionItems.length})
                  </h2>
                  {meeting.notes.actionItems.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      No action items recorded.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-zinc-800 text-[10px] uppercase tracking-wider text-zinc-500">
                            <th className="pb-2 pr-3">Task</th>
                            <th className="pb-2 pr-3">Owner</th>
                            <th className="pb-2 pr-3">Due</th>
                            <th className="pb-2 text-right">When</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70">
                          {meeting.notes.actionItems.map((item) => (
                            <tr key={item.id}>
                              <td className="py-2.5 pr-3 font-medium text-zinc-100">
                                {item.completed ? "✓ " : ""}
                                {item.title}
                              </td>
                              <td className="py-2.5 pr-3 text-zinc-300">
                                {item.assignee}
                              </td>
                              <td className="py-2.5 pr-3 text-zinc-400">
                                {item.due || "—"}
                              </td>
                              <td className="py-2.5 text-right">
                                {item.timestamp ? (
                                  <button
                                    onClick={() =>
                                      jumpTo(item.lineId, item.startMs)
                                    }
                                    className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300 hover:bg-emerald-500/25"
                                  >
                                    {item.timestamp}
                                  </button>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {((meeting.notes.risks && meeting.notes.risks.length > 0) ||
                  (meeting.notes.openQuestions &&
                    meeting.notes.openQuestions.length > 0)) && (
                  <section className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-5 space-y-4">
                    {meeting.notes.risks && meeting.notes.risks.length > 0 && (
                      <div>
                        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Risks &amp; Blockers
                        </h3>
                        <div className="space-y-2">
                          {meeting.notes.risks.map((r, i) => (
                            <div
                              key={i}
                              className="flex items-start justify-between gap-2 rounded-xl bg-obsidian-950 p-3 text-xs text-zinc-200"
                            >
                              <span>{r.text}</span>
                              {r.timestamp && (
                                <button
                                  onClick={() => jumpTo(r.lineId, r.startMs)}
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

                    {meeting.notes.openQuestions &&
                      meeting.notes.openQuestions.length > 0 && (
                        <div>
                          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                            <HelpCircle className="h-3.5 w-3.5 text-zinc-400" />
                            Open Questions
                          </h3>
                          <div className="space-y-2">
                            {meeting.notes.openQuestions.map((q, i) => (
                              <div
                                key={i}
                                className="flex items-start justify-between gap-2 rounded-xl bg-obsidian-950 p-3 text-xs text-zinc-300"
                              >
                                <span>{q.text}</span>
                                {q.timestamp && (
                                  <button
                                    onClick={() => jumpTo(q.lineId, q.startMs)}
                                    className="shrink-0 rounded bg-obsidian-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-emerald-300"
                                  >
                                    {q.timestamp}
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                  </section>
                )}
              </div>
            </div>

            {meeting.notes.detailedMinutes &&
              meeting.notes.detailedMinutes.length > 0 && (
                <section className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-5">
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    Detailed Minutes (Timestamp Cited)
                  </h2>
                  <div className="space-y-2">
                    {meeting.notes.detailedMinutes.map((m, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-xl bg-obsidian-950 p-3 text-xs text-zinc-200"
                      >
                        <span>{m.text}</span>
                        {m.timestamp && (
                          <button
                            onClick={() => jumpTo(m.lineId, m.startMs)}
                            className="shrink-0 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300"
                          >
                            {m.timestamp}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
          </div>
        )}

        {/* Full Searchable Transcript */}
        <section className="rounded-2xl border border-zinc-800 bg-obsidian-900 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Full Transcript ({filteredTranscript.length} lines)
            </h2>
            <div className="relative print:hidden">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search transcript..."
                className="w-56 rounded-lg border border-zinc-800 bg-obsidian-950 py-1.5 pl-8 pr-3 text-xs text-zinc-200 placeholder-zinc-500 focus:border-emerald-500/50 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredTranscript.map((line) => (
              <div
                key={line.id}
                id={`share-line-${line.id}`}
                className={`rounded-xl border p-3.5 transition ${
                  flashedLineId === line.id
                    ? "animate-flash-highlight border-emerald-400"
                    : line.isHighlighted
                    ? "border-amber-500/35 bg-amber-500/5"
                    : "border-zinc-800/70 bg-obsidian-950"
                }`}
              >
                <div className="mb-1 flex items-center gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      line.speakerId === "speaker_2"
                        ? "text-zinc-300"
                        : "text-emerald-400"
                    }`}
                  >
                    {line.speakerLabel}
                  </span>
                  <button
                    onClick={() => jumpTo(line.id, line.startMs)}
                    className="font-mono text-[11px] text-zinc-500 hover:text-emerald-400"
                  >
                    {line.timestamp}
                  </button>
                  {line.highlightTag && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                      ★ {line.highlightTag}
                    </span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-zinc-200">
                  {line.text}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <ShareQrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        shareUrl={shareUrl}
        meetingTitle={meeting.title}
      />
    </div>
  );
}
