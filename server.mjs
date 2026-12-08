import http from "node:http";
import { parse } from "node:url";
import next from "next";
import { WebSocketServer } from "ws";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

async function transcribeChunkWithCloud({
  buffer,
  mimeType,
  language,
  apiKeys,
}) {
  const groqKey = apiKeys?.groqApiKey || process.env.GROQ_API_KEY;
  const openaiKey = apiKeys?.openaiApiKey || process.env.OPENAI_API_KEY;
  const deepgramKey = apiKeys?.deepgramApiKey || process.env.DEEPGRAM_API_KEY;
  const started = Date.now();

  if (groqKey || openaiKey) {
    const isGroq = Boolean(groqKey);
    const endpoint = isGroq
      ? "https://api.groq.com/openai/v1/audio/transcriptions"
      : "https://api.openai.com/v1/audio/transcriptions";
    const model = isGroq ? "whisper-large-v3-turbo" : "whisper-1";
    const ext = mimeType?.includes("mp4") ? "mp4" : "webm";

    const form = new FormData();
    form.append(
      "file",
      new Blob([buffer], { type: mimeType || "audio/webm" }),
      `chunk.${ext}`
    );
    form.append("model", model);
    form.append("response_format", "json");
    if (language && language !== "auto") {
      form.append("language", language.split("-")[0]);
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqKey || openaiKey}`,
      },
      body: form,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Whisper STT failed (${res.status}): ${errText}`);
    }

    const data = await res.json();
    return {
      text: (data.text || "").trim(),
      latencyMs: Date.now() - started,
      engine: isGroq ? "groq-whisper-ws" : "openai-whisper-ws",
    };
  }

  if (deepgramKey) {
    const langParam =
      language && language !== "auto"
        ? `&language=${encodeURIComponent(language)}`
        : "&detect_language=true";
    const res = await fetch(
      `https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true${langParam}`,
      {
        method: "POST",
        headers: {
          Authorization: `Token ${deepgramKey}`,
          "Content-Type": mimeType || "audio/webm",
        },
        body: buffer,
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Deepgram STT failed (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const transcript =
      data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || "";
    return {
      text: transcript.trim(),
      latencyMs: Date.now() - started,
      engine: "deepgram-nova2-ws",
    };
  }

  return null;
}

app.prepare().then(() => {
  const server = http.createServer((req, res) => {
    const parsedUrl = parse(req.url || "/", true);
    handle(req, res, parsedUrl);
  });

  const wss = new WebSocketServer({ noServer: true });
  const upgradeHandler = app.getUpgradeHandler();
  const rooms = new Map(); // roomId -> Map<peerId, { ws, displayName }>

  function leaveCurrentRoom(roomId, peerId) {
    if (!roomId || !peerId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    room.delete(peerId);
    for (const [, peer] of room.entries()) {
      if (peer.ws.readyState === 1) {
        peer.ws.send(JSON.stringify({ type: "peer_left", peerId }));
      }
    }
    if (room.size === 0) rooms.delete(roomId);
  }

  server.on("upgrade", (req, socket, head) => {
    const { pathname } = parse(req.url || "/", true);
    if (pathname === "/ws") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    } else {
      upgradeHandler(req, socket, head);
    }
  });

  wss.on("connection", (ws) => {
    let sessionMeta = {
      meetingId: "unknown",
      language: "en-US",
      apiKeys: {},
    };
    let joinedRoomId = null;
    let joinedPeerId = null;

    ws.send(
      JSON.stringify({
        type: "connected",
        serverTime: new Date().toISOString(),
        cloudSttAvailable: Boolean(
          process.env.GROQ_API_KEY ||
            process.env.OPENAI_API_KEY ||
            process.env.DEEPGRAM_API_KEY
        ),
      })
    );

    ws.on("message", async (raw, isBinary) => {
      try {
        if (isBinary) {
          // Heartbeat / raw binary ack for throughput telemetry
          ws.send(
            JSON.stringify({
              type: "binary_ack",
              bytes: raw.length,
              receivedAt: Date.now(),
            })
          );
          return;
        }

        const msg = JSON.parse(raw.toString());

        if (msg.type === "session_start") {
          sessionMeta = {
            meetingId: msg.meetingId || "unknown",
            language: msg.language || "en-US",
            apiKeys: msg.apiKeys || {},
          };
          ws.send(
            JSON.stringify({
              type: "session_ready",
              meetingId: sessionMeta.meetingId,
              cloudSttAvailable: Boolean(
                sessionMeta.apiKeys?.groqApiKey ||
                  sessionMeta.apiKeys?.openaiApiKey ||
                  sessionMeta.apiKeys?.deepgramApiKey ||
                  process.env.GROQ_API_KEY ||
                  process.env.OPENAI_API_KEY ||
                  process.env.DEEPGRAM_API_KEY
              ),
            })
          );
          return;
        }

        if (msg.type === "audio_chunk" && msg.dataBase64) {
          const buffer = Buffer.from(msg.dataBase64, "base64");
          const result = await transcribeChunkWithCloud({
            buffer,
            mimeType: msg.mimeType || "audio/webm",
            language: msg.language || sessionMeta.language,
            apiKeys: msg.apiKeys || sessionMeta.apiKeys,
          });

          if (!result) {
            ws.send(
              JSON.stringify({
                type: "stt_status",
                status: "no_cloud_key",
                bytes: buffer.length,
              })
            );
            return;
          }

          if (result.text) {
            ws.send(
              JSON.stringify({
                type: "transcript_chunk",
                id: msg.chunkId || `ws-${Date.now()}`,
                text: result.text,
                speakerId: msg.speakerId || "speaker_2",
                speakerLabel: msg.speakerLabel || "Remote (Tab)",
                timestamp: msg.timestamp || "00:00:00",
                startMs: msg.startMs || 0,
                language: msg.language || sessionMeta.language,
                latencyMs: result.latencyMs,
                engine: result.engine,
              })
            );
          } else {
            ws.send(
              JSON.stringify({
                type: "chunk_silence",
                latencyMs: result.latencyMs,
                engine: result.engine,
              })
            );
          }
          return;
        }

        if (msg.type === "room_join" && msg.roomId && msg.peerId) {
          joinedRoomId = msg.roomId;
          joinedPeerId = msg.peerId;
          if (!rooms.has(joinedRoomId)) {
            rooms.set(joinedRoomId, new Map());
          }
          const room = rooms.get(joinedRoomId);
          const existingPeers = [];
          for (const [id, peer] of room.entries()) {
            if (id !== joinedPeerId && peer.ws.readyState === 1) {
              existingPeers.push({ peerId: id, displayName: peer.displayName });
              peer.ws.send(
                JSON.stringify({
                  type: "peer_joined",
                  peerId: joinedPeerId,
                  displayName: msg.displayName || "Guest",
                })
              );
            }
          }
          room.set(joinedPeerId, {
            ws,
            displayName: msg.displayName || "Guest",
          });
          ws.send(
            JSON.stringify({
              type: "room_peers",
              roomId: joinedRoomId,
              peers: existingPeers,
            })
          );
          return;
        }

        if (
          (msg.type === "webrtc_offer" ||
            msg.type === "webrtc_answer" ||
            msg.type === "webrtc_ice") &&
          msg.roomId &&
          msg.targetPeerId
        ) {
          const room = rooms.get(msg.roomId);
          const target = room?.get(msg.targetPeerId);
          if (target && target.ws.readyState === 1) {
            target.ws.send(
              JSON.stringify({
                type: msg.type,
                fromPeerId: msg.fromPeerId || joinedPeerId,
                displayName: msg.displayName,
                payload: msg.payload,
              })
            );
          }
          return;
        }

        if (
          (msg.type === "room_transcript" ||
            msg.type === "room_interim" ||
            msg.type === "room_highlight" ||
            msg.type === "room_end") &&
          msg.roomId
        ) {
          const room = rooms.get(msg.roomId);
          if (room) {
            for (const [id, peer] of room.entries()) {
              if (id !== joinedPeerId && peer.ws.readyState === 1) {
                peer.ws.send(JSON.stringify(msg));
              }
            }
          }
          return;
        }

        if (msg.type === "ping") {
          ws.send(JSON.stringify({ type: "pong", ts: Date.now() }));
        }
      } catch (err) {
        ws.send(
          JSON.stringify({
            type: "error",
            message: err instanceof Error ? err.message : "WebSocket error",
          })
        );
      }
    });

    ws.on("close", () => {
      leaveCurrentRoom(joinedRoomId, joinedPeerId);
    });
  });

  server.listen(port, hostname, () => {
    console.log(
      `> Vinxa Web ready on http://localhost:${port} (ws://localhost:${port}/ws)`
    );
  });
});
