import fs from "node:fs";
import { NextResponse } from "next/server";
import { getMeetingAudioPath, saveMeetingAudio } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const arrayBuffer = await req.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length === 0) {
      return NextResponse.json({ error: "Empty audio body" }, { status: 400 });
    }
    const audioUrl = saveMeetingAudio(id, buffer);
    return NextResponse.json({ ok: true, audioUrl, bytes: buffer.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Audio upload failed" },
      { status: 500 }
    );
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const audioPath = getMeetingAudioPath(id);
  if (!audioPath) {
    return NextResponse.json({ error: "Audio not found" }, { status: 404 });
  }

  const stat = fs.statSync(audioPath);
  const fileSize = stat.size;
  const range = req.headers.get("range");

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunkSize = end - start + 1;
    const stream = fs.createReadStream(audioPath, { start, end });
    const webStream = new ReadableStream({
      start(controller) {
        stream.on("data", (chunk) => controller.enqueue(chunk));
        stream.on("end", () => controller.close());
        stream.on("error", (err) => controller.error(err));
      },
    });
    return new NextResponse(webStream, {
      status: 206,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(chunkSize),
        "Content-Type": "audio/webm",
      },
    });
  }

  const buffer = fs.readFileSync(audioPath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Length": String(fileSize),
      "Content-Type": "audio/webm",
      "Accept-Ranges": "bytes",
    },
  });
}
