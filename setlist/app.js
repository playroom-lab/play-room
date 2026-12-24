/* セトリ予想：予想はこの端末の localStorage「playroom-setlist-v1」だけに保存する。
   文言は「です・ます」で、押すとどうなるかを書く */
{
const D = window.SETLIST, KEY = "playroom-setlist-v1", $ = i => document.getElementById(i), SONG = {};
D.SONGS.forEach(([al, l]) => l.forEach(([id, t, m]) => SONG[id] = { t, m, al }));
const E = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const B = (c, x, f) => { const b = E("button", c, x); b.type = "button"; b.onclick = f; return b; };
const P = t => E("p", null, t), toast = (t, undo) => { $("toast").textContent = t; if (undo) $("toast").append(B("", "元に戻す", () => { $("toast").hidden = true; undo(); })); $("toast").hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $("toast").hidden = true, undo ? 6000 : 2500); };
/* 予想 { id, kind:"full"|"three", live, list:[曲id | "MC" | "EN" | "+自由に書いた曲名"], three:[], ans:[], t } */
let DB = { p: [] }; try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.p)) DB = s; } catch (e) {}
const save = () => { cur.t = Date.now(); if (!DB.p.includes(cur)) DB.p.unshift(cur); try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast("この端末に保存できませんでした"); } };
let cur = null, view = "home", edit = "list";
const isSong = x => x !== "MC" && x !== "EN", songs = l => l.filter(isSong), title = x => x === "MC" ? "MC" : x === "EN" ? "ここからアンコール" : x[0] === "+" ? x.slice(1) : SONG[x] ? SONG[x].t : "（なくなった曲）";
const liveName = id => (D.LIVES.find(l => l[0] === id) || [])[1] || "", make = (kind, list = []) => ({ id: Date.now().toString(36), kind, live: "", list, three: ["", "", ""], ans: [], t: Date.now() });
const past = id => D.PAST.find(p => p.id === id).list.split(" "), Q3 = [["1曲目", "ライブの最初の曲", "var(--pink)"], ["最後の曲", "アンコールも含めた、一番最後の曲", "var(--violet)"], ["絶対に聴きたい曲", "予想というより、願いでもOKです", "var(--lime)"]];
const H = (t, s) => { const h = E("h1", s ? "s" : ""); h.tabIndex = -1; const m = E("span", null, t); h.append(m); return h; };
const box = (tag, t, d, f) => { const b = B("box", null, f); if (tag) b.append(E("i", null, tag)); b.append(E("b", null, t), E("span", null, d)); return b; };
const day = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };

