// 로그인 / 회원가입(초대 코드) / 데이터 불러오기
(function () {
  const SUPABASE_URL = "https://psmfizpqfpyxfbygoedo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_WGflck45xCAvjTbLOW8MVQ_-Ngle1cu";
  const BUCKET = "media";
  const URL_TTL = 60 * 60 * 6; // 서명된 주소 유효시간(초)

  const App = window.App;
  const esc = App.esc;

  // 등급: 쭌식(owner) > ARCH PRIMA > Vanguard > Acolyte
  const ROLE_NAMES = (App.ROLE_NAMES = { owner: "쭌식", prima: "ARCH PRIMA", vanguard: "Vanguard", acolyte: "Acolyte" });
  const RANKS = { owner: 4, prima: 3, vanguard: 2, acolyte: 1 };
  App.rank = 0;
  const sb = (App.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY));
  const gate = document.getElementById("gate");

  // ---------- 비공개 파일 주소 ----------
  // 저장소 경로(images/..., bgm/...) → 서명된 주소. 예전 경로(img/...)나 http 주소는 그대로
  // 서명된 주소는 6시간 뒤 만료됨 → 만든 시각을 기억해두고 5시간이 지나면 새로 받음
  const urls = new Map(); // path → { url, at }
  const FRESH = (URL_TTL - 60 * 60) * 1000;
  const isRemote = (src) => src && !/^(https?:|data:|blob:|img\/)/.test(src);
  // 저장소를 공개로 바꾸면(SQL 한 줄) 만료 없는 영구 주소를 씀. 공개가 아니면 예전처럼 임시 주소.
  let publicMode = false, publicChecked = false;
  const publicUrl = (p) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${p.split("/").map(encodeURIComponent).join("/")}`;
  async function detectPublic(paths) {
    if (publicChecked) return;
    const sample = paths.find(isRemote);
    if (!sample) return;
    publicChecked = true;
    try { publicMode = (await fetch(publicUrl(sample), { method: "HEAD" })).ok; } catch { publicMode = false; }
  }
  App.mediaUrl = (src) => (isRemote(src) ? (publicMode ? publicUrl(src) : urls.get(src)?.url || "") : src || "");

  App.resolveMedia = async (paths, force = false) => {
    if (publicMode) return;
    const now = Date.now();
    const need = [...new Set(paths.filter((p) => isRemote(p) && (force || !urls.has(p) || now - urls.get(p).at > FRESH)))];
    if (!need.length) return;
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(need, URL_TTL);
    if (error) throw new Error(error.message);
    for (const r of data || []) if (r.signedUrl) urls.set(r.path, { url: r.signedUrl, at: now });
  };
  // 페이지를 오래 열어두면 주소가 만료되므로 30분마다 확인해서 미리 새로 받음 (바뀐 게 있으면 화면도 다시 그림)
  setInterval(async () => {
    if (!App.data || document.visibilityState !== "visible") return;
    const before = urls.size && [...urls.values()].map((u) => u.at).join();
    try { await App.resolveMedia(imagePaths(App.data)); } catch { return; }
    if (before !== [...urls.values()].map((u) => u.at).join() && document.getElementById("modal").hidden) App.render();
  }, 30 * 60 * 1000);

  App.uploadMedia = async (path, blob, contentType) => {
    const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType, upsert: false });
    if (error) throw new Error(error.message);
    await App.resolveMedia([path]);
  };

  function imagePaths(d) {
    const out = [];
    for (const p of d.pairs || []) {
      out.push(p.image, p.male?.profile?.photo, p.female?.profile?.photo);
      for (const v of p.variants || []) out.push(v.image);
    }
    for (const g of [...(d.gallery || []), ...(d.jaktae || []), ...(d.npc || [])]) out.push(g.image);
    for (const c of d.girls || []) {
      out.push(c.image, c.female?.profile?.photo);
      for (const v of c.variants || []) out.push(v.image);
    }
    for (const t of d.world?.teams || []) for (const m of t.members || []) out.push(m.photo);
    return out.filter(Boolean);
  }

  // ---------- 사이트 데이터 ----------
  const EMPTY = { site: { title: "ZZON" }, pairs: [], gallery: [], world: { intro: "", sections: [], factions: [], relations: [] } };

  // 처음 한 번: 예전 data/site.json 과 img/ 이미지를 Supabase 로 옮김
  async function migrateLegacy() {
    let legacy;
    try {
      const r = await fetch(`data/site.json?v=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) return null;
      legacy = App.normalize(await r.json());
    } catch {
      return null;
    }
    const moved = new Map();
    const move = async (src) => {
      if (!src || !src.startsWith("img/")) return src;
      if (moved.has(src)) return moved.get(src);
      const res = await fetch(src);
      if (!res.ok) return src;
      const blob = await res.blob();
      const path = `images/${src.split("/").pop()}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || "image/webp", upsert: true });
      if (error) throw new Error(error.message);
      moved.set(src, path);
      return path;
    };
    for (const p of legacy.pairs) {
      p.image = await move(p.image);
      for (const v of p.variants) v.image = await move(v.image);
    }
    for (const g of legacy.gallery) g.image = await move(g.image);
    return legacy;
  }

  async function loadData() {
    const { data: row, error } = await sb.from("site_data").select("data").eq("id", "main").maybeSingle();
    if (error) throw new Error(error.message);
    let d = row?.data;
    if (!d) {
      d = (await migrateLegacy()) || structuredClone(EMPTY);
      const { error: e2 } = await sb.from("site_data").upsert({ id: "main", data: d });
      if (e2) throw new Error(e2.message);
    }
    const oldWorld = !d.world || d.world.v !== window.WORLD_DEFAULT.v;
    d = App.normalize(d);
    // 쭌식이 처음 들어오면 ARCH 세계관 기본 내용을 저장
    if (oldWorld && App.role === "owner") {
      // 통째로 덮어쓰지 않고, 저장 직전 최신본에 기본 세계관만 채워서 저장 (normalize 가 채움)
      try { d = App.normalize(await App.commitData(() => {})); } catch (e3) { console.warn(e3.message); }
    }
    await detectPublic(imagePaths(d));
    await App.resolveMedia(imagePaths(d));
    App.data = d;
  }

  // ---------- 화면 ----------
  // 게임 로딩 화면: ARE U ZZON? + 로딩 원 + 아래 패널(로딩 · PRESS START · 메뉴 · 로그인). 흰 바탕 · 검정만
  let ticker = null, progTimer = null, prog = 0, started = false;
  const panel = () => gate.querySelector(".zg-panel");

  function frame() {
    document.body.classList.add("locked");
    gate.hidden = false;
    gate.classList.remove("leaving");
    gate.classList.add("zg");
    if (panel()) return panel();
    gate.innerHTML = `<div class="zg-grid">${"<i></i>".repeat(12)}</div><div class="zg-sweep"></div>
      <div class="zg-head">
        <div><b>ZZON</b>Character Prompt Archive</div>
        <div><b>Nº 04</b>Members only edition</div>
        <div><b>${new Date().getFullYear()}</b>${esc(location.host || "zzon")}</div>
        <div><b class="zg-live"><i></i>SERVER ONLINE</b><span class="zg-clock"></span></div>
      </div>
      <h1 class="zg-big"><span><b>ARE</b></span><span><b>U</b></span><span class="zg-z"><b class="zg-fill"><i class="zg-outline">ZZON?</i><i class="zg-solid">ZZON?</i></b></span></h1>
      <div class="zg-orb">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle class="zg-ring-bg" cx="50" cy="50" r="49"/>
          <circle class="zg-ring" cx="50" cy="50" r="49" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>
          <g class="zg-spin"><path id="zg-cp" d="M50,50 m-43,0 a43,43 0 1,1 86,0 a43,43 0 1,1 -86,0" fill="none"/>
            <text><textPath href="#zg-cp">ZZON · MEMBERS ONLY · ARE U ZZON? · ZZON · MEMBERS ONLY · ARE U ZZON? ·</textPath></text></g>
        </svg>
        <div class="zg-core"></div><div class="zg-pct">0</div>
      </div>
      <div class="zg-side">MEMBERS ONLY — DO NOT DISTRIBUTE</div>
      <div class="zg-bottom"><div class="zg-panel sec-content"></div></div>
      <div class="zg-wipe"></div>`;
    const tick = () => {
      if (gate.hidden) return clearInterval(ticker);
      const c = gate.querySelector(".zg-clock");
      if (c) c.textContent = new Date().toTimeString().slice(0, 8);
    };
    clearInterval(ticker);
    ticker = setInterval(tick, 1000);
    tick();
    setProg(prog);
    return panel();
  }

  // 진행률: 원 · 링 · ZZON? 채우기 · 숫자 · 눈금 한 번에
  function setProg(n) {
    prog = Math.max(0, Math.min(100, Math.round(n)));
    const q = (sel) => gate.querySelector(sel);
    if (q(".zg-ring")) q(".zg-ring").style.strokeDashoffset = 100 - prog;
    if (q(".zg-pct")) q(".zg-pct").textContent = prog;
    if (q(".zg-solid")) q(".zg-solid").style.clipPath = `inset(0 ${100 - prog}% 0 0)`;
    if (q(".zg-n")) q(".zg-n").textContent = String(prog).padStart(3, "0");
    const ticks = gate.querySelectorAll(".zg-ticks i"), on = Math.round(prog / 2);
    ticks.forEach((t, k) => { t.classList.toggle("on", k < on - (prog < 100 ? 1 : 0)); t.classList.toggle("head", prog < 100 && k === on - 1); });
  }

  // 불러오는 동안: 큰 숫자 + 눈금. 실제로 다 불러올 때까지 92% 근처에서 천천히
  function showLoading(title = "NOW LOADING") {
    const box = frame();
    if (!box.querySelector(".zg-ld")) {
      box.innerHTML = `<div class="zg-ld zg-fade"><div class="zg-n">000</div><div class="zg-ld-r"><div class="zg-ld-t"><span>${title}<span class="zg-dots"></span></span><span>%</span></div><div class="zg-ticks">${"<i></i>".repeat(50)}</div></div></div>`;
    }
    setProg(prog);
    clearInterval(progTimer);
    progTimer = setInterval(() => { if (prog < 92) setProg(prog + Math.max(1, Math.round((92 - prog) / 9))); }, 120);
  }

  function showGate(html) {
    clearInterval(progTimer);
    frame().innerHTML = `<div class="zg-fade">${html}</div>`;
  }

  // 접속 성공: 100% 까지 채우고 검은 화면이 덮였다가 사이트가 열림
  async function granted() {
    clearInterval(progTimer);
    if (!panel()?.querySelector(".zg-ld")) showLoading("LOADING SAVE DATA");
    clearInterval(progTimer);
    while (prog < 100) { setProg(prog + 4); await new Promise((r) => setTimeout(r, 25)); }
    await new Promise((r) => setTimeout(r, 350)); // ZZON? 이 다 채워지는 걸 보여줌
    const w = gate.querySelector(".zg-wipe");
    w.innerHTML = `<p>WELCOME</p><span>${esc(nickname() || "AGENT")}${myTitle() ? ` · ${esc(myTitle())}` : ""}</span>`;
    gate.classList.add("ok");
    await new Promise((r) => setTimeout(r, 1300));
    gate.classList.add("leaving");
    await new Promise((r) => setTimeout(r, 450));
  }

  // 로그인 전: (처음엔) PRESS START → 메뉴 → 입력. 오류가 있으면 바로 입력 화면
  function authForm(mode = "login", msg = "") {
    clearInterval(progTimer);
    if (prog < 100) { frame(); setProg(100); }
    if (!msg && !started) return pressStart();
    if (!msg && mode === "menu") return menu();
    loginForm(mode, msg);
  }

  function pressStart() {
    showGate(`<button type="button" class="zg-press">PRESS START</button><p class="zg-press-sub">아무 곳이나 누르거나 아무 키나 눌러주세요</p>`);
    const go = (e) => {
      if (e.type === "keydown" && ["Shift", "Control", "Alt", "Meta", "Tab"].includes(e.key)) return;
      removeEventListener("keydown", go); gate.removeEventListener("click", go);
      started = true; menu();
    };
    setTimeout(() => { addEventListener("keydown", go); gate.addEventListener("click", go); }, 60);
  }

  function menu(sel = 0) {
    const items = [["01", "CONTINUE", "로그인", "login"], ["02", "NEW GAME", "회원가입", "signup"]];
    showGate(`<ul class="zg-menu">${items.map(([n, t, k, m], i) => `<li><button type="button" data-zg="${m}" class="${i === sel ? "on" : ""}"><em>${n}</em>${t}<small>${k}</small></button></li>`).join("")}</ul>`);
    const btns = [...gate.querySelectorAll("[data-zg]")];
    btns.forEach((b, i) => { b.onclick = () => loginForm(b.dataset.zg); b.onmouseenter = () => btns.forEach((x, j) => x.classList.toggle("on", j === i)); });
    btns[sel].focus({ preventScroll: true });
    const key = (e) => {
      if (!gate.querySelector(".zg-menu")) return removeEventListener("keydown", key);
      const i = btns.findIndex((b) => b.classList.contains("on"));
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const j = (i + 1) % 2; btns.forEach((x, k) => x.classList.toggle("on", k === j)); btns[j].focus({ preventScroll: true }); }
    };
    addEventListener("keydown", key);
  }

  function loginForm(mode = "login", msg = "") {
    const signup = mode === "signup";
    showGate(`
      <form id="auth-form" class="zg-form">
        <p class="zg-k">${signup ? "NEW GAME — 회원가입" : "CONTINUE — 로그인"}</p>
        <input type="email" name="email" placeholder="이메일" autocomplete="email" required>
        <input type="password" name="password" placeholder="비밀번호 (6자 이상)" autocomplete="${signup ? "new-password" : "current-password"}" minlength="6" required>
        ${signup ? `<input type="text" name="nick" placeholder="닉네임 (선택 · 나중에 바꿀 수 있어요)" maxlength="20" autocomplete="nickname">` : ""}
        ${signup ? `<input type="text" name="code" placeholder="초대 코드" autocomplete="off" required>` : ""}
        <p class="gate-msg">${msg ? esc(msg) : ""}</p>
        <div class="zg-row"><button type="button" class="zg-back" aria-label="뒤로">←</button><button type="submit" class="zg-go">${signup ? "START" : "LOAD SAVE"} <span>→</span></button></div>
      </form>`);
    gate.querySelector(".zg-back").onclick = () => menu(signup ? 1 : 0);
    const form = document.getElementById("auth-form");
    form.email.focus({ preventScroll: true });
    form.onsubmit = async (e) => {
      e.preventDefault();
      form.classList.add("busy");
      const email = form.email.value.trim();
      const password = form.password.value;
      try {
        if (signup) {
          const nick = form.nick.value.trim();
          const { data, error } = await sb.auth.signUp({ email, password, options: { data: nick ? { nickname: nick } : {} } });
          if (error) throw error;
          if (!data.session) {
            // 이미 가입한 이메일이거나 이메일 인증이 켜져 있는 경우: 바로 로그인 시도
            const { error: e2 } = await sb.auth.signInWithPassword({ email, password });
            if (e2) throw e2;
            if (nick) await sb.auth.updateUser({ data: { nickname: nick } });
          }
          try {
            await join(form.code.value.trim());
          } catch (err) {
            // 계정은 만들어졌으니 코드만 다시 입력받음
            return codeForm(friendly(err));
          }
        } else {
          const { error } = await sb.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }
        setProg(0);
        await enter();
      } catch (err) {
        loginForm(mode, friendly(err));
      }
    };
  }

  // 로그인은 했지만 아직 회원이 아닌 경우 (초대 코드가 틀렸던 경우 등)
  function codeForm(msg = "") {
    showGate(`
      <form id="code-form" class="zg-form">
        <p class="zg-k">INVITE CODE — 초대 코드를 입력하면 들어갈 수 있어요</p>
        <input type="text" name="code" placeholder="초대 코드" autocomplete="off" required>
        <p class="gate-msg">${msg ? esc(msg) : ""}</p>
        <div class="zg-row"><button type="submit" class="zg-go">VERIFY <span>→</span></button></div>
        <button type="button" class="gate-link" id="gate-logout">다른 계정으로 로그인</button>
      </form>`);
    document.getElementById("gate-logout").onclick = logout;
    const form = document.getElementById("code-form");
    form.onsubmit = async (e) => {
      e.preventDefault();
      form.classList.add("busy");
      try {
        await join(form.code.value.trim());
        await enter();
      } catch (err) {
        codeForm(friendly(err));
      }
    };
  }

  async function join(code) {
    const { error } = await sb.rpc("join_with_code", { code });
    if (error) throw error;
  }

  function friendly(err) {
    const m = err?.message || String(err);
    if (/invalid invite code/i.test(m)) return "초대 코드가 맞지 않아요.";
    if (/invalid login credentials/i.test(m)) return "이메일 또는 비밀번호가 맞지 않아요.";
    if (/already registered/i.test(m)) return "이미 가입된 이메일이에요. 로그인해 주세요.";
    if (/email not confirmed/i.test(m)) return "이메일 인증이 안 된 계정이에요. (Supabase 에서 Confirm email 을 끄고 계정을 지운 뒤 다시 가입해 주세요)";
    if (/only the owner/i.test(m)) return "사이트 정보는 쭌식만 수정할 수 있어요.";
    if (/password/i.test(m) && /6/.test(m)) return "비밀번호는 6자 이상이어야 해요.";
    return m;
  }

  async function enter() {
    const { data: session } = await sb.auth.getSession();
    if (!session.session) return authForm();
    App.user = session.session.user;
    const { data: role, error } = await sb.rpc("my_role");
    if (error) return authForm("login", friendly(error));
    if (!role) return codeForm();
    App.role = role;
    App.rank = RANKS[role] || 0;
    document.body.classList.toggle("owner", role === "owner");
    document.body.classList.toggle("can-edit", App.rank >= 3);
    document.getElementById("grade").textContent = ROLE_NAMES[role] || role;
    paintNick();
    // 접속 연출(로그 · 심전도 · ACCESS GRANTED)은 처음 들어올 때만. 같은 탭에서 새로고침하면 건너뜀
    const quick = sessionStorage.getItem("zzon_in") === "1";
    if (!quick) showLoading();
    try {
      await loadData();
    } catch (err) {
      return showGate(`<p class="gate-msg">CONNECTION FAILED — 불러오지 못했어요: ${esc(err.message)}</p><button type="button" class="zg-go" onclick="location.reload()">RETRY <span>→</span></button>`);
    }
    if (!quick) await granted();
    try { sessionStorage.setItem("zzon_in", "1"); } catch {}
    clearInterval(progTimer);
    gate.hidden = true;
    gate.classList.remove("ok", "leaving");
    gate.innerHTML = "";
    document.body.classList.remove("locked");
    App.render();
    document.dispatchEvent(new CustomEvent("app:ready"));
  }

  // 다른 탭에서 바뀐 내용 반영: 이 탭으로 돌아오면 최신 데이터를 다시 불러옴 (편집 창이 열려 있으면 건너뜀)
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || !App.data || !document.getElementById("modal").hidden) return;
    try {
      await loadData();
      App.render();
    } catch {}
  });

  async function logout() {
    try { sessionStorage.removeItem("zzon_in"); } catch {}
    await sb.auth.signOut();
    location.reload();
  }

  // ---------- 닉네임 (각자 자기 계정 정보에 저장) ----------
  // 접속 화면 이름 아래 칭호: 쭌식이 회원 관리에서 회원마다 지정 (site_data.titles = { user_id: 칭호 })
  const myTitle = () => (App.data?.titles?.[App.user?.id] || "").trim();
  function nickname() {
    return (App.user?.user_metadata?.nickname || "").trim();
  }
  function paintNick() {
    const b = document.getElementById("nick-btn");
    if (b) b.textContent = nickname() || "닉네임 설정";
  }
  function openNick() {
    App.openModal(`<form class="form" id="nick-form">
      <h2>CODENAME</h2>
      <p class="desc">접속 화면의 WELCOME 에 보일 닉네임이에요. 언제든 바꿀 수 있어요.</p>
      <div class="field"><label>닉네임</label><input type="text" name="nick" maxlength="20" value="${esc(nickname())}" placeholder="비워두면 등급 이름으로 보여요"></div>
      <div class="form-actions">
        <button type="button" class="pill-btn" data-close>Cancel</button>
        <button type="submit" class="pill-btn dark">Save</button>
      </div>
    </form>`);
    const form = document.getElementById("nick-form");
    form.querySelector("[data-close]").onclick = App.closeModal;
    form.nick.focus();
    form.onsubmit = async (e) => {
      e.preventDefault();
      form.classList.add("busy");
      const { data, error } = await sb.auth.updateUser({ data: { nickname: form.nick.value.trim() } });
      if (error) {
        form.classList.remove("busy");
        return alert(`저장하지 못했어요: ${error.message}`);
      }
      App.user = data.user;
      paintNick();
      App.closeModal();
      App.toast("닉네임을 바꿨어요");
    };
  }
  document.getElementById("nick-btn").addEventListener("click", openNick);

  // ---------- 회원 관리 (쭌식 전용) ----------
  async function openMembers() {
    const { data, error } = await sb.rpc("list_members");
    if (error) return alert(error.message);
    const opts = (role) => ["prima", "vanguard", "acolyte"]
      .map((r) => `<option value="${r}" ${r === role ? "selected" : ""}>${ROLE_NAMES[r]}</option>`).join("");
    App.openModal(`<div class="form">
      <h2>MEMBERS</h2>
      <p class="desc">등급을 바꾸면 바로 저장돼요. 칭호는 접속 화면에서 닉네임 아래에 보이는 이름이에요 (등급과 따로, 칸을 벗어나면 저장).</p>
      <div class="member-list">${(data || []).map((m) => `<div class="member-row">
        <span class="member-email">${esc(m.email || m.user_id)}</span>
        <input type="text" class="member-title" data-title-for="${m.user_id}" maxlength="30" placeholder="칭호 (예: S급 가이드)" value="${esc(App.data?.titles?.[m.user_id] || "")}">
        ${m.role === "owner"
          ? `<span class="pill">${ROLE_NAMES.owner}</span>`
          : `<select data-member="${m.user_id}">${opts(m.role)}</select>
             <button type="button" class="bgm-del" data-kick="${m.user_id}" aria-label="내보내기" title="내보내기">✕</button>`}
      </div>`).join("")}</div>
    </div>`);
  }

  // 칭호 저장 (쭌식만)
  document.addEventListener("change", async (e) => {
    const inp = e.target.closest("[data-title-for]");
    if (!inp) return;
    const v = inp.value.trim(), who = inp.dataset.titleFor;
    try {
      await App.saveData((d) => {
        d.titles = { ...(d.titles || {}) };
        if (v) d.titles[who] = v;
        else delete d.titles[who];
      });
    } catch (err) {
      alert(`저장하지 못했어요: ${err.message}`);
    }
  });
  document.addEventListener("change", async (e) => {
    const sel = e.target.closest("[data-member]");
    if (!sel) return;
    const { error } = await sb.rpc("set_member_role", { target: sel.dataset.member, new_role: sel.value });
    if (error) return alert(error.message);
    App.toast(`${ROLE_NAMES[sel.value]} 으로 바꿨어요`);
  });
  document.addEventListener("click", async (e) => {
    const k = e.target.closest("[data-kick]");
    if (!k || !confirm("이 회원을 내보낼까요? (다시 들어오려면 초대 코드가 필요해요)")) return;
    const { error } = await sb.rpc("remove_member", { target: k.dataset.kick });
    if (error) return alert(error.message);
    openMembers();
  });
  document.getElementById("members-btn").addEventListener("click", openMembers);

  document.getElementById("logout-btn").addEventListener("click", () => {
    if (confirm("로그아웃할까요?")) logout();
  });

  showLoading();
  enter();
})();
