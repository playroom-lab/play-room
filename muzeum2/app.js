const S = window.SHOWS, SRC = window.SRC, M = ["KAIRYU", "NAOYA", "RAN", "SEITO", "RYUKI", "TAKUTO", "HAYATO", "EIKI"];
const $ = i => document.getElementById(i), E = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const B = (c, x, f) => { const b = E("button", c, x); b.type = "button"; b.onclick = f; return b; };
const A = (c, x, h) => { const a = E("a", c, x); a.href = h; return a; };
const wall = m => `var(--w${m})`, name = s => s.city + (s.part ? `（${s.part}）` : ""), when = s => `${s.date}（${s.w}）`;
const PAPER = ["#e8d9b8", "#c9dbe4", "#efc9c0", "#d5dfb9", "#dccfe6", "#f3d98c"], FRAME = ["", "gold", "wood", "white", "gold", ""];
const AT = { a: "Only Youの前", b: "Touchの前" };
let tab = "talk", who = "", from = 0;

/* 額縁。写真がまだない公演は、街の名前を飾る */
function frame(s, i = 0, big) {
  const n = S.indexOf(s), f = E("span", "f " + FRAME[(n + i) % 6]), p = E("span", "pic"), src = s.photos[i]; p.style.setProperty("--p", PAPER[n % 6]);
  if (src) { const im = E("img"); im.src = "photos/" + src; im.alt = `${name(s)}公演の写真${i ? i + 1 : ""}`; if (!big) im.loading = "lazy"; p.append(im); if (big) p.classList.add("has"); }
  else { const b = E("b", null, s.city); b.style.setProperty("--len", Math.max(2, s.city.length) + (s.part ? .7 : 0)); if (s.part) b.append(E("i", null, s.part)); p.append(b); }
  f.append(p); return f;
}
function text(x) { const [t, k] = Array.isArray(x) ? x : [x]; const s = E("span", null, t); if (k) s.append(E("span", "mk", k === 1 ? "レポ1件" : "まとめ動画")); return s; }
const li = (...x) => { const l = E("li"); l.append(...x); return l; };

