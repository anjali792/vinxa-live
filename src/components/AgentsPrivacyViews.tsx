"use client";

import React from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  EyeOff,
  FileText,
  KeyRound,
  ListChecks,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Users,
  Wand2,
} from "lucide-react";
import type { Meeting } from "@/lib/types";

const SPECIALIST_AGENTS = [
  {
    name: "Summary Agent",
    role: "Synthesizes executive overview with grounded citations",
    icon: FileText,
  },
  {
    name: "Speakers Agent",
    role: "Tracks attendees, turn share & speaking pace",
    icon: Users,
  },
  {
    name: "Decisions Agent",
    role: "Extracts finalized decisions with exact timestamps",
    icon: CheckCircle2,
  },
  {
    name: "Actions Agent",
    role: "Builds Task / Owner / Due / Timestamp action table",
    icon: ListChecks,
  },
  {
    name: "Topics & Agenda Agent",
    role: "Reconstructs agenda as discussed & detailed minutes",
    icon: Tag,
  },
  {
    name: "Risks & Questions Agent",
    role: "Surfaces blockers, slip risks & unresolved questions",
    icon: AlertTriangle,
  },
  {
    name: "Privacy Agent",
    role: "Redacts phone numbers, emails & secrets on share links",
    icon: EyeOff,
  },
];

export function AgentsOverviewModal({
  open,
  onClose,
  onOpenQa,
}: {
  open: boolean;
  onClose: () => void;
  onOpenQa: (prefill?: string) => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-zinc-800 bg-obsidian-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Bot className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Eight Specialist AI Agents
              </h2>
              <p className="text-[11px] text-zinc-400">
                Cleaner runs first, then seven specialists run in parallel —
                citing exact timestamps and never guessing.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-3 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Close
          </button>
        </div>

        <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
          {/* Stage 1: Cleaner */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Wand2 className="h-4 w-4 text-emerald-400" />
                <div>
                  <p className="text-xs font-semibold text-white">
                    Stage 1 · Cleaner Agent
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Fixes transcription slips, removes fillers, and normalizes
                    speaker attribution before synthesis.
                  </p>
                </div>
              </div>
              <span className="rounded-md border border-emerald-500/30 bg-obsidian-950 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                Runs First
              </span>
            </div>
          </div>

          {/* Stage 2: 7 Parallel Agents */}
          <div>
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Stage 2 · Seven Parallel Specialists
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SPECIALIST_AGENTS.map((agent) => {
                const Icon = agent.icon;
                return (
                  <div
                    key={agent.name}
                    className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5"
                  >
                    <div className="mt-0.5 rounded-lg border border-zinc-800 bg-obsidian-900 p-2 text-emerald-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-zinc-100">
                        {agent.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        {agent.role}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-4">
            <div className="text-xs text-zinc-300">
              <span className="font-semibold text-white">
                Direct `@agent` Q&A:
              </span>{" "}
              Call any agent directly using{" "}
              <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-emerald-300">
                @actions
              </code>{" "}
              <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-emerald-300">
                @decisions
              </code>{" "}
              <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-emerald-300">
                @risks
              </code>
            </div>
            <button
              onClick={() => {
                onClose();
                onOpenQa("@actions what did Rahul commit to?");
              }}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Try @actions Agent
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PrivacyDashboardModal({
  open,
  onClose,
  activeMeeting,
  meetings,
  onDeleteAllMeetings,
}: {
  open: boolean;
  onClose: () => void;
  activeMeeting: Meeting;
  meetings: Meeting[];
  onDeleteAllMeetings: () => void;
}) {
  if (!open) return null;

  const totalRedacted = meetings.reduce(
    (sum, m) => sum + (m.notes?.privacyRedactions || 0),
    0
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-800 bg-obsidian-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Private by Design · Trust & Redaction
              </h2>
              <p className="text-[11px] text-zinc-400">
                Consent-first capture, zero bot intrusion, automatic PII
                redaction
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-3 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Close
          </button>
        </div>

        <div className="space-y-3 p-6 text-xs">
          <div className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-zinc-100">
                Consent before recording
              </p>
              <p className="mt-0.5 text-zinc-400">
                {activeMeeting.consentGivenAt
                  ? `Confirmed on ${new Date(
                      activeMeeting.consentGivenAt
                    ).toLocaleString()}`
                  : "Live recording requires explicit participant consent confirmation."}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-zinc-100">
                API keys stay protected
              </p>
              <p className="mt-0.5 text-zinc-400">
                Server environment keys never leave the backend; shared read-only
                links receive zero secrets or credentials.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5">
            <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-zinc-100">
                Sensitive data automatically redacted on share links
              </p>
              <p className="mt-0.5 text-zinc-400">
                Privacy Agent masks phone numbers, emails, passwords, OTPs, and
                API tokens as{" "}
                <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200">
                  [REDACTED]
                </code>{" "}
                across every{" "}
                <span className="font-mono text-zinc-300">/share/*</span> link (
                {totalRedacted} item(s) protected across saved calls).
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/5 p-3.5">
            <div className="flex items-start gap-3">
              <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div>
                <p className="font-semibold text-zinc-100">
                  Delete really means delete
                </p>
                <p className="mt-0.5 text-zinc-400">
                  Removes transcript, notes, and `.webm` audio files from disk.
                </p>
              </div>
            </div>
            <button
              onClick={onDeleteAllMeetings}
              className="shrink-0 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-500/25"
            >
              Delete All ({meetings.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
