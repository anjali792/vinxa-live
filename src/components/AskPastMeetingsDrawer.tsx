"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bot,
  Loader2,
  MessageSquareText,
  Sparkles,
  X,
} from "lucide-react";
import type { ApiKeysConfig, QAResponse } from "@/lib/types";

interface AskPastMeetingsDrawerProps {
  open: boolean;
  onClose: () => void;
  apiKeys: ApiKeysConfig;
  initialQuestion?: string;
  onSelectMeeting: (meetingId: string, lineId?: string) => void;
}

const AGENT_CHIPS = [
  "@actions",
  "@decisions",
  "@risks",
  "@privacy",
];

const SAMPLE_QUESTIONS = [
  "@actions what did Rahul commit to?",
  "@decisions what did we decide on pricing?",
  "@risks what is slipping the mobile release?",
  "@privacy show redaction status",
];

export function AskPastMeetingsDrawer({
  open,
  onClose,
  apiKeys,
  initialQuestion,
  onSelectMeeting,
}: AskPastMeetingsDrawerProps) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QAResponse | null>(null);

  useEffect(() => {
    if (open && initialQuestion) {
      setQuestion(initialQuestion);
      runQuery(initialQuestion);
    }
  }, [open, initialQuestion]);

  if (!open) return null;

  async function runQuery(q: string) {
    if (!q.trim()) return;
    setQuestion(q);
    setLoading(true);
    try {
      const res = await fetch("/api/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, apiKeys }),
      });
      const data = (await res.json()) as QAResponse;
      setResult(data);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-zinc-800 bg-obsidian-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Helper Agent · Ask Any Specialist
              </h2>
              <p className="text-xs text-zinc-400">
                Type <span className="font-mono text-emerald-400">@</span> to
                call <span className="font-mono">@actions</span>,{" "}
                <span className="font-mono">@decisions</span>, or{" "}
                <span className="font-mono">@risks</span> directly
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runQuery(question);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder='e.g. "@actions what did Rahul commit to?"'
              className="flex-1 rounded-xl border border-zinc-800 bg-obsidian-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-obsidian-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Ask"
              )}
            </button>
          </form>

          {/* Direct @agent mention buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Call agent:
            </span>
            {AGENT_CHIPS.map((chip) => (
              <button
                key={chip}
                onClick={() =>
                  setQuestion((prev) =>
                    prev.startsWith("@")
                      ? prev.replace(/^@\w+\s*/, `${chip} `)
                      : `${chip} ${prev}`.trim() + " "
                  )
                }
                className="rounded-lg border border-zinc-800 bg-obsidian-950 px-2.5 py-1 font-mono text-[11px] text-emerald-400 hover:border-emerald-500/40"
              >
                {chip}
              </button>
            ))}
          </div>

          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Try asking
            </p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => runQuery(q)}
                  className="rounded-full border border-zinc-800 bg-obsidian-950 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-emerald-500/50 hover:text-emerald-300"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {result && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <Bot className="h-3.5 w-3.5" />
                    {result.provider}
                  </span>
                  {result.agentUsed && (
                    <span className="rounded bg-obsidian-950 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                      {result.agentUsed}
                    </span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-zinc-100">
                  {result.answer}
                </p>
              </div>

              {result.citations.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Exact Timestamp Citations ({result.citations.length})
                  </p>
                  {result.citations.map((c, idx) => (
                    <button
                      key={`${c.meetingId}-${c.lineId}-${idx}`}
                      onClick={() => {
                        onSelectMeeting(c.meetingId, c.lineId);
                        onClose();
                      }}
                      className="group w-full rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5 text-left transition hover:border-emerald-500/50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-200 group-hover:text-emerald-300">
                          {c.meetingTitle}
                        </span>
                        <span className="flex items-center gap-1 font-mono text-[11px] text-emerald-400">
                          {c.timestamp}
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-zinc-400">
                        <span className="font-medium text-zinc-300">
                          {c.speakerLabel}:
                        </span>{" "}
                        &ldquo;{c.snippet}&rdquo;
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
