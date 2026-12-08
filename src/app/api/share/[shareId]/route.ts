import { NextResponse } from "next/server";
import { createRedactedMeetingForShare } from "@/lib/privacy";
import { getMeetingByShareId } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await context.params;
  const rawMeeting = getMeetingByShareId(shareId);
  if (!rawMeeting) {
    return NextResponse.json(
      { error: "Shared notes not found" },
      { status: 404 }
    );
  }
  const { meeting } = createRedactedMeetingForShare(rawMeeting);
  return NextResponse.json({ meeting });
}