/* ---------- 曲を選ぶ画面 ---------- */
function picker(o) { // o: { title, list, multi, done }
  const d = $("dlg"), body = E("div", "db"), n = E("span"), pos = E("small"), head = E("div", "dh"), foot = E("div", "df");
  const draw = () => {
    const y = body.scrollTop; body.replaceChildren(); n.textContent = o.multi ? songs(o.list()).length + "曲" : ""; if (o.where) pos.textContent = o.where();
    const add = E("div", "add"), i = E("input"); i.placeholder = "カバー曲、コラボ曲など"; i.maxLength = 40; i.setAttribute("aria-label", "一覧にない曲の名前");
    const put = () => { const v = i.value.trim(); if (!v) return; o.tap("+" + v); if (o.multi) { draw(); toast(`「${v}」を入れました`); } else d.close(); };
    i.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) put(); };
    D.SONGS.forEach(([al, l]) => { body.append(E("h3", null, al)); const g = E("div", "songs"); l.forEach(([id, t]) => { const at = songs(o.list()).indexOf(id), b = B("", t, () => { o.tap(id); if (o.multi) draw(); else d.close(); }); b.setAttribute("aria-pressed", at >= 0); if (o.multi && at >= 0) b.append(E("small", null, at + 1)); g.append(b); }); body.append(g); });
    if (o.multi) { body.append(E("h3", null, "区切り")); const g = E("div", "songs"); g.append(B("", "MC", () => { o.tap("MC"); draw(); toast("MCを入れました"); })); if (!o.list().includes("EN")) g.append(B("", "アンコール", () => { o.tap("EN"); draw(); toast("アンコールを入れました"); })); body.append(g); }
    add.append(i, B("", "入れる", put)); body.append(E("h3", null, "一覧にない曲"), add); body.scrollTop = y;
  };
  const hd = E("div"); hd.append(E("b", null, o.title), pos); head.append(hd, n); d.replaceChildren(head, body, foot); foot.append(B(o.multi ? "main" : "sub", o.multi ? "選び終わる" : "閉じる", () => d.close())); draw(); if (!o.multi) seen = scrollY; d.onclose = stay; d.showModal(); body.scrollTop = 0;
}
const L = () => cur[edit];
/* 曲を入れる位置。リストの終わりが見えていれば一番下、見えていなければ画面の真ん中あたりの曲の次 */
let at = 0, fresh = [], seen = 0;
function spot() {
  const rows = [...document.querySelectorAll(".list .row")], bar = document.querySelector(".bar"), bottom = bar ? bar.getBoundingClientRect().top : innerHeight; if (!rows.length || rows.at(-1).getBoundingClientRect().bottom <= bottom + 4) return L().length;
  const mid = bottom / 2; let i = rows.findIndex(r => r.getBoundingClientRect().bottom >= mid); if (rows[0].getBoundingClientRect().top > mid) i = 0; return i + 1;
}
function insert(x) { L().splice(at, 0, x); fresh.push(at); at++; }
function pickMany(e, i) {
  if (i == null) seen = scrollY;
  at = i ?? spot(); fresh = [];
  picker({ title: "曲をタップして入れる", list: L, multi: true, where: () => at >= L().length ? "一番下に入ります" : `「${title(L()[at - 1])}」の次に入ります`, tap: id => {
    const l = L(), k = isSong(id) ? l.indexOf(id) : -1; if (k < 0) insert(id); else for (let j = l.length - 1; j >= 0; j--) if (l[j] === id) { l.splice(j, 1); if (j < at) at--; fresh = fresh.filter(f => f !== j).map(f => f > j ? f - 1 : f); } save();
  } });
}
function rowMenu(i) {
  seen = scrollY;
  const d = $("dlg"), l = L(), x = l[i], h = E("div", "dh"), b = E("div", "db"), mv = k => { const [s] = l.splice(i, 1); l.splice(i + k, 0, s); save(); d.close(); }; h.append(E("b", null, title(x))); b.style.paddingTop = "16px";
  if (i > 0) b.append(B("sub", "1つ上へ", () => mv(-1))); if (i < l.length - 1) b.append(B("sub", "1つ下へ", () => mv(1)));
  b.append(B("sub", "この下に曲を入れる", () => { d.onclose = null; d.close(); pickMany(null, i + 1); }));
  if (isSong(x)) b.append(B("sub", "同じ曲をもう1回入れる", () => { l.splice(i + 1, 0, x); fresh = [i + 1]; save(); d.close(); toast("すぐ下に入れました"); }));
  b.append(B("sub", "セトリから外す", () => { d.onclose = null; d.close(); remove(i); }), B("main", "閉じる", () => d.close())); d.replaceChildren(h, b); d.onclose = stay; d.showModal();
}
/* セトリから外す。すぐあとなら元の場所に戻せる */
function remove(i) { const l = L(), [x] = l.splice(i, 1); seen = scrollY; save(); stay(); toast(`「${title(x)}」を外しました`, () => { seen = scrollY; l.splice(i, 0, x); fresh = [i]; save(); stay(); }); }
/* 右の持ち手で並べかえる */
function drag(e, li, ul, i) {
  e.preventDefault(); const rows = [...ul.children], hs = rows.map(r => r.offsetHeight), y0 = e.pageY, tops = rows.map(r => r.offsetTop); let to = i, py = e.clientY, raf; li.classList.add("drag"); e.target.setPointerCapture(e.pointerId);
  const upd = () => { const dy = py + scrollY - y0, c = tops[i] + dy + hs[i] / 2; to = 0; rows.forEach((r, k) => { if (k !== i && c > tops[k] + hs[k] / 2) to++; }); li.style.transform = `translateY(${dy}px)`; rows.forEach((r, k) => { if (k === i) return; const s = k > i && k <= to ? -hs[i] : k < i && k >= to ? hs[i] : 0; r.style.transform = s ? `translateY(${s}px)` : ""; r.style.transition = "transform .15s"; }); };
  const tick = () => { const s = py < 90 ? -9 : py > innerHeight - 130 ? 9 : 0; if (s) { scrollBy(0, s); upd(); } raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick);
  const mv = v => { py = v.clientY; upd(); }, end = () => { cancelAnimationFrame(raf); e.target.removeEventListener("pointermove", mv); const l = L(), [x] = l.splice(i, 1); l.splice(to, 0, x); save(); const y = scrollY; render(); scrollTo(0, y); };
  e.target.addEventListener("pointermove", mv); e.target.addEventListener("pointerup", end, { once: true }); e.target.addEventListener("pointercancel", end, { once: true });
}
function sheet(l, o = {}) {
  const w = E("div", "sheet"), u = E("ul", "list"); let n = 0; w.style.setProperty("--tape", o.tape || "var(--lime)");
  l.forEach((x, i) => { const s = isSong(x), r = E("li", "row" + (x === "MC" ? " mk" : x === "EN" ? " en" : "")), t = o.fix ? E("div", "t") : B("t", null, () => rowMenu(i)); if (s) n++; r.append(E("span", "n", s ? n : "")); t.append(title(x)); if (s && SONG[x] && SONG[x].m) t.append(E("small", null, SONG[x].m)); if (o.fix) t.style.alignContent = "center"; r.append(t);
    if (o.mark) { const k = o.mark(x, n); if (k) { r.classList.add(...k.c); r.append(E("span", "tag" + (k.no ? " no" : ""), k.t)); } } else if (!o.fix) { const h = E("button", "h"); h.type = "button"; h.setAttribute("aria-label", title(x) + "を動かす"); h.onpointerdown = e => drag(e, r, u, i); h.onkeydown = e => { const k = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (!k || i + k < 0 || i + k >= l.length) return; e.preventDefault(); const [q] = l.splice(i, 1); l.splice(i + k, 0, q); save(); render(); document.querySelectorAll(".row .h")[i + k].focus(); }; const z = B("z", null, () => remove(i)); z.setAttribute("aria-label", title(x) + "をセトリから外す"); r.append(z, h); } if (!o.fix && fresh.includes(i)) r.classList.add("new"); u.append(r); });
  w.append(l.length ? u : E("div", "empty", "まだ曲がありません。「曲を入れる」を押して、曲を選んでください。")); return w;
}
/* 前のアリーナツアーとくらべる */
const same = x => D.SAME[x] || x;
function compare(l) { const s = new Set(songs(l).map(same)), a = new Set(songs(past("arena")).map(same)); let n = 0; s.forEach(x => a.has(x) && n++); return { same: n, neu: s.size - n }; }
/* 答え合わせ */
function judge() {
  const a0 = songs(cur.ans), p = songs(cur.list).map(same), a = a0.map(same); if (cur.kind === "three") { const [f, l, w] = cur.three.map(x => x && same(x)), r = [f && f === a[0], l && l === a.at(-1), w && a.includes(w)]; return { r, n: r.filter(Boolean).length, t: cur.three.filter(Boolean).length }; }
  const left = {}; a.forEach(x => left[x] = (left[x] || 0) + 1); let n = 0, just = 0; const m = p.map((x, i) => { if (!left[x]) return 0; left[x]--; n++; if (a[i] === x) { just++; return 2; } return 1; }); return { m, n, just, t: p.length, first: p[0] === a[0], last: p.at(-1) === a.at(-1), miss: a0.filter(x => left[same(x)]-- > 0) };
}
function rnd() { const hero = Math.random() < .5 ? "herosuit" : "herosuit8", all = Object.keys(SONG).filter(x => !["firstlove", "ice", "new2", hero].includes(x)).sort(() => Math.random() - .5), must = ["new1", "touch", "sost", "onlyyou"], l = [...must, ...all.filter(x => !must.includes(x)).slice(0, 18)].sort(() => Math.random() - .5); l.splice(19, 0, "EN"); l.splice(13, 0, "MC"); l.splice(6, 0, "MC"); return l; }

