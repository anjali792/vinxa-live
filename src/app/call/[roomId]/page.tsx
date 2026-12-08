import { LiveStudio } from "@/components/LiveStudio";

export default async function CallRoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  return <LiveStudio initialRoomId={roomId} />;
}
