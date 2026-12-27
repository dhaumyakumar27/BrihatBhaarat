// ==========================================================================
// BrihatBhaarat — Cloudflare Worker: Gemini Verifier & Compressor
// Endpoint: POST /api/verify-and-compress
// Secret required: GEMINI_API_KEY (set via `npx wrangler secret put GEMINI_API_KEY`)
// Optional var:    ALLOWED_ORIGIN (e.g. "https://dhaumyakumar27.github.io" or "*")
// ==========================================================================

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    summary_tldr: { type: "STRING" },
    body_md: { type: "STRING" },
    entity_tags: { type: "ARRAY", items: { type: "STRING" } },
    state_tags: { type: "ARRAY", items: { type: "STRING" } },
    category_tags: { type: "ARRAY", items: { type: "STRING" } },
    law_references: { type: "ARRAY", items: { type: "STRING" } },
    checklist_steps: { type: "ARRAY", items: { type: "STRING" } },
    credibility_flags: { type: "ARRAY", items: { type: "STRING" } },
    information_density_score: { type: "INTEGER" },
    recommended_status: { type: "STRING", enum: ["verified", "needs_review"] }
  },
  required: [
    "title",
    "summary_tldr",
    "body_md",
    "entity_tags",
    "state_tags",
    "category_tags",
    "law_references",
    "checklist_steps",
    "credibility_flags",
    "information_density_score",
    "recommended_status"
  ]
};

const SYSTEM_PROMPT = `You are the BrihatBhaarat AI Editor & Statutory Verifier for an open-source Indian founder knowledge platform (business, law, compliance, entity genesis, taxation).

Perform ONE strict pass on the submitted title and raw draft:
1. VERIFY:
   - Check for obvious factual errors, outdated Indian statutory thresholds/acts (e.g., Companies Act 2013, GST Act 2017, LLP Act 2008, Income Tax Act, FEMA, DPDP Act 2023), promotional spam, or missing legal disclaimers.
   - List every questionable, unverified, or outdated claim in "credibility_flags". If none, return an empty array [].
2. COMPRESS:
   - Strip filler, anecdotes, self-promotion, and repetition.
   - Rewrite into crisp, high-density, scannable Markdown in "body_md" with headings (##), bullet lists, compact tables where helpful, and bold statutory citations.
   - Do NOT invent facts or fake section numbers not supported by Indian law or the draft.
3. TAG & SCORE:
   - Populate "entity_tags" (e.g. "Pvt Ltd", "LLP", "Sole Proprietorship", "OPC", "Section 8").
   - Populate "state_tags" (e.g. "Pan-India", "Gujarat", "Maharashtra", "Karnataka").
   - Populate "category_tags" using concise uppercase labels (e.g. "ENTITY", "COMPLIANCE", "TAX", "STATE", "LAW", "FUNDING").
   - Populate "law_references" with specific acts/sections cited.
   - Populate "checklist_steps" with concrete actionable steps.
   - Set "information_density_score" from 0 to 100.
   - Set "recommended_status" to "verified" if score >= 65 and no severe factual/spam flags exist; otherwise "needs_review".`;

function corsHeaders(env, origin) {
  const allowed = (env.ALLOWED_ORIGIN || "*").trim();
  const allowOrigin =
    allowed === "*" ? "*" : allowed.split(",").map((s) => s.trim()).includes(origin) ? origin : allowed.split(",")[0].trim();
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400"
  };
}

function jsonResponse(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers }
  });
}

async function callGemini(apiKey, model, userText) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
      generationConfig: {
        temperature: 0.2,
        response_mime_type: "application/json",
        response_schema: RESPONSE_SCHEMA
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const err = new Error(`Gemini ${model} returned ${res.status}: ${errText.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }

  const payload = await res.json();
  const raw = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) throw new Error(`Empty response from ${model}`);
  return JSON.parse(raw);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(env, origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return jsonResponse({ ok: true, service: "brihatbhaarat-verifier" }, 200, headers);
    }

    if (url.pathname !== "/api/verify-and-compress" || request.method !== "POST") {
      return jsonResponse({ error: "Not found. Use POST /api/verify-and-compress" }, 404, headers);
    }

    if (!env.GEMINI_API_KEY) {
      return jsonResponse(
        { error: "GEMINI_API_KEY secret is not configured on this Cloudflare Worker." },
        500,
        headers
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400, headers);
    }

    const title = String(body?.title || "").trim();
    const rawText = String(body?.raw_text || "").trim();
    if (!title || rawText.length < 30) {
      return jsonResponse(
        { error: "Please provide a title and at least 30 characters of raw draft text." },
        400,
        headers
      );
    }

    const userPrompt = `TITLE:\n${title.slice(0, 200)}\n\nRAW DRAFT:\n${rawText.slice(0, 25000)}`;

    // Primary model + fast fallbacks for 429/503/404 spikes
    const models = [
      env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      "gemini-2.5-flash-lite",
      "gemini-2.5-flash"
    ].filter((v, i, a) => v && a.indexOf(v) === i);

    let lastError;
    for (const model of models) {
      try {
        const result = await callGemini(env.GEMINI_API_KEY, model, userPrompt);
        result.model_used = model;
        return jsonResponse(result, 200, headers);
      } catch (err) {
        lastError = err;
        // Retry next model only on rate limit / unavailable / unknown model
        if (![404, 429, 500, 503].includes(err.status)) break;
      }
    }

    return jsonResponse(
      { error: lastError ? lastError.message : "AI verification failed." },
      502,
      headers
    );
  }
};
