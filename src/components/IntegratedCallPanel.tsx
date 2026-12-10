"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ClipboardCopy,
  Globe,
  Info,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  PhoneOff,
  QrCode,
  UserPlus,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { formatDuration } from "@/lib/audio-capture";
import type { TranscriptLine } from "@/lib/types";
import { ShareQrModal } from "./ShareQrModal";

export interface RemotePeer {
  peerId: string;
  displayName: string;
  stream: MediaStream | null;
}

interface SpeechRecLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: {
    resultIndex: number;
    results: {
      length: number;
      [i: number]: {
        isFinal: boolean;
        [j: number]: { transcript: string };
      };
    };
  }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}

function RemoteVideoTile({ peer }: { peer: RemotePeer }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [hasLiveVideo, setHasLiveVideo] = useState(false);

  useEffect(() => {
    const stream = peer.stream;
    if (stream) {
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      if (audioRef.current) {
        audioRef.current.srcObject = stream;
        audioRef.current.play().catch(() => {});
      }
      const check = () => {
        const vTracks = stream.getVideoTracks();
        setHasLiveVideo(
          vTracks.some((t) => t.readyState === "live" && t.enabled)
        );
      };
      check();
      stream.addEventListener("addtrack", check);
      return () => stream.removeEventListener("addtrack", check);
    } else {
      setHasLiveVideo(false);
    }
  }, [peer.stream]);

  return (
    <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-obsidian-950">
      <audio ref={audioRef} autoPlay playsInline className="hidden" />
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className={`h-full w-full object-cover ${
          hasLiveVideo ? "block" : "hidden"
        }`}
      />
      {!hasLiveVideo && (
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-700 bg-obsidian-900 text-sm font-bold text-zinc-200">
            {peer.displayName.slice(0, 2).toUpperCase()}
          </div>
          <span className="text-[11px] text-zinc-400">Voice connected</span>
        </div>
      )}
      <div className="absolute bottom-2 left-2 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
        {peer.displayName}
      </div>
    </div>
  );
}

interface IntegratedCallPanelProps {
  roomId: string;
  displayName: string;
  language: string;
  onTranscriptLine: (line: TranscriptLine) => void;
  onInterimLine: (speakerLabel: string, text: string) => void;
  onEndCall: (audioBlob: Blob | null, speakers: Record<string, string>) => void;
  onRoomClosed?: () => void;
}

