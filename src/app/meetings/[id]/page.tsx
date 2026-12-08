import { LiveStudio } from "@/components/LiveStudio";

export default async function MeetingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LiveStudio initialMeetingId={id} />;
}
