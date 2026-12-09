import { NextResponse } from "next/server";
import { generateMeetingNotes } from "@/lib/nlp";
import { getMeetingById, upsertMeeting } from "@/lib/store";
import type {
  ApiKeysConfig,
  MeetingTemplateId,
  TranscriptLine,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      meetingId?: string;
      title?: string;
      transcript: TranscriptLine[];
      apiKeys?: ApiKeysConfig;
      templateId?: MeetingTemplateId;
      customGlossary?: string;
    };

    const notes = await generateMeetingNotes(
      body.transcript || [],
      body.title || "Meeting Notes",
      body.apiKeys,
      body.templateId || "general",
      body.customGlossary
    );

    if (body.meetingId) {
      const existing = getMeetingById(body.meetingId);
      if (existing) {
        upsertMeeting({
          ...existing,
          templateId: body.templateId || existing.templateId,
          notes,
        });
      }
    }

    return NextResponse.json({ notes });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Summarization failed" },
      { status: 500 }
    );
  }
}
