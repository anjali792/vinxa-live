import os from "node:os";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const interfaces = os.networkInterfaces();
  const lanIps: string[] = [];

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === "IPv4" && !iface.internal) {
        lanIps.push(iface.address);
      }
    }
  }

  return NextResponse.json({
    lanIps,
    port: process.env.PORT || "3000",
  });
}
