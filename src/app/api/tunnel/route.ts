import fs from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface GlobalTunnelState {
  proc?: ChildProcess | null;
  url?: string;
  ready?: boolean;
}

const g = globalThis as unknown as { __vinxaCfTunnel?: GlobalTunnelState };
if (!g.__vinxaCfTunnel) g.__vinxaCfTunnel = {};

async function ensureCloudflaredBin(): Promise<string> {
  const cf = await import("cloudflared");
  const binPath =
    cf.bin ||
    path.join(
      process.cwd(),
      "node_modules",
      "cloudflared",
      "bin",
      process.platform === "win32" ? "cloudflared.exe" : "cloudflared"
    );
  if (!fs.existsSync(binPath)) {
    await cf.install(binPath);
  }
  return binPath;
}

export async function GET() {
  const state = g.__vinxaCfTunnel || {};
  return NextResponse.json({
    active: Boolean(state.url && state.proc),
    ready: Boolean(state.ready),
    url: state.url || null,
    password: "",
  });
}

export async function POST() {
  try {
    const state = g.__vinxaCfTunnel!;
    if (state.url && state.proc) {
      return NextResponse.json({
        active: true,
        ready: Boolean(state.ready),
        url: state.url,
        password: "",
      });
    }

    const binPath = await ensureCloudflaredBin();
    const port = parseInt(process.env.PORT || "3000", 10);

    const url = await new Promise<string>((resolve, reject) => {
      const proc = spawn(
        binPath,
        ["tunnel", "--url", `http://127.0.0.1:${port}`],
        { stdio: ["ignore", "pipe", "pipe"] }
      );
      state.proc = proc;
      let foundUrl = "";
      let settled = false;

      const onData = (chunk: Buffer) => {
        const text = chunk.toString();
        const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
        if (m && !foundUrl) {
          foundUrl = m[0];
          state.url = foundUrl;
        }
        if (
          foundUrl &&
          !settled &&
          text.includes("Registered tunnel connection")
        ) {
          settled = true;
          resolve(foundUrl);
        }
      };

      proc.stdout?.on("data", onData);
      proc.stderr?.on("data", onData);
      proc.on("exit", () => {
        state.proc = null;
        state.url = undefined;
        state.ready = false;
        if (!settled) {
          settled = true;
          reject(new Error("Cloudflare tunnel exited unexpectedly"));
        }
      });

      setTimeout(() => {
        if (!settled) {
          settled = true;
          if (foundUrl) resolve(foundUrl);
          else reject(new Error("Timed out waiting for Cloudflare tunnel URL"));
        }
      }, 20000);
    });

    // Wait briefly in background for trycloudflare DNS propagation
    state.ready = false;
    (async () => {
      for (let i = 0; i < 15; i++) {
        try {
          const r = await fetch(url);
          if (r.ok || r.status < 500) {
            state.ready = true;
            break;
          }
        } catch {
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
    })();

    return NextResponse.json({
      active: true,
      ready: state.ready,
      url,
      password: "",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not start Cloudflare HTTPS tunnel",
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const state = g.__vinxaCfTunnel;
  if (state?.proc) {
    try {
      state.proc.kill();
    } catch {
      // ignore
    }
    state.proc = null;
    state.url = undefined;
    state.ready = false;
  }
  return NextResponse.json({ active: false });
}
