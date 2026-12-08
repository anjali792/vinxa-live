import { NextResponse } from "next/server";
import { generateLiveRunningNotes } from "@/lib/nlp";
import type { TranscriptLine } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      title?: string;
      transcript: TranscriptLine[];
    };
    const liveNotes = generateLiveRunningNotes(
      body.transcript || [],
      body.title || "Live Meeting"
    );
    return NextResponse.json({ liveNotes });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Live notes generation failed",
      },
      { status: 500 }
    );
  }
}
