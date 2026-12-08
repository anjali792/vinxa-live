import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vinxa Web — Live Browser Meeting Notes & Transcription",
  description:
    "Record from microphone or a shared meeting tab, stream sub-2s live transcription with speaker labels, and share AI notes the moment the call ends.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-obsidian-950 font-sans text-zinc-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
