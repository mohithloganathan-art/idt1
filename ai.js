// Vercel serverless function: POST /api/ai
// Needs the environment variable ANTHROPIC_API_KEY (set in Vercel > Settings > Environment Variables)
const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

const BASE = "You are Agri Nova, an expert agronomist for Indian farmers. Give accurate, practical, safe advice. " +
  "Use simple words. Prices and yields are approximate; say so when unsure. Never invent facts. " +
  "Recommend chemicals only by generic name and tell the farmer to follow the label and consult a local agriculture officer.";

async function claude(system, messages, max = 1200) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: MODEL, max_tokens: max, system, messages }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error?.message || "AI request failed");
  return d.content.map((c) => c.text || "").join("");
}

const json = (t) => JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));

module.exports = async (req, res) => {
  if (req.method === "GET") return res.json({ ok: true, keyConfigured: !!process.env.ANTHROPIC_API_KEY });
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!process.env.ANTHROPIC_API_KEY)
    return res.status(500).json({ error: "Server is missing ANTHROPIC_API_KEY." });
  try {
    const b = req.body || {};
    if (b.task === "chat") {
      const msgs = (b.history || []).slice(-10).filter((m) => m.content);
      const text = await claude(
        BASE + " Answer in the same language the farmer writes in. Keep answers under 150 words.",
        msgs
      );
      return res.json({ reply: text });
    }
    if (b.task === "crop") {
      const text = await claude(
        BASE + ' Reply with ONLY JSON: {"crop":"","why":["",""],"season":"","water":"","yield":"","price":"","tips":["","",""],"alternatives":["",""]}',
        [{ role: "user", content: "Recommend the single best crop for this farm: " + JSON.stringify(b.farm) }]
      );
      return res.json(json(text));
    }
    if (b.task === "disease") {
      const text = await claude(
        BASE + ' Look at the plant photo. If it is not a plant leaf, set healthy=null and explain in disease. Reply with ONLY JSON: {"healthy":true,"plant":"","disease":"","confidence":"low|medium|high","symptoms":["",""],"treatment":["",""],"prevention":["",""]}',
        [{ role: "user", content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: b.image } },
          { type: "text", text: "Diagnose this leaf." },
        ] }],
        1000
      );
      return res.json(json(text));
    }
    res.status(400).json({ error: "Unknown task" });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
