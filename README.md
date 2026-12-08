# Vinxa Live — Browser AI Meeting Assistant, Built-In Calling & 8-Agent Notes

Built for **Escape Velocity 2.0 (Vinxa Web Track)**.

A zero-install, bot-free browser meeting assistant and built-in WebRTC calling studio that captures **your microphone**, a **shared browser tab** (`getDisplayMedia`), **system audio**, or **built-in multi-caller WebRTC rooms**, streams live transcription in **Hinglish + 11 Indian & global languages**, runs **45-second live agent notes**, synthesizes complete structured notes via **8 specialist AI agents**, and masks sensitive data (`[REDACTED]`) on every shareable read-only link.

---

## Key Features

### Core & Showcase Capabilities
- **Built-In WebRTC Voice/Video Call Room (`/call/[roomId]` & In-Studio Call Panel)**:
  - Start or join live audio/video calls right inside the Studio — share an invite link or QR code, toggle Mic / Camera / Screen Share, and see real-time speaker-labeled transcripts from all participants.
- **External Meeting App Connector (`Connect Call`)**:
  - Works without bots in **Google Meet**, **Zoom**, **Microsoft Teams**, **Discord**, and **Webex** via `getDisplayMedia` tab/system audio + `getUserMedia` mic mixing (`AudioContext`), plus an always-on-top **Mini Overlay (`/companion`)** using Document Picture-in-Picture / popup sync.
- **Hinglish & 11 Indian Languages + Global Languages**:
  - Supports Hinglish / English (India), English (US), हिन्दी, தமிழ், తెలుగు, ಕನ್ನಡ, മലയാളം, मराठी, বাংলা, ગુજરાતી, ਪੰਜਾਬੀ, Español, Français, Deutsch, 日本語, and Whisper Auto-Detect.
- **45-Second Live Running Agent Notes**:
  - Generates running summary & next steps every 45 seconds during active calls and syncs live to the floating Mini Overlay.
- **8-Agent Post-Call Pipeline**:
  - **Stage 1:** `Cleaner` fixes transcription slips and normalizes turns.
  - **Stage 2 (7 Parallel Specialists):** `Summary`, `Speakers`, `Decisions`, `Actions`, `Topics & Agenda`, `Risks & Open Questions`, and `Privacy`.
- **Direct `@agent` Q&A Helper**:
  - Ask across past meetings with direct mentions like `@actions what did Rahul commit to?`, `@decisions`, `@risks`, or `@privacy`, returning exact clickable timestamp citations.
- **Privacy by Design**:
  - Explicit **"Everyone agreed to record?"** consent gate before recording starts.
  - Automatic PII redaction (`[REDACTED]`) for phone numbers, emails, passwords, OTPs, and API keys on every `/share/[shareId]` read-only link.
  - Permanent delete removes transcripts, notes, and `.webm` audio files from disk.
- **Exports & Webhooks**:
  - Shareable Read-Only Link (`/share/[shareId]`) + scannable QR Code, Markdown export, PDF/Print view, Follow-Up Email & Slack Digest generator, and **Jira / Azure DevOps** action-item webhooks.
  - Embeddable iframe widget at `/embed`.

---

## Quick Start

```bash
npm install
npm run dev
```

Open **http://localhost:3000** in desktop **Chrome** or **Edge**.

### Production Build & Start
```bash
npm run build
npm run start:win   # Windows
# or: npm start     # macOS / Linux
```

### Optional Environment Variables (`.env.local`)
See `.env.example` for optional cloud STT (`GROQ_API_KEY`, `OPENAI_API_KEY`, `DEEPGRAM_API_KEY`), LLM (`GEMINI_API_KEY`), and webhook defaults (`JIRA_WEBHOOK_URL`, `AZURE_DEVOPS_WEBHOOK_URL`). Everything also runs out-of-the-box with Chrome/Edge Web Speech API and the built-in 8-Agent Local NLP + Redaction engine.
