import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { readMeetings, upsertMeeting } from "@/lib/store";
import type { Meeting } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const meetings = readMeetings();
  return NextResponse.json({ meetings });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<Meeting>;
    const id = body.id || `mtg-${crypto.randomBytes(4).toString("hex")}`;
    const shareId = body.shareId || crypto.randomBytes(5).toString("hex");

    const meeting: Meeting = {
      id,
      shareId,
      title: body.title?.trim() || "Untitled Meeting",
      createdAt: body.createdAt || new Date().toISOString(),
      endedAt: body.endedAt || new Date().toISOString(),
      durationMs: body.durationMs || 0,
      sourceMode: body.sourceMode || "mic",
      language: body.language || "en-US",
      speakers: body.speakers || {
        speaker_1: "Speaker 1",
        speaker_2: "Speaker 2",
      },
      transcript: body.transcript || [],
      highlights: body.highlights || [],
      notes: body.notes || null,
      hasAudio: body.hasAudio,
      audioUrl: body.audioUrl,
    };

    const saved = upsertMeeting(meeting);
    return NextResponse.json({ meeting: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save meeting" },
      { status: 400 }
    );
  }
}