function home() {
  const g = E("header", "gate"), i = E("div", "in"), bar = E("div", "bar"), ac = E("div", "acts"); bar.append(A("", "‹ PLAY ROOM", "../"));
  const h = E("h1"); h.tabIndex = -1; h.append("MUZEUM Vol.2", E("br"), "思い出の展示室");
  ac.append(B("btn w", "メンバーで探す", () => location.hash = "find"), B("btn", "見かた", guide)); i.append(bar, h, E("p", null, "2ndファンミーティング、全22公演の記録です。額を押すと、その日にあったことと、MCで話したことが見られます。"), E("p", "un", "非公式ファンメイド"), ac); g.append(i); g.style.background = wall(10);
  const rooms = [10, 11, 12].map(m => { const r = E("section", "room"), q = E("div", "in"), w = E("div", "wall"), l = S.filter(s => s.m === m); r.style.setProperty("--wall", wall(m)); l.forEach(s => { const a = A("fr", null, "#" + s.id), p = E("span", "plate"); a.id = "f-" + s.id; p.append(E("b", null, name(s)), E("span", null, when(s)), E("br"), s.one); a.append(frame(s), p); w.append(a); }); q.append(E("h2", null, m + "月"), E("p", "n", `${l.length}公演`), w); r.append(q, E("div", "floor")); return r; });
  const f = E("footer"), k = E("div", "in"); k.append(E("p", null, "Xの現地レポ、公式の投稿、熊本公演の生配信などをもとに、2026年12月24日にまとめました。言葉は、実際と少しちがうことがあります。"), E("p", null, "非公式ファンメイドです。MAZZEL・BMSG公式とは関係ありません。"), A("", "PLAY ROOMへ戻る", "../")); f.append(k);
  return [g, ...rooms, f];
}
function guide() {
  const d = $("dlg"), g = E("div", "dg"), h = E("h2", null, "見かた"); h.id = "dlg-h"; h.tabIndex = -1; const q = (t, x) => g.append(E("h3", null, t), E("p", null, x)); g.append(h);
  q("「レポ1件」の印", "1人のレポだけで見つかった話です。印がない話は、何人ものレポや公式の投稿、配信で確認できています。"); q("「まとめ動画」の印", "ファンが作ったまとめ動画の説明から取った話です。"); q("あいさつは1公演に2回", "Only Youの前と、Touchの前に、メンバーが1人ずつ話しました。");
  q("逆ジェスチャー", "MUZEがジェスチャーをして、2チームに分かれたMAZZELが答えるゲームです。"); q("伝言ゲーム", "絵と文字を交互に使って、お題を伝えていくゲームです。栃木から登場しました。"); q("とーりっぴ", "2人が順番にメンバーを取り合う、チームの分け方です。");
  g.append(B("btn", "閉じる", () => d.close())); d.replaceChildren(g); d.showModal(); h.focus(); g.scrollTop = 0;
}
const person = v => { const t = v.at(-1), n = v.replace(/[*?]$/, ""), d = E("dd", null, n); if (t === "*") d.append(E("small", null, "レポ1件")); if (t === "?") d.append(E("small", null, "たぶん")); return d; };
function show(s) {
  const n = S.indexOf(s), r = E("article", "show"), i = E("div", "in"), bar = E("div", "bar"), bg = E("div", "big"), p = E("section", "panel"); r.style.background = wall(s.m);
  bar.append(A("", "‹ 展示室へ戻る", "#"), B("", "この日をシェア", () => share(s))); const f = frame(s, 0, true); f.style.viewTransitionName = "art"; bg.append(f); i.append(bar, bg);
  if (s.photos.length > 1) { const m = E("div", "more"); s.photos.slice(1).forEach((_, k) => m.append(frame(s, k + 1))); i.append(m); }
  const h = E("h1", null, name(s)); h.tabIndex = -1; p.append(E("p", "sub", `${when(s)}　${n + 1}公演目`), h, E("p", "sub", s.hall));
  const u = E("ul", "did"); s.did.forEach(x => u.append(li(text(x)))); p.append(u);
  const w = E("dl", "who"); [["質問コーナーの進行", "q"], ["ゲームの進行", "g"], ["Only Youの前のあいさつ", "a"], ["Touchの前のあいさつ", "b"], ["ドームツアー発表のあと", "c"]].forEach(([t, k]) => { if (!s.who[k]) return; const d = E("div"); d.append(E("dt", null, t), person(s.who[k])); w.append(d); }); p.append(w); if (s.who.memo) p.append(E("p", "memo", s.who.memo));
  const miss = [["q", "質問コーナーの進行"], ["g", "ゲームの進行"], ["b", "Touchの前のあいさつ"]].filter(([k]) => !s.who[k]).map(x => x[1]); if (miss.length) p.append(E("p", "memo", `${miss.join("、")}は、だれだったか分かっていません。`));
  const T = [["talk", "話したこと", s.talk], ["greet", "あいさつ", s.greet], ["play", "ゲーム", s.play]].filter(x => x[2].length); if (!T.some(x => x[0] === tab)) tab = T[0][0];
  const tb = E("div", "tabs"), c = E("div"); tb.setAttribute("role", "tablist"); c.setAttribute("role", "tabpanel");
  const put = () => { [...tb.children].forEach((b, k) => { const on = T[k][0] === tab; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; }); const l = E("ul", "list"), x = T.find(x => x[0] === tab)[2]; if (tab === "greet") x.forEach(([m, k, t, q]) => { const h = E("h3", null, m); h.append(E("span", null, AT[k] || k)); l.append(li(h, text([t, q]))); }); else x.forEach(y => l.append(li(text(y)))); c.replaceChildren(...(tab === "play" ? [E("p", "gm", s.game)] : []), l); };
  T.forEach(([k, t], j) => { const b = B("", t, () => { tab = k; put(); }); b.setAttribute("role", "tab"); b.onkeydown = e => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { tab = T[(j + d + T.length) % T.length][0]; put(); tb.querySelector("[aria-selected=true]").focus(); } }; tb.append(b); }); put(); p.append(tb, c);
  const d = E("details"); d.append(E("summary", null, "もとになった投稿")); SRC[s.id].forEach(([t, u]) => { const a = A("", t, u); a.target = "_blank"; a.rel = "noopener"; d.append(a); }); p.append(d); i.append(p);
  const nv = E("nav", "nav"), go = (x, t) => { const a = A("btn", null, "#" + x.id); a.append(E("small", null, t), name(x)); nv.append(a); }; if (S[n - 1]) go(S[n - 1], "前の公演"); if (S[n + 1]) go(S[n + 1], "次の公演"); i.append(nv); r.append(i); return [r];
}
function find() {
  const r = E("div", "find"), i = E("div", "in"), bar = E("div", "bar"), h = E("h1", null, "メンバーで探す"), g = E("div", "mem"), o = E("div"); r.style.background = wall(12); h.tabIndex = -1; bar.append(A("", "‹ 展示室へ戻る", "#"));
  const put = () => { [...g.children].forEach((b, k) => b.setAttribute("aria-pressed", M[k] === who)); o.replaceChildren(); if (!who) return; S.forEach(s => {
    const role = [["q", "質問コーナーの進行"], ["g", "ゲームの進行"]].filter(([k]) => s.who[k] && s.who[k].includes(who)).map(x => x[1]), l = E("ul", "list"), has = x => new RegExp("(^|[^A-Z])" + who + "($|[^A-Z])").test(Array.isArray(x) ? x[0] : x); if (role.length) { const x = E("li"); x.append(E("h3", null, role.join("・"))); l.append(x); } s.did.concat(s.talk).filter(has).forEach(x => l.append(li(text(x)))); s.greet.filter(x => x[0] === who).forEach(([, k, t, q]) => { const h = E("h3", null, "あいさつ"); h.append(E("span", null, AT[k] || k)); l.append(li(h, text([t, q]))); }); s.play.filter(has).forEach(x => l.append(li(text(x)))); if (!l.children.length) return;
    const c = E("section", "res"), b = B("", name(s), () => location.hash = s.id); b.append(E("small", null, when(s) + " ›")); c.append(b, l); o.append(c); }); };
  M.forEach(m => g.append(B("btn", m, () => { who = m; put(); }))); put(); i.append(bar, h, E("p", null, "名前を選ぶと、そのメンバーが出てくる話だけを、公演の順に見られます。"), g, o); r.append(i); return [r];
}
async function share(s) { const url = location.origin + location.pathname + "#" + s.id, t = `MUZEUM Vol.2 ${name(s)} ${s.date}\n${s.one}`; if (navigator.share) { try { await navigator.share({ text: t + "\n" + url }); } catch (e) {} return; } try { await navigator.clipboard.writeText(t + "\n" + url); toast("リンクをコピーしました"); } catch (e) { toast("コピーできませんでした"); } }
function toast(t) { $("toast").textContent = t; $("toast").hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $("toast").hidden = true, 2400); }

