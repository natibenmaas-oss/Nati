import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import { LOOKS, COLORS, T, QS, capFor } from "./public/catalog.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MODEL = "claude-opus-5-5";
const aiEnabled = Boolean(process.env.ANTHROPIC_API_KEY);
const client = aiEnabled ? new Anthropic() : null;

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "12mb" }));
app.use(express.static(path.join(here, "public"), { extensions: ["html"] }));

/* ---------- simple per-IP rate limit: protects the API key from abuse ---------- */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = Number(process.env.MAX_ANALYSES_PER_10_MIN) || 6;
const hits = new Map();
function allow(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= MAX_PER_WINDOW) {
    hits.set(ip, list);
    return false;
  }
  list.push(now);
  hits.set(ip, list);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, list] of hits) if (!list.some((t) => now - t < WINDOW_MS)) hits.delete(ip);
}, WINDOW_MS).unref();

/* ---------- input validation ---------- */
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_B64 = 5 * 1024 * 1024;
function parseImage(v) {
  if (!v || typeof v !== "object") return null;
  const { type, data } = v;
  if (!IMAGE_TYPES.has(type) || typeof data !== "string") return null;
  if (!data.length || data.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/=]+$/.test(data)) return null;
  return { type: "image", source: { type: "base64", media_type: type, data } };
}
function cleanAnswers(raw) {
  const a = {};
  for (const q of QS) {
    if (q.multi) {
      const vals = Array.isArray(raw?.[q.id]) ? raw[q.id] : [];
      a[q.id] = q.vals.filter((v) => vals.includes(v));
      if (!a[q.id].length) a[q.id] = [...q.vals];
    } else {
      a[q.id] = q.opts.includes(raw?.[q.id]) ? raw[q.id] : "";
    }
  }
  return a;
}

/* ---------- prompt and output schema ---------- */
function buildPrompt(a, capLabel, nInspo) {
  const bang = { none: "none", straight: "straight fringe", side: "side-swept fringe" };
  const cuts = T.map(
    (t) =>
      `${t.id} | ${t.name} | ${t.cm}cm | ${["straight", "soft waves", "curly"][t.wave]} | bangs: ${bang[t.bang]} | part: ${t.part}${t.pony ? " | ponytail" : ""} | looks: ${t.looks.join(",")} | ${t.cap}, ${t.hair} | ₪${t.price} | colours: ${t.colors.join(",")}`,
  ).join("\n");
  const colors = COLORS.map((c, i) => `${i}: ${c.n} (${c.h}, ${c.u} undertone)`).join("\n");
  const quiz = QS.filter((q) => !q.multi).map((q) => `${q.lbl}: ${a[q.id] || "לא ענתה"}`).join("\n");
  return `You are an experienced wig stylist at a store that sells wigs (sheitels) to religious women.
Image 1 is the customer's own front-facing photo.${nInspo ? ` Images 2-${nInspo + 1} are inspiration photos of wigs or hairstyles she likes.` : ""}

Step 1, analyse image 1: face shape (oval, round, square, heart, long, diamond); face width (narrow, balanced, full) judged from the face only; skin tone and undertone (warm, cool, neutral); eye colour; her natural hair and brow colour if visible.
Step 2, decide the wig style that suits her best: length range, texture, bangs, parting and colour family, using her analysis, her questionnaire answers${nInspo ? " and what the inspiration photos have in common (weigh these heavily)" : ""}.
Step 3, for each requested look, choose 2 wigs from the CATALOG that fit that look AND flatter her. Each pick is a cut id plus a colour index listed for that cut. Prefer cuts tagged with the look, stay within her budget, and avoid repeating a cut across looks where you can.

Her questionnaire answers:
${quiz}
Head circumference / cap size: ${capLabel}
Requested looks (keys): ${a.looks.join(", ")}

CATALOG cuts (id | name | length | texture | bangs | part | looks | cap, hair | price | available colour indices):
${cuts}
CATALOG colours:
${colors}

Write every text field in Hebrew, speaking to the customer in the feminine second person. Be warm, brief and respectful. Talk only about face, colouring and hair; never comment on body, weight or age.
Set faceVisible to false (and leave the other fields short or empty) if image 1 does not clearly show a face.`;
}

const str = { type: "string" };
const SCHEMA = {
  type: "object",
  properties: {
    faceVisible: { type: "boolean" },
    profile: {
      type: "object",
      properties: {
        faceShapeHe: str,
        faceWidthHe: str,
        skinHe: str,
        undertone: { type: "string", enum: ["warm", "cool", "neutral"] },
        eyesHe: str,
        hairHe: str,
      },
      required: ["faceShapeHe", "faceWidthHe", "skinHe", "undertone", "eyesHe", "hairHe"],
      additionalProperties: false,
    },
    styleHe: str,
    looks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          look: { type: "string", enum: Object.keys(LOOKS) },
          picks: {
            type: "array",
            items: {
              type: "object",
              properties: { t: { type: "string", enum: T.map((t) => t.id) }, c: { type: "integer" }, whyHe: str },
              required: ["t", "c", "whyHe"],
              additionalProperties: false,
            },
          },
        },
        required: ["look", "picks"],
        additionalProperties: false,
      },
    },
    tipHe: str,
  },
  required: ["faceVisible", "profile", "styleHe", "looks", "tipHe"],
  additionalProperties: false,
};

/* ---------- routes ---------- */
app.get("/api/health", (_req, res) => res.json({ ai: aiEnabled }));

app.post("/api/stylist", async (req, res) => {
  if (!aiEnabled) return res.status(503).json({ error: "ai_disabled" });
  if (!allow(req.ip)) return res.status(429).json({ error: "rate_limited" });

  const selfie = parseImage(req.body?.selfie);
  if (!selfie) return res.status(400).json({ error: "bad_image" });
  const inspoRaw = Array.isArray(req.body?.inspo) ? req.body.inspo.slice(0, 4) : [];
  const inspo = inspoRaw.map(parseImage);
  if (inspo.some((x) => !x)) return res.status(400).json({ error: "bad_image" });

  const answers = cleanAnswers(req.body?.answers);
  const cap = capFor(req.body?.circumference);
  const capLabel = cap ? `כיפה ${cap.n}` : "לא נמדד (ברירת מחדל: כיפה בינונית)";

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      messages: [
        {
          role: "user",
          content: [selfie, ...inspo, { type: "text", text: buildPrompt(answers, capLabel, inspo.length) }],
        },
      ],
    });
    if (response.stop_reason === "refusal") return res.status(422).json({ error: "refused" });
    if (response.stop_reason === "max_tokens") return res.status(502).json({ error: "incomplete" });
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const data = JSON.parse(text);
    if (!data.faceVisible) return res.json({ error: "no_face" });
    res.json(data);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return res.status(429).json({ error: "rate_limited" });
    if (err instanceof Anthropic.BadRequestError) {
      console.error("Claude rejected the request:", err.message);
      return res.status(400).json({ error: "bad_request" });
    }
    if (err instanceof Anthropic.APIError) {
      console.error("Claude API error:", err.status, err.message);
      return res.status(502).json({ error: "upstream_error" });
    }
    if (err instanceof SyntaxError) {
      console.error("Could not parse Claude's JSON reply");
      return res.status(502).json({ error: "invalid_json" });
    }
    console.error(err);
    res.status(500).json({ error: "server_error" });
  }
});

app.listen(PORT, () => {
  console.log(`Wig fitting room on http://localhost:${PORT} (AI ${aiEnabled ? "on" : "off: set ANTHROPIC_API_KEY"})`);
});
