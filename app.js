(function () {
  const $ = (sel) => document.querySelector(sel);
  const content = $("#content");
  const modal = $("#modal");
  const modalBody = $("#modal-body");

  // 다른 스크립트(admin.js)와 공유하는 상태
  const App = (window.App = {
    data: null,
    admin: false,
    render: () => route(),
    openModal,
    closeModal,
    toast,
    esc,
  });

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  const num = (i) => String(i + 1).padStart(2, "0");
  const pairById = (id) => App.data.pairs.find((p) => p.id === id);

  function thumb(src, alt) {
    if (!src) return `<div class="thumb empty"></div>`;
    return `<div class="thumb"><img src="${esc(App.mediaUrl(src))}" alt="${esc(alt)}" loading="lazy"
      onerror="this.parentNode.classList.add('empty');this.remove()"></div>`;
  }

  // 관리자 모드에서만 보이는 편집 버튼
  function tools(col, i, move = true) {
    return `<div class="adm-tools">
      ${move ? `<button type="button" data-act="move" data-col="${col}" data-i="${i}" data-dir="-1" title="앞으로">←</button>
      <button type="button" data-act="move" data-col="${col}" data-i="${i}" data-dir="1" title="뒤로">→</button>` : ""}
      <button type="button" data-act="edit" data-col="${col}" data-i="${i}" title="수정">✎</button>
      <button type="button" data-act="del" data-col="${col}" data-i="${i}" title="삭제">✕</button>
    </div>`;
  }
  const addBtn = (col, label) => `<button type="button" class="pill-btn" data-act="add" data-col="${col}">+ ${label}</button>`;
  App.tools = tools;
  App.addBtn = addBtn;

  // ---------- 즐겨찾기 (이 브라우저에만 저장) ----------
  let favs = new Set();
  try { favs = new Set(JSON.parse(localStorage.getItem("promm_favs") || "[]")); } catch {}
  function toggleFav(id) {
    favs.has(id) ? favs.delete(id) : favs.add(id);
    try { localStorage.setItem("promm_favs", JSON.stringify([...favs])); } catch {}
  }

  // ---------- pages ----------
  // 장르 토글 열림 상태 (다시 그려도 유지)
  const openGenres = new Set();
  document.addEventListener("toggle", (e) => {
    const d = e.target.closest?.("[data-genre-box]");
    if (d) d.open ? openGenres.add(d.dataset.genreBox) : openGenres.delete(d.dataset.genreBox);
  }, true);

  // ---------- 메인 (흑백 에디토리얼) ----------
  let ftCur = 0, ftList = [], relGenre = null;
  const short = (t) => String(t || "").trim().toLowerCase();

  function heroHtml() {
    const pairs = App.data.pairs, i = ftList[ftCur], p = pairs[i];
    if (!p) return "";
    return `<div class="hc-head">
        <div class="hc-id"><small>pair</small><b>${esc(p.title)}</b><small>${esc(p.male?.name)} × ${esc(p.female?.name)}</small></div>
        <div class="hc-btns">
          <button type="button" class="pb" data-open="pairs" data-i="${i}">prompt</button>
          <button type="button" class="pc" data-info="${i}" aria-label="Pair Info">i</button>
        </div>
        <button type="button" class="star ${favs.has(p.id) ? "on" : ""}" data-fav="${esc(p.id)}" aria-label="즐겨찾기">${favs.has(p.id) ? "★" : "☆"}</button>
      </div>
      <div class="hc-stage" data-open="pairs" data-i="${i}">
        ${thumb(p.image, p.title)}
        <p class="hc-label">${esc(short(p.tag) || "zzon")}</p>
        <p class="hc-huge">${esc(short(p.title))}</p>
        <p class="hc-vol">( vol.${num(ftCur)} )</p>
        <p class="hc-side">character<br>prompt<br>archive</p>
        ${ftList.length > 1 ? `<button type="button" class="hc-next" data-ft-step="1">next ›</button>` : ""}
      </div>`;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ft-step]");
    if (b && ftList.length) {
      ftCur = (ftCur + 1) % ftList.length;
      const el = document.getElementById("hc");
      el.innerHTML = heroHtml();
      el.classList.remove("swap"); void el.offsetWidth; el.classList.add("swap");
      return;
    }
    const c = e.target.closest("[data-rel-genre]");
    if (c) {
      relGenre = relGenre === c.dataset.relGenre ? null : c.dataset.relGenre;
      document.querySelectorAll("[data-rel-genre]").forEach((x) => x.classList.toggle("on", x.dataset.relGenre === relGenre));
      document.getElementById("rel-view").innerHTML = relView();
    }
  });

  const mini = (col, x, i) => {
    const solo = col === "girls";
    return `<article class="mini" data-open="${col}" data-i="${i}">
      ${tools(col, i)}
      ${thumb(x.image, x.title)}
      <p>${esc(solo ? x.female?.name : x.title)}</p>
      <div class="mini-sub">
        <small>${esc(solo ? x.title : `${x.male?.name || ""} × ${x.female?.name || ""}`)}</small>
        <button type="button" class="mini-info" data-info="${i}" ${solo ? `data-col="girls"` : ""}>${solo ? "profile" : "info"} ›</button>
      </div>
    </article>`;
  };
  function relView() {
    if (!relGenre) return "";
    const { pairs, genres = [] } = App.data;
    if (relGenre === "ONLY GIRL") {
      const girls = App.data.girls || [];
      return `<div class="rv-head"><span>only girl</span><span>( ${girls.length} )</span></div>
        ${girls.length ? `<div class="mini-grid">${girls.map((c, i) => mini("girls", c, i)).join("")}</div>` : `<p class="genre-empty">아직 캐릭터가 없어요.</p>`}
        <div class="adm-bar"><button type="button" class="pill-btn" data-act="add" data-col="girls">+ 캐릭터 추가</button></div>`;
    }
    const list = pairs.map((p, i) => (p.genre === relGenre && genres.includes(p.genre) ? i : -1)).filter((i) => i >= 0);
    return `<div class="rv-head"><span>${esc(short(relGenre))}</span><span>( ${list.length} )</span></div>
      ${list.length ? `<div class="mini-grid">${list.map((i) => mini("pairs", pairs[i], i)).join("")}</div>` : `<p class="genre-empty">아직 페어가 없어요.</p>`}
      <div class="adm-bar"><button type="button" class="pill-btn" data-act="add" data-col="pairs" data-genre="${esc(relGenre)}">+ 이 장르에 페어 추가</button></div>`;
  }

  // ---------- 의상 프롬프트 생성기 (Supabase 함수 outfit-chat → Claude) ----------
  const OUTFIT_API = "https://outfit-chat.jenojeno0423.workers.dev/"; // 사이트 정보에서 다른 주소로 바꿀 수 있음
  let ocMsgs = [], ocBusy = false, ocErr = "", ocImg = null; // ocImg: 보낼 사진 (data URL)
  // 생성기 종류: outfit(의상) · scene(배경 · 구도). 같은 Worker 에 mode 로 구분해서 보냄. 대화는 종류마다 따로
  const OC_MODES = {
    outfit: { label: "outfit", ask: "이 사진 속 의상을 프롬프트로 만들어줘", ph: "",
      hint: `원하는 분위기나 아이템을 적으면 의상 프롬프트만 만들어줘요.<br>옷 사진을 올리면 그 옷을 프롬프트로 바꿔줘요. (📎 · 📋 · Ctrl+V)<br>"치마를 바지로" 처럼 이어서 고쳐도 돼요.` },
    scene: { label: "scene", ask: "이 사진의 장면과 구도를 프롬프트로 만들어줘", ph: "",
      hint: `상황을 자세히 적을수록 좋아요.<br>누가 뭘 하는지, 표정, 분위기, 장소를 적으면 장면 프롬프트로 만들어줘요.<br>배경만 적으면 배경만 만들어줘요.<br>사진을 올리면 그 장면을 프롬프트로 바꿔줘요. (📎 · 📋 · Ctrl+V)<br>머리 · 옷은 outfit 에서 만들어요.` },
  };
  let ocMode = "outfit";
  const ocStore = { outfit: [], scene: [] };
  const OC_ASKS = Object.values(OC_MODES).map((m) => m.ask);
  function ocLogHtml() {
    if (!ocMsgs.length && !ocBusy && !ocErr) return `<p class="oc-hint">${OC_MODES[ocMode].hint}</p>`; // 안내 문구는 채팅창 위에 (입력칸 예시 글씨는 없음)
    return ocMsgs.map((m) => m.role === "user"
      ? `<div class="oc-q">${m.image ? `<img src="${esc(m.image)}" alt="첨부한 사진">` : ""}${m.content && !(m.image && OC_ASKS.includes(m.content)) ? `<p>${esc(m.content)}</p>` : ""}</div>`
      : `<div class="oc-a"><p>${esc(m.content)}</p><button type="button" class="oc-copy" data-copy="${esc(m.content)}">copy</button></div>`).join("")
      + (ocBusy ? `<p class="oc-wait"><i></i><i></i><i></i></p>` : "")
      + (ocErr ? `<p class="oc-err">${esc(ocErr)}</p>` : "");
  }
  // 사진: 긴 변 1024px JPEG 로 줄여서 보냄 (용량 · 속도)
  function ocShrink(file) {
    return new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1024 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        ok(c.toDataURL("image/jpeg", .85));
      };
      img.onerror = () => no(new Error("사진을 읽을 수 없어요."));
      img.src = URL.createObjectURL(file);
    });
  }
  async function ocAttach(file) {
    if (!file || !/^image\//.test(file.type)) return;
    try { ocImg = await ocShrink(file); ocErr = ""; } catch (err) { ocErr = err.message; }
    ocPaintAttach(); ocPaint();
  }
  function ocPaintAttach() {
    const box = document.getElementById("oc-att");
    if (!box) return;
    box.hidden = !ocImg;
    box.innerHTML = ocImg ? `<img src="${esc(ocImg)}" alt=""><span>이 사진으로 만들기</span><button type="button" data-oc-unatt aria-label="사진 빼기">×</button>` : "";
  }
  document.addEventListener("change", (e) => { if (e.target.id === "oc-file") { ocAttach(e.target.files[0]); e.target.value = ""; } });
  // 붙여넣기: 입력칸에서, 또는 다른 글자 칸이 아닌 곳에서 붙여넣어도 사진이면 첨부 (홈 화면에 생성기가 있을 때)
  document.addEventListener("paste", (e) => {
    if (!document.getElementById("oc-form")) return;
    const t = e.target;
    if (t.id !== "oc-in" && (t.closest?.("input, textarea, [contenteditable]") || !document.getElementById("modal").hidden)) return;
    const cd = e.clipboardData;
    const f = [...(cd?.files || [])].find((x) => /^image\//.test(x.type))
      || [...(cd?.items || [])].filter((x) => x.kind === "file" && /^image\//.test(x.type)).map((x) => x.getAsFile()).find(Boolean);
    if (f) { e.preventDefault(); ocAttach(f); }
  });
  // 붙여넣기 버튼: 복사해 둔 사진을 바로 읽음 (휴대폰처럼 입력칸에 사진 붙여넣기가 안 될 때)
  async function ocPasteBtn() {
    try {
      if (!navigator.clipboard?.read) throw new Error("이 브라우저는 버튼 붙여넣기를 지원하지 않아요. 입력칸에 붙여넣거나 📎 로 골라주세요.");
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((x) => /^image\//.test(x));
        if (type) { const blob = await item.getType(type); return ocAttach(new File([blob], "paste", { type })); }
      }
      throw new Error("복사한 사진이 없어요. 사진을 먼저 복사해 주세요.");
    } catch (err) {
      ocErr = err.name === "NotAllowedError" ? "붙여넣기를 허용해 주세요. (브라우저가 물어보면 '붙여넣기' 를 눌러요)" : err.message;
      ocPaint();
    }
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-oc-unatt]")) { ocImg = null; ocPaintAttach(); }
    else if (e.target.closest("[data-oc-pick]")) document.getElementById("oc-file")?.click();
    else if (e.target.closest("[data-oc-paste]")) ocPasteBtn();
  });

  function ocPaint() {
    const log = document.getElementById("oc-log");
    if (!log) return;
    log.innerHTML = ocLogHtml();
    log.scrollTop = log.scrollHeight;
    const r = document.querySelector("[data-oc-reset]");
    if (r) r.hidden = !ocMsgs.length;
  }
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "oc-form") return;
    e.preventDefault();
    const inp = document.getElementById("oc-in");
    const img = ocImg, mode = ocMode, q = inp.value.trim() || (img ? OC_MODES[mode].ask : "");
    if (!q || ocBusy) return;
    inp.value = "";
    ocImg = null; ocPaintAttach();
    ocMsgs.push(img ? { role: "user", content: q, image: img } : { role: "user", content: q });
    ocBusy = true; ocErr = "";
    ocPaint();
    try {
      const api = (App.data.site?.outfitApi || OUTFIT_API).trim();
      const { data: ss } = await App.sb.auth.getSession();
      let res;
      try {
        res = await fetch(api, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${ss.session?.access_token || ""}` },
          // 사진은 이번에 보낸 것만 실어 보냄 (이전 사진은 [사진] 표시만)
          body: JSON.stringify({ mode, messages: ocMsgs.slice(-12).map((m, i, a) => {
            if (!m.image) return { role: m.role, content: m.content };
            if (i !== a.length - 1) return { role: m.role, content: `[사진] ${m.content}` };
            const [, mime, data] = m.image.match(/^data:([^;]+);base64,(.*)$/) || [];
            return { role: m.role, content: m.content, image: { mime, data } };
          }) }),
        });
      } catch {
        throw new Error("생성기 주소에 연결하지 못했어요. 주소를 확인해 주세요.");
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 403 ? "회원만 쓸 수 있어요." : res.status === 429 ? "지금 요청이 많아요. 잠시 후 다시 해주세요." : "만들지 못했어요. 다시 해주세요.");
      if (!data?.text) throw new Error("만들지 못했어요. 다시 해주세요.");
      ocMsgs.push({ role: "assistant", content: data.text });
      // 예전 Worker 는 사진도 scene 도 몰라서 글자 · 의상으로만 만듦 → 알려줌
      if (mode === "scene" && data.mode !== "scene") ocErr = "배경 · 구도 생성은 아직 준비 중이에요. Cloudflare 의 outfit-chat Worker 를 새 코드로 바꿔주세요. (지금 답은 의상 생성기가 만든 거예요)";
      else if (img && !data.sawImage) ocErr = "사진은 아직 못 읽어요. Cloudflare 의 outfit-chat Worker 를 새 코드로 바꿔주세요. (지금 답은 글자만 보고 만든 거예요)";
    } catch (err) {
      ocMsgs.pop();
      inp.value = OC_ASKS.includes(q) ? "" : q;
      if (img) { ocImg = img; ocPaintAttach(); }
      ocErr = err.message;
    }
    ocBusy = false;
    ocPaint();
  });
  document.addEventListener("click", (e) => {
    const sw = e.target.closest("[data-oc-mode]");
    if (sw && sw.dataset.ocMode !== ocMode && !ocBusy) {
      ocStore[ocMode] = ocMsgs;
      ocMode = sw.dataset.ocMode;
      ocMsgs = ocStore[ocMode];
      ocErr = "";
      document.querySelectorAll("[data-oc-mode]").forEach((b) => b.classList.toggle("on", b.dataset.ocMode === ocMode));
      const inp = document.getElementById("oc-in");
      if (inp) inp.placeholder = OC_MODES[ocMode].ph;
      ocPaint();
      return;
    }
    if (!e.target.closest("[data-oc-reset]")) return;
    ocMsgs = []; ocStore[ocMode] = ocMsgs; ocErr = ""; ocImg = null; ocPaintAttach();
    ocPaint();
  });

  function renderHome() {
    const { pairs, genres = [] } = App.data;
    const genreOf = (p) => (genres.includes(p.genre) ? p.genre : "");
    const mainIdx = pairs.map((p, i) => (genreOf(p) ? -1 : i)).filter((i) => i >= 0);
    ftList = mainIdx.filter((i) => pairs[i].image);
    if (!ftList.length) ftList = pairs.map((p, i) => (p.image ? i : -1)).filter((i) => i >= 0);
    if (ftCur >= ftList.length) ftCur = 0;
    if (relGenre && relGenre !== "ONLY GIRL" && !genres.includes(relGenre)) relGenre = null;
    const chips = [...genres, "ONLY GIRL"].map((g) => `<button type="button" class="chip ${relGenre === g ? "on" : ""}" data-rel-genre="${esc(g)}">${esc(g)}</button>`).join("");
    return `
      <div class="adm-bar">${addBtn("pairs", "페어 추가")}${addBtn("genres", "장르 관리")}<span class="owner-only">${addBtn("site", "사이트 정보")}</span></div>
      <div class="row-head"><span>more pairs <i>›</i></span><span>( ${mainIdx.length} )</span></div>
      ${mainIdx.length ? `<div class="mini-grid">${mainIdx.map((i) => mini("pairs", pairs[i], i)).join("")}</div>` : ""}
      <div class="rel-wrap">
      <section class="rel">
        <div class="rel-l">
          <p class="rel-t">related :</p>
          <p class="rel-s">zzon also keeps</p>
          <div class="chips">${chips}</div>
        </div>
        <div class="rel-r oc">
          <div class="oc-head"><div class="oc-modes" role="tablist">${Object.entries(OC_MODES).map(([k, m]) => `<button type="button" class="pb pb-sm ${k === ocMode ? "on" : ""}" data-oc-mode="${k}" role="tab">${m.label}</button>`).join("")}</div><button type="button" class="oc-reset" data-oc-reset ${ocMsgs.length ? "" : "hidden"}>reset</button></div>
          <div class="oc-log" id="oc-log">${ocLogHtml()}</div>
          <div class="oc-att" id="oc-att" ${ocImg ? "" : "hidden"}>${ocImg ? `<img src="${esc(ocImg)}" alt=""><span>이 사진으로 만들기</span><button type="button" data-oc-unatt aria-label="사진 빼기">×</button>` : ""}</div>
          <form class="oc-form" id="oc-form" autocomplete="off">
            <button type="button" class="oc-pick" data-oc-pick aria-label="옷 사진 첨부" title="옷 사진 첨부"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5 12.6 19.9a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8"/></svg></button>
            <button type="button" class="oc-pick oc-paste" data-oc-paste aria-label="복사한 사진 붙여넣기" title="복사한 사진 붙여넣기"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4.5V3h6v1.5M9 11h6M9 15h4"/></svg></button>
            <input type="file" id="oc-file" accept="image/*" hidden>
            <input type="text" id="oc-in" placeholder="${esc(OC_MODES[ocMode].ph)}" enterkeyhint="send">
            <button type="submit" class="pb">send</button>
          </form>
        </div>
      </section>
      <div id="rel-view" class="rel-view">${relView()}</div>
      </div>`;
  }

  // asset 하위 페이지들 (같은 형태). col 은 데이터 이름
  const ASSET_PAGES = [
    { col: "npc", route: "/npc", title: "NPC" },
    { col: "gallery", route: "/gallery", title: "ASSET" },
    { col: "jaktae", route: "/jaktae", title: "작태" },
  ];

  function renderGallery(col = "gallery") {
    const gallery = App.data[col] || [];
    const page = ASSET_PAGES.find((x) => x.col === col);
    // section 이름별로 묶기 (처음 나온 순서대로)
    const groups = new Map();
    gallery.forEach((g, i) => {
      const key = (g.section || "").trim();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    });
    const shot = (i) => {
      const g = gallery[i];
      const p = pairById(g.pair);
      return `<figure class="shot" data-open="${col}" data-i="${i}">
        ${tools(col, i)}
        ${thumb(g.image, g.caption)}
        <figcaption class="shot-cap"><span>${esc(g.caption || p?.title || "")}</span>${p?.tag ? `<span class="pill">${esc(p.tag)}</span>` : ""}</figcaption>
      </figure>`;
    };
    const sections = [...groups].map(([name, idx]) => `<section class="g-section">
        ${name || groups.size > 1 ? `<div class="block-title">${esc(name || "ETC")}
          ${name ? `<span class="adm-inline"><button type="button" class="pill-btn" data-act="rename-section" data-col="${col}" data-section="${esc(name)}">이름 변경</button></span>` : ""}</div>` : ""}
        <div class="gallery gallery-${col}">${idx.map(shot).join("")}</div>
        <div class="adm-bar g-add"><button type="button" class="pill-btn" data-act="add" data-col="${col}" data-section="${esc(name)}">+ 이 줄에 사진 추가</button></div>
      </section>`).join("");
    const tabs = ASSET_PAGES.map((x) => `<a href="#${x.route}" class="${x.col === col ? "on" : ""}">${esc(x.title)}</a>`).join("");
    return `<div class="page-head"><h1>${esc(page.title)}</h1><p>사진을 누르면 프롬프트가 열려요</p>
        <nav class="sub-tabs">${tabs}</nav></div>
      <div class="adm-bar">${addBtn(col, "사진 추가")}</div>
      ${sections || `<p class="link-empty">아직 사진이 없어요.</p>`}`;
  }

  // OOC: 사진 없이 글만. 에셋처럼 구분별 줄로 묶음
  // OOC 검색어 (다시 그려도 유지)
  let oocQuery = "";

  // 검색어를 형광펜으로 표시 (글은 먼저 이스케이프)
  function mark(text, q) {
    const safe = esc(text);
    const words = String(q || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return safe;
    const re = new RegExp(words.map((w) => esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi");
    return safe.replace(re, (m) => `<mark>${m}</mark>`);
  }

  // NPC ⇄ PC 바꾸기 (글마다 따로, 이 화면에서만)
  const oocSwapped = new Set();
  function swapPc(text) {
    return String(text || "").replace(/\b(npc|pc)\b/gi, (m) => {
      const to = m.length === 3 ? "pc" : "npc";
      if (m === m.toUpperCase()) return to.toUpperCase();
      if (m[0] === m[0].toUpperCase()) return to[0].toUpperCase() + to.slice(1);
      return to;
    });
  }
  const oocText = (i) => (oocSwapped.has(i) ? swapPc(App.data.ooc[i].text) : App.data.ooc[i].text);
  const swapBtn = (i) => `<button type="button" class="ooc-swap ${oocSwapped.has(i) ? "on" : ""}" data-ooc-swap="${i}" title="글 속 NPC 와 PC 를 서로 바꿔요">NPC ⇄ PC</button>`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ooc-swap]");
    if (!b) return;
    const i = Number(b.dataset.oocSwap);
    oocSwapped.has(i) ? oocSwapped.delete(i) : oocSwapped.add(i);
    const card = document.querySelector(`.ooc-card[data-i="${i}"]`);
    if (card) card.outerHTML = oocCard(i, oocQuery.trim());
    if (b.closest(".ooc-pop")) showOoc(i);
  });

  function oocCard(i, q = "") {
    const o = App.data.ooc[i];
    return `<article class="ooc-card" data-open="ooc" data-i="${i}">
      ${tools("ooc", i)}
      ${q && o.section ? `<span class="pill ooc-sec">${mark(o.section, q)}</span>` : ""}
      ${o.title ? `<h3 class="ooc-title">${mark(o.title, q)}</h3>` : ""}
      <p class="ooc-text">${mark(oocText(i), q)}</p>
      <div class="ooc-foot">${swapBtn(i)}<button type="button" class="pill-btn dark" data-copy="${esc(oocText(i))}">Copy</button></div>
    </article>`;
  }

  // 검색어가 있으면 결과만, 없으면 구분별 토글
  function oocListHtml() {
    const list = App.data.ooc || [];
    const q = oocQuery.trim();
    if (q) {
      const words = q.toLowerCase().split(/\s+/);
      const hits = list.map((o, i) => i).filter((i) => {
        const o = list[i];
        const hay = `${o.title || ""} ${o.text || ""} ${o.section || ""}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      });
      return `<p class="ooc-count">'${esc(q)}' 검색 결과 ${hits.length}개</p>
        ${hits.length ? `<div class="ooc-grid">${hits.map((i) => oocCard(i, q)).join("")}</div>` : `<p class="link-empty">찾는 OOC 가 없어요.</p>`}`;
    }
    const groups = new Map();
    list.forEach((o, i) => {
      const key = (o.section || "").trim();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    });
    // 구분 없는 글은 위에 그대로, 구분마다 토글
    const loose = groups.get("") || [];
    const toggles = [...groups].filter(([name]) => name).map(([name, idx]) => {
      const key = `ooc:${name}`;
      return `<details class="genre" data-genre-box="${esc(key)}" ${openGenres.has(key) ? "open" : ""}>
        <summary><span class="genre-name">${esc(name)}</span><span class="genre-count">${idx.length}</span></summary>
        <div class="genre-body">
          <div class="ooc-grid">${idx.map((i) => oocCard(i)).join("")}</div>
          <div class="adm-bar genre-add">
            <button type="button" class="pill-btn" data-act="add" data-col="ooc" data-section="${esc(name)}">+ 이 구분에 OOC 추가</button>
            <button type="button" class="pill-btn" data-act="rename-section" data-col="ooc" data-section="${esc(name)}">구분 이름 변경</button>
          </div>
        </div>
      </details>`;
    }).join("");
    return `${loose.length ? `<div class="ooc-grid">${loose.map((i) => oocCard(i)).join("")}</div>` : ""}
      ${toggles ? `<div class="genres ooc-genres">${toggles}</div>` : ""}
      ${list.length ? "" : `<p class="link-empty">아직 OOC 가 없어요.</p>`}`;
  }

  function renderOOC() {
    return `<div class="page-head"><h1>OOC</h1><p>누르면 전체 글이 열려요</p></div>
      <div class="ooc-search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4a6 6 0 1 0 3.87 10.59l4.27 4.27 1.41-1.41-4.27-4.27A6 6 0 0 0 10 4zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/></svg>
        <input type="search" id="ooc-q" placeholder="키워드로 OOC 검색" value="${esc(oocQuery)}" autocomplete="off" enterkeyhint="search">
        <button type="button" class="ooc-clear" aria-label="검색어 지우기" ${oocQuery ? "" : "hidden"}>✕</button>
      </div>
      <div class="om-open-row"><button type="button" class="om-open" data-om-open><i></i>OOC MAKER <span>›</span></button></div>
      <div class="adm-bar">${addBtn("ooc", "OOC 추가")}<button type="button" class="pill-btn" data-act="import" data-col="ooc">파일로 가져오기</button></div>
      <div id="ooc-list">${oocListHtml()}</div>`;
  }

  // 입력할 때마다 목록만 다시 그림 (검색창 포커스 유지)
  document.addEventListener("input", (e) => {
    if (e.target.id !== "ooc-q") return;
    oocQuery = e.target.value;
    document.getElementById("ooc-list").innerHTML = oocListHtml();
    document.querySelector(".ooc-clear").hidden = !oocQuery;
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".ooc-clear")) return;
    oocQuery = "";
    const q = document.getElementById("ooc-q");
    q.value = "";
    q.focus();
    document.getElementById("ooc-list").innerHTML = oocListHtml();
    e.target.closest(".ooc-clear").hidden = true;
  });

  // ---------- OOC 메이커: 장르 + 대충 적은 상황 → 올려둔 OOC 형식으로 새 OOC (Worker → Gemini) ----------
  const OOC_API = "https://ooc-maker.jenojeno0423.workers.dev/"; // OOC 메이커 전용 Worker (사이트 정보에서 바꿀 수 있음)
  const HTML_RULE = "[(HTML출력시참고) - 마크다운사용금지 - 인라인css - html,head,body,태그사용금지 - 임의이미지생성금지(글자로대체) - 속성값 및 모든 내용에 쌍따옴표는모두‘로치환 (ex:style=‘font-size:12px;’) -HTML은줄바꿈없이무조건한줄표시(줄바꿈필요시<br>처리)]";
  const OM_GENRES = ["코믹", "로맨스", "로맨스 코미디", "에로", "피폐 · 집착", "일상", "HTML 출력", "보고서 출력", "테스트", "AU", "자유"];
  let omGenre = "로맨스", omMsgs = [], omBusy = false, omErr = "";
  const omSwapped = new Set(); // NPC ⇄ PC 바꾼 답 (답 번호)
  const omOut = (k) => { const r = omSplit(omMsgs[k].content); return omSwapped.has(k) ? { title: r.title, text: swapPc(r.text) } : r; };
  // 장르에 맞는 예시를 고름 (HTML 은 html 이 들어간 글, 보고서는 보고서 글 …), 모자라면 아무거나
  function omExamples() {
    const all = (App.data.ooc || []).filter((o) => o.text);
    const key = { "HTML 출력": /html|<div|css/i, "보고서 출력": /보고서|리포트|report/i, "테스트": /테스트|test/i, "에로": /섹스|야하|19|에로/i, "코믹": /코믹|웃|개그/i }[omGenre];
    const hit = key ? all.filter((o) => key.test(`${o.title} ${o.text}`)) : [];
    const rest = all.filter((o) => !hit.includes(o)).sort(() => Math.random() - 0.5);
    return [...hit.sort(() => Math.random() - 0.5), ...rest].slice(0, 5).map((o) => ({ title: o.title || "", text: o.text }));
  }
  const omSplit = (t) => {
    const m = String(t).match(/^\s*\[제목\]\s*(.+)\n([\s\S]*)$/);
    return m ? { title: m[1].trim(), text: m[2].trim() } : { title: "", text: String(t).trim() };
  };
  function omLogHtml() {
    if (!omMsgs.length && !omBusy && !omErr) return `<p class="oc-hint">장르를 고르고 원하는 상황을 대충 적어주세요.<br>올려둔 OOC 들과 같은 형식으로 만들어줘요. 이어서 "더 길게", "말투 바꿔줘" 처럼 고쳐 달라고 해도 돼요.</p>`;
    const canAdd = App.rank >= 3;
    return omMsgs.map((m, k) => {
      if (m.role === "user") return `<p class="oc-q">${esc(m.content)}</p>`;
      const { title, text } = omOut(k);
      return `<div class="om-a">
        ${title ? `<b>${esc(title)}</b>` : ""}
        <p>${esc(text)}</p>
        <div class="om-a-btns">
          <button type="button" class="ooc-swap ${omSwapped.has(k) ? "on" : ""}" data-om-swap="${k}" title="NPC 와 PC 를 서로 바꿔요">NPC ⇄ PC</button>
          ${canAdd ? `<button type="button" class="pill-btn" data-om-save="${k}">OOC 에 추가</button>` : ""}
          <button type="button" class="pill-btn dark" data-copy="${esc(text)}">Copy</button>
        </div>
      </div>`;
    }).join("")
      + (omBusy ? `<p class="oc-wait"><i></i><i></i><i></i></p>` : "")
      + (omErr ? `<p class="oc-err">${esc(omErr)}</p>` : "");
  }
  // AU 템플릿 (Worker 와 같은 문장). 입력에서 주제만 뽑아 넣음
  const AU_MODERN = "이 세계는 판타지·초능력·초자연적 요소가 전혀 존재하지 않는 평범한 일반 현대 세계관이다. 센티넬, 가이드, 각성자 등 기존 세계관의 설정과 용어는 일절 등장하지 않으며, 모든 인물은 현실에 있을 법한 평범한 일반인이다. ";
  function omAu(q) {
    const modern = /판타지\s*(없|X|x|빼|말고)|현대|일반인|평범/.test(q);
    let topic = q.replace(/(에이유|AU|au)\s*(로|으로)?\s*(해\s*줘|해줘|진행|만들어\s*줘|부탁|ㄱㄱ|가자)?[\s\S]*$/, "")
      .replace(/^(이번엔|이번에는|그럼|음)\s*/, "").trim().replace(/[!.~\s]+$/, "");
    if (!topic || topic.length > 30) topic = q.split(/[,.!\n]/)[0].replace(/(에이유|AU|au).*$/, "").trim().slice(0, 30) || "새로운";
    return `[제목] ${topic} AU\n*[OOC: 기존 센티넬/가이드 설정 폐기. ${topic} AU를 진행한다. ${modern ? AU_MODERN : ""}이 세계의 세계관을 서술하고 AU에 맞게 NPC와 PC의 프로필 및 설정을 출력한다. 각 설정은 페르소나와 캐릭터 설명, 유저 노트, 로어북 등을 참고하여 결정한다. 이때 설정에는 나이, 직업, 신분, 출신, 재력, 거주지, 가족 관계, 인간 관계, 연애 이력, 직업에 따른 설정 등을 포함한다. 필요할 경우 세계관에 따른 특수 항목을 추가하여 포함시킬 수 있다. 설정은 속성과 핵심적인 캐릭터성에 국한되지 않아도 괜찮으므로 자유롭고 창의적으로 설정하시오. 그리고 해당 설정으로 대화를 시작할 수 있도록 도입부를 작성하시오.]*`;
  }
  function omPaint() {
    const log = document.getElementById("om-log");
    if (!log) return;
    log.innerHTML = omLogHtml();
    log.scrollTop = log.scrollHeight;
    document.querySelectorAll("[data-om-genre]").forEach((b) => b.classList.toggle("on", b.dataset.omGenre === omGenre));
  }
  function openOocMaker() {
    openModal(`<div class="form om-pop">
      <div class="om-top"><h2>OOC MAKER</h2><button type="button" class="oc-reset" data-om-reset>reset</button></div>
      <div class="om-genres">${OM_GENRES.map((g) => `<button type="button" class="om-g ${g === omGenre ? "on" : ""}" data-om-genre="${esc(g)}">${esc(g)}</button>`).join("")}</div>
      <div class="om-log" id="om-log">${omLogHtml()}</div>
      <form class="om-form" id="om-form" autocomplete="off">
        <textarea id="om-in" rows="2"></textarea>
        <button type="submit" class="pb">만들기</button>
      </form>
    </div>`);
    modal.querySelector(".modal-box").classList.add("om-box");
    const log = document.getElementById("om-log");
    log.scrollTop = log.scrollHeight;
  }
  async function omSend() {
    const inp = document.getElementById("om-in");
    const q = inp.value.trim();
    if (!q || omBusy) return;
    inp.value = "";
    omMsgs.push({ role: "user", content: q });
    omBusy = true; omErr = "";
    omPaint();
    try {
      const { data: ss } = await App.sb.auth.getSession();
      let res;
      try {
        res = await fetch((App.data.site?.oocApi || OOC_API).trim(), {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${ss.session?.access_token || ""}` },
          body: JSON.stringify({ genre: omGenre, examples: omExamples(), messages: omMsgs.slice(-8) }),
        });
      } catch {
        throw new Error("생성기 주소에 연결하지 못했어요.");
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.text) {
        const why = data.error === "blocked" ? `구글 안전 필터에 막혔어요 (${data.detail}). 표현을 조금 바꿔서 다시 해주세요.`
          : res.status === 403 ? "회원만 쓸 수 있어요." : res.status === 429 ? "지금 요청이 많아요. 잠시 후 다시 해주세요."
          : `만들지 못했어요. 다시 해주세요. (${[res.status, data.error, data.detail].filter(Boolean).join(" · ").slice(0, 160)})`;
        throw new Error(why);
      }
      // HTML 출력이면 마지막에 규칙 문구가 꼭 들어가게
      let text = data.text;
      if (omGenre === "HTML 출력" && !text.includes("(HTML출력시참고)")) text += `\n${HTML_RULE}`;
      // 예전 Worker 가 맨 끝에 덧붙이던 "출력은 반드시 3000자 이상으로 한다." 줄은 지움
      text = text.replace(/\n*출력은 반드시 3000자 이상으로 한다\.?\s*$/, "");
      // AU: 예전 Worker 라 템플릿이 안 나왔으면 여기서 직접 만듦
      if (omGenre === "AU" && !text.includes("기존 센티넬/가이드 설정 폐기")) text = omAu(q);
      omMsgs.push({ role: "assistant", content: text });
    } catch (err) {
      omMsgs.pop();
      inp.value = q;
      omErr = err.message;
    }
    omBusy = false;
    omPaint();
  }
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "om-form") return;
    e.preventDefault();
    omSend();
  });
  document.addEventListener("keydown", (e) => {
    // 엔터로 보내기, 쉬프트+엔터는 줄바꿈
    if (e.target.id === "om-in" && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); omSend(); }
  });
  document.addEventListener("click", async (e) => {
    if (e.target.closest("[data-om-open]")) return openOocMaker();
    const g = e.target.closest("[data-om-genre]");
    if (g) { omGenre = g.dataset.omGenre; return omPaint(); }
    if (e.target.closest("[data-om-reset]")) { omMsgs = []; omErr = ""; omSwapped.clear(); return omPaint(); }
    const sw = e.target.closest("[data-om-swap]");
    if (sw) {
      const k = Number(sw.dataset.omSwap);
      omSwapped.has(k) ? omSwapped.delete(k) : omSwapped.add(k);
      const log = document.getElementById("om-log"), top = log?.scrollTop;
      omPaint();
      if (log) log.scrollTop = top; // 바꿔도 보던 자리 유지
      return;
    }
    const sv = e.target.closest("[data-om-save]");
    if (sv && App.saveData) {
      const { title, text } = omOut(Number(sv.dataset.omSave));
      sv.disabled = true;
      try { await App.saveData((d) => { d.ooc = d.ooc || []; d.ooc.push({ id: `o${Date.now()}`, section: "OOC MAKER", title: title || "OOC MAKER", text }); }); sv.textContent = "추가했어요"; } catch (err) { sv.disabled = false; alert(`저장하지 못했어요: ${err.message}`); }
    }
  });

  // ---------- 쭌식이 채팅: ARCH 페이지 내용을 다 아는 롯데리아 ARCH 지점 알바생 (Worker → Gemini) ----------
  const ARCH_API = "https://arch-chat.jenojeno0423.workers.dev/"; // 사이트 정보에서 바꿀 수 있음
  let jjMsgs = [], jjBusy = false, jjErr = "";
  // ARCH 페이지 데이터를 글로 정리 (사진·색·위치 같은 건 빼고, 요원 상세 프로필 HTML 은 글자만)
  function archContext() {
    const skip = /^(photo|photoPrompt|labels|pos|v|color|icon|image|cardsV|id)$/;
    const plain = (h) => { const d = document.createElement("div"); d.innerHTML = h; return (d.textContent || "").replace(/\s+/g, " ").trim(); };
    const walk = (x, depth) => {
      if (x == null || x === "") return "";
      if (Array.isArray(x)) return x.map((y) => walk(y, depth)).filter(Boolean).join("\n");
      if (typeof x === "object") {
        return Object.entries(x).filter(([k, v]) => !skip.test(k) && v !== "" && v != null)
          .map(([k, v]) => {
            if (k === "card") return `${"  ".repeat(depth)}상세 프로필: ${plain(v)}`;
            const inner = walk(v, depth + 1);
            return typeof v === "object" ? `${"  ".repeat(depth)}${k}:\n${inner}` : `${"  ".repeat(depth)}${k}: ${inner}`;
          }).join("\n");
      }
      return String(x);
    };
    const w = App.data.world || {};
    const notes = (w.jj?.notes || "").trim();
    const { jj, ...rest } = w;
    // 메인 페어 정보도 같이 (커플·이름·프로필)
    const pairs = (App.data.pairs || []).filter((p) => p.title || p.male?.name).map((p) => ({ 페어: p.title, 남캐: p.male?.name, 여캐: p.female?.name, 설명: p.info?.intro, 남캐프로필: p.male?.profile, 여캐프로필: p.female?.profile }));
    return `${notes ? `[중요 설정]\n${notes}\n\n` : ""}${walk(rest, 0)}\n\n[페어 목록]\n${walk(pairs, 0)}`;
  }
  function jjLogHtml() {
    if (!jjMsgs.length && !jjBusy && !jjErr) return `<p class="oc-hint">롯데리아 ARCH 지점 알바생 쭌식이. ARCH 에 대해 아무거나 물어봐.</p>`;
    return jjMsgs.map((m) => m.role === "user" ? `<p class="oc-q">${esc(m.content)}</p>` : `<p class="jj-a">${esc(m.content)}</p>`).join("")
      + (jjBusy ? `<p class="oc-wait"><i></i><i></i><i></i></p>` : "")
      + (jjErr ? `<p class="oc-err">${esc(jjErr)}</p>` : "");
  }
  function jjPaint() {
    const log = document.getElementById("jj-log");
    if (!log) return;
    log.innerHTML = jjLogHtml();
    log.scrollTop = log.scrollHeight;
  }
  function openJj() {
    openModal(`<div class="form jj-pop">
      <div class="om-top"><h2><span class="jj-dot"></span>쭌식이</h2><button type="button" class="oc-reset" data-jj-reset>reset</button></div>
      <p class="jj-sub">롯데리아 ARCH 지점 알바생</p>
      <div class="om-log jj-log" id="jj-log">${jjLogHtml()}</div>
      <form class="oc-form jj-form" id="jj-form" autocomplete="off">
        <input type="text" id="jj-in" enterkeyhint="send" aria-label="쭌식이에게 보낼 말">
        <button type="submit" class="pb">send</button>
      </form>
    </div>`);
    modal.querySelector(".modal-box").classList.add("jj-box");
    jjPaint();
    document.getElementById("jj-in").focus();
  }
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "jj-form") return;
    e.preventDefault();
    const inp = document.getElementById("jj-in");
    const q = inp.value.trim();
    if (!q || jjBusy) return;
    inp.value = "";
    jjMsgs.push({ role: "user", content: q });
    jjBusy = true; jjErr = "";
    jjPaint();
    try {
      const { data: ss } = await App.sb.auth.getSession();
      let res;
      try {
        res = await fetch((App.data.site?.archApi || ARCH_API).trim(), {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${ss.session?.access_token || ""}` },
          body: JSON.stringify({ context: archContext(), messages: jjMsgs.slice(-20) }),
        });
      } catch {
        throw new Error("채팅 주소에 연결하지 못했어요.");
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.text) {
        throw new Error(data.error === "blocked" ? `구글 안전 필터에 막혔어요 (${data.detail}).`
          : res.status === 403 ? "회원만 쓸 수 있어요." : res.status === 429 ? "지금 요청이 많아요. 잠시 후 다시 해주세요."
          : `대답하지 못했어요. 다시 해주세요. (${[res.status, data.error, data.detail].filter(Boolean).join(" · ").slice(0, 160)})`);
      }
      jjMsgs.push({ role: "assistant", content: data.text });
    } catch (err) {
      jjMsgs.pop();
      inp.value = q;
      jjErr = err.message;
    }
    jjBusy = false;
    jjPaint();
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-jj-open]")) return openJj();
    if (e.target.closest("[data-jj-reset]")) { jjMsgs = []; jjErr = ""; jjPaint(); }
  });

  function showOoc(i) {
    const o = App.data.ooc[i];
    const text = oocText(i);
    detail = null;
    openModal(`<div class="form ooc-pop">
      ${o.section ? `<span class="pill">${esc(o.section)}</span>` : ""}
      <h2>${esc(o.title || "OOC")}</h2>
      <div class="prompt">
        <div class="prompt-head"><b></b>
          <span class="copy-btns">${swapBtn(i)}<button type="button" class="pill-btn dark" data-copy="${esc(text)}">Copy</button></span>
        </div>
        <div class="prompt-text"><p>${esc(text)}</p></div>
      </div>
    </div>`);
  }

  function renderLinks() {
    const links = App.data.links || [];
    const host = (u) => { try { return new URL(u).host; } catch { return ""; } };
    const card = (i) => {
      const l = links[i];
      const name = l.title || host(l.url).replace(/^www\./, "") || l.url;
      return `<div class="link-card">
        <a class="lk" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" style="--dot:${esc(l.dot || "#111111")}">
          <span class="lk-top"><i class="lk-dot"></i><span class="lk-host">${esc(host(l.url))}</span></span>
          <span class="lk-title">${esc(name)}</span>
        </a>
        ${tools("links", i)}
      </div>`;
    };
    // 장르(토글) → 구분(구분선) 순서로 묶기. 처음 나온 순서대로
    const byGenre = new Map();
    links.forEach((l, i) => {
      const g = (l.genre || "").trim(), s = (l.section || "").trim();
      if (!byGenre.has(g)) byGenre.set(g, new Map());
      const secs = byGenre.get(g);
      if (!secs.has(s)) secs.set(s, []);
      secs.get(s).push(i);
    });
    const sectionsHtml = (secs) => [...secs].map(([name, idx]) => `<section class="g-section">
        ${name ? `<div class="block-title">${esc(name)}</div>` : ""}
        <div class="link-grid">${idx.map(card).join("")}</div>
      </section>`).join("");
    const top = byGenre.has("") ? sectionsHtml(byGenre.get("")) : "";
    const boxes = [...byGenre].filter(([g]) => g).map(([g, secs]) => {
      const key = `link:${g}`, n = [...secs.values()].reduce((a, x) => a + x.length, 0);
      return `<details class="genre" data-genre-box="${esc(key)}" ${openGenres.has(key) ? "open" : ""}>
        <summary><span class="genre-name">${esc(g)}</span><span class="genre-count">${n}</span></summary>
        <div class="genre-body">
          ${sectionsHtml(secs)}
          <div class="adm-bar genre-add"><button type="button" class="pill-btn" data-act="add" data-col="links" data-genre="${esc(g)}">+ 이 장르에 링크 추가</button></div>
        </div>
      </details>`;
    }).join("");
    return `<div class="page-head"><h1>LINK</h1><p>모아둔 링크</p></div>
      <div class="adm-bar">${addBtn("links", "링크 추가")}</div>
      ${top}
      ${boxes ? `<div class="genres">${boxes}</div>` : ""}
      ${links.length ? "" : `<p class="link-empty">아직 링크가 없어요.</p>`}`;
  }

  function renderSoon(k) {
    return `<div class="page-head"><h1>준비중</h1><p>archive ${k}.</p></div>
      <div class="soon"><p>아직 준비중인 페이지예요.</p><small>coming soon</small></div>`;
  }

  const routes = {
    "/": { title: "Pairs", render: renderHome },
    "/gallery": { title: "Asset", render: () => renderGallery("gallery") },
    "/jaktae": { title: "작태", render: () => renderGallery("jaktae") },
    "/npc": { title: "NPC", render: () => renderGallery("npc") },
    "/world": { title: "ARCH", render: () => App.renderWorld() },
    "/link": { title: "Link", render: renderLinks },
    "/ooc": { title: "OOC", render: renderOOC },
    // archive a: 캘린더 (calendar.js) · b / c: 아직 준비중인 페이지
    "/archive-a": { title: "Schedule", render: () => (App.renderCalendar ? App.renderCalendar() : renderSoon("a")) },
    "/archive-b": { title: "준비중", render: () => renderSoon("b") },
    "/archive-c": { title: "준비중", render: () => renderSoon("c") },
  };

  function route() {
    if (!App.data) return;
    let path = location.hash.replace(/^#/, "") || "/";
    if (path === "/arch") path = "/world"; // #/arch 주소로 들어와도 ARCH 페이지
    if (path === "/asset") path = "/gallery"; // #/asset 주소로 들어와도 ASSET 페이지
    const r = routes[path] || routes["/"];
    document.body.classList.toggle("world-mode", path === "/world");
    content.innerHTML = r.render();
    if (path === "/world") App.afterWorld();
    const site = App.data.site || {};
    const brand = site.title || "ZZON";
    $(".brand").textContent = brand;
    document.title = `${r.title} · ${brand}`;
    document.querySelectorAll("[data-route]").forEach((a) =>
      a.classList.toggle("active", a.dataset.route === path || (a.dataset.route === "/gallery" && !a.classList.contains("side-sub") && (path === "/jaktae" || path === "/npc"))));
    document.querySelector(".nav-drop")?.classList.remove("open");
  }

  // ---------- prompt popup ----------
  // 첫 단락(외형) + 둘째 단락(의상). 의상은 칩을 눌러야 나옴
  function promptBlock(name, base, outfit) {
    if (!name && !base && !outfit) return "";
    const full = [base, outfit].filter(Boolean).join("\n\n");
    return `<div class="prompt">
      <div class="prompt-head">
        <b>${esc(name)}</b>
        <span class="copy-btns">
          <button type="button" class="pill-btn" data-copy="${esc(base)}">Copy</button>
          <button type="button" class="pill-btn dark" data-copy="${esc(full)}">Full Copy</button>
        </span>
      </div>
      <div class="prompt-text">${base ? `<p>${esc(base)}</p>` : ""}${outfit ? `<p class="outfit">${esc(outfit)}</p>` : ""}</div>
    </div>`;
  }

  // 직접 만든 의상 옵션: "이름 = 태그, -뺄말, -신발"
  const PART_KO = { "상의": "top", "하의": "bottom", "신발": "shoes" };
  // 옵션은 의상(제복 · 사복 …)마다 따로 (variants[k].opts)
  function customOpts() {
    const v = detail && App.data[detail.col]?.[detail.i]?.variants?.[detail.sel];
    return (v?.opts || []).map((l) => {
      const m = String(l).match(/^(.+?)\s*[=:]\s*(.*)$/);
      const name = (m ? m[1] : l).trim(), tags = (m ? m[2] : "").split(",").map((t) => t.trim()).filter(Boolean);
      const who = (tags.find((t) => /^@[AB]$/i.test(t)) || "").slice(1).toUpperCase();
      const drop = tags.filter((t) => t[0] === "-").map((t) => t.slice(1).trim()).filter(Boolean);
      return { name, who, add: tags.filter((t) => t[0] !== "-" && t[0] !== "@"), parts: drop.map((t) => PART_KO[t]).filter(Boolean), remove: drop.filter((t) => !PART_KO[t]).map((t) => t.toLowerCase()) };
    }).filter((o) => o.name);
  }
  // 고른 옵션 중 이 캐릭터(male = A, female = B)에 붙는 것만
  const activeOpts = (opt, k) => { const all = customOpts(), me = k === "male" ? "A" : "B"; return [...(opt.custom || [])].map((n) => all[n]).filter((o) => o && (!o.who || o.who === me)); };
  // 고른 옵션의 "-뺄말" 이 들어간 태그를 뺌
  function stripTags(text, opt, k) {
    const rm = activeOpts(opt, k).flatMap((o) => o.remove);
    if (!text || !rm.length) return text;
    return text.split(",").filter((t) => !rm.some((r) => t.toLowerCase().includes(r))).map((t) => t.trim()).filter(Boolean).join(", ");
  }
  // 상의/하의/신발을 체크박스 설정에 맞춰 합침
  function outfitText(o, opt, k) {
    if (!o) return "";
    const act = activeOpts(opt, k), off = new Set(act.flatMap((x) => x.parts));
    const parts = [];
    if (!off.has("top")) parts.push(o.top);
    if (!opt.upper) {
      if (!off.has("bottom")) parts.push(o.bottom);
      if (!opt.noShoes && !off.has("shoes")) parts.push(o.shoes);
    }
    let t = stripTags(parts.map((x) => (x || "").trim()).filter(Boolean).join(" "), opt, k);
    const add = act.flatMap((x) => x.add).join(", ");
    if (add) t = t ? `${t.replace(/[,\s]+$/, "")}, ${add}` : add;
    return t;
  }

  // 지금 열려 있는 팝업 상태
  let detail = null;

  function showPrompt(col, i) {
    let people, variants, image, title, sub, tag;
    const fromPair = (p) => [
      { k: "male", name: p.male?.name, base: p.male?.base || "" },
      { k: "female", name: p.female?.name, base: p.female?.base || "" },
    ];
    if (col === "pairs") {
      const p = App.data.pairs[i];
      people = fromPair(p);
      variants = p.variants || [];
      image = p.image;
      title = p.title;
      tag = p.tag;
    } else if (col === "girls") {
      const c = App.data.girls[i];
      people = [{ k: "female", name: c.female?.name, base: c.female?.base || "" }];
      variants = c.variants || [];
      image = c.image;
      title = c.title || c.female?.name;
      tag = c.tag;
      sub = c.title ? c.female?.name || "" : "";
    } else {
      if (col === "ooc") return showOoc(i);
      return showGalleryPrompt(App.data[col][i]);
    }
    if (col === "pairs") sub = `${people[0].name || ""} × ${people[1].name || ""}`;
    detail = { col, i, people, variants, image, title, sel: -1, opt: { upper: false, noShoes: false, custom: new Set() } };
    const tabs = variants.length
      ? `<div class="variants">${variants.map((v, k) => `<button type="button" class="vtab" data-variant="${k}">${esc(v.label || "의상")}${v.sub ? ` <em>${esc(v.sub)}</em>` : ""}</button>`).join("")}</div>
        <div class="outfit-opts" hidden>
          <label><input type="checkbox" data-opt="upper"> 상반신만</label>
          <label><input type="checkbox" data-opt="noShoes"> 신발 없이</label>
          <span class="opt-custom"></span>
          <button type="button" class="opt-edit edit-only" data-opt-edit data-col="${col}" data-i="${i}" data-v="-1" title="의상 옵션 추가 · 수정">+ 옵션</button>
        </div>`
      : "";
    openModal(`<div class="detail">
      <div class="detail-visual">
        <div id="detail-img"></div>
        ${tabs}
      </div>
      <div class="detail-info">
        ${tag ? `<span class="pill">${esc(tag)}</span>` : ""}
        <h2>${esc(title)}</h2>
        <p class="sub">${esc(sub)}</p>
        <div id="detail-prompts"></div>
      </div>
    </div>`);
    renderDetail();
  }

  // PAIR INFO: 페어 프로필 팝업
  function showInfo(i, col = "pairs") {
    const solo = col === "girls";
    const p = App.data[col][i];
    const info = p.info || {};
    const card = (who, k) => {
      const pr = who?.profile || {};
      const lb = pr.labels || {};
      const rows = [[lb.realname || "이름", pr.realname], [lb.team || "소속", pr.team], [lb.grade || "등급", pr.grade], [lb.element || "속성", pr.element], [lb.age || "나이", pr.age]];
      const block = (label, text) => (text ? `<div class="id-block"><h4>${label}</h4><p>${esc(text)}</p></div>` : "");
      return `<article class="id-card">
        <button type="button" class="id-photo" data-idphoto="${i}:${k}" data-col="${col}" aria-label="공식 프롬프트 보기">${thumb(pr.photo, pr.codename || who?.name)}
          <span class="id-photo-hint">공식 프롬프트</span></button>
        <p class="id-code">${esc(pr.codename || who?.name || "")}</p>
        <dl class="id-rows">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v || "—")}</dd>`).join("")}</dl>
        ${block("성격", pr.personality)}
        ${pr.secret ? `<details class="id-block id-secret"><summary>비밀 설정</summary><p>${esc(pr.secret)}</p></details>` : ""}
        ${block("TMI", pr.tmi)}
      </article>`;
    };
    openModal(`<div class="pinfo">
      <header class="pinfo-head">
        ${p.tag ? `<span class="pill">${esc(p.tag)}</span>` : ""}
        <p class="pinfo-kicker">${solo ? "PROFILE" : "PAIR INFO"}</p>
        <h2>${esc(solo ? p.title || p.female?.name : p.title)}</h2>
        ${info.intro ? `<p class="pinfo-intro">${esc(info.intro)}</p>` : ""}
      </header>
      <div class="pinfo-people ${solo ? "solo" : ""}">${solo ? card(p.female, "female") : card(p.male, "male") + card(p.female, "female")}</div>
    </div>`);
  }

  // PAIR INFO 증명사진을 누르면: 공식 프롬프트 한 단락
  function showIdPrompt(i, k, col = "pairs") {
    const p = App.data[col][i];
    const who = p[k] || {};
    const pr = who.profile || {};
    const text = pr.photoPrompt || "";
    openModal(`<div class="detail idp">
      <div class="detail-visual"><div class="id-photo id-photo-lg">${thumb(pr.photo, pr.codename || who.name)}</div></div>
      <div class="detail-info">
        <button type="button" class="pill-btn back-btn" data-info="${i}" data-col="${col}">← ${col === "girls" ? "Profile" : "Pair Info"}</button>
        <h2>${esc(pr.codename || who.name || "")}</h2>
        <p class="sub">${esc(p.title)}</p>
        ${text ? `<div class="prompt">
          <div class="prompt-head"><b>공식 프롬프트</b>
            <span class="copy-btns"><button type="button" class="pill-btn dark" data-copy="${esc(text)}">Copy</button></span>
          </div>
          <div class="prompt-text"><p>${esc(text)}</p></div>
        </div>` : `<p class="sub">아직 공식 프롬프트가 없어요.</p>`}
      </div>
    </div>`);
  }

  // 갤러리: 기본은 프롬프트 한 단락, '페어 프롬프트 사용'이면 A / B 두 단락
  function showGalleryPrompt(g) {
    detail = null;
    const block = (label, text) => `<div class="prompt">
      <div class="prompt-head"><b>${label}</b>
        <span class="copy-btns"><button type="button" class="pill-btn dark" data-copy="${esc(text)}">Copy</button></span>
      </div>
      <div class="prompt-text"><p>${esc(text)}</p></div>
    </div>`;
    const body = g.pairMode
      ? [g.promptA && block("A", g.promptA), g.promptB && block("B", g.promptB)].filter(Boolean).join("")
      : g.prompt ? block("Prompt", g.prompt) : "";
    openModal(`<div class="detail">
      <div class="detail-visual">${thumb(g.image, g.caption)}</div>
      <div class="detail-info">
        ${g.section ? `<span class="pill">${esc(g.section)}</span>` : ""}
        <h2>${esc(g.caption || "")}</h2>
        <p class="sub"></p>
        ${body || `<p class="sub">아직 프롬프트가 없어요.</p>`}
      </div>
    </div>`);
  }

  function renderDetail() {
    const { variants, sel, opt, people } = detail;
    const v = variants[sel];
    document.getElementById("detail-img").innerHTML = thumb(v?.image || detail.image, detail.title);
    document.getElementById("detail-prompts").innerHTML =
      people.map((p) => promptBlock(p.name, v ? stripTags(p.base, opt, p.k) : p.base, outfitText(v?.[p.k], opt, p.k))).join("");
    document.querySelectorAll(".vtab").forEach((b) => b.classList.toggle("active", Number(b.dataset.variant) === sel));
    const opts = document.querySelector(".outfit-opts");
    if (opts) {
      opts.hidden = !v;
      const shoes = opts.querySelector('[data-opt="noShoes"]');
      shoes.disabled = opt.upper; // 상반신만이면 신발은 이미 빠짐
      // 이 의상의 옵션 체크박스
      opts.querySelector(".opt-custom").innerHTML = customOpts().map((o, k) => `<label><input type="checkbox" data-opt="c:${k}" ${opt.custom.has(k) ? "checked" : ""}> ${esc(o.name)}</label>`).join("");
      opts.querySelector("[data-opt-edit]").dataset.v = sel;
    }
  }

  function selectVariant(k) {
    detail.sel = detail.sel === k ? -1 : k; // 같은 칩을 다시 누르면 의상 끄기
    detail.opt.custom.clear(); // 옵션은 의상마다 다름
    renderDetail();
  }

  let lockY = 0;
  function openModal(html) {
    modalBody.innerHTML = html;
    // 아이폰에서도 뒤 페이지가 움직이지 않게 고정 (스크롤 위치 기억)
    if (modal.hidden) {
      lockY = window.scrollY;
      Object.assign(document.body.style, { position: "fixed", top: `-${lockY}px`, left: "0", right: "0", overflow: "hidden" });
    }
    modal.hidden = false;
    const box = modal.querySelector(".modal-box");
    box.className = "modal-box";
    box.scrollTop = 0;
  }
  function closeModal() {
    const wasOpen = !modal.hidden;
    modal.hidden = true;
    modalBody.innerHTML = "";
    if (wasOpen) {
      Object.assign(document.body.style, { position: "", top: "", left: "", right: "", overflow: "" });
      window.scrollTo(0, lockY);
    }
  }

  function toast(msg, ms = 1600) {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    toast("복사했어요");
  }

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-act]")) return; // admin.js 가 처리
    if (e.target.closest("[data-ft-step], [data-rel-genre], [data-ooc-swap]")) return; // 메인 '다음' 버튼 · 장르 칩
    const fav = e.target.closest("[data-fav]");
    if (fav) {
      toggleFav(fav.dataset.fav);
      route();
      return;
    }
    const vt = e.target.closest("[data-variant]");
    if (vt) return selectVariant(Number(vt.dataset.variant));
    const op = e.target.closest("[data-opt]");
    if (op) {
      const ck = op.dataset.opt;
      if (ck.startsWith("c:")) op.checked ? detail.opt.custom.add(+ck.slice(2)) : detail.opt.custom.delete(+ck.slice(2));
      else detail.opt[ck] = op.checked;
      return renderDetail();
    }
    const cp = e.target.closest("[data-copy]");
    if (cp) return copy(cp.dataset.copy);
    const idp = e.target.closest("[data-idphoto]");
    if (idp) {
      const [pi, pk] = idp.dataset.idphoto.split(":");
      return showIdPrompt(Number(pi), pk, idp.dataset.col || "pairs");
    }
    const info = e.target.closest("[data-info]");
    if (info) return showInfo(Number(info.dataset.info), info.dataset.col || "pairs");
    const open = e.target.closest("[data-open]");
    if (open) showPrompt(open.dataset.open, Number(open.dataset.i));
  });
  // asset 하위 메뉴: ▾ 를 누르면 열고, 바깥을 누르면 닫음
  document.addEventListener("click", (e) => {
    const drop = document.querySelector(".nav-drop");
    if (!drop) return;
    if (e.target.closest(".drop-btn")) drop.classList.toggle("open");
    else if (!e.target.closest(".nav-drop")) drop.classList.remove("open");
  });
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  $("#modal-close").addEventListener("click", closeModal);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeModal(); });
  window.addEventListener("hashchange", () => { closeModal(); route(); window.scrollTo(0, 0); });

  $("#year").textContent = new Date().getFullYear();

  // ---------- 다크 모드 버튼 ----------
  const darkNow = () => {
    const t = document.documentElement.dataset.theme;
    return t === "dark";
  };
  const paintTheme = () => { const b = $("#theme-btn span"); if (b) b.textContent = darkNow() ? "light" : "dark"; };
  $("#theme-btn")?.addEventListener("click", () => {
    const next = darkNow() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("zzon_theme", next); } catch {}
    paintTheme();
  });
  paintTheme();

  // 예전 형식을 지금 형식으로 변환
  // 지금 형식: male/female.base = 외형 프롬프트
  //           variants[].male/female = { top, bottom, shoes } 의상 프롬프트
  App.normalize = (d) => {
    d.links ??= [];
    d.jaktae ??= [];
    d.npc ??= [];
    // 한 번만: '묶은머리' 옵션만 지움 (공통 · 페어 옵션 모두)
    if (!d.optFix1) {
      const keep = (l) => !/^\s*묶은\s*머리\s*([=:]|$)/.test(String(l));
      if (d.outfitOpts?.list) d.outfitOpts.list = d.outfitOpts.list.filter(keep);
      for (const c of ["pairs", "girls"]) for (const it of d[c] || []) if (it.opts) it.opts = it.opts.filter(keep);
      d.optFix1 = 1;
    }
    d.ooc ??= [];
    d.girls ??= [];
    d.genres ??= ["ARCH", "MO1", "月とナイフ", "ETC"];
    if (!d.genresV) {
      // 한 번만: ARCH 장르를 MO1 위에 추가 (나중에 지우면 다시 생기지 않음)
      if (!d.genres.includes("ARCH")) {
        const at = d.genres.indexOf("MO1");
        d.genres.splice(at < 0 ? 0 : at, 0, "ARCH");
      }
      d.genresV = 1;
    }
    // 갤러리: 예전의 남/여 개별 프롬프트는 한 단락으로 합침
    for (const g of d.gallery || []) {
      if (g.prompt === undefined && (g.male || g.female)) {
        g.prompt = [g.male?.prompt, g.female?.prompt].filter(Boolean).join("\n\n");
      }
      delete g.male;
      delete g.female;
    }
    // 예전 세계관 형식이면 ARCH 기본 내용으로 교체 (쭌식이 들어오면 저장됨)
    const W = window.WORLD_DEFAULT;
    if (!d.world || !(d.world.v >= 2)) d.world = structuredClone(W);
    if (d.world.v < 3) {
      // v3: 요원 증명사진 추가 (이름이 같으면 기본 사진을 채워 넣음)
      const photoOf = {};
      for (const t of W.teams) for (const m of t.members) photoOf[m.name] = m.photo;
      for (const t of d.world.teams || []) for (const m of t.members || []) m.photo ??= photoOf[m.name] || "";
      d.world.v = 3;
    }
    if (d.world.v < 4) {
      // v4: VANGUARD 3팀 줄 추가 (2팀 바로 다음)
      const teams = (d.world.teams ??= []);
      if (!teams.some((t) => t.name === "VANGUARD 3팀")) {
        const at = teams.findIndex((t) => t.name === "VANGUARD 2팀");
        teams.splice(at < 0 ? teams.length : at + 1, 0, { name: "VANGUARD 3팀", cls: "S-CLASS", members: [] });
      }
      d.world.v = 4;
    }
    if (d.world.v < 6) {
      // v5~6: 요원 상세 프로필(증명사진을 누르면 뜨는 팝업) 기본값 — 비어 있는 요원만 채움 (v6: 휴고)
      const cards = window.AGENT_CARDS || {};
      for (const t of d.world.teams || []) for (const m of t.members || []) if (!m.card && cards[(m.name || "").trim()]) m.card = cards[(m.name || "").trim()];
      d.world.v = 6;
    }
    // 쭌식이 메모 기본값 (한 번만, 이후엔 ARCH 편집에서 수정)
    if (!d.world.jj) d.world.jj = { notes: "신드롬의 연인이자 아내는 리아." };
    // 예전 편집 화면(상세 프로필 칸이 없던 버전)으로 저장하면 card 가 통째로 빠짐 → 기본값으로 되살림
    // (편집에서 일부러 비운 경우는 card 가 "" 로 남으므로 그대로 둠)
    {
      const cards = window.AGENT_CARDS || {};
      for (const t of d.world.teams || []) for (const m of t.members || []) {
        const k = (m.name || "").trim();
        if (m.card === undefined && cards[k]) m.card = cards[k];
      }
    }
    for (const p of d.pairs || []) {
      p.male ??= {};
      p.female ??= {};
      if (!Array.isArray(p.variants)) {
        p.variants = [];
        if (p.male.prompt || p.female.prompt)
          p.variants.push({ label: "제복", sub: "", image: "", male: p.male.prompt || "", female: p.female.prompt || "" });
      }
      for (const k of ["male", "female"]) {
        delete p[k].prompt;
        if (p[k].base === undefined) {
          const first = p.variants[0]?.[k];
          const base = typeof first === "string" ? first.split(/\n\s*\n/)[0].trim() : "";
          p[k].base = base;
          for (const v of p.variants)
            if (typeof v[k] === "string" && v[k].startsWith(base)) v[k] = v[k].slice(base.length).trim();
        }
        for (const v of p.variants)
          if (typeof v[k] !== "object" || !v[k]) v[k] = { top: v[k] || "", bottom: "", shoes: "" };
      }
    }
    return d;
  };

  // 데이터는 로그인 후 auth.js 가 불러와서 App.render() 를 호출함
})();
