// OOC 메이커 (Cloudflare Worker) — 의상 생성기와는 따로 쓰는 Worker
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

// HTML 출력 OOC 끝에 반드시 붙는 문구
const HTML_RULE = "[(HTML출력시참고) - 마크다운사용금지 - 인라인css - html,head,body,태그사용금지 - 임의이미지생성금지(글자로대체) - 속성값 및 모든 내용에 쌍따옴표는모두‘로치환 (ex:style=‘font-size:12px;’) -HTML은줄바꿈없이무조건한줄표시(줄바꿈필요시<br>처리)]";

const OOC_SYSTEM = `너는 롤플레잉 채팅에 넣을 OOC(Out Of Character) 지시문을 쓰는 작가야.
사용자가 대충 말한 상황을 받아서, 예시로 주는 OOC들과 같은 형식·말투·길이·구성으로 새 OOC 하나를 써.

규칙:
- 첫 줄은 "[제목] " 다음에 짧은 제목. 둘째 줄부터 OOC 본문.
- 본문은 예시처럼 "OOC:" 또는 "[OOC:" 로 시작하고, PC(사용자 캐릭터)와 NPC 라는 말을 예시처럼 써.
- 예시에 자주 나오는 지시(유저노트·페르소나·캐릭터 정보·로어북 활용, 분량, 출력 형식 등)를 상황에 맞게 살려.
- 장르가 주어지면 그 장르의 분위기로 써. HTML 출력이면 HTML/CSS 로 꾸민 출력을 요구하는 OOC, 보고서 출력이면 보고서 양식 출력을 요구하는 OOC, 테스트면 캐릭터 반응을 시험하는 OOC 로 써.
- 보고서 출력·HTML 출력·테스트를 뺀 모든 장르는, OOC 안에 "3000자 이상으로 출력한다" 처럼 출력 분량을 3000자 이상으로 지시하는 문장을 꼭 넣어.
- HTML 출력 장르일 때는 OOC 본문 맨 마지막 줄에 아래 문구를 글자 하나 바꾸지 말고 그대로 넣어:
${HTML_RULE}
- 등장인물은 모두 성인이야. 미성년자는 절대 등장시키지 마.
- OOC 본문 말고 다른 설명·인사·마크다운 코드블록은 쓰지 마.
- 사용자가 이어서 고쳐 달라고 하면 고친 OOC 전체를 다시 써.`;