export function IntegratedCallPanel({
  roomId,
  displayName,
  language,
  onTranscriptLine,
  onInterimLine,
  onEndCall,
}: IntegratedCallPanelProps) {
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [remotePeers, setRemotePeers] = useState<RemotePeer[]>([]);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [lanIps, setLanIps] = useState<string[]>([]);
  const [tunnelUrl, setTunnelUrl] = useState<string | null>(null);
  const [tunnelReady, setTunnelReady] = useState(false);
  const [creatingTunnel, setCreatingTunnel] = useState(false);
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "error">(
    "connecting"
  );
  const [iceStatus, setIceStatus] = useState<string>("waiting");

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const peerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const peerIdRef = useRef(`peer-${Math.random().toString(36).slice(2, 8)}`);
  const startedAtRef = useRef<number>(Date.now());
  const recognitionRef = useRef<SpeechRecLike | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mixedDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const activeRef = useRef(true);
  const remotePeersRef = useRef<RemotePeer[]>([]);

  remotePeersRef.current = remotePeers;

  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");

  const inviteUrl = tunnelUrl
    ? `${tunnelUrl}/call/${roomId}`
    : typeof window !== "undefined"
    ? `${window.location.origin}/call/${roomId}`
    : `/call/${roomId}`;

  useEffect(() => {
    fetch("/api/network-info")
      .then((r) => r.json())
      .then((d) => setLanIps(d.lanIps || []))
      .catch(() => {});

    fetch("/api/tunnel")
      .then((r) => r.json())
      .then((d) => {
        if (d.url) {
          setTunnelUrl(d.url);
          setTunnelReady(Boolean(d.ready));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!tunnelUrl || tunnelReady) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch("/api/tunnel");
        const data = await res.json();
        if (data.ready) {
          setTunnelReady(true);
        }
      } catch {
        // ignore
      }
    }, 2000);
    return () => clearInterval(id);
  }, [tunnelUrl, tunnelReady]);

  const createPublicLink = async () => {
    setCreatingTunnel(true);
    try {
      const res = await fetch("/api/tunnel", { method: "POST" });
      const data = await res.json();
      if (data.url) {
        setTunnelUrl(data.url);
        setTunnelReady(Boolean(data.ready));
        const full = `${data.url}/call/${roomId}`;
        await navigator.clipboard.writeText(full).catch(() => {});
        setCopiedInvite(true);
        setTimeout(() => setCopiedInvite(false), 2500);
      } else if (data.error) {
        setCameraError(`Public link failed: ${data.error}`);
      }
    } catch {
      setCameraError("Could not start public HTTPS link.");
    } finally {
      setCreatingTunnel(false);
    }
  };

  // Always bind localVideoRef whenever camera or screen state updates
  const syncLocalVideoPreview = useCallback(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (screenSharing && screenStreamRef.current) {
      el.srcObject = screenStreamRef.current;
    } else if (localStreamRef.current) {
      el.srcObject = localStreamRef.current;
    }
    el.play().catch(() => {});
  }, [screenSharing]);

  useEffect(() => {
    syncLocalVideoPreview();
  }, [camEnabled, screenSharing, syncLocalVideoPreview]);

  const connectAudioToMixer = useCallback((stream: MediaStream) => {
    if (!audioCtxRef.current || !mixedDestRef.current) return;
    if (stream.getAudioTracks().length === 0) return;
    try {
      const src = audioCtxRef.current.createMediaStreamSource(
        new MediaStream(stream.getAudioTracks())
      );
      src.connect(mixedDestRef.current);
    } catch {
      // ignore duplicate track
    }
  }, []);

  const flushPendingIce = useCallback(
    async (peerId: string, pc: RTCPeerConnection) => {
      const queued = pendingIceRef.current.get(peerId) || [];
      if (queued.length === 0) return;
      pendingIceRef.current.delete(peerId);
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // ignore stale candidate
        }
      }
    },
    []
  );

  const createPeerConnection = useCallback(
    (targetPeerId: string, targetName: string, isInitiator: boolean) => {
      const existing = peerConnsRef.current.get(targetPeerId);
      if (existing) existing.close();

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
          { urls: "stun:stun2.l.google.com:19302" },
          { urls: "stun:stun.cloudflare.com:3478" },
        ],
      });

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.oniceconnectionstatechange = () => {
        setIceStatus(pc.iceConnectionState);
        if (pc.iceConnectionState === "failed") {
          pc.restartIce();
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: "webrtc_ice",
              roomId,
              targetPeerId,
              fromPeerId: peerIdRef.current,
              payload: ev.candidate,
            })
          );
        }
      };

      pc.ontrack = (ev) => {
        let remoteStream = ev.streams[0];
        if (!remoteStream) {
          remoteStream =
            remoteStreamsRef.current.get(targetPeerId) || new MediaStream();
          remoteStream.addTrack(ev.track);
        }
        remoteStreamsRef.current.set(targetPeerId, remoteStream);
        connectAudioToMixer(remoteStream);
        setRemotePeers((prev) => {
          const exists = prev.some((p) => p.peerId === targetPeerId);
          if (exists) {
            return prev.map((p) =>
              p.peerId === targetPeerId ? { ...p, stream: remoteStream } : p
            );
          }
          return [
            ...prev,
            {
              peerId: targetPeerId,
              displayName: targetName,
              stream: remoteStream,
            },
          ];
        });
      };

      peerConnsRef.current.set(targetPeerId, pc);
      setRemotePeers((prev) =>
        prev.some((p) => p.peerId === targetPeerId)
          ? prev
          : [
              ...prev,
              { peerId: targetPeerId, displayName: targetName, stream: null },
            ]
      );

      if (isInitiator) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            wsRef.current?.send(
              JSON.stringify({
                type: "webrtc_offer",
                roomId,
                targetPeerId,
                fromPeerId: peerIdRef.current,
                displayName,
                payload: offer,
              })
            );
          })
          .catch(() => {});
      }

      return pc;
    },
    [connectAudioToMixer, displayName, roomId]
  );

  // Initialize local media (audio + video with clean fallback), WebRTC signaling & live SpeechRecognition
  useEffect(() => {
    activeRef.current = true;
    startedAtRef.current = Date.now();

    const startCallSession = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          `Browser blocked Mic/Camera because "${window.location.origin}" is HTTP (not localhost or HTTPS). Use the Public HTTPS link or deploy to Render so Mic & Camera work on another laptop.`
        );
        return;
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        setCamEnabled(stream.getVideoTracks().length > 0);
        setCameraError(null);
      } catch (err) {
        const errName = err instanceof Error ? err.name : "";
        // Fallback to audio-only if camera permission denied, busy, or missing
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          setCamEnabled(false);
          if (errName === "NotReadableError") {
            setCameraError(
              "Camera is currently in use by another app or tab. Mic is active — close the other app and click Camera to retry."
            );
          } else if (errName === "NotFoundError") {
            setCameraError("No webcam detected — running in Voice Call mode.");
          } else {
            setCameraError(
              "Camera permission blocked or unavailable — Voice Call active. Allow camera in browser address bar and click Camera."
            );
          }
        } catch {
          setCameraError(
            "Microphone access denied. Please allow microphone permission in Chrome/Edge."
          );
          return;
        }
      }

      if (!activeRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = stream;
      syncLocalVideoPreview();

      // Setup mixed AudioContext + MediaRecorder
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const dest = ctx.createMediaStreamDestination();
        mixedDestRef.current = dest;
        connectAudioToMixer(stream);

        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : "audio/webm";
        const rec = new MediaRecorder(dest.stream, { mimeType });
        recordedChunksRef.current = [];
        rec.ondataavailable = (ev) => {
          if (ev.data?.size > 0) recordedChunksRef.current.push(ev.data);
        };
        rec.start(1000);
        recorderRef.current = rec;
      } catch {
        // optional recorder fallback
      }

      // Connect WebSocket signaling
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus("connected");
        ws.send(
          JSON.stringify({
            type: "room_join",
            roomId,
            peerId: peerIdRef.current,
            displayName,
          })
        );
      };

      ws.onerror = () => setWsStatus("error");
      ws.onclose = () => {
        if (activeRef.current) setWsStatus("error");
      };

      ws.onmessage = async (ev) => {
        try {
          const msg = JSON.parse(ev.data as string);
          if (msg.type === "room_peers") {
            for (const p of msg.peers || []) {
              createPeerConnection(p.peerId, p.displayName, true);
            }
          } else if (msg.type === "peer_joined") {
            createPeerConnection(msg.peerId, msg.displayName, false);
          } else if (msg.type === "peer_left") {
            peerConnsRef.current.get(msg.peerId)?.close();
            peerConnsRef.current.delete(msg.peerId);
            pendingIceRef.current.delete(msg.peerId);
            remoteStreamsRef.current.delete(msg.peerId);
            setRemotePeers((prev) =>
              prev.filter((p) => p.peerId !== msg.peerId)
            );
          } else if (msg.type === "webrtc_offer") {
            const pc = createPeerConnection(
              msg.fromPeerId,
              msg.displayName || "Guest",
              false
            );
            await pc.setRemoteDescription(
              new RTCSessionDescription(msg.payload)
            );
            await flushPendingIce(msg.fromPeerId, pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            ws.send(
              JSON.stringify({
                type: "webrtc_answer",
                roomId,
                targetPeerId: msg.fromPeerId,
                fromPeerId: peerIdRef.current,
                payload: answer,
              })
            );
          } else if (msg.type === "webrtc_answer") {
            const pc = peerConnsRef.current.get(msg.fromPeerId);
            if (pc) {
              await pc.setRemoteDescription(
                new RTCSessionDescription(msg.payload)
              );
              await flushPendingIce(msg.fromPeerId, pc);
            }
          } else if (msg.type === "webrtc_ice") {
            const pc = peerConnsRef.current.get(msg.fromPeerId);
            if (pc && pc.remoteDescription && msg.payload) {
              await pc.addIceCandidate(new RTCIceCandidate(msg.payload));
            } else if (msg.payload) {
              const list = pendingIceRef.current.get(msg.fromPeerId) || [];
              list.push(msg.payload);
              pendingIceRef.current.set(msg.fromPeerId, list);
            }
          } else if (msg.type === "room_transcript" && msg.line) {
            onInterimLine("", "");
            onTranscriptLine(msg.line as TranscriptLine);
          } else if (msg.type === "room_interim") {
            onInterimLine(msg.speaker || "Caller", msg.text || "");
          }
        } catch {
          // ignore
        }
      };

      // Live Speech Recognition for this caller
      const w = window as unknown as {
        SpeechRecognition?: new () => SpeechRecLike;
        webkitSpeechRecognition?: new () => SpeechRecLike;
      };
      const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (Ctor) {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = language === "auto" ? "en-IN" : language;
        recognitionRef.current = rec;

        rec.onresult = (event) => {
          if (!activeRef.current) return;
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const text = res[0]?.transcript?.trim() || "";
            if (!text) continue;
            if (res.isFinal) {
              const startMs = Math.max(
                0,
                Date.now() - startedAtRef.current - 500
              );
              const line: TranscriptLine = {
                id: `call-${Date.now()}-${Math.random()
                  .toString(36)
                  .slice(2, 6)}`,
                speakerId:
                  remotePeersRef.current.length > 0 ? "speaker_1" : "speaker_1",
                speakerLabel: displayName,
                text,
                timestamp: formatDuration(startMs),
                startMs,
                language,
                source: "mic",
                isFinal: true,
              };
              onInterimLine("", "");
              onTranscriptLine(line);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: "room_transcript",
                    roomId,
                    line: { ...line, speakerId: "speaker_2", source: "tab" },
                  })
                );
              }
            } else {
              interim += (interim ? " " : "") + text;
            }
          }
          if (interim) {
            onInterimLine(displayName, interim);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: "room_interim",
                  roomId,
                  speaker: displayName,
                  text: interim,
                })
              );
            }
          }
        };

        rec.onend = () => {
          if (activeRef.current) {
            try {
              rec.start();
            } catch {
              // ignore
            }
          }
        };

        try {
          rec.start();
        } catch {
          // ignore
        }
      }
    };

    startCallSession();

    return () => {
      activeRef.current = false;
      recognitionRef.current?.abort();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      peerConnsRef.current.forEach((pc) => pc.close());
      wsRef.current?.close();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  const toggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const toggleCamera = async () => {
    setCameraError(null);
    const stream = localStreamRef.current;
    const existingVideoTracks = stream?.getVideoTracks() || [];

    // If video track already exists and is live, just toggle enabled
    if (
      existingVideoTracks.length > 0 &&
      existingVideoTracks[0].readyState === "live"
    ) {
      const next = !camEnabled;
      existingVideoTracks.forEach((t) => {
        t.enabled = next;
      });
      setCamEnabled(next);
      syncLocalVideoPreview();
      return;
    }

    // Otherwise, request a fresh camera track!
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) return;

      if (localStreamRef.current) {
        localStreamRef.current.addTrack(newTrack);
      } else {
        localStreamRef.current = camStream;
      }

      // Attach to active WebRTC connections & renegotiate if needed
      for (const [targetPeerId, pc] of peerConnsRef.current.entries()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) {
          await sender.replaceTrack(newTrack);
        } else {
          pc.addTrack(newTrack, localStreamRef.current!);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          wsRef.current?.send(
            JSON.stringify({
              type: "webrtc_offer",
              roomId,
              targetPeerId,
              fromPeerId: peerIdRef.current,
              displayName,
              payload: offer,
            })
          );
        }
      }

      setCamEnabled(true);
      syncLocalVideoPreview();
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotReadableError") {
        setCameraError(
          "Camera is busy in another app/tab. Close the other camera app and try again."
        );
      } else if (name === "NotFoundError") {
        setCameraError("No camera hardware found on this device.");
      } else {
        setCameraError(
          "Camera permission blocked. Click the lock/camera icon in Chrome address bar and allow Camera."
        );
      }
      setCamEnabled(false);
    }
  };

  const toggleScreenShare = async () => {
    if (screenSharing) return;
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = screenStream.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStreamRef.current = screenStream;
      setScreenSharing(true);

      peerConnsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) sender.replaceTrack(screenTrack);
      });

      screenTrack.onended = () => {
        setScreenSharing(false);
        screenStreamRef.current = null;
        const camTrack = localStreamRef.current?.getVideoTracks()[0];
        if (camTrack) {
          peerConnsRef.current.forEach((pc) => {
            const sender = pc.getSenders().find((s) => s.track?.kind === "video");
            if (sender) sender.replaceTrack(camTrack);
          });
        }
        syncLocalVideoPreview();
      };
    } catch {
      // cancelled
    }
  };

  const handleEndCallClick = async () => {
    activeRef.current = false;
    recognitionRef.current?.abort();

    let audioBlob: Blob | null = null;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      audioBlob = await new Promise<Blob | null>((resolve) => {
        recorderRef.current!.onstop = () => {
          resolve(
            recordedChunksRef.current.length > 0
              ? new Blob(recordedChunksRef.current, { type: "audio/webm" })
              : null
          );
        };
        recorderRef.current!.stop();
      });
    }

    const speakers: Record<string, string> = {
      speaker_1: displayName,
      speaker_2: remotePeers[0]?.displayName || "Remote Caller",
    };

    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    peerConnsRef.current.forEach((pc) => pc.close());
    wsRef.current?.close();
    onEndCall(audioBlob, speakers);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-obsidian-900 p-3.5">
      {/* Call Header + Invite Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" />
          <span className="text-xs font-semibold text-white">
            Live Call Room:{" "}
            <span className="font-mono text-emerald-400">{roomId}</span>
          </span>
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
            <Users className="mr-1 inline h-2.5 w-2.5" />
            {remotePeers.length + 1} in call
          </span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
              wsStatus === "connected"
                ? "bg-emerald-500/15 text-emerald-300"
                : wsStatus === "error"
                ? "bg-red-500/15 text-red-300"
                : "bg-zinc-800 text-zinc-400"
            }`}
          >
            WS: {wsStatus}
          </span>
          {remotePeers.length > 0 && (
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
              ICE: {iceStatus}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isLocalHost && !tunnelUrl && (
            <button
              disabled={creatingTunnel}
              onClick={createPublicLink}
              className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              {creatingTunnel ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Globe className="h-3 w-3" />
              )}
              {creatingTunnel ? "Creating Link..." : "Create Friend Link (HTTPS)"}
            </button>
          )}
          <button
            onClick={() => setShowGuide((v) => !v)}
            className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-obsidian-950 px-2 py-1 text-[10px] text-zinc-300 hover:border-zinc-500"
          >
            <Info className="h-3 w-3 text-emerald-400" />
            How to invite
          </button>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(inviteUrl);
              setCopiedInvite(true);
              setTimeout(() => setCopiedInvite(false), 2000);
            }}
            className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            {copiedInvite ? (
              <Check className="h-3 w-3" />
            ) : (
              <ClipboardCopy className="h-3 w-3" />
            )}
            {copiedInvite
              ? "Copied!"
              : tunnelUrl
              ? "Copy Public Link"
              : "Copy Invite Link"}
          </button>
          <button
            onClick={() => setQrOpen(true)}
            className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-obsidian-950 px-2 py-1 text-[11px] text-zinc-200 hover:border-emerald-500/50"
          >
            <QrCode className="h-3 w-3 text-emerald-400" />
            QR
          </button>
        </div>
      </div>

      {/* How to call guide */}
      {showGuide && (
        <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-2.5 text-[11px] text-zinc-300">
          <div className="flex items-start gap-2">
            <UserPlus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <div className="space-y-1">
              {tunnelUrl ? (
                <>
                  <p>
                    <strong className="text-emerald-300">
                      {tunnelReady
                        ? "Public HTTPS Link Ready (send to friend's laptop/phone):"
                        : "Warming up Cloudflare DNS (~15s)..."}
                    </strong>{" "}
                    <span className="font-mono text-emerald-300">
                      {inviteUrl}
                    </span>
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {tunnelReady
                      ? "Zero password needed — friend can open directly with Mic, Camera & WebRTC."
                      : "Wait a few seconds until status says Ready before your friend opens the link."}
                  </p>
                </>
              ) : isLocalHost ? (
                <>
                  <p>
                    <strong className="text-amber-300">Important:</strong>{" "}
                    <code className="rounded bg-zinc-800 px-1 font-mono text-zinc-200">
                      localhost:3000
                    </code>{" "}
                    sirf isi laptop ke 2nd tab mein khulta hai. Doosre laptop
                    par bhejne par{" "}
                    <code className="font-mono text-red-300">
                      ERR_CONNECTION_REFUSED
                    </code>{" "}
                    aayega — isliye upar{" "}
                    <strong className="text-emerald-300">
                      Create Friend Link (HTTPS)
                    </strong>{" "}
                    dabakar public link banayein (ya Render par deploy karein).
                  </p>
                  {lanIps.length > 0 && (
                    <p className="text-[10px] text-zinc-500">
                      Same Wi-Fi LAN IP: http://{lanIps[0]}:3000/call/{roomId}
                    </p>
                  )}
                </>
              ) : (
                <p>
                  <strong>Share this Call Link:</strong>{" "}
                  <span className="font-mono text-emerald-300">{inviteUrl}</span>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {cameraError && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          {cameraError}
        </div>
      )}

      {/* Video Grid */}
      <div
        className={`grid gap-2.5 ${
          remotePeers.length === 0 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2"
        }`}
      >
        {/* Local Video Tile */}
        <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-emerald-500/40 bg-obsidian-950">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={`h-full w-full -scale-x-100 object-cover ${
              camEnabled || screenSharing ? "block" : "hidden"
            }`}
          />
          {!camEnabled && !screenSharing && (
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-sm font-bold text-emerald-300">
                {displayName.slice(0, 2).toUpperCase()}
              </div>
              <span className="text-[11px] text-zinc-400">
                Camera Off · Mic Active
              </span>
            </div>
          )}
          <div className="absolute bottom-2 left-2 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white">
            {displayName} (You)
          </div>
        </div>

        {/* Remote Callers or Waiting Placeholder */}
        {remotePeers.length === 0 ? (
          <div className="flex aspect-video flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-obsidian-950/60 p-4 text-center">
            <Users className="mb-1.5 h-5 w-5 text-zinc-500" />
            <p className="text-xs font-medium text-zinc-300">
              Waiting for caller to join...
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">
              Open the Invite Link in a 2nd tab or share it with your teammate.
            </p>
          </div>
        ) : (
          remotePeers.map((peer) => (
            <RemoteVideoTile key={peer.peerId} peer={peer} />
          ))
        )}
      </div>

      {/* Call Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={toggleMic}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              micEnabled
                ? "bg-zinc-800 text-white hover:bg-zinc-700"
                : "bg-red-500/20 text-red-300"
            }`}
          >
            {micEnabled ? (
              <Mic className="h-3.5 w-3.5" />
            ) : (
              <MicOff className="h-3.5 w-3.5" />
            )}
            {micEnabled ? "Mic On" : "Muted"}
          </button>

          <button
            onClick={toggleCamera}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              camEnabled
                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
            }`}
          >
            {camEnabled ? (
              <Video className="h-3.5 w-3.5" />
            ) : (
              <VideoOff className="h-3.5 w-3.5" />
            )}
            {camEnabled ? "Camera On" : "Turn Camera On"}
          </button>

          <button
            onClick={toggleScreenShare}
            className="flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            <Monitor className="h-3.5 w-3.5" />
            {screenSharing ? "Sharing" : "Share Screen"}
          </button>
        </div>

        <button
          onClick={handleEndCallClick}
          className="flex items-center gap-1.5 rounded-lg bg-red-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-400"
        >
          <PhoneOff className="h-3.5 w-3.5" />
          End Call &amp; Write Notes
        </button>
      </div>

      <ShareQrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        shareUrl={inviteUrl}
        meetingTitle={`Vinxa Call · ${roomId}`}
      />
    </div>
  );
}