/* ---------- 画面 ---------- */
const V = {
  home() {
    const o = [E("p", "label", "SETLIST"), H("MAZZEL セトリ予想"), P("ドームツアーのセットリストを予想して、画像にできます。公演のあとは、答え合わせもできます。"), E("br"),
      box("曲順まで", "まるごと予想する", "全部の曲を選んで、並べます。", () => go("start")), box("すぐできる", "3つだけ予想する", "1曲目、最後の曲、聴きたい曲を選びます。", () => { cur = make("three"); go("three"); })];
    if (DB.p.length) { o.push(E("h2", null, "保存した予想")); DB.p.forEach(p => { const n = p.kind === "three" ? "3つだけ予想" : `${songs(p.list).length}曲の予想`; o.push(box("", n, `${day(p.t)}${liveName(p.live) ? "・" + liveName(p.live) : ""}${p.ans.length ? "・答え合わせずみ" : ""}`, () => { cur = p; go(p.kind === "three" ? "three" : "edit"); })); }); }
    const f = E("footer"); f.append(P("予想はこのブラウザに保存されます。ほかの端末には引き継げません。"), P("非公式ファンメイドです。MAZZEL・BMSG公式とは関係ありません。")); o.push(f); return o;
  },
  start() { return [H("どこから始めますか", 1), P("あとから自由に変えられます。"), E("br"), box("", "まっさらから始める", "1曲ずつ、自分で選びます。", () => { cur = make("full"); edit = "list"; go("edit"); pickMany(); }), box("", "おまかせで並べる", "新曲も入れて、ランダムに22曲を並べます。気に入らないところを直してください。", () => { cur = make("full", rnd()); save(); go("edit"); }), E("h2", null, "前のライブをもとにする"), ...D.PAST.map(p => box("", p.name, `${p.when}・${songs(p.list.split(" ")).length}曲`, () => { cur = make("full", p.list.split(" ")); save(); go("edit"); }))]; },
  edit() {
    edit = "list"; const l = cur.list, c = E("div", "chips"), n = songs(l).length; $("cnt").textContent = n + "曲"; c.append(B("", "＋ MC", () => { l.push("MC"); save(); render(); toast("一番下に入れました"); })); if (!l.includes("EN")) c.append(B("", "＋ アンコール", () => { l.push("EN"); save(); render(); toast("一番下に入れました"); }));
    const b = E("div", "bar"), f = B("main", "画像にする", () => go("done")); f.disabled = !n; b.append(B("sub", "曲を入れる", pickMany), f);
    return [H("セトリを並べる", 1), P("右の3本線を押したまま動かすと、並べかえられます。×を押すと、セトリから外れます。曲名を押すと、その下に曲を入れられます。"), sheet(l), c, B("txt", "この予想を消す", () => del()), b];
  },
  three() {
    const g = E("div", "pick3"); Q3.forEach(([t, d, c], i) => { const v = cur.three[i], b = B("box" + (v ? " on" : ""), null, () => picker({ title: t + "を選ぶ", list: () => [cur.three[i]].filter(Boolean), tap: x => { cur.three[i] = x; save(); } })); b.style.setProperty("--c", c); b.append(E("i", null, t), E("b", null, v ? title(v) : "曲を選ぶ"), E("span", null, v && SONG[v] && SONG[v].m ? SONG[v].m : d)); g.append(b); });
    const f = B("main", "画像にする", () => go("done")); f.disabled = !cur.three.some(Boolean); return [H("3つだけ予想する", 1), g, f, ...(DB.p.includes(cur) ? [B("txt", "この予想を消す", () => del())] : [])];
  },
  done() {
    const s = E("select", "fld"), im = E("img", "out"), sh = B("main", "Xなどにシェアする", null), sv = B("sub", "画像だけを保存・共有する", null); s.setAttribute("aria-label", "予想する公演"); s.append(new Option("公演を決めない", "")); D.LIVES.forEach(([i, n]) => s.append(new Option(n, i))); s.value = cur.live; im.alt = "セトリ予想の画像"; let file, can = false; const tip = P(""), send = async d => { try { await navigator.share(d); } catch (e) { if (e.name !== "AbortError") toast("シェアできませんでした。画像を長押しして保存してください"); } };
    const up = () => paint().then(async u => { im.src = u; try { file = new File([await (await fetch(u)).blob()], "setlist_yosou.png", { type: "image/png" }); } catch (e) {} can = !!(file && navigator.canShare && navigator.canShare({ files: [file], text: "a" })); sv.hidden = !can; tip.textContent = can ? "シェア先でXを選ぶと、画像と一緒に、文とリンクも入ります。文が入らないときは、下の「投稿の文をコピーする」を使ってください。" : "文とリンクが入ったXの投稿画面が開きます。画像は、上の画像を保存してから付けてください。"; }); s.onchange = () => { cur.live = s.value; save(); up(); }; sv.hidden = true; sh.onclick = () => can ? send({ files: [file], text: words() }) : toX(words()); sv.onclick = () => send({ files: [file] }); up();
    return [H("予想ができました", 1), P("画像を長押しすると保存できます。"), im, E("h2", null, "どの公演の予想ですか"), s, E("br"), E("br"), sh, tip, B("sub", "投稿の文をコピーする", () => clip(words())), sv, B("sub", cur.ans.length ? "答え合わせを見る" : "公演のあとに、答え合わせをする", () => cur.ans.length ? go("result") : go("spoil")), B("txt", "予想を直す", () => go(cur.kind === "three" ? "three" : "edit", -1))];
  },
  spoil() { const a = D.ACTUAL[cur.live]; return [H("ここから先は、セトリのネタバレです", 1), P("答え合わせには、実際に歌った曲を使います。これからライブに行く人は、見終わってから進んでください。"), E("br"), ...(a ? [B("main", `${liveName(cur.live)}のセトリで答え合わせする`, () => { cur.ans = [...a]; save(); go("result"); })] : []), B(a ? "sub" : "main", "実際のセトリを自分で入れる", () => go("answer")), B("sub", "やめる", () => go("done", -1))]; },
  answer() { edit = "ans"; const l = cur.ans, b = E("div", "bar"), f = B("main", "答え合わせする", () => go("result")); f.disabled = !songs(l).length; $("cnt").textContent = songs(l).length + "曲"; b.append(B("sub", "曲を入れる", pickMany), f); return [H("実際のセトリを入れる", 1), P("歌った順に、曲を選んでください。予想したときに未発表だった曲は「新曲」を選ぶと、当たりになります。"), sheet(l, { tape: "var(--pink)" }), b]; },
  result() {
    const j = judge(), s = E("div", "score"), st = E("strong", null, j.n), u = E("ul", "stats"), li = (a, b) => { const x = E("li"); x.append(E("span", null, a), E("b", null, b)); u.append(x); }; st.append(E("small", null, `／${j.t}${cur.kind === "three" ? "" : "曲"}`)); s.append(E("div", null, "当たった数"), st);
    if (cur.kind === "three") { Q3.forEach(([t], i) => cur.three[i] && li(`${t}：${title(cur.three[i])}`, j.r[i] ? "当たり" : "はずれ")); return [H("答え合わせ", 1), s, u, sheet(cur.ans, { fix: 1, tape: "var(--pink)" }), B("sub", "実際のセトリを直す", () => go("answer", -1))]; }
    li("曲順もぴったり", j.just + "曲"); li("1曲目", j.first ? "当たり" : "はずれ"); li("最後の曲", j.last ? "当たり" : "はずれ"); if (j.miss.length) li("予想になかった曲", j.miss.map(title).join("、"));
    return [H("答え合わせ", 1), s, u, E("h2", null, "自分の予想"), sheet(cur.list, { fix: 1, mark: (x, n) => { if (!isSong(x)) return null; const m = j.m[n - 1]; return m === 2 ? { c: ["hit", "perfect"], t: "順番も当たり" } : m ? { c: ["hit"], t: "当たり" } : { c: ["miss"], t: "なし", no: 1 }; } }), B("main", "結果をXにシェアする", () => toX(score(j))), B("sub", "結果の文をコピーする", () => clip(score(j))), B("sub", "実際のセトリを直す", () => go("answer", -1))];
  }
};
const URL_ = "https://playroom-lab.github.io/play-room/setlist/";
async function clip(t) { try { await navigator.clipboard.writeText(t); toast("コピーしました"); } catch (e) { toast("コピーできませんでした"); } }
/* 答え合わせの文 */
function score(j) { return `MAZZELのセトリ予想、${j.t}曲中${j.n}曲当たりました！\n曲順もぴったり：${j.just}曲\n1曲目：${j.first ? "当たり" : "はずれ"}\n\n${URL_}\n#MAZZELセトリ予想`; }
/* Xの投稿画面を、文を入れた状態で開く */
function toX(t) { const u = "https://x.com/intent/post?text=" + encodeURIComponent(t); window.open(u, "_blank", "noopener"); }
/* 投稿の文。最後にリンクとタグが入る */
function words() { const l = liveName(cur.live), s = songs(cur.list), t = cur.kind === "three" ? Q3.map(([q], i) => cur.three[i] && `${q}：${title(cur.three[i])}`).filter(Boolean).join("\n") : `全${s.length}曲\n1曲目：${title(s[0])}\n最後の曲：${title(s.at(-1))}`; return `MAZZELのセトリを予想しました！\n${l ? l + "\n" : ""}\n${t}\n\n${URL_}\n#MAZZELセトリ予想`; }
function del() { const d = $("dlg"), h = E("div", "dh"), b = E("div", "db"); h.append(E("b", null, "この予想を消しますか")); b.append(P("消すと、元に戻せません。"), B("main", "消す", () => { DB.p = DB.p.filter(x => x !== cur); try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} d.onclose = null; d.close(); go("home", -1); toast("消しました"); }), B("sub", "消さない", () => d.close())); d.replaceChildren(h, b); d.onclose = null; d.showModal(); }

