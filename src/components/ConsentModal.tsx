"use client";

import React from "react";
import { ShieldCheck, X } from "lucide-react";

interface ConsentModalProps {
  open: boolean;
  meetingTitle: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConsentModal({
  open,
  meetingTitle,
  onCancel,
  onConfirm,
}: ConsentModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-800 bg-obsidian-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Everyone agreed to record?
              </h2>
              <p className="text-xs text-zinc-400">{meetingTitle}</p>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-5 space-y-2 rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5 text-xs text-zinc-300">
          <p>
            • Recording starts only after participant consent is confirmed.
          </p>
          <p>
            • No bot joins the call — audio stays in your browser session.
          </p>
          <p>
            • Phone numbers, emails, and passwords are automatically redacted on
            every shared link.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            onClick={onCancel}
            className="rounded-xl border border-zinc-700 bg-obsidian-950 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            Everyone agreed, start
          </button>
        </div>
      </div>
    </div>
  );
}
