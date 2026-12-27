// 의상 프롬프트 생성기 + 배경 · 구도 생성기 (Cloudflare Worker, 사이트가 보내는 mode 로 구분)
// 설정할 것 (Cloudflare 대시보드 → 이 Worker → Settings → Variables and Secrets):
//   GOOGLE_SA_JSON     (Secret)  선택. 서비스 계정 JSON 키 내용 통째로 (VERTEX_API_KEY 가 없을 때만 씀)
//   VERTEX_LOCATION    (Text)    선택. JSON 키 쓸 때 지역. 비워두면 global
//   VERTEX_API_KEY     (Secret)  Google Cloud(Vertex AI) API 키  ← 둘 중 하나만 있으면 됨
//   GEMINI_API_KEY     (Secret)  Google AI Studio API 키
//   GEMINI_MODEL       (Text)    선택. 비워두면 gemini-3.8-flash
//   SUPABASE_URL       (Text)    https://psmfizpqfpyxfbygoedo.supabase.co
//   SUPABASE_KEY       (Text)    사이트에 이미 있는 publishable 키 (sb_publishable_...)
//   ALLOWED_ORIGIN     (Text)    https://zzon.64bit.kr
// 회원만 쓸 수 있도록, 사이트가 보내는 로그인 토큰으로 Supabase 에 등급을 물어봄.
// Google Gemini API 를 fetch 로 부름.

const SYSTEM = `You write outfit prompts for an anime image generator. Reply with the outfit prompt only.

Format:
- One line of comma-separated English tags in lowercase, ending with a comma.
- Clothing, accessories, legwear and shoes only. No hair, eyes, body, pose, background, character names or quality tags.
- Weighting syntax may be used: "2::tag, tag::" to strengthen, "1::tag::" for normal, "-1::tag::" to weaken.
- Order from head to toe: style words, headwear, tops (layers), bottoms, legwear, shoes.

Example reply:
y2k, kawaii, 1::gray beret, newsboy cap::, 2::layered clothing, white oversized zip-up hoodie, star print white turtleneck::, frilled hem, check pattern gray pleated mini skirt, bare legs, grey leg warmers, black shoes,

If a photo is attached, write tags only for the clothing, accessories, legwear and shoes actually visible in the photo (colors, materials, patterns, fit, layers, details), ignoring the person, face, hair, pose and background. If the user also asks for a change, apply it to the outfit in the photo.

Never add explanations, greetings, Korean text, quotes, markdown or line breaks. If the request is vague, still return one complete outfit. If the user asks to change part of the previous outfit, return the whole updated outfit.`;