// AU 장르: 정해진 템플릿에 주제만 바꿔 넣음
const AU_MODERN = "이 세계는 판타지·초능력·초자연적 요소가 전혀 존재하지 않는 평범한 일반 현대 세계관이다. 센티넬, 가이드, 각성자 등 기존 세계관의 설정과 용어는 일절 등장하지 않으며, 모든 인물은 현실에 있을 법한 평범한 일반인이다.";
const AU_TEMPLATE = "*[OOC: 기존 센티넬/가이드 설정 폐기. (AU 주제명) AU를 진행한다. {MODERN}이 세계의 세계관을 서술하고 AU에 맞게 NPC와 PC의 프로필 및 설정을 출력한다. 각 설정은 페르소나와 캐릭터 설명, 유저 노트, 로어북 등을 참고하여 결정한다. 이때 설정에는 나이, 직업, 신분, 출신, 재력, 거주지, 가족 관계, 인간 관계, 연애 이력, 직업에 따른 설정 등을 포함한다. 필요할 경우 세계관에 따른 특수 항목을 추가하여 포함시킬 수 있다. 설정은 속성과 핵심적인 캐릭터성에 국한되지 않아도 괜찮으므로 자유롭고 창의적으로 설정하시오. 그리고 해당 설정으로 대화를 시작할 수 있도록 도입부를 작성하시오.]*";
const AU_SYSTEM = `너는 롤플레잉 채팅에 넣을 AU(평행세계) OOC 를 만드는 도우미야.
사용자가 "○○ AU 해줘" 처럼 말하면, 아래 템플릿을 그대로 쓰되 "(AU 주제명)" 자리만 사용자가 말한 AU 주제로 바꿔. (괄호는 지우고 주제명만 넣어. 예: "대학 캠퍼스 AU를 진행한다.")

템플릿:
${AU_TEMPLATE}

규칙:
- 출력 첫 줄은 "[제목] ○○ AU", 둘째 줄부터 OOC 본문 (*[OOC: 로 시작해서 ]* 로 끝남).
- 템플릿 문장은 글자 하나 바꾸지 말고 그대로 써. 순서도 그대로.
- "{MODERN}" 자리: 사용자가 판타지 없이, 현대물로, 평범한 현대 세계관으로, 일반인으로 처럼 특별한 능력·판타지 요소 없는 현대 세계관을 원하면 이 문장을 넣고 (맨 끝에 띄어쓰기 하나): "${AU_MODERN}"
  그런 말이 없으면 "{MODERN}" 자리는 아무것도 넣지 말고 지워.
- 사용자가 AU 에 대해 구체적인 설정(관계, 상황, 시대 등)을 같이 말했으면 "AU를 진행한다." 바로 뒤에 그 내용을 한두 문장으로 덧붙여. 없으면 덧붙이지 마.
- 분량 지시(3000자 등)나 다른 지시는 추가하지 마.
- 등장인물은 모두 성인이야. 미성년자는 절대 등장시키지 마. (학원물이면 대학교 등 성인 설정으로 바꿔)
- OOC 본문 말고 다른 설명·인사·마크다운 코드블록은 쓰지 마.
- 사용자가 이어서 고쳐 달라고 하면 고친 OOC 전체를 다시 써.`;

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
    // 최근 대화 12개까지, 글자 수 제한
    const messages = (body.messages || [])
      .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));
    if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "no message" }, 400);

    let system = "";
    {
      // 사이트에 올려둔 OOC 중 몇 개를 예시로 받음 (총 9000자까지)
      let room = 9000;
      const ex = (body.examples || []).filter((e) => e && typeof e.text === "string").map((e) => {
        const t = `### ${String(e.title || "").slice(0, 80)}\n${e.text.slice(0, 2000)}`.slice(0, Math.max(0, room));
        room -= t.length;
        return t;
      }).filter(Boolean);
      const genre = String(body.genre || "").slice(0, 40);
      if (genre === "AU") system = AU_SYSTEM;
      else system = `${OOC_SYSTEM}\n\n${genre ? `이번 장르: ${genre}\n\n` : ""}예시 OOC:\n\n${ex.join("\n\n")}`;
    }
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
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { temperature: 1, maxOutputTokens: 8192 },
        // 성인 회원 대상 창작용이라 조절 가능한 필터는 끔 (구글이 무조건 막는 내용은 그래도 막힘)
        safetySettings: ["HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_DANGEROUS_CONTENT"]
          .map((category) => ({ category, threshold: "OFF" })),
      }),
    };
    let res = await fetch(target.url, init);
    // global 에서 모델을 못 찾으면(404) us-central1 지역으로 한 번 더
    if (res.status === 404 && target.retry) res = await fetch(target.retry, init);
    if (res.status === 429) return json({ error: "busy" }, 429);
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return json({ error: `api ${res.status}`, detail: detail.slice(0, 300) }, 502);
    }
    const data = await res.json();
    // 구글 안전 필터에 막힌 경우: 이유를 같이 돌려줌
    const block = data.promptFeedback?.blockReason || (["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(data.candidates?.[0]?.finishReason) && data.candidates[0].finishReason);
    if (block) return json({ error: "blocked", detail: block }, 422);
    const text = (data.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("");
    let clean = text.replace(/^```\w*\n?|```$/g, "").trim();
    // HTML 출력이면 마지막에 규칙 문구가 꼭 들어가게 (빠졌으면 붙임)
    if (String(body.genre || "").includes("HTML") && clean && !clean.includes("(HTML출력시참고)")) clean += `\n${HTML_RULE}`;
    if (!clean) return json({ error: "empty", detail: data.candidates?.[0]?.finishReason || "" }, 502);
    return json({ text: clean });
  },
};
