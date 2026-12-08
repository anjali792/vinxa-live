import { NextResponse } from "next/server";
import type { ApiKeysConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      summary: string;
      decisions: string[];
      targetLanguage: string;
      apiKeys?: ApiKeysConfig;
    };

    const geminiKey = body.apiKeys?.geminiApiKey || process.env.GEMINI_API_KEY;
    const groqKey = body.apiKeys?.groqApiKey || process.env.GROQ_API_KEY;
    const openaiKey = body.apiKeys?.openaiApiKey || process.env.OPENAI_API_KEY;

    const prompt = `Translate the following meeting summary and decisions concisely into ${body.targetLanguage}. Return ONLY valid JSON: { "summary": "...", "decisions": ["..."] }.\n\nSummary: ${body.summary}\nDecisions:\n${body.decisions.join("\n")}`;

    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        return NextResponse.json({
          ...JSON.parse(raw),
          provider: "gemini",
        });
      }
    }

    if (groqKey || openaiKey) {
      const isGroq = Boolean(groqKey);
      const res = await fetch(
        isGroq
          ? "https://api.groq.com/openai/v1/chat/completions"
          : "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${groqKey || openaiKey}`,
          },
          body: JSON.stringify({
            model: isGroq ? "llama-3.3-70b-versatile" : "gpt-4o-mini",
            response_format: { type: "json_object" },
            messages: [{ role: "user", content: prompt }],
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const raw = data.choices?.[0]?.message?.content || "{}";
        return NextResponse.json({
          ...JSON.parse(raw),
          provider: isGroq ? "groq" : "openai",
        });
      }
    }

    return NextResponse.json({
      summary: `[${body.targetLanguage} preview — add Gemini/Groq/OpenAI key in Integrations for full neural translation] ${body.summary}`,
      decisions: body.decisions,
      provider: "preview-mode",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Translation failed" },
      { status: 500 }
    );
  }
}