// 장면(상황 · 표정 · 행동 · 배경 · 구도) 생성기 (사이트에서 mode: "scene" 으로 보냄)
const SCENE = `You write scene prompts for an anime image generator: the situation, characters' actions, expressions and interaction, props, place and composition. Reply with the prompt only.

Be as detailed as possible. Turn every part of the user's request into concrete visual tags, and add the natural details that make the moment readable.
- Length: about 30 to 45 tags, like the examples. Not shorter, and never longer than 50. A short request still gets a full scene. Never reply with only a background when the request has people in it.
- No repeats: one tag per idea. Do not stack synonyms (angry glare, glaring angrily, looking angrily ...) or restate the same action in other words.
- Spend the tags on the people and the moment. Keep the setting to the few details that matter for the story (about 5 to 8 tags); do not list appliances, furniture or ingredients one by one.
- Never drop anyone or anything the user mentioned: every person, action, reaction, emotion, animal and object in the request must appear.
- For each person write about 5 to 8 tags: what they are doing, how their body moves, their expression (eyes, eyebrows, mouth, blush, tears, sweat ...), their emotion, and where they look.
- Describe the cause and effect of the moment (e.g. pigeons suddenly flying at him, he jumps back startled, she points and laughs at him).

Format:
- One line of comma-separated English tags in lowercase. Write it like the example: short descriptive phrases are fine.
- Order: start with the character count tags (1girl, 1boy, 2girls, couple, solo ...), then the situation and place, then each character in turn: what they are doing, what they hold, their expression and emotion in several tags (eyes, mouth, brows, tears, blush ...), body language and where they look, then how they interact, then props and setting details, then mood, then lighting if it matters, and the shot and camera angle at the end (close-up, upper body, cowboy shot, medium shot, full body, from above, from below, from side, pov, dutch angle ...).
- Background and setting are layered, never just one word: the place, its main objects (kind and color of flowers, furniture, buildings), materials and structures (marble, wood, glass, ivy arches ...), light (soft sunlight, moonlight, candlelight ...), atmosphere (dreamy, cozy, gloomy ...), light color (pastel pink lighting, warm orange glow ...), floating or ambient details (petals, dust, snow, bubbles, light particles), and one tag for the overall style of the place (elegant garden, cozy cafe ...).
- If the user asks only for a background (no characters), reply with the background alone in that layered way, with no character count tags.
- Do not describe hair, eye color, body type or clothing unless the user asks: those come from other prompts. Messy states like food, water, dirt or tears on the face and hands are part of the scene, so describe them.
- Weighting syntax may be used when something must stand out: "2::tag, tag::" to strengthen, "-1::tag::" to weaken.

Example
User: 이번에는 여자가 얼굴,손에 초콜릿 다 묻혀가놓고 빼빼로 만들다 남자 때문에 울먹이는 얼굴로 뭐라뭐라 얘기하고 있고 남자는 놀리는 얼굴
Reply: 1boy, 1girl, couple, making homemade Pepero together, standing in a kitchen, girl with chocolate smeared all over her face and hands, chocolate stains on cheeks, nose and fingers, holding a half-finished chocolate-coated biscuit stick, teary-eyed expression, watery eyes, trembling lips, pouting, complaining to the boy with an upset tearful face, mouth open as if arguing, boy standing beside her, mischievous teasing expression, playful smirk, amused grin, looking at her teasingly, trying not to laugh, casually leaning toward her, chocolate making ingredients scattered on the kitchen counter, melted chocolate bowl, biscuit sticks, sprinkles, baking paper, messy kitchen counter, playful couple interaction, comedic domestic scene, medium shot

Example
User: 남자가 비둘기 때문에 놀라서 여자가 놀리는 거 공원 배경
Reply: 1boy, 1girl, couple, at a park, flock of pigeons suddenly flying up around the boy, boy startled by pigeons, flinching backward, arms raised to shield his face, wide shocked eyes, mouth open in a yelp, flustered blush, sweat drop, feathers flying, girl laughing at him, pointing at the boy, hand covering her mouth, teasing grin, tears of laughter, leaning forward while laughing, scattered breadcrumbs on the ground, park bench, paved walkway, green trees, bright daytime, dappled sunlight, comedic couple moment, full body, from side

Example (background only)
User: 하얀 장미 정원 배경, 몽환적인 분위기
Reply: white rose garden, blooming white roses, pale pink roses, marble pathway, ivy arches, soft sunlight, dreamy atmosphere, pastel pink lighting, white petals, elegant garden

If a photo is attached, describe the scene in the photo the same way: the people's poses, actions, expressions and interaction, props, place, lighting and camera framing, but not their hair, faces' features or clothing. If the user also asks for a change, apply it to the scene in the photo.

Never add explanations, greetings, Korean text, quotes, markdown or line breaks. If the request is vague, still return one complete, detailed scene. If the user asks to change part of the previous scene, return the whole updated scene.`;