/* ---------- 画像（1080×1350） ---------- */
async function paint() {
  const F = '"Zen Kaku Gothic New","Hiragino Sans",sans-serif', K = '"Klee One","Hiragino Sans",sans-serif'; try { await Promise.all([document.fonts.load("900 40px " + F, "予想MAZ"), document.fonts.load("700 30px " + F, "予想MAZ"), document.fonts.load("600 30px " + K, "123")]); } catch (e) {}
  const c = E("canvas"), x = c.getContext("2d"), W = 1080, HH = 1350, I = "#282536"; c.width = W; c.height = HH; x.fillStyle = "#f7f5ed"; x.fillRect(0, 0, W, HH);
  const T = (t, a, y, s, w = 700, f = F, max) => { x.font = `${w} ${s}px ${f}`; while (max && x.measureText(t).width > max && s > 14) x.font = `${w} ${--s}px ${f}`; x.fillText(t, a, y); }, tape = (a, y, w, col, r = -.02) => { x.save(); x.translate(a, y); x.rotate(r); x.fillStyle = col; x.fillRect(-w / 2, -19, w, 38); x.restore(); };
  x.fillStyle = "#ffd5df"; x.fillRect(56, 104, 560, 24); x.fillStyle = I; T("MAZZEL セトリ予想", 60, 118, 62, 900); T(liveName(cur.live) || "MAZZEL DOME TOUR 2027", 60, 176, 32, 700);
  if (cur.kind === "three") {
    Q3.forEach(([t], i) => { const y = 236 + i * 326, v = cur.three[i]; x.fillStyle = I; x.fillRect(66, y + 8, 960, 280); x.fillStyle = "#fff"; x.fillRect(58, y, 960, 280); x.strokeStyle = I; x.lineWidth = 3; x.strokeRect(58, y, 960, 280); tape(538, y, 200, ["#ffb9ca", "#c9bdff", "#cbe57c"][i]); x.fillStyle = I; T(t, 96, y + 84, 36, 700); T(v ? title(v) : "まだ決めていません", 96, y + 180, v ? 74 : 44, 900, F, 880); if (v && SONG[v] && SONG[v].m) T(SONG[v].m, 96, y + 240, 32, 700, F, 880); });
  } else {
    x.fillStyle = "#fff"; x.fillRect(58, 224, 964, 1010); x.strokeStyle = I; x.lineWidth = 3; x.strokeRect(58, 224, 964, 1010); tape(540, 224, 220, "#cbe57c");
    const l = cur.list, two = l.length > 13, per = two ? Math.ceil(l.length / 2) : l.length, h = Math.min(74, 940 / per), fs = Math.min(36, h * .62), cw = two ? 470 : 900; let n = 0;
    l.forEach((v, i) => { const col = two && i >= per ? 1 : 0, a = 80 + col * 474, y = 262 + (i - col * per) * h, m = y + h * .66; if (!isSong(v)) { x.fillStyle = v === "MC" ? "#ded7ff" : "#ffd5df"; x.fillRect(a, y + h * .12, cw - 20, h * .76); x.fillStyle = I; T(v === "MC" ? "MC" : "アンコール", a + 14, m, fs * .82, 700); return; } n++; x.fillStyle = I; x.textAlign = "right"; T(n, a + 46, m, fs * .95, 600, K); x.textAlign = "left"; T(title(v), a + 60, m, fs, 700, F, cw - 90); x.fillStyle = "#e1dde5"; x.fillRect(a, y + h - 1, cw - 20, 1.5); });
    const q = compare(l); x.fillStyle = I; T(`全${n}曲　前のアリーナツアーと同じ曲 ${q.same}曲、なかった曲 ${q.neu}曲`, 60, 1282, 29, 700, F, 960);
  }
  x.fillStyle = I; x.textAlign = "right"; T("非公式ファンメイド", 1022, 1326, 24, 700); x.textAlign = "left"; return c.toDataURL("image/png");
}

/* ---------- 画面の切り替え ---------- */
const BACK = { start: "home", edit: "home", three: "home", spoil: "done", answer: "done", result: "done" };
function render() { $("cnt").textContent = ""; const p = E("div"); p.append(...V[view]()); $("v").replaceChildren(p); $("home").hidden = view !== "home"; $("back").hidden = view === "home"; }
/* 見ている位置を変えずに描き直す。入れたばかりの曲には色を付ける */
function stay() { const y = seen; render(); scrollTo(0, y); fresh = []; }
function go(v, d = 1) { view = v; $("toast").hidden = true; render(); scrollTo(0, 0); const h = $("v").querySelector("h1"); if (h) h.focus({ preventScroll: true }); if (!matchMedia("(prefers-reduced-motion:reduce)").matches) $("v").firstChild.animate([{ opacity: 0, transform: `translateX(${d * 22}px)` }, { opacity: 1, transform: "none" }], { duration: 200, easing: "cubic-bezier(.23,1,.32,1)" }); }
$("back").onclick = () => go(view === "done" ? (cur.kind === "three" ? "three" : "edit") : BACK[view], -1); $("dlg").addEventListener("click", e => { if (e.target === $("dlg")) $("dlg").close(); });
render();
}
