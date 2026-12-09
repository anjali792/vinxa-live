"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Code2,
  ClipboardCopy,
  KeyRound,
  Send,
  Settings,
  Webhook,
  X,
} from "lucide-react";
import type { ApiKeysConfig, WebhookConfig, WebhookLogEntry } from "@/lib/types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  apiKeys: ApiKeysConfig;
  webhookConfig: WebhookConfig;
  customGlossary?: string;
  onSave: (
    keys: ApiKeysConfig,
    webhooks: WebhookConfig,
    glossary: string
  ) => void;
}

export function SettingsModal({
  open,
  onClose,
  apiKeys,
  webhookConfig,
  customGlossary = "Vinxa, Gnani, Velloe",
  onSave,
}: SettingsModalProps) {
  const [keys, setKeys] = useState<ApiKeysConfig>(apiKeys);
  const [webhooks, setWebhooks] = useState<WebhookConfig>(webhookConfig);
  const [glossary, setGlossary] = useState(customGlossary);
  const [logs, setLogs] = useState<WebhookLogEntry[]>([]);
  const [activeTab, setActiveTab] = useState<
    "keys" | "webhooks" | "logs" | "embed"
  >("webhooks");
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  useEffect(() => {
    setKeys(apiKeys);
    setWebhooks(webhookConfig);
    setGlossary(customGlossary);
  }, [apiKeys, webhookConfig, customGlossary, open]);

  useEffect(() => {
    if (open && activeTab === "logs") {
      fetch("/api/webhooks/dispatch")
        .then((r) => r.json())
        .then((data) => setLogs(data.logs || []))
        .catch(() => {});
    }
  }, [open, activeTab]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-800 bg-obsidian-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Settings className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">
              Integrations, Webhooks & AI Engines
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-zinc-800 px-6">
          <button
            onClick={() => setActiveTab("webhooks")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-medium transition ${
              activeTab === "webhooks"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Webhook className="h-3.5 w-3.5" />
            Jira & Azure DevOps Webhooks
          </button>
          <button
            onClick={() => setActiveTab("keys")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-medium transition ${
              activeTab === "keys"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            Optional STT & LLM Keys
          </button>
          <button
            onClick={() => setActiveTab("logs")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-medium transition ${
              activeTab === "logs"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            Delivery Logs
          </button>
          <button
            onClick={() => setActiveTab("embed")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-medium transition ${
              activeTab === "embed"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Embed in Any App
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-6">
          {activeTab === "webhooks" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 text-xs text-emerald-200">
                Leave URLs blank to test immediately with Vinxa&apos;s built-in{" "}
                <span className="font-mono font-semibold">
                  /api/webhooks/test-receiver
                </span>{" "}
                sandbox, or paste your Jira Automation / Azure DevOps Service Hook
                URL below.
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Jira Incoming Webhook URL
                </label>
                <input
                  type="url"
                  value={webhooks.jiraWebhookUrl}
                  onChange={(e) =>
                    setWebhooks({ ...webhooks, jiraWebhookUrl: e.target.value })
                  }
                  placeholder="https://automation.atlassian.com/pro/hooks/..."
                  className="w-full rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Azure DevOps Service Hook / Logic App URL
                </label>
                <input
                  type="url"
                  value={webhooks.azureDevOpsWebhookUrl}
                  onChange={(e) =>
                    setWebhooks({
                      ...webhooks,
                      azureDevOpsWebhookUrl: e.target.value,
                    })
                  }
                  placeholder="https://prod-xx.centralindia.logic.azure.com/..."
                  className="w-full rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Project / Area Key
                  </label>
                  <input
                    type="text"
                    value={webhooks.projectKey}
                    onChange={(e) =>
                      setWebhooks({ ...webhooks, projectKey: e.target.value })
                    }
                    placeholder="VINXA"
                    className="w-full rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Custom Webhook URL (Slack / n8n)
                  </label>
                  <input
                    type="url"
                    value={webhooks.customWebhookUrl}
                    onChange={(e) =>
                      setWebhooks({
                        ...webhooks,
                        customWebhookUrl: e.target.value,
                      })
                    }
                    placeholder="https://webhook.site/..."
                    className="w-full rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "keys" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5 text-xs text-zinc-400">
                Vinxa works out-of-the-box on Chrome & Edge using Web Speech API
                + built-in Smart NLP. Add optional keys below to enable{" "}
                <span className="text-zinc-200">
                  Whisper WebSocket tab-audio transcription
                </span>{" "}
                and LLM summaries. Stored only in your browser session.
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Groq API Key (Fast Whisper + Llama)
                  </label>
                  <input
                    type="password"
                    value={keys.groqApiKey || ""}
                    onChange={(e) =>
                      setKeys({ ...keys, groqApiKey: e.target.value })
                    }
                    placeholder="gsk_..."
                    className="w-full rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Gemini API Key (Summaries & Q&A)
                  </label>
                  <input
                    type="password"
                    value={keys.geminiApiKey || ""}
                    onChange={(e) =>
                      setKeys({ ...keys, geminiApiKey: e.target.value })
                    }
                    placeholder="AIza..."
                    className="w-full rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    OpenAI API Key (Whisper + GPT)
                  </label>
                  <input
                    type="password"
                    value={keys.openaiApiKey || ""}
                    onChange={(e) =>
                      setKeys({ ...keys, openaiApiKey: e.target.value })
                    }
                    placeholder="sk-..."
                    className="w-full rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Deepgram API Key (Nova-2 STT)
                  </label>
                  <input
                    type="password"
                    value={keys.deepgramApiKey || ""}
                    onChange={(e) =>
                      setKeys({ ...keys, deepgramApiKey: e.target.value })
                    }
                    placeholder="dg_..."
                    className="w-full rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Custom Vocabulary / Glossary (Cleaner Agent auto-corrects
                  names &amp; brand terms)
                </label>
                <input
                  type="text"
                  value={glossary}
                  onChange={(e) => setGlossary(e.target.value)}
                  placeholder="Vinxa, Gnani, Velloe, Razorpay, MEDDIC"
                  className="w-full rounded-lg border border-zinc-800 bg-obsidian-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {activeTab === "logs" && (
            <div className="space-y-3">
              {logs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-800 py-10 text-center text-xs text-zinc-500">
                  No webhook deliveries recorded yet. Send an action item to Jira
                  or Azure DevOps to inspect live payloads here.
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                            log.ok
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-red-500/15 text-red-300"
                          }`}
                        >
                          {log.provider} · {log.statusCode}
                        </span>
                        <span className="font-medium text-zinc-200">
                          {log.actionItemTitle}
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-500">
                        {new Date(log.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <pre className="mt-2 max-h-28 overflow-auto rounded-lg bg-black/50 p-2 font-mono text-[11px] text-zinc-400">
                      {JSON.stringify(log.payload, null, 2)}
                    </pre>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "embed" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5 text-xs text-zinc-300">
                Add Vinxa Web directly inside your own web app, CRM, LMS, or
                custom meeting client using this compact iframe widget (with mic
                & tab-capture permissions enabled).
              </div>
              <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5 font-mono text-[11px] text-emerald-300">
                {`<iframe\n  src="${
                  typeof window !== "undefined"
                    ? window.location.origin
                    : "http://localhost:3000"
                }/embed"\n  allow="microphone; display-capture; clipboard-write"\n  style="width:100%;height:560px;border:1px solid #27272a;border-radius:16px;"\n></iframe>`}
              </pre>
              <button
                onClick={async () => {
                  const origin =
                    typeof window !== "undefined"
                      ? window.location.origin
                      : "http://localhost:3000";
                  const snippet = `<iframe src="${origin}/embed" allow="microphone; display-capture; clipboard-write" style="width:100%;height:560px;border:1px solid #27272a;border-radius:16px;"></iframe>`;
                  await navigator.clipboard.writeText(snippet);
                  setCopiedEmbed(true);
                  setTimeout(() => setCopiedEmbed(false), 2000);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
              >
                {copiedEmbed ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5" />
                )}
                {copiedEmbed ? "Copied Embed Snippet" : "Copy Iframe Snippet"}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-zinc-800 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onSave(keys, webhooks, glossary);
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-obsidian-950 hover:bg-emerald-400"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Save Configuration
          </button>
        </div>
      </div>
    </div>
  );
}