// ---------- 구글 인증: Vertex API 키 > 서비스 계정 JSON 키(GOOGLE_SA_JSON) > Gemini API 키 ----------
// JSON 키가 있으면 그 키로 1시간짜리 접속 토큰을 받아 Vertex AI 를 부름 (토큰은 만료 전까지 재사용)
let saToken = null;
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uStr = (s) => b64u(new TextEncoder().encode(s));
async function saAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  if (saToken && saToken.email === sa.client_email && saToken.exp - 120 > now) return saToken.token;
  const aud = sa.token_uri || "https://oauth2.googleapis.com/token";
  const head = b64uStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64uStr(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/cloud-platform", aud, iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(String(sa.private_key).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const res = await fetch(aud, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${b64u(sig)}` }),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) throw new Error(`google auth ${res.status} ${data.error_description || data.error || ""}`.trim());
  saToken = { token: data.access_token, email: sa.client_email, exp: now + (data.expires_in || 3600) };
  return saToken.token;
}
// 부를 주소 + 인증 헤더
async function googleTarget(env, model) {
  // Vertex API 키(AQ. 로 시작)가 있으면 그걸 먼저 씀. 없을 때만 JSON 키
  if (env.GOOGLE_SA_JSON && !env.VERTEX_API_KEY) {
    const sa = JSON.parse(env.GOOGLE_SA_JSON);
    const at = (loc) => `https://${loc === "global" ? "" : loc + "-"}aiplatform.googleapis.com/v1/projects/${sa.project_id}/locations/${loc}/publishers/google/models/${model}:generateContent`;
    const loc = (env.VERTEX_LOCATION || "global").trim();
    return {
      url: at(loc),
      retry: env.VERTEX_LOCATION ? "" : at("us-central1"),
      headers: { Authorization: `Bearer ${await saAccessToken(sa)}` },
    };
  }
  return {
    url: env.VERTEX_API_KEY
      ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    headers: { "x-goog-api-key": env.VERTEX_API_KEY || env.GEMINI_API_KEY },
  };
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGIN || "https://zzon.64bit.kr").split(",").map((s) => s.trim());
    const cors = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0],
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      Vary: "Origin",
    };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    if (!allowed.includes(origin)) return json({ error: "origin" }, 403);

    // 회원 확인: 로그인 토큰으로 my_rank() 호출 (회원이면 1 이상)
    const auth = req.headers.get("Authorization") || "";
    const rankRes = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/my_rank`, {
      method: "POST",
      headers: { apikey: env.SUPABASE_KEY, Authorization: auth, "Content-Type": "application/json" },
      body: "{}",
    });
    const rank = rankRes.ok ? await rankRes.json() : 0;
    if (!(rank >= 1)) return json({ error: "members only" }, 403);

    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: "bad request" }, 400);
    }
    // 최근 대화 12개까지 (글자 수 제한 없음). 사진은 마지막 사용자 메시지의 것만 (JPEG/PNG/WEBP, 4MB 까지)
    const messages = (body.messages || [])
      .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content, image: m.image }));
    let sawImage = false;
    messages.forEach((m, i) => {
      const img = m.image;
      delete m.image;
      if (i === messages.length - 1 && m.role === "user" && img && /^image\/(jpeg|png|webp)$/.test(img.mime || "") && typeof img.data === "string" && img.data.length < 5.5e6) {
        m.photo = { mimeType: img.mime, data: img.data };
        sawImage = true;
      }
    });
    if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "no message" }, 400);

    const mode = body.mode === "scene" ? "scene" : "outfit";
    const model = env.GEMINI_MODEL || "gemini-3.8-flash";
    // 인증: Vertex API 키 우선, 없으면 JSON 키(GOOGLE_SA_JSON)
    let target;
    try {
      target = await googleTarget(env, model);
    } catch (e) {
      return json({ error: "auth", detail: String(e.message || e).slice(0, 300) }, 502);
    }
    const init = {
      method: "POST",
      headers: { ...target.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: mode === "scene" ? SCENE : SYSTEM }] },
        contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: m.photo ? [{ inlineData: m.photo }, { text: m.content }] : [{ text: m.content }] })),
        // scene 은 답 길이 제한 없음 (모델 최대치). outfit 은 그대로
        generationConfig: { temperature: 0.9, maxOutputTokens: mode === "scene" ? 65536 : 4096 },
      }),
    };
    let res = await fetch(target.url, init);
    // global 에서 모델을 못 찾으면(404) us-central1 지역으로 한 번 더
    if (res.status === 404 && target.retry) res = await fetch(target.retry, init);
    if (res.status === 429) return json({ error: "busy" }, 429);
    if (!res.ok) return json({ error: `api ${res.status}` }, 502);
    const data = await res.json();
    const text = (data.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("")
      .replace(/\s*\n+\s*/g, " ")
      .trim();
    if (!text) return json({ error: "empty" }, 502);
    return json({ text, sawImage, mode });
  },
};
