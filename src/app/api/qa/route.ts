import { NextResponse } from "next/server";
import { answerPastMeetingsQuestion } from "@/lib/nlp";
import { readMeetings } from "@/lib/store";
import type { ApiKeysConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      question: string;
      apiKeys?: ApiKeysConfig;
    };
    if (!body.question?.trim()) {
      return NextResponse.json(
        { error: "Question is required" },
        { status: 400 }
      );
    }

    const meetings = readMeetings();
    const result = await answerPastMeetingsQuestion(
      body.question.trim(),
      meetings,
      body.apiKeys
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Q&A failed" },
      { status: 500 }
    );
  }
}
