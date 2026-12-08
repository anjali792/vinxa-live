import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const payload = await req.json();
    const isJira = Boolean(payload?.fields?.issuetype);
    const isAzure = Boolean(payload?.resource?.workItemType);
    const externalKey = isJira
      ? `VINXA-${Math.floor(100 + Math.random() * 899)}`
      : isAzure
      ? `ADO-${Math.floor(1000 + Math.random() * 8999)}`
      : `WH-${Math.floor(100 + Math.random() * 899)}`;

    return NextResponse.json({
      accepted: true,
      mode: "vinxa-local-webhook-inspector",
      externalKey,
      receivedAt: new Date().toISOString(),
      summary:
        payload?.fields?.summary ||
        payload?.resource?.fields?.["System.Title"] ||
        payload?.actionItem?.title ||
        "Received",
    });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
