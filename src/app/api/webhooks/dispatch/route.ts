import { NextResponse } from "next/server";
import crypto from "node:crypto";
import {
  appendWebhookLog,
  getMeetingById,
  readWebhookLogs,
  upsertMeeting,
} from "@/lib/store";
import type { ActionItem, WebhookLogEntry } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ logs: readWebhookLogs() });
}

function buildProviderPayload(
  provider: "jira" | "azure_devops" | "linear" | "notion" | "webhook",
  item: ActionItem,
  meetingTitle: string,
  shareUrl: string,
  projectKey: string
): Record<string, unknown> {
  if (provider === "linear") {
    return {
      event: "vinxa.linear.issue.create",
      teamKey: projectKey || "VINXA",
      title: item.title,
      description: `Captured by Vinxa Live in "${meetingTitle}".\nOwner: ${item.assignee}\nDue: ${item.due || "Unspecified"}\nNotes: ${shareUrl}`,
      priority: item.priority === "High" ? 1 : item.priority === "Medium" ? 2 : 3,
      labels: ["vinxa-live", "meeting-action"],
    };
  }

  if (provider === "notion") {
    return {
      event: "vinxa.notion.page.create",
      properties: {
        Name: { title: [{ text: { content: item.title } }] },
        Owner: { rich_text: [{ text: { content: item.assignee } }] },
        Priority: { select: { name: item.priority } },
        Meeting: { rich_text: [{ text: { content: meetingTitle } }] },
        NotesURL: { url: shareUrl || null },
      },
    };
  }

  if (provider === "jira") {
    return {
      event: "vinxa.action_item.created",
      fields: {
        project: { key: projectKey || "VINXA" },
        summary: item.title,
        description: `Action item captured by Vinxa Web during "${meetingTitle}".\nAssignee: ${item.assignee}\nPriority: ${item.priority}\nDue: ${item.due || "Unspecified"}\nShared Notes: ${shareUrl}`,
        issuetype: { name: "Task" },
        priority: { name: item.priority },
        labels: ["vinxa-web", "meeting-action"],
      },
      metadata: {
        assigneeName: item.assignee,
        meetingTitle,
        shareUrl,
      },
    };
  }

  if (provider === "azure_devops") {
    return {
      eventType: "workitem.created",
      publisherId: "vinxa-web",
      resource: {
        workItemType: "Task",
        fields: {
          "System.AreaPath": projectKey || "Vinxa",
          "System.Title": item.title,
          "System.AssignedTo": item.assignee,
          "Microsoft.VSTS.Common.Priority":
            item.priority === "High" ? 1 : item.priority === "Medium" ? 2 : 3,
          "System.Description": `Captured in "${meetingTitle}". Due: ${
            item.due || "Unspecified"
          }. Notes: ${shareUrl}`,
          "System.Tags": "vinxa-web; meeting-notes",
        },
      },
    };
  }

  return {
    source: "vinxa-web",
    event: "action_item.dispatched",
    meetingTitle,
    shareUrl,
    actionItem: item,
    timestamp: new Date().toISOString(),
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      provider: "jira" | "azure_devops" | "linear" | "notion" | "webhook";
      webhookUrl?: string;
      projectKey?: string;
      meetingId?: string;
      meetingTitle?: string;
      shareUrl?: string;
      actionItems: ActionItem[];
    };

    const origin = new URL(req.url).origin;
    const defaultFallback = `${origin}/api/webhooks/test-receiver`;
    const envUrl =
      body.provider === "jira"
        ? process.env.JIRA_WEBHOOK_URL
        : body.provider === "azure_devops"
        ? process.env.AZURE_DEVOPS_WEBHOOK_URL
        : process.env.CUSTOM_WEBHOOK_URL;

    const targetUrl = body.webhookUrl?.trim() || envUrl || defaultFallback;
    const results: WebhookLogEntry[] = [];

    const meeting = body.meetingId ? getMeetingById(body.meetingId) : undefined;

    for (const item of body.actionItems || []) {
      const payload = buildProviderPayload(
        body.provider,
        item,
        body.meetingTitle || meeting?.title || "Vinxa Meeting",
        body.shareUrl || "",
        body.projectKey || "VINXA"
      );

      let statusCode = 0;
      let ok = false;
      let responsePreview = "";

      try {
        const res = await fetch(targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        statusCode = res.status;
        ok = res.ok;
        responsePreview = (await res.text()).slice(0, 300);
      } catch (err) {
        statusCode = 502;
        ok = false;
        responsePreview =
          err instanceof Error ? err.message : "Network dispatch failed";
      }

      const logEntry: WebhookLogEntry = {
        id: crypto.randomUUID(),
        provider: body.provider,
        url: targetUrl,
        actionItemTitle: item.title,
        statusCode,
        ok,
        payload,
        responsePreview,
        createdAt: new Date().toISOString(),
      };
      appendWebhookLog(logEntry);
      results.push(logEntry);

      if (meeting?.notes) {
        const targetItem = meeting.notes.actionItems.find(
          (a) => a.id === item.id
        );
        if (targetItem) {
          targetItem.dispatchedTo = targetItem.dispatchedTo || [];
          targetItem.dispatchedTo.push({
            provider: body.provider,
            status: ok ? "sent" : "failed",
            sentAt: new Date().toISOString(),
            targetUrl,
          });
        }
      }
    }

    if (meeting) {
      upsertMeeting(meeting);
    }

    return NextResponse.json({ results, meeting });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook dispatch failed" },
      { status: 500 }
    );
  }
}
