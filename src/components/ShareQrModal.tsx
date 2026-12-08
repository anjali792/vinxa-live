"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, ClipboardCopy, ExternalLink, QrCode, X } from "lucide-react";

interface ShareQrModalProps {
  open: boolean;
  onClose: () => void;
  shareUrl: string;
  meetingTitle: string;
}

export function ShareQrModal({
  open,
  onClose,
  shareUrl,
  meetingTitle,
}: ShareQrModalProps) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !shareUrl) return;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: "#f4f4f5",
        light: "#09090b",
      },
    })
      .then(setDataUrl)
      .catch(() => {});
  }, [open, shareUrl]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-zinc-800 bg-obsidian-900 p-6 text-center shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <QrCode className="h-4 w-4 text-emerald-400" />
            Jury / Team Mobile Share
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 truncate text-xs text-zinc-400">{meetingTitle}</p>

        <div className="mx-auto mb-4 flex h-56 w-56 items-center justify-center rounded-2xl border border-emerald-500/30 bg-obsidian-950 p-3">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="QR code to read-only meeting notes"
              className="h-full w-full rounded-xl"
            />
          ) : (
            <span className="text-xs text-zinc-500">Generating QR...</span>
          )}
        </div>

        <p className="mb-4 break-all rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 font-mono text-[11px] text-emerald-300">
          {shareUrl}
        </p>

        <div className="flex gap-2">
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(shareUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-semibold text-obsidian-950 hover:bg-emerald-400"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <ClipboardCopy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied!" : "Copy Link"}
          </button>
          <a
            href={shareUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-obsidian-950 px-4 py-2.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50"
          >
            Open
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