/* 画面の切りかえ。押した額が、そのまま大きくなる */
let now = null;
function route(first) {
  const id = decodeURIComponent(location.hash.slice(1)), s = S.find(x => x.id === id), next = s ? s.id : id === "find" ? "find" : ""; if (next === now) return; const old = now; if ($("dlg").open) $("dlg").close(); if (!old) from = scrollY;
  const pre = old != null && S.find(x => x.id === (s && !old ? s.id : "")) ? $("f-" + s.id) : null; if (pre) pre.querySelector(".f").style.viewTransitionName = "art";
  const go = () => { $("m").replaceChildren(...(s ? show(s) : next === "find" ? find() : home())); document.title = (s ? `${name(s)} ${s.date}｜` : next ? "メンバーで探す｜" : "") + "MUZEUM Vol.2 思い出の展示室"; document.body.style.background = s ? wall(s.m) : next ? wall(12) : "#161514"; now = next;
    if (next) scrollTo(0, 0); else if (!first) { const o = old && old !== "find" && $("f-" + old); scrollTo(0, from); if (o) { const b = o.getBoundingClientRect(); if (b.top < 0 || b.bottom > innerHeight) o.scrollIntoView({ block: "center" }); o.querySelector(".f").style.viewTransitionName = "art"; setTimeout(() => o.querySelector(".f").style.viewTransitionName = "", 500); } }
    if (!first) { const h = next && document.querySelector("h1"); if (h) h.focus({ preventScroll: true }); } };
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches; if (first || calm || !document.startViewTransition) go(); else document.startViewTransition(go);
}
addEventListener("hashchange", () => route()); $("dlg").onclick = e => { if (e.target === $("dlg")) $("dlg").close(); }; route(true);
