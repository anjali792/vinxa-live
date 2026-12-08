"use client";

import React, { useEffect, useState } from "react";
import {
  Bookmark,
  ExternalLink,
  Radio,
  Sparkles,
  Square,
  Users,
} from "lucide-react";
import { formatDuration } from "@/lib/audio-capture";
import type { LiveRunningNotes, TranscriptLine } from "@/lib/types";

interface SyncState {
  title: string;
  isRecording: boolean;
  elapsedMs: number;
  activeSpeakerLabel: string;
  lines: TranscriptLine[];
  interimText: string;
  liveNotes?: LiveRunningNotes | null;
  shareId: string;
}

export default function FloatingCompanionPage() {
  const [state, setState] = useState<SyncState>({
    title: "Vinxa Live Companion",
    isRecording: false,
    elapsedMs: 0,
    activeSpeakerLabel: "Speaker 1",
    lines: [],
    interimText: "",
    liveNotes: null,
    shareId: "",
  });

  useEffect(() => {
    const channel = new BroadcastChannel("vinxa_live_sync");
    channel.postMessage({ type: "COMPANION_READY" });
    channel.onmessage = (ev) => {
      if (ev.data?.type === "STATE_UPDATE" && ev.data.payload) {
        setState(ev.data.payload as SyncState);
      }
    };
    return () => channel.close();
  }, []);

  const sendAction = (action: string) => {
    const channel = new BroadcastChannel("vinxa_live_sync");
    channel.postMessage({ type: "COMPANION_ACTION", action });
    channel.close();
  };

  const recentLines = state.lines.slice(-4);

  return (
    <div className="flex h-screen flex-col bg-obsidian-950 text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-800 bg-obsidian-900 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-emerald-400" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {state.title}
            </p>
            <p className="font-mono text-[10px] text-zinc-400">
              {formatDuration(state.elapsedMs)} ·{" "}
              {state.isRecording ? "LIVE" : "Standby"}
            </p>
          </div>
        </div>

        {state.shareId && (
          <a
            href={`/share/${state.shareId}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 rounded-md border border-zinc-700 bg-obsidian-950 px-2 py-1 text-[10px] text-zinc-300 hover:border-emerald-500/50"
          >
            Notes
            <ExternalLink className="h-2.5 w-2.5" />
          </a>
        )}
      </header>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {/* Live Agent Running Notes (updates every 45s) */}
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-2.5">
          <div className="mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
              <Sparkles className="h-3 w-3" />
              Live Agent Notes
            </span>
            <span className="text-[10px] text-zinc-500">45s cadence</span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-200">
            {state.liveNotes?.summary ||
              "Running notes appear automatically as conversation progresses."}
          </p>
        </div>

        {recentLines.length === 0 && !state.interimText ? (
          <div className="py-6 text-center text-xs text-zinc-500">
            Keep this floating window over Google Meet, Zoom, or Teams.
          </div>
        ) : (
          <>
            {recentLines.map((line) => (
              <div
                key={line.id}
                className="rounded-xl border border-zinc-800/80 bg-obsidian-900 p-2.5"
              >
                <div className="mb-0.5 flex items-center justify-between text-[10px]">
                  <span className="font-semibold text-emerald-400">
                    {line.speakerLabel}
                  </span>
                  <span className="font-mono text-zinc-500">
                    {line.timestamp}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-zinc-200">
                  {line.text}
                </p>
              </div>
            ))}
            {state.interimText && (
              <div className="rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/5 p-2.5">
                <p className="text-xs italic text-zinc-200">
                  {state.interimText}
                </p>
              </div>
            )}
          </>
        )}
      </div>

      <footer className="grid grid-cols-3 gap-1.5 border-t border-zinc-800 bg-obsidian-900 p-2.5">
        <button
          onClick={() => sendAction("SWITCH_SPEAKER")}
          className="flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-obsidian-950 py-2 text-[10px] font-medium text-zinc-200 hover:border-zinc-500"
        >
          <Users className="h-3 w-3 text-emerald-400" />
          <span className="truncate px-0.5">{state.activeSpeakerLabel}</span>
        </button>
        <button
          onClick={() => sendAction("PIN_HIGHLIGHT")}
          className="flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-obsidian-950 py-2 text-[10px] font-medium text-zinc-200 hover:border-zinc-500"
        >
          <Bookmark className="h-3 w-3 text-amber-400" />
          Mark
        </button>
        <button
          disabled={!state.isRecording}
          onClick={() => sendAction("STOP_RECORDING")}
          className="flex items-center justify-center gap-1 rounded-lg bg-red-500 py-2 text-[10px] font-semibold text-white hover:bg-red-400 disabled:opacity-40"
        >
          <Square className="h-3 w-3 fill-current" />
          Stop &amp; write
        </button>
      </footer>
    </div>
  );
}
