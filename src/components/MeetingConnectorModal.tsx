"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Headphones,
  Link2,
  Mic,
  Monitor,
  PictureInPicture2,
  Video,
  X,
} from "lucide-react";
import { listAudioInputDevices } from "@/lib/audio-capture";
import type { AudioSourceMode } from "@/lib/types";

export interface MeetingPreset {
  id: "meet" | "zoom_web" | "teams" | "discord" | "desktop";
  name: string;
  subtitle: string;
  defaultMode: AudioSourceMode;
  preferScreenAudio: boolean;
  sampleUrl: string;
}

const PRESETS: MeetingPreset[] = [
  {
    id: "meet",
    name: "Google Meet",
    subtitle: "Browser tab + your mic",
    defaultMode: "both",
    preferScreenAudio: false,
    sampleUrl: "https://meet.google.com/",
  },
  {
    id: "zoom_web",
    name: "Zoom (Web / App)",
    subtitle: "Tab or desktop system audio",
    defaultMode: "both",
    preferScreenAudio: true,
    sampleUrl: "https://zoom.us/join",
  },
  {
    id: "teams",
    name: "Microsoft Teams",
    subtitle: "Tab or desktop system audio",
    defaultMode: "both",
    preferScreenAudio: true,
    sampleUrl: "https://teams.microsoft.com/",
  },
  {
    id: "discord",
    name: "Discord / Slack Huddle",
    subtitle: "Tab or system audio + mic",
    defaultMode: "both",
    preferScreenAudio: false,
    sampleUrl: "https://discord.com/app",
  },
  {
    id: "desktop",
    name: "Any Desktop App",
    subtitle: "Entire screen system audio",
    defaultMode: "both",
    preferScreenAudio: true,
    sampleUrl: "",
  },
];

function detectPlatform(url: string): MeetingPreset["id"] | null {
  const lower = url.toLowerCase();
  if (lower.includes("meet.google.com")) return "meet";
  if (lower.includes("zoom.us")) return "zoom_web";
  if (lower.includes("teams.microsoft.com") || lower.includes("teams.live.com"))
    return "teams";
  if (lower.includes("discord.com") || lower.includes("slack.com"))
    return "discord";
  return null;
}

interface MeetingConnectorModalProps {
  open: boolean;
  onClose: () => void;
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  onConnectAndStart: (opts: {
    title: string;
    sourceMode: AudioSourceMode;
    preferScreenAudio: boolean;
    meetingUrl?: string;
    openFloatingOverlay: boolean;
    deviceId: string;
  }) => void;
}

export function MeetingConnectorModal({
  open,
  onClose,
  selectedDeviceId,
  onSelectDevice,
  onConnectAndStart,
}: MeetingConnectorModalProps) {
  const [selectedPreset, setSelectedPreset] =
    useState<MeetingPreset["id"]>("meet");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [devices, setDevices] = useState<
    Array<{ deviceId: string; label: string }>
  >([]);
  const [openOverlay, setOpenOverlay] = useState(true);

  useEffect(() => {
    if (!open) return;
    listAudioInputDevices().then(setDevices);
  }, [open]);

  if (!open) return null;

  const preset =
    PRESETS.find((p) => p.id === selectedPreset) || PRESETS[0];

  const handleUrlChange = (val: string) => {
    setMeetingUrl(val);
    const detected = detectPlatform(val);
    if (detected) setSelectedPreset(detected);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-800 bg-obsidian-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Video className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Connect to Any Meeting App
              </h2>
              <p className="text-[11px] text-zinc-400">
                No bot needed — captures Google Meet, Zoom, Teams, or any call
                from Chrome/Edge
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

        <div className="space-y-5 p-6">
          {/* Platform Tiles */}
          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              1. Choose Meeting App
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PRESETS.map((p) => {
                const active = p.id === selectedPreset;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPreset(p.id)}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-emerald-500/60 bg-emerald-500/10"
                        : "border-zinc-800 bg-obsidian-950 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-100">
                        {p.name}
                      </span>
                      {active && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                    </div>
                    <p className="mt-1 text-[10px] text-zinc-400">
                      {p.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Meeting Link */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              <Link2 className="h-3.5 w-3.5" />
              2. Paste Meeting Link (Optional — opens call in new tab)
            </label>
            <input
              type="url"
              value={meetingUrl}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder={preset.sampleUrl || "https://meet.google.com/xxx-xxxx-xxx"}
              className="w-full rounded-xl border border-zinc-800 bg-obsidian-950 px-3.5 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Microphone / Virtual Audio Device */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                <Mic className="h-3.5 w-3.5" />
                Input Mic / Audio Device
              </label>
              <select
                value={selectedDeviceId}
                onChange={(e) => onSelectDevice(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-obsidian-950 px-3 py-2 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Default System Microphone</option>
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-800 bg-obsidian-950 px-3 py-2 text-xs text-zinc-200 hover:border-zinc-700">
                <input
                  type="checkbox"
                  checked={openOverlay}
                  onChange={(e) => setOpenOverlay(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-700 accent-emerald-500"
                />
                <PictureInPicture2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>Open Floating Mini-Overlay</span>
              </label>
            </div>
          </div>

          {/* Quick Picker Guide */}
          <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5 text-xs text-zinc-400">
            <div className="flex items-start gap-2.5">
              {preset.preferScreenAudio ? (
                <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <div>
                <p className="font-medium text-zinc-200">
                  How Chrome/Edge captures {preset.name}:
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed">
                  {preset.preferScreenAudio
                    ? 'When the picker opens, select "Entire Screen" (for desktop Zoom/Teams) or the meeting tab, and make sure "Also share system/tab audio" is checked.'
                    : 'When the picker opens, pick your Google Meet / Discord browser tab and make sure "Also share tab audio" is checked.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2">
            {meetingUrl.trim() && (
              <a
                href={meetingUrl.trim()}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-obsidian-950 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
              >
                Open Link Only
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <button
              onClick={() => {
                if (meetingUrl.trim()) {
                  window.open(meetingUrl.trim(), "_blank", "noopener,noreferrer");
                }
                onConnectAndStart({
                  title: `${preset.name} · ${new Date().toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`,
                  sourceMode: preset.defaultMode,
                  preferScreenAudio: preset.preferScreenAudio,
                  meetingUrl: meetingUrl.trim() || undefined,
                  openFloatingOverlay: openOverlay,
                  deviceId: selectedDeviceId,
                });
                onClose();
              }}
              className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <span className="h-2 w-2 rounded-full bg-red-600" />
              {meetingUrl.trim()
                ? "Open Call & Start Recording"
                : "Select Call Tab/Screen & Record"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
