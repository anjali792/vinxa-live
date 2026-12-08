import Link from "next/link";
import { createRedactedMeetingForShare } from "@/lib/privacy";
import { getMeetingByShareId } from "@/lib/store";
import { SharedNotesView } from "@/components/SharedNotesView";

export const dynamic = "force-dynamic";

export default async function SharePage({
  params,
}: {
  params: Promise<{ shareId: string }>;
}) {
  const { shareId } = await params;
  const rawMeeting = getMeetingByShareId(shareId);

  if (!rawMeeting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-obsidian-950 p-6 text-center text-zinc-200">
        <h1 className="text-xl font-bold text-white">Shared Notes Not Found</h1>
        <p className="mt-2 text-sm text-zinc-400">
          This read-only link may have expired or been deleted.
        </p>
        <Link
          href="/"
          className="mt-5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-obsidian-950 hover:bg-emerald-400"
        >
          Back to Vinxa Web Studio
        </Link>
      </div>
    );
  }

  const { meeting, totalRedacted } = createRedactedMeetingForShare(rawMeeting);
  return <SharedNotesView meeting={meeting} redactedCount={totalRedacted} />;
}
