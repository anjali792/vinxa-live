import { NextResponse } from "next/server";
import { deleteMeeting, getMeetingById, upsertMeeting } from "@/lib/store";
import type { Meeting } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const meeting = getMeetingById(id);
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  return NextResponse.json({ meeting });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = getMeetingById(id);
  if (!existing) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  try {
    const patch = (await req.json()) as Partial<Meeting>;
    const updated: Meeting = {
      ...existing,
      ...patch,
      id: existing.id,
      shareId: existing.shareId,
    };
    const saved = upsertMeeting(updated);
    return NextResponse.json({ meeting: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = deleteMeeting(id);
  if (!deleted) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
