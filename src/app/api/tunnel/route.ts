import { NextResponse } from "next/server";
import localtunnel from "localtunnel";

export const dynamic = "force-dynamic";

interface GlobalTunnelState {
  tunnel?: { url: string; close: () => void } | null;
  url?: string;
  password?: string;
}

const g = globalThis as unknown as { __vinxaTunnel?: GlobalTunnelState };
if (!g.__vinxaTunnel) g.__vinxaTunnel = {};

async function fetchPublicIp(): Promise<string> {
  try {
    const res = await fetch("https://api.ipify.org");
    if (res.ok) return (await res.text()).trim();
  } catch {
    // ignore
  }
  return "";
}

export async function GET() {
  const state = g.__vinxaTunnel || {};
  return NextResponse.json({
    active: Boolean(state.url),
    url: state.url || null,
    password: state.password || "",
  });
}

export async function POST() {
  try {
    const state = g.__vinxaTunnel!;
    if (state.url && state.tunnel) {
      return NextResponse.json({
        active: true,
        url: state.url,
        password: state.password || "",
      });
    }

    const port = parseInt(process.env.PORT || "3000", 10);
    const [tunnel, password] = await Promise.all([
      localtunnel({ port }),
      fetchPublicIp(),
    ]);

    tunnel.on("close", () => {
      if (g.__vinxaTunnel) {
        g.__vinxaTunnel.tunnel = null;
        g.__vinxaTunnel.url = undefined;
      }
    });

    state.tunnel = tunnel;
    state.url = tunnel.url;
    state.password = password;

    return NextResponse.json({
      active: true,
      url: tunnel.url,
      password,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not start public HTTPS tunnel",
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const state = g.__vinxaTunnel;
  if (state?.tunnel) {
    try {
      state.tunnel.close();
    } catch {
      // ignore
    }
    state.tunnel = null;
    state.url = undefined;
  }
  return NextResponse.json({ active: false });
}
