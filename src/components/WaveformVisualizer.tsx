"use client";

import React, { useEffect, useRef } from "react";

interface WaveformVisualizerProps {
  micLevel: number;
  tabLevel: number;
  isRecording: boolean;
  isPaused: boolean;
  sourceMode: "mic" | "tab" | "both";
}

export function WaveformVisualizer({
  micLevel,
  tabLevel,
  isRecording,
  isPaused,
  sourceMode,
}: WaveformVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<Array<{ mic: number; tab: number }>>(
    Array.from({ length: 48 }, () => ({ mic: 0.04, tab: 0.04 }))
  );

  useEffect(() => {
    const history = historyRef.current;
    history.push({
      mic: isRecording && !isPaused ? Math.max(0.05, micLevel) : 0.03,
      tab: isRecording && !isPaused ? Math.max(0.05, tabLevel) : 0.03,
    });
    if (history.length > 48) history.shift();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const barCount = history.length;
    const gap = 3;
    const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
    const midY = height / 2;

    for (let i = 0; i < barCount; i++) {
      const sample = history[i];
      const x = i * (barWidth + gap);

      if (sourceMode === "mic" || sourceMode === "both") {
        const micH = Math.max(3, sample.mic * (height * 0.45));
        ctx.fillStyle = isRecording && !isPaused ? "#10b981" : "#27272a";
        ctx.beginPath();
        ctx.roundRect(
          x,
          sourceMode === "both" ? midY - micH - 1 : midY - micH / 2,
          barWidth,
          micH,
          2
        );
        ctx.fill();
      }

      if (sourceMode === "tab" || sourceMode === "both") {
        const tabH = Math.max(3, sample.tab * (height * 0.45));
        ctx.fillStyle = isRecording && !isPaused ? "#94a3b8" : "#27272a";
        ctx.beginPath();
        ctx.roundRect(
          x,
          sourceMode === "both" ? midY + 1 : midY - tabH / 2,
          barWidth,
          tabH,
          2
        );
        ctx.fill();
      }
    }
  }, [micLevel, tabLevel, isRecording, isPaused, sourceMode]);

  return (
    <div className="relative flex h-14 w-full items-center overflow-hidden rounded-xl border border-zinc-800/90 bg-obsidian-900/90 px-3">
      <canvas ref={canvasRef} className="h-10 w-full" />
      <div className="pointer-events-none absolute right-3 top-1.5 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
        {(sourceMode === "mic" || sourceMode === "both") && (
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Mic
          </span>
        )}
        {(sourceMode === "tab" || sourceMode === "both") && (
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
            Tab
          </span>
        )}
      </div>
    </div>
  );
}
