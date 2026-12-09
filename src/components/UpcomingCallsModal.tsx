"use client";

import React, { useState } from "react";
import {
  CalendarClock,
  PhoneCall,
  Plus,
  Video,
  X,
} from "lucide-react";
import type { MeetingTemplateId, ScheduledCall } from "@/lib/types";

const INITIAL_CALLS: ScheduledCall[] = [
  {
    id: "cal-1",
    title: "Enterprise Discovery · FinTech India",
    timeLabel: "In 10 mins",
    platform: "Vinxa Call",
    urlOrRoom: "sales-fintech",
    templateId: "sales",
  },
  {
    id: "cal-2",
    title: "Daily Engineering Standup",
    timeLabel: "11:30 AM",
    platform: "Google Meet",
    urlOrRoom: "https://meet.google.com/",
    templateId: "standup",
  },
  {
    id: "cal-3",
    title: "Frontend Candidate Round 2",
    timeLabel: "2:00 PM",
    platform: "Zoom",
    urlOrRoom: "https://zoom.us/join",
    templateId: "interview",
  },
];

interface UpcomingCallsModalProps {
  open: boolean;
  onClose: () => void;
  onLaunchCall: (call: ScheduledCall) => void;
}

export function UpcomingCallsModal({
  open,
  onClose,
  onLaunchCall,
}: UpcomingCallsModalProps) {
  const [calls, setCalls] = useState<ScheduledCall[]>(INITIAL_CALLS);
  const [title, setTitle] = useState("");
  const [platform, setPlatform] =
    useState<ScheduledCall["platform"]>("Vinxa Call");
  const [urlOrRoom, setUrlOrRoom] = useState("");
  const [templateId, setTemplateId] = useState<MeetingTemplateId>("general");

  if (!open) return null;

  const addCall = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: ScheduledCall = {
      id: `cal-${Date.now()}`,
      title: title.trim(),
      timeLabel: "Scheduled",
      platform,
      urlOrRoom:
        urlOrRoom.trim() ||
        (platform === "Vinxa Call"
          ? Math.random().toString(36).slice(2, 8)
          : ""),
      templateId,
    };
    setCalls((prev) => [item, ...prev]);
    setTitle("");
    setUrlOrRoom("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-800 bg-obsidian-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Today&apos;s Calls &amp; Smart Templates
              </h2>
              <p className="text-[11px] text-zinc-400">
                1-click join &amp; record back-to-back calls with pre-selected
                AI note templates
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

        <div className="max-h-[68vh] space-y-5 overflow-y-auto p-6">
          <form
            onSubmit={addCall}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5 sm:grid-cols-12"
          >
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New call title (e.g. Q4 Board Review)"
              className="rounded-lg border border-zinc-800 bg-obsidian-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none sm:col-span-4"
            />
            <select
              value={platform}
              onChange={(e) =>
                setPlatform(e.target.value as ScheduledCall["platform"])
              }
              className="rounded-lg border border-zinc-800 bg-obsidian-900 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none sm:col-span-3"
            >
              <option value="Vinxa Call">Vinxa Call</option>
              <option value="Google Meet">Google Meet</option>
              <option value="Zoom">Zoom</option>
              <option value="MS Teams">MS Teams</option>
            </select>
            <select
              value={templateId}
              onChange={(e) =>
                setTemplateId(e.target.value as MeetingTemplateId)
              }
              className="rounded-lg border border-zinc-800 bg-obsidian-900 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none sm:col-span-3"
            >
              <option value="general">General Sync</option>
              <option value="sales">Sales (MEDDIC)</option>
              <option value="standup">Tech Standup</option>
              <option value="interview">Interview</option>
              <option value="one_on_one">1-on-1</option>
            </select>
            <button
              type="submit"
              className="flex items-center justify-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="space-y-2.5">
            {calls.map((call) => (
              <div
                key={call.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                      {call.timeLabel}
                    </span>
                    <span className="text-xs font-semibold text-white">
                      {call.title}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-zinc-400">
                    <span>{call.platform}</span>
                    <span>·</span>
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                      Template: {call.templateId.toUpperCase()}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    onLaunchCall(call);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                >
                  {call.platform === "Vinxa Call" ? (
                    <PhoneCall className="h-3.5 w-3.5" />
                  ) : (
                    <Video className="h-3.5 w-3.5" />
                  )}
                  Join &amp; Record
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
