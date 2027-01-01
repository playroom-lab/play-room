/* 推しガチャ開封所 — PLAY ROOM
 * Firebase (匿名ログイン + Firestore) で開封所（rooms）ごとに結果を共有する。
 * 設定が無いときは localStorage だけで動く「ひとりモード」。
 *
 * Firestore:
 *   rooms/{code}                {owner, price, secretRate, createdAt}
 *   rooms/{code}/players/{uid}  {name, oshi, inv, shots, pulls, hits, queue, recent}
 */
(() => {
'use strict';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = id => document.getElementById(id);
const nums = n => Array.from({length:n}, (_, k) => String(k + 1).padStart(2, '0'));

/* ---------- members (static) ---------- */
// アー写編の写真（01〜18）は mazzel-gacha に入っている。ここではパフォ衣装編を足す
const PERF = 'https://raw.githubusercontent.com/rikomuze/mazzel-best-visual-performance/main/images/';
const ART = 'https://raw.githubusercontent.com/rikomuze/mazzel-best-visual/main/images/';
const PERF_MEMBER = ['13','14','15','16','17','18','01','02','03','04','05','06','07','08','09','10','11','19','20','21','22','23','24','25','26']; // 12枚目は使わない。新しい写真は必ず末尾に足す
// 27番からは人によって写真がない衣装があるので、人ごとに書く。新しい写真はここではなく、下の LATER の末尾に足す（記録の番号を変えないため）
const PERF_EXTRA = {
  KAIRYU: ['27','28','29','30'], NAOYA: ['27','28','29','30'], RAN: ['27','28','29','30','31'], SEITO: ['27','28','29','30','31'],
  RYUKI: ['27','28','29','30','31'], TAKUTO: ['27','28','29','30','31'], HAYATO: ['27','28','29','30'], EIKI: ['27','28','29','30']
};
// ここから先は、アー写もパフォ衣装も届いた順に末尾へ足す（全メンバー共通。上の列に足すと記録の番号がずれる）
const LATER = [name => `${ART}${name}/16.png`]; // 2027年の袴のアー写
const PERF_GROUP = nums(22); // 10〜22 は2026年の衣装
const LATER_GROUP = [`${ART}group/17.png`]; // 2027年の袴。集合の新しい写真は、ここの末尾に足す
const NAMES = ['KAIRYU','NAOYA','RAN','SEITO','RYUKI','TAKUTO','HAYATO','EIKI'];
const MEMBERS = NAMES.map((name, i) => ({
  id: 'mazzel-' + name.toLowerCase(), name, order: i, secret: false,
  shots: [
    ...nums(18).map(x => PRfast(`https://raw.githubusercontent.com/rikomuze/mazzel-gacha/main/photos/${name.toLowerCase()}/${x}.jpg`, 640)),
    PRlocal(`photos/${name.toLowerCase()}/19.jpg`, 640),  // このリポジトリ内の追加ショット
    // パフォ衣装編（最強9マスと同じ写真）。集めた記録は番号で保存しているので、必ず末尾に追加する
    ...PERF_MEMBER.concat(PERF_EXTRA[name]).map(n => PRfast(`${PERF}${name.toLowerCase()}/${n}.png`, 640)),
    ...LATER.map(f => PRfast(f(name.toLowerCase()), 640))
  ]
}));
MEMBERS.push({ id: 'mazzel-secret', name: 'MAZZEL 集合', order: 99, secret: true,
  shots: [
    ...nums(16).map(x => PRfast(`https://raw.githubusercontent.com/rikomuze/mazzel-gacha/main/photos/group/${x}.jpg`, 640)),
    ...PERF_GROUP.map(x => PRfast(`${PERF}group/${x}.png`, 640)),
    ...LATER_GROUP.map(f => PRfast(f, 640))
  ] });
const M = id => MEMBERS.find(m => m.id === id);
/* 画面を切り替えたときの位置合わせ。ページの先頭(0)までは戻さず、開封スペースの上端で止める。
   Xのアプリ内ブラウザは先頭に戻るたびに元ポストのシートを引き出してしまうため */
function toStage() {
  const el = $('stage'); if (!el) return;
  const y = el.getBoundingClientRect().top + window.scrollY - 8;
  window.scrollTo(0, Math.max(1, Math.round(y)));
}
const NORMALS = MEMBERS.filter(m => !m.secret);
const SECRETS = MEMBERS.filter(m => m.secret);
const SHOT_TOTAL = MEMBERS.reduce((s, m) => s + m.shots.length, 0);

/* ---------- state ---------- */
let mode = 'loading';            // loading | start（遊び方を選ぶ） | friends（開封所を作る・入る） | room | local（ひとりで）
let fdb = null, me = null, uid = null, room = null, unsub = [];
let fbReady = Promise.resolve(false); // 共有サーバーにつながったら true
let roomDoc = { owner: null, price: 550, secretRate: 3 };
let players = {};
let view = { stage: 'pack', last: null, shot: 0, verdict: '', note: '', hit: false, fresh: false, tab: 'rank', joinedAt: Date.now(), inviting: false };
let pendingReset = null;
let authError = null;
let tearing = false; // 袋を開けている途中（演出中）

const mine = () => players[me];
const cnt = (p, id) => (p && p.inv && p.inv[id]) || 0;
const got = (p, id) => (p && p.shots && Array.isArray(p.shots[id])) ? p.shots[id] : [];
const isOwner = () => mode === 'local' || roomDoc.owner === me;
function normPlayer(d) {
  const p = { name: '', oshi: '', inv: {}, shots: {}, pulls: 0, hits: 0, queue: 0, recent: [], ...d };
  ['inv', 'shots'].forEach(k => { if (typeof p[k] !== 'object' || p[k] === null) p[k] = {}; });
  if (typeof p.queue !== 'number') p.queue = 0;
  if (!Array.isArray(p.recent)) p.recent = [];
  return p;
}

/* ---------- local mode ---------- */
const LKEY = 'oshigacha-gh-local-v1';
function loadLocal() {
  let s = null; try { s = JSON.parse(localStorage.getItem(LKEY)); } catch (e) {}
  roomDoc = { owner: 'local', price: 550, secretRate: 3, ...(s?.room || {}) };
  me = 'local';
  players = { local: normPlayer(s?.me || {}) };
}
function saveLocal() { try { localStorage.setItem(LKEY, JSON.stringify({ room: roomDoc, me: players.local })); } catch (e) {} }

/* ---------- writes ---------- */
let wq = Promise.resolve();
function queueWrite(fn) { wq = wq.then(fn).catch(err => { console.error(err); toast('保存できませんでした。通信を確認してください'); }); return wq; }
const roomRef = () => fdb.collection('rooms').doc(room);
function savePlayer(id) {
  if (mode === 'local') { saveLocal(); return; }
  const body = JSON.parse(JSON.stringify(players[id]));
  queueWrite(() => roomRef().collection('players').doc(id).set(body));
}
const saveMe = () => savePlayer(me);
function saveRoom(patch) {
  Object.assign(roomDoc, patch);
  if (mode === 'local') { saveLocal(); return; }
  queueWrite(() => roomRef().update(patch));
}

/* ---------- boot / 画面の切り替え ---------- */
// 画面はURLで決まる：なし=最初の画面、?play=solo=ひとりで、?play=friends=お友達と、?room=コード=開封所
// （スマホの「戻る」でひとつ前の画面に戻れるように、移動は pushState で記録する）
const CODE_RE = /^[A-Z0-9]{6}$/;
function boot() {
  const cfg = window.FIREBASE_CONFIG || {};
  if (window.firebase && cfg.apiKey) {
    fbReady = (async () => {
      try {
        firebase.initializeApp(cfg);
        const cred = await firebase.auth().signInAnonymously();
        uid = cred.user.uid; fdb = firebase.firestore(); return true;
      } catch (e) { console.error(e); authError = e && e.code || 'unknown'; return false; }
    })();
    fbReady.then(() => { if (mode === 'friends') renderAll(); });
  } else authError = 'no-config';
  window.addEventListener('popstate', route);
  route();
}
function go(params, replace) {
  const u = new URL(location.href); u.search = new URLSearchParams(params).toString(); u.hash = location.hash;
  history[replace ? 'replaceState' : 'pushState'](null, '', u);
  route();
}
function leaveRoom() { unsub.forEach(u => u()); unsub = []; room = null; }
function resetView() { Object.assign(view, { stage: 'pack', last: null, hit: false, fresh: false, tab: 'rank', inviting: false }); }
async function route() {
  const q = new URLSearchParams(location.search);
  const code = (q.get('room') || '').toUpperCase(), play = q.get('play');
  if (CODE_RE.test(code)) {
    if (mode === 'room' && room === code) return;
    leaveRoom(); mode = 'loading'; renderAll();
    if (!(await fbReady)) { go({ play: 'friends' }, true); toast('共有サーバーにつながらないため、開封所に入れませんでした'); return; }
    enterRoom(code); return;
  }
  leaveRoom(); resetView();
  if (play === 'solo') { mode = 'local'; loadLocal(); }
  else if (play === 'friends') { mode = 'friends'; players = {}; }
  else { mode = 'start'; players = {}; }
  renderAll(); toStage();
}
async function enterRoom(code) {
  leaveRoom(); resetView();
  room = code; me = uid; players = {}; view.joinedAt = Date.now();
  const snap = await fdb.collection('rooms').doc(code).get().catch(() => null);
  if (room !== code) return; // 待っている間に別の画面へ移った
  if (!snap || !snap.exists) {
    room = null; go({ play: 'friends' }, true);
    toast(`開封所「${code}」が見つかりません。コードを確かめてください`); return;
  }
  try { localStorage.setItem('oshigacha-last-room', code); } catch (e) {}
  roomDoc = { owner: null, price: 550, secretRate: 3, ...snap.data() };
  mode = 'room';
  // 作った本人がまだ参加していなければ、参加のあとに「お友達を招待しよう」画面を出す
  view.inviting = roomDoc.owner === me;
  unsub.push(roomRef().onSnapshot(s => { if (s.exists) roomDoc = { ...roomDoc, ...s.data() }; renderAll(); }, dead));
  unsub.push(roomRef().collection('players').onSnapshot(s => {
    const next = {}; s.forEach(d => { next[d.id] = normPlayer(d.data()); });
    // keep my optimistic local copy while my own writes are pending
    if (players[me] && s.metadata.hasPendingWrites) next[me] = players[me];
    if (view.inviting && next[me]?.pulls > 0) view.inviting = false; // もう開け始めている人には招待画面を出さない
    announce(next); players = next; renderAll();
  }, dead));
  renderAll(); toStage();
}
async function createRoom() {
  if (!(await fbReady)) { toast('共有サーバーにつながりません'); return; }
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 5; tries++) {
    const code = Array.from({length:6}, () => abc[Math.floor(Math.random() * abc.length)]).join('');
    const ref = fdb.collection('rooms').doc(code);
    const ex = await ref.get().catch(() => null);
    if (ex && ex.exists) continue;
    try {
      await ref.set({ owner: uid, price: 550, secretRate: 3, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
      go({ room: code }); return;
    } catch (e) { console.error(e); toast('開封所を作れませんでした。時間をおいて試してください'); return; }
  }
  toast('開封所を作れませんでした。もう一度押してください');
}
function dead(e) { console.error(e); toast('共有データとの接続が切れました。ページを開き直してください'); }

function announce(next) {
  for (const [id, p] of Object.entries(next)) {
    if (id === me) continue;
    const r = p.recent?.[0], old = players[id]?.recent?.[0];
    if (r && r.t > view.joinedAt && (!old || old.t !== r.t)) {
      const m = M(r.m);
      if (r.hit) toast(`${p.name}が自引き！ ${m?.name || ''}`);
      else if (m?.secret) toast(`${p.name}がシークレットを引きました`);
    }
  }
}

/* ---------- gacha ---------- */
// 演出の確認用：アドレスの最後に #oshi を付けて開くと、次の1袋だけ必ず推しが出る
// 推しが出たときに、カードの後ろに出すオーロラの光ときらめき
const GLITTER = '<span class="aura" aria-hidden="true"></span><span class="glints" aria-hidden="true"><i style="left:-34%;top:8%;--s:33px;animation-delay:0.50s"></i><i style="left:118%;top:2%;--s:24px;animation-delay:0.80s"></i><i style="left:-22%;top:52%;--s:18px;animation-delay:1.30s"></i><i style="left:124%;top:40%;--s:36px;animation-delay:0.65s"></i><i style="left:-40%;top:86%;--s:27px;animation-delay:1.00s"></i><i style="left:112%;top:92%;--s:21px;animation-delay:1.45s"></i><i style="left:10%;top:-14%;--s:21px;animation-delay:1.10s"></i><i style="left:78%;top:-12%;--s:30px;animation-delay:0.55s"></i><i style="left:30%;top:108%;--s:18px;animation-delay:1.60s"></i><i style="left:88%;top:106%;--s:27px;animation-delay:0.90s"></i><i style="left:-12%;top:28%;--s:15px;animation-delay:1.80s"></i><i style="left:132%;top:68%;--s:16px;animation-delay:1.20s"></i><i style="left:-30%;top:-4%;--s:14px;animation-delay:1.50s"></i><i style="left:104%;top:-16%;--s:15px;animation-delay:1.70s"></i></span>';
let forceOshi = location.hash === '#oshi';
/* 引いたメンバーの中で、どの写真が出るか。まだ持っていない写真は NEW_WEIGHT 倍出やすい。
   どのメンバーが出るか（draw）の確率には影響しない */
const NEW_WEIGHT = 2;
function drawShot(m, had) {
  const w = m.shots.map((_, k) => had.includes(k) ? 1 : NEW_WEIGHT);
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let k = 0; k < w.length; k++) if ((r -= w[k]) < 0) return k;
  return w.length - 1;
}
function draw() {
  if (forceOshi && mine() && M(mine().oshi)) { forceOshi = false; history.replaceState(null, '', location.pathname + location.search); return M(mine().oshi); }
  const pool = (SECRETS.length && Math.random() * 100 < roomDoc.secretRate) ? SECRETS : NORMALS;
  return pool[Math.floor(Math.random() * pool.length)];
}

/* ---------- top rows ---------- */
function renderTop() {
  const b = $('banner');
  if (false) { // ひとりで遊ぶのは自分で選んだモードなので、お知らせは出さない（つながらない理由は「お友達と」の画面に出す）
    b.hidden = false;
    const why = {
      'auth/operation-not-allowed': 'Firebaseで匿名ログインが有効になっていません（Authentication → ログイン方法 → 匿名）。',
      'auth/admin-restricted-operation': 'Firebaseで匿名ログインが有効になっていません（Authentication → ログイン方法 → 匿名）。',
      'auth/configuration-not-found': 'FirebaseのAuthenticationがまだ始まっていません（Authentication →「始める」→ 匿名を有効に）。',
      'auth/network-request-failed': '通信できませんでした。電波の良い場所で再読み込みしてください。',
      'auth/invalid-api-key': 'Firebaseの設定（apiKey）が正しくありません。',
      'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'Firebaseの設定（apiKey）が正しくありません。',
      'auth/unauthorized-domain': 'このサイトのドメインがFirebaseで許可されていません（Authentication → 設定 → 承認済みドメイン）。'
    };
    b.innerHTML = authError
      ? `<b>ひとりモード</b>：共有サーバーにつながらないため、この端末だけに保存されます。<br>${esc(why[authError] || 'つながらなかった理由')}（${esc(authError)}）`
      : '<b>ひとりモード</b>：共有サーバーの設定がないため、この端末だけに保存されます。';
  }
  else b.hidden = true;

  // 上の細いバー：いまどのモードで遊んでいるか＋移動先
  const rb = $('roombar');
  const p = mine(), joined = !!(p && p.name);
  if (mode === 'room') {
    rb.hidden = false;
    rb.innerHTML = `<div class="invite compact">
        <span class="invite-c">開封所 <b>${esc(room)}</b></span>
        ${joined && !view.inviting ? '<button class="btn ghost" id="openInvite">お友達を招待</button>' : ''}
        <button class="linkbtn" data-go="start">出る</button>
      </div>`;
    const oi = $('openInvite'); if (oi) oi.onclick = () => { view.inviting = true; renderAll(); toStage(); };
  } else if (mode === 'local' && joined) {
    rb.hidden = false;
    rb.innerHTML = `<div class="invite compact">
        <span class="invite-c"><b class="solo">ひとりで開封中</b></span>
        <button class="linkbtn" data-go="friends">お友達と遊ぶ</button>
        <button class="linkbtn" data-go="start">最初の画面へ</button>
      </div>`;
  } else { rb.hidden = true; rb.innerHTML = ''; }

  const ids = mode !== 'room' || view.inviting ? [] : Object.keys(players).filter(id => players[id].name)
    .sort((a, b) => (a === me ? -1 : b === me ? 1 : 0) || (players[b].pulls - players[a].pulls));
  $('players').innerHTML = ids.map(id => {
    const p = players[id], o = M(p.oshi);
    return `<div class="pchip ${id === me ? 'me on' : ''}"><span class="dot">${o ? `<img src="${esc(PRthumb(o.shots[0]))}" alt="">` : '?'}</span>${esc(p.name)}${id === me ? '（自分）' : ''} <small>${p.pulls}袋</small></div>`;
  }).join('');

  // 結果・コレクション・設定のタブは、参加して袋を開けられる状態になってから出す
  const playing = (mode === 'room' || mode === 'local') && joined && !view.inviting;
  $('guide').hidden = mode !== 'start';
  document.body.dataset.mode = mode;
  $('tabs').hidden = !playing; $('panel').hidden = !playing;
  const rt = document.querySelector('#tabs [data-tab="rank"]'); if (rt) rt.textContent = mode === 'local' ? '開封の記録' : 'みんなの結果';
}

/* ---------- stage ---------- */
// 推しを写真で選ぶボタンの並び
function oshiPicker(sel) {
  return `<div class="oshi-pick" role="radiogroup" aria-label="推し">${NORMALS.map(m =>
    `<button type="button" role="radio" aria-checked="${m.id === sel}" data-oshi="${m.id}"><img src="${esc(PRthumb(m.shots[0]))}" alt=""><span>${esc(m.name)}</span></button>`).join('')}</div>`;
}
function bindPicker(form) {
  form.querySelectorAll('[data-oshi]').forEach(b => b.onclick = () => {
    form.querySelectorAll('[data-oshi]').forEach(x => x.setAttribute('aria-checked', x === b));
    form.dataset.oshi = b.dataset.oshi; const sb = form.querySelector('[type=submit]'); if (sb) sb.disabled = false;
  });
}
// 最初の画面：ひとりで / お友達と
function renderStart() {
  let solo = null; try { solo = JSON.parse(localStorage.getItem(LKEY))?.me; } catch (e) {}
  const cont = solo && solo.oshi && solo.pulls ? `<small>つづきから：${esc(M(solo.oshi)?.name || '')}推し ・ ${solo.pulls}袋開封ずみ</small>` : '';
  setStage(`<div class="start">
    <h2>どうやって遊ぶ？</h2>
    <button class="choice" data-go="solo"><span class="ic" aria-hidden="true">1</span><b>ひとりで開ける</b>
      <span>この端末だけで、自分のペースで写真を集める。</span>${cont}</button>
    <button class="choice" data-go="friends"><span class="ic two" aria-hidden="true">2+</span><b>お友達と開ける</b>
      <span>開封所を作って招待リンクを送ると、それぞれのスマホから参加できて、みんなの開封結果がリアルタイムで並ぶ。</span></button>
  </div>`, true);
}
// お友達と：開封所を作る / コードで入る
function renderFriends() {
  let last = null; try { last = localStorage.getItem('oshigacha-last-room'); } catch (e) {}
  const down = authError && authError !== 'no-config' ? authError : null;
  setStage(`<div class="lobby">
    <h2>お友達と開ける</h2>
    ${authError ? `<p class="warn">共有サーバーにつながらないため、いまはお友達と遊べません。${authError === 'no-config' ? '' : `<br><small>${esc(down)}</small>`}</p>
      <button class="btn" data-go="solo">ひとりで開ける</button>` : `
    <div class="opt"><b>開封所を作る</b><span>あなたが開封所を作って、お友達を招待します。</span>
      <button class="btn" id="mk">開封所を作る</button></div>
    <div class="opt"><b>招待された人</b><span>招待リンクを開けば、そのまま入れます。開封所コードで入るときはこちら。</span>
      <form id="joinCode"><input id="code" maxlength="6" placeholder="ABC123" aria-label="開封所コード" autocomplete="off"><button class="btn" type="submit">入る</button></form>
      ${last ? `<button class="linkbtn" data-room="${esc(last)}">前回の開封所（${esc(last)}）にもどる</button>` : ''}</div>`}
    <button class="linkbtn" data-go="start">← 最初の画面にもどる</button>
  </div>`, true);
  if (authError) return;
  $('mk').onclick = e => { const b = e.currentTarget; b.disabled = true; b.textContent = '作っています…'; createRoom().finally(() => { if (b.isConnected) { b.disabled = false; b.textContent = '開封所を作る'; } }); };
  $('joinCode').onsubmit = e => {
    e.preventDefault(); const c = $('code').value.trim().toUpperCase();
    if (!CODE_RE.test(c)) { toast('開封所コードは英数字6文字です'); return; }
    go({ room: c });
  };
  const lb = document.querySelector('[data-room]'); if (lb) lb.onclick = () => go({ room: lb.dataset.room });
}
// 参加：ひとりなら推しだけ、お友達となら名前＋推し
function renderJoin() {
  const solo = mode === 'local', owner = isOwner();
  const host = players[roomDoc.owner]?.name;
  const head = solo ? `<h2>推しはだれ？</h2><p class="hint">推しのカードが出たら「自引き」です。箱推しの人も、いちばんの1人を選んでね。</p>`
    : owner ? `<p class="step">開封所ができました！</p><h2>名前と推しを決めよう</h2><p class="hint">次の画面で、お友達を招待できます。</p>`
    : `<p class="step">${host ? `${esc(host)}さんの` : ''}開封所に招待されました</p><h2>名前と推しを決めて参加</h2>`;
  setStage(`<form class="join" id="joinForm">${head}
    ${solo ? '' : '<label for="jn">ニックネーム<input type="text" id="jn" maxlength="12" required placeholder="例：みー" autocomplete="nickname"></label>'}
    <div class="field"><span class="lbl">推し</span>${oshiPicker('')}</div>
    <button class="btn" type="submit" disabled>${solo ? 'この推しではじめる' : owner ? '次へ' : '参加する'}</button>
    ${solo ? '<button type="button" class="linkbtn" data-go="start">← 最初の画面にもどる</button>' : ''}</form>`, true);
  const f = $('joinForm'); bindPicker(f);
  f.onsubmit = e => {
    e.preventDefault(); if (!f.dataset.oshi) { toast('推しを選んでください'); return; }
    const n = solo ? 'わたし' : $('jn').value.trim(); if (!n) return;
    const prev = mine() || {};
    players[me] = normPlayer({ ...prev, name: n, oshi: f.dataset.oshi }); saveMe(); renderAll(); toStage();
  };
}
// 開封所を作った人：お友達を招待しよう
function renderInvite() {
  const url = location.origin + location.pathname + '?room=' + room;
  const others = Object.entries(players).filter(([id, p]) => p.name && id !== me);
  setStage(`<div class="lobby invite-step">
    <p class="step">開封所 <b>${esc(room)}</b></p>
    <h2>お友達を招待しよう</h2>
    <p class="hint">このリンクをLINEやDMで送ってね。開くだけで、同じ開封所に入れます。</p>
    <code class="url">${esc(url)}</code>
    <div class="actions">${navigator.share ? '<button class="btn" id="shareLink">招待リンクを送る</button>' : ''}<button class="btn ${navigator.share ? 'ghost' : ''}" id="copyInvite">リンクをコピー</button></div>
    <div class="joined"><span class="lbl">参加中</span>${[me, ...others.map(([id]) => id)].map(id => { const q = players[id], o = M(q?.oshi);
      return q ? `<span class="pchip ${id === me ? 'me on' : ''}"><span class="dot">${o ? `<img src="${esc(PRthumb(o.shots[0]))}" alt="">` : ''}</span>${esc(q.name)}${id === me ? '（自分）' : ''}</span>` : ''; }).join('')}
      ${others.length ? '' : '<span class="wait">お友達を待っています…</span>'}</div>
    <button class="btn big" data-act="start">${others.length ? 'みんなで開封をはじめる' : '開封をはじめる'}</button>
    <p class="hint">はじめたあとも、上の「お友達を招待」からいつでも呼べます。</p>
  </div>`, true);
  $('copyInvite').onclick = () => copy(url, '招待リンクをコピーしました');
  const sh = $('shareLink');
  if (sh) sh.onclick = () => navigator.share({ title: '推しガチャ開封所', text: 'MAZZELの推しガチャ、一緒に開けよう！', url }).catch(() => {});
}
function packHTML(empty, extra = '') {
  return `<div class="pack ${empty ? 'empty' : ''} ${extra}" id="pack" ${empty ? '' : 'role="button" tabindex="0" aria-label="袋を開ける"'}>
    <div class="strip" id="strip"><span class="cut" id="cut"></span>✂ ここから切って開けてね →</div>
    <div class="body"><div class="fine">RANDOM ARTIST PHOTO CARD</div><div class="logo">MAZZEL</div>
    <div class="fine">全${NORMALS.length}種＋シークレット</div></div></div>`;
}
function setStage(html, cache) {
  const st = $('stage');
  if (cache) { if (st.dataset.html === html && !view.fresh) return false; st.dataset.html = html; }
  else st.dataset.html = '';
  st.innerHTML = html; return true;
}
function renderStage() {
  if (mode === 'loading') { setStage('<p class="empty">開封所に入っています…</p>'); return; }
  if (tearing) return; // 開封の演出中は、自分の保存やお友達の更新で袋を描き直さない
  if (mode === 'start') { renderStart(); return; }
  if (mode === 'friends') { renderFriends(); return; }
  const p = mine();
  if (!p || !p.name) { renderJoin(); return; }
  if (mode === 'room' && view.inviting) { renderInvite(); return; }
  const o = M(p.oshi), q = p.queue;
  let html = `<div class="turn">推し：<b>${esc(o?.name || 'なし')}</b>　開けた袋 <b>${p.pulls}袋</b></div>`;
  if (view.stage === 'reveal' && view.last) {
    const m = view.last, src = m.shots[view.shot];
    html += `<div class="slot ${view.hit ? 'hitfx' : ''}">${view.hit ? GLITTER : ''}${packHTML(false, 'torn gone')}
      <div class="card ${m.secret ? 'secret' : ''}">
        <div class="ph">${view.hit ? '<span class="holo" aria-hidden="true"></span>' : ''}${src ? `<img src="${esc(src)}" alt="${esc(m.name)}のアーティスト写真">` : `<div class="init">${esc(m.name)}</div>`}
          <span class="no">No.${String(m.order + 1 > 90 ? 0 : m.order + 1).padStart(2, '0')}-${String(view.shot + 1).padStart(2, '0')}${m.secret ? ' SECRET' : ''}</span></div>
        <div class="cap"><span class="nm">${esc(m.name)}</span><span class="grp">MAZZEL</span></div>
      </div></div>
      <div class="verdict ${view.hit ? 'hit' : ''}">${esc(view.verdict)}</div>
      <div class="note">${esc(view.note)}</div>
      <div class="actions">${q > 0 ? `<button class="btn" data-act="next">次の袋へ（残り${q}）</button>` :
        `<p class="note">手持ちの袋をすべて開封しました</p><button class="btn" data-act="restock">新しい袋をもらう</button><span class="break" aria-hidden="true"></span><a class="btn ghost oddslink" href="../odds/">ランダムの確率を調べてみる</a>`}</div>
      <button class="linkbtn" data-act="sharecard">このカードを画像で保存・シェア</button>
      <button class="linkbtn" data-act="sharecoll">コレクションを画像でシェア</button>`;
  } else if (q > 0) {
    html += `<div class="queue">未開封 ${q}袋</div><div class="slot">${packHTML(false)}</div>
      <div class="note" style="margin-top:0">切り取り線を指で右へなぞると開きます</div>
      <button class="linkbtn tearlink" data-act="tear">なぞるのが難しいときは、ここをタップ</button>`;
  } else {
    html += `<div class="queue">未開封 0袋</div><div class="slot">${packHTML(true)}</div>
      <p class="note">次は何袋もらう？</p>
      <div class="actions"><button class="btn" data-act="buy1">1袋もらう</button><button class="btn ghost" data-act="buy5">5袋まとめてもらう</button></div>`;
  }
  if (!setStage(html, true)) return;
  if (view.stage !== 'reveal' && q > 0) bindTear();
  if (view.stage === 'reveal' && view.hit && view.fresh) { view.fresh = false; confetti($('stage')); }
  view.fresh = false;
}
function bindTear() {
  const strip = $('strip'), cut = $('cut'), pack = $('pack');
  let x0 = null;
  strip.addEventListener('pointerdown', e => { x0 = e.clientX; strip.setPointerCapture(e.pointerId); });
  strip.addEventListener('pointermove', e => {
    if (x0 === null) return; const w = strip.offsetWidth, d = Math.max(0, e.clientX - x0);
    cut.style.width = Math.min(100, d / w * 100) + '%';
    if (d > w * 0.6) { x0 = null; tear(); }
  });
  const end = () => { if (x0 !== null) { x0 = null; cut.style.width = '0'; } };
  strip.addEventListener('pointerup', end); strip.addEventListener('pointercancel', end);
  pack.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tear(); } });
}
let tearLockUntil = 0; // 袋をもらった直後の連打で、勝手に開かないようにする
function tear(fromLink) {
  const pack = $('pack'), p = mine();
  if (!pack || tearing || !p || p.queue <= 0) return;
  if (fromLink && Date.now() < tearLockUntil) return; // 袋をもらった直後の二度押しだけ無視（なぞる操作は止めない）
  const m = draw(), had = got(p, m.id), k = drawShot(m, had), isNew = !had.includes(k);
  tearing = true;
  const willHit = p.oshi === m.id;
  // 推しのときは、袋が光って震える「溜め」を入れてから開く
  if (willHit) { pack.classList.add('charge'); if (isNewYear()) pack.classList.add('newyear'); try { navigator.vibrate && navigator.vibrate([20, 60, 20, 60, 120]); } catch (e) {} }
  setTimeout(() => pack.classList.add('torn'), willHit ? 900 : 0);
  p.queue--; p.pulls++; p.inv = { ...p.inv, [m.id]: cnt(p, m.id) + 1 };
  if (isNew) p.shots = { ...p.shots, [m.id]: [...had, k].sort((a, b) => a - b) };
  const c = p.inv[m.id], hit = p.oshi === m.id; if (hit) p.hits++;
  p.recent = [{ m: m.id, s: k, t: Date.now(), hit }, ...p.recent].slice(0, 15);
  view.hit = hit; view.fresh = true; view.last = m; view.shot = k;
  if (hit) view.verdict = c > 1 ? `また${m.name}！自引き${c}枚目` : `自引き成功！${m.name}が来た`;
  else if (m.secret) view.verdict = 'シークレット！';
  else view.verdict = c > 1 ? `${m.name}（${c}枚目）` : `${m.name}、はじめまして`;
  const n = got(p, m.id).length, tot = m.shots.length;
  const shotNote = isNew ? `新しい写真！ ${m.name}の写真 ${n}/${tot}` : `持っている写真（${n}/${tot}）`;
  view.note = shotNote;
  saveMe();
  setTimeout(() => { tearing = false; view.stage = 'reveal'; renderAll(); }, willHit ? 1350 : 450);
}
/* 三が日だけの正月演出。日本時間の 2027/1/1〜1/3。過ぎたら自動でいつもの紙吹雪に戻る。
   ?shogatsu=1 を付けると期間外でも見られる（確認用） */
const NEWYEAR = { from: Date.parse('2027-01-01T00:00:00+09:00'), to: Date.parse('2027-01-04T00:00:00+09:00') };
const isNewYear = () => (Date.now() >= NEWYEAR.from && Date.now() < NEWYEAR.to) || new URLSearchParams(location.search).get('shogatsu') === '1';
const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" fill="none" stroke="#282536" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;
const NY_ART = {
  // 門松
  kado: [50, 66, svg(60, 80, `<path fill="#3f8f55" d="M8 50C2 40 4 30 9 24c1 8 5 12 8 16 0-7-1-12 2-18 4 8 6 16 5 26zM52 50c6-10 4-20-1-26-1 8-5 12-8 16 0-7 1-12-2-18-4 8-6 16-5 26z"/>
    <path fill="#8fcf7a" d="M13 54V26l10-9v37zM37 54V26l10-9v37z"/><path fill="#a9de92" d="M24 54V13L36 3v51z"/><path d="M13 38h10M37 38h10M24 28h12M24 42h12"/>
    <path fill="#e6c27a" d="M10 52h40l-3 24H13z"/><path stroke="#a8455f" stroke-width="4" d="M12 60h36M13 68h34"/>
    <circle cx="16" cy="51" r="4.5" fill="#e4405f"/><circle cx="44" cy="51" r="4.5" fill="#fff"/><circle cx="30" cy="52" r="5" fill="#e4405f"/>`)],
  // 羊（2027年は未年）
  sheep: [60, 50, svg(72, 60, `<path stroke-width="5" d="M26 46v10M36 47v10M50 47v10M58 45v10"/>
    <path fill="#fff" d="M24 44c-7 1-11-6-7-11-5-5-1-13 6-13 1-8 11-11 16-5 5-6 15-4 17 3 8-1 13 6 9 13 5 6 0 14-7 13-4 6-13 6-17 1-5 5-14 4-17-1z"/>
    <path fill="#f3c9a8" d="M8 26c0-7 5-12 11-12s10 5 10 12-4 14-10 14S8 34 8 26z"/><path fill="#fff" d="M9 20c-3-4 1-9 5-7 2-5 9-4 10 0 4-1 6 4 3 7-5 3-13 3-18 0z"/>
    <path fill="#f3c9a8" d="M8 25c-4-2-7 0-7 3 3 2 6 2 8 0zM29 25c4-2 7 0 7 3-3 2-6 2-8 0z"/>
    <circle cx="15" cy="27" r="1.6" fill="#282536"/><circle cx="23" cy="27" r="1.6" fill="#282536"/><path d="M17 33q2 2 4 0"/><circle cx="11.500" cy="31.500" r="2" fill="#f79cb4" stroke="none"/><circle cx="26.500" cy="31.500" r="2" fill="#f79cb4" stroke="none"/>`)],
  // 梅
  ume: [28, 28, svg(40, 40, `<g fill="#e4405f"><circle cx="20" cy="10.500" r="7.500"/><circle cx="29.500" cy="17.500" r="7.500"/><circle cx="26" cy="28.500" r="7.500"/><circle cx="14" cy="28.500" r="7.500"/><circle cx="10.500" cy="17.500" r="7.500"/></g><circle cx="20" cy="20.500" r="7" fill="#e4405f" stroke="none"/><circle cx="20" cy="20.500" r="3.600" fill="#f6d463"/>`)],
  // 扇
  sensu: [50, 34, svg(72, 48, `<path fill="#d9a62e" d="M36 44 4 20C12 8 24 3 36 3s24 5 32 17z"/><path fill="#fff" stroke="none" d="M36 44 24 35c3-4 7-6 12-6s9 2 12 6z"/><circle cx="36" cy="17" r="8" fill="#e4405f" stroke="none"/><path d="M36 44 15 10M36 44 26 5M36 44V29M36 44 46 5M36 44 57 10"/>`)]
};
function newYearConfetti(host) {
  const box = document.createElement('div'); box.className = 'confetti newyear';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const colors = ['#e4405f', '#ffffff', '#f0c84b', '#d9a62e', '#f7a8b8'];
  for (let i = 0; i < 60; i++) {
    const s = document.createElement('i'); s.style.left = rnd(0, 100) + '%'; s.style.background = colors[i % colors.length];
    if (i % 4 === 0) s.className = 'spark';
    s.style.setProperty('--dx', rnd(-60, 60) + 'px');
    s.style.animationDuration = rnd(1.6, 2.8) + 's'; s.style.animationDelay = rnd(.45, 1.5) + 's'; box.appendChild(s);
  }
  // 絵は大きいので、かたまらないように横の位置を等分してから少しずらす
  const list = ['kado', 'sheep', 'ume', 'sensu', 'sheep', 'kado', 'ume', 'sheep', 'kado', 'sensu', 'sheep', 'ume', 'kado', 'sheep'];
  const order = list.map((_, i) => i).sort(() => Math.random() - .5);
  list.forEach((k, i) => {
    const [w, h, art] = NY_ART[k], s = document.createElement('b'), z = rnd(.85, 1.15);
    s.innerHTML = art; s.style.width = w * z + 'px'; s.style.height = h * z + 'px';
    // 推しの顔に重ならないよう、真ん中は梅だけにして、大きい絵は左右に寄せる
    const u = (i + rnd(.1, .9)) / list.length, pos = k === 'ume' ? u : u < .5 ? .05 + u * .46 : .95 - (1 - u) * .46;
    s.style.left = `calc(${pos * 100}% - ${w / 2}px)`;
    s.style.setProperty('--dx', rnd(-26, 26) + 'px'); s.style.setProperty('--r', (Math.random() < .5 ? -1 : 1) * rnd(10, 24) + 'deg');
    s.style.animationDuration = rnd(2.8, 3.8) + 's'; s.style.animationDelay = .4 + order[i] * .12 + 's'; box.appendChild(s);
  });
  host.appendChild(box); setTimeout(() => box.remove(), 6200);
}
function confetti(host) {
  if (isNewYear()) { newYearConfetti(host); return; }
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#f6d98a', '#ffffff', '#f4b8c8', '#d9c8f0', '#bfe3d6'];
  for (let i = 0; i < 70; i++) {
    const s = document.createElement('i'); s.style.left = Math.random() * 100 + '%';
    s.style.background = colors[i % colors.length];
    if (i % 3 === 0) s.className = 'spark';
    s.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
    s.style.animationDuration = (1.4 + Math.random() * .9) + 's';
    s.style.animationDelay = (.55 + Math.random() * .5) + 's'; box.appendChild(s);
  }
  host.appendChild(box); setTimeout(() => box.remove(), 3400);
}
/* ---------- 引いたカードを画像に(../assets/share.js) ---------- */
/* カードの画像は、カードが出た時点で裏で作り始める（押したらすぐシェアできるように） */
let cardPrep = { key: '', p: null };
function cardArgs() {
  const m = view.last; if (!m) return null;
  const src = m.shots[view.shot], hit = view.hit, no = `No.${String(m.order + 1 > 90 ? 0 : m.order + 1).padStart(2, '0')}-${String(view.shot + 1).padStart(2, '0')}`;
  return { m, src, hit, no, key: `${m.id}/${view.shot}/${hit ? 1 : 0}` };
}
function cardBlob() {
  const a = cardArgs(); if (!a) return Promise.reject(new Error('no card'));
  if (cardPrep.key !== a.key || !cardPrep.p) {
    cardPrep = { key: a.key, p: drawCardImage(a.m, a.src ? PRfull(a.src) : null, a.hit, a.no) };
    cardPrep.p.catch(() => { if (cardPrep.key === a.key) cardPrep.p = null; });
  }
  return cardPrep.p;
}
function warmCard() {
  if (!document.querySelector('[data-act="sharecard"]')) return;
  const a = cardArgs(); if (!a || (cardPrep.key === a.key && cardPrep.p)) return;
  setTimeout(() => { if (document.querySelector('[data-act="sharecard"]')) cardBlob().catch(() => {}); }, 400);
}
function shareCard() {
  const m = view.last; if (!m || !window.PRshare) return;
  const hit = view.hit;
  const p = mine();
  PRshare.open({
    make: () => cardBlob(),
    name: `oshi-gacha-${m.name.toLowerCase()}.png`,
    title: '推しガチャ開封所',
    text: hit ? `推しガチャで${m.name}を自引きしました！ #推しガチャ開封所 #PLAYROOM` : `推しガチャで${m.name}が出ました（${p ? p.pulls : 1}袋目） #推しガチャ開封所 #PLAYROOM`,
    url: 'https://playroom-lab.github.io/play-room/gacha/'
  });
}
async function drawCardImage(m, src, hit, no) {
  const G = '"Zen Kaku Gothic New","Hiragino Sans",sans-serif', H = '"Klee One","Hiragino Sans",sans-serif';
  try { await Promise.all([document.fonts.load(`900 40px "Zen Kaku Gothic New"`), document.fonts.load(`700 40px "Zen Kaku Gothic New"`), document.fonts.load(`600 40px "Klee One"`)]); } catch (e) {}
  const img = src ? await new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => { const o = PRorig(src); if (o !== src && i.src !== o) i.src = o; else res(null); }; i.src = src; }) : null;
  const W = 1080, Hh = 1350, c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const x = c.getContext('2d');
  x.fillStyle = hit ? '#ffd5df' : '#f7f5ed'; x.fillRect(0, 0, W, Hh);
  x.fillStyle = 'rgba(40,37,54,.07)';
  for (let yy = 12; yy < Hh; yy += 30) for (let xx = 12; xx < W; xx += 30) { x.beginPath(); x.arc(xx, yy, 1.6, 0, 7); x.fill(); }
  // 見出し
  x.fillStyle = '#282536'; x.textAlign = 'center';
  x.font = `600 46px ${H}`; x.fillText(hit ? `自引き成功！ ${m.name}が来た` : `${m.name}が出ました`, W / 2, 120);
  // カード
  const cw = 640, ch = 900, cx = (W - cw) / 2, cy = 190;
  x.save(); x.translate(W / 2, cy + ch / 2); x.rotate(-0.025); x.translate(-W / 2, -(cy + ch / 2));
  x.fillStyle = '#282536'; x.fillRect(cx + 10, cy + 14, cw, ch);
  x.fillStyle = '#fff'; x.fillRect(cx, cy, cw, ch); x.strokeStyle = '#282536'; x.lineWidth = 3; x.strokeRect(cx, cy, cw, ch);
  const px = cx + 28, py = cy + 28, pw = cw - 56, ph = ch - 160;
  x.fillStyle = '#ece8df'; x.fillRect(px, py, pw, ph);
  if (img) {
    const r = Math.max(pw / img.width, ph / img.height), sw = pw / r, sh = ph / r;
    x.drawImage(img, (img.width - sw) / 2, (img.height - sh) * .3, sw, sh, px, py, pw, ph);
  }
  if (hit) { const g = x.createLinearGradient(px, py, px + pw, py + ph); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.45, 'rgba(255,240,250,.28)'); g.addColorStop(.55, 'rgba(220,240,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px, py, pw, ph); }
  x.fillStyle = 'rgba(255,255,255,.92)'; x.font = `700 24px ${G}`; const nw = x.measureText(no).width + 28;
  x.fillRect(px + 16, py + 16, nw, 40); x.fillStyle = '#282536'; x.textAlign = 'left'; x.fillText(no, px + 30, py + 45);
  x.font = `900 64px ${G}`; x.fillText(m.name, px, cy + ch - 52);
  x.textAlign = 'right'; x.fillStyle = '#625f6d'; x.font = `700 28px ${G}`; x.fillText('MAZZEL', px + pw, cy + ch - 58);
  x.restore();
  // フッター
  x.textAlign = 'left'; x.fillStyle = '#282536'; x.font = `700 30px ${G}`; x.fillText('推しガチャ開封所 ・ PLAY ROOM', 70, Hh - 70);
  const d = new Date(); x.textAlign = 'right'; x.font = `500 28px ${G}`;
  x.fillText(`${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, W - 70, Hh - 70);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
function doAct(act) {
  const p = mine(); if (!p) return;
  switch (act) {
    case 'buy1': p.queue += 1; view.stage = 'pack'; tearLockUntil = Date.now() + 400; saveMe(); break;
    case 'buy5': p.queue += 5; view.stage = 'pack'; tearLockUntil = Date.now() + 400; saveMe(); break;
    case 'next': view.stage = 'pack'; break;
    case 'restock': view.stage = 'pack'; break;
    case 'start': view.inviting = false; toStage(); break;
    case 'tear': tear(true); return;
    case 'sharecard': shareCard(); return;
    case 'sharecoll': shareCollection(); return;
    default: return;
  }
  renderAll();
}
// スマホでは「指を離した瞬間」に反応させる。
// iPhoneはスクロールの勢いが残っているときや、押している間に画面が描き直されたときに
// click が届かず「1回目が効かない」ことがあるため。
let downAct = null, ghostUntil = 0;
$('stage').addEventListener('pointerdown', e => {
  const a = e.target.closest('[data-act]');
  downAct = a && e.pointerType !== 'mouse' ? { act: a.dataset.act, x: e.clientX, y: e.clientY } : null;
});
$('stage').addEventListener('pointerup', e => {
  const d = downAct; downAct = null; if (!d) return;
  const a = e.target.closest('[data-act]');
  if (!a || a.dataset.act !== d.act || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
  ghostUntil = Date.now() + 600; // このあと遅れて届く click は無視する（次の画面のボタンを押してしまわないように）
  doAct(d.act);
});
$('stage').addEventListener('pointercancel', () => { downAct = null; });
$('stage').addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  if (Date.now() < ghostUntil) return;
  doAct(a.dataset.act);
});

/* ---------- panels ---------- */
function ago(t) { const s = Math.max(0, (Date.now() - t) / 1000 | 0); return s < 60 ? `${s}秒前` : s < 3600 ? `${s / 60 | 0}分前` : `${s / 3600 | 0}時間前`; }
function renderPanel() {
  if (mode !== 'room' && mode !== 'local') return;
  const el = $('panel');
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === view.tab));
  const ps = Object.entries(players).filter(([, p]) => p.name);
  if (view.tab === 'rank') {
    const r = ps.map(([, p]) => p).sort((a, b) => b.hits - a.hits || a.pulls - b.pulls);
    const feed = ps.flatMap(([, p]) => p.recent.map(x => ({ ...x, who: p.name }))).sort((a, b) => b.t - a.t).slice(0, 8);
    const my = mine();
    const solo = mode === 'local';
    el.innerHTML = solo ? `<h2>自分の記録</h2>
      <p class="mystats"><span><b>${my.pulls}</b>袋</span><span>自引き<b>${my.hits}</b>回</span><span>写真<b>${shotCount(my)}</b>/${SHOT_TOTAL}</span></p>
      <h2>さっき開いた袋</h2>
      ${feed.length ? `<ul class="feed">${feed.map(f => { const m = M(f.m), src = m?.shots[f.s ?? 0];
        return `<li class="${f.hit ? 'hit' : ''}"><i>${src ? `<img src="${esc(PRthumb(src))}" alt="" loading="lazy">` : ''}</i>
        <span>${esc(m?.name || '')}${f.hit ? ' 自引き！' : m?.secret ? ' シークレット' : ''}</span><time>${ago(f.t)}</time></li>`; }).join('')}</ul>`
        : '<p class="hint">袋を開けると、ここに記録されます。</p>'}
      <button class="btn ghost" id="share">自分の結果をコピー</button>` : `<h2>自引きランキング</h2>
      ${r.length ? `<ol class="rank">${r.map((p, i) => `<li><span class="n">${i + 1}</span><span>${esc(p.name)}</span>
        <span class="v">自引き${p.hits} / ${p.pulls}袋</span></li>`).join('')}</ol>`
        : '<p class="hint">まだ誰も参加していません。上の開封所から参加すると、ここに並びます。</p>'}
      <h2>さっき開いた袋</h2>
      ${feed.length ? `<ul class="feed">${feed.map(f => { const m = M(f.m), src = m?.shots[f.s ?? 0];
        return `<li class="${f.hit ? 'hit' : ''}"><i>${src ? `<img src="${esc(PRthumb(src))}" alt="" loading="lazy">` : ''}</i>
        <span>${esc(f.who)}：${esc(m?.name || '')}${f.hit ? ' 自引き！' : m?.secret ? ' シークレット' : ''}</span><time>${ago(f.t)}</time></li>`; }).join('')}</ul>`
        : '<p class="hint">袋が開くと、誰が何を引いたかがここに流れます。</p>'}
      ${my && my.name ? `<button class="btn ghost" id="share">自分の結果をコピー</button>` : ''}`;
    const sh = $('share');
    if (sh) sh.onclick = () => {
      const o = M(my.oshi);
      copy(`【推しガチャ開封所】${solo ? '' : my.name}（${o?.name || ''}推し）は${my.pulls}袋で自引き${my.hits}回！写真${shotCount(my)}/${SHOT_TOTAL} #推しガチャ`, 'コピーしました');
    };
  } else if (view.tab === 'coll') {
    el.innerHTML = ps.length ? ps.map(([id, p]) => {
      const own = MEMBERS.filter(m => cnt(p, m.id)).length;
      const dup = MEMBERS.reduce((s, m) => s + dupOf(p, m.id), 0);
      return `<div class="pl"><div class="pl-h"><b>${esc(p.name)}${id === me ? '（自分）' : ''}</b><span>${own}/${MEMBERS.length}人 ・ 写真${shotCount(p)}/${SHOT_TOTAL} ・ ダブり${dup}枚</span></div>
      <div class="coll">${MEMBERS.map(m => { const c = cnt(p, m.id); const g = got(p, m.id); const src = m.shots[g[g.length - 1] ?? 0];
        return c ? `<button class="mini" data-open="${esc(id)}" data-mem="${m.id}" aria-label="${esc(p.name)}の${esc(m.name)}のカードを見る"><span class="in"><img src="${esc(PRthumb(src))}" alt="" loading="lazy"></span>
          <span class="sh">${g.length}/${m.shots.length}</span>
          ${p.oshi === m.id ? '<span class="star">推し</span>' : ''}<span class="cnt">×${c}</span></button>`
        : `<div class="mini none" title="${esc(m.name)}">?</div>`; }).join('')}</div>${id === me && shotCount(p) ? `<div class="coll-share"><button class="btn" data-coll-share>コレクションを画像でシェア</button><p class="hint">メンバーの写真を押すと、1人分だけでもシェアできます。</p></div>` : ''}</div>`; }).join('')
      : '<p class="hint">参加した人のコレクションがここに並びます。</p>';
    el.querySelectorAll('[data-coll-share]').forEach(b => b.onclick = shareCollection);
    el.querySelectorAll('[data-open]').forEach(btn => btn.onclick = () => openCards(btn.dataset.open, btn.dataset.mem));
  } else renderSettings(el);
}

/* ---------- コレクションを画像に ----------
   全体（8人＋シークレットを1枚に）と、1人分（集めた写真を全部並べる）の2種類。自分の分だけシェアできる。
   開封所の名前・ニックネームは画像にも投稿文にも入れない */
const SHARE_URL = 'https://playroom-lab.github.io/play-room/gacha/';
function loadImg(src) {
  return new Promise(res => {
    const i = new Image(); i.crossOrigin = 'anonymous'; let retried = false;
    i.onload = () => res(i);
    i.onerror = () => { const o = PRorig(src); if (!retried && o && o !== src) { retried = true; i.src = o; } else res(null); };
    i.src = src;
  });
}
/* 枠いっぱいに切り抜いて描く。top は上下のどこを残すか（0=上、.5=真ん中） */
function drawCover(x, img, dx, dy, dw, dh, top) {
  const r = Math.max(dw / img.width, dh / img.height), sw = dw / r, sh = dh / r;
  x.drawImage(img, (img.width - sw) / 2, (img.height - sh) * top, sw, sh, dx, dy, dw, dh);
}
async function collCanvas(title, got, total, sub) {
  const G = '"Zen Kaku Gothic New","Hiragino Sans",sans-serif';
  try { await Promise.all([900, 700].map(w => document.fonts.load(`${w} 40px "Zen Kaku Gothic New"`, title + sub + '種集めた'))); } catch (e) {}
  const W = 1080, Hh = 1440, c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const x = c.getContext('2d'), full = got >= total;
  x.fillStyle = full ? '#ffd5df' : '#f7f5ed'; x.fillRect(0, 0, W, Hh);
  x.fillStyle = 'rgba(40,37,54,.07)';
  for (let yy = 12; yy < Hh; yy += 30) for (let xx = 12; xx < W; xx += 30) { x.beginPath(); x.arc(xx, yy, 1.6, 0, 7); x.fill(); }
  x.fillStyle = '#282536'; x.textAlign = 'left'; x.font = `900 52px ${G}`; x.fillText(title, 50, 92);
  x.fillStyle = '#625f6d'; x.font = `700 28px ${G}`; x.fillText(sub, 50, 142);
  // 集めた数
  x.textAlign = 'right'; x.fillStyle = '#625f6d'; x.font = `700 34px ${G}`;
  const t = ` / ${total}種`; x.fillText(t, W - 50, 92); const tw = x.measureText(t).width;
  x.fillStyle = '#282536'; x.font = `900 72px ${G}`; x.fillText(String(got), W - 50 - tw, 92);
  if (full) { x.fillStyle = '#a8455f'; x.font = `900 30px ${G}`; x.fillText('コンプリート！', W - 50, 142); }
  bar(x, 50, 168, W - 100, 18, got / total);
  // フッター
  x.textAlign = 'left'; x.fillStyle = '#282536'; x.font = `700 28px ${G}`; x.fillText('推しガチャ開封所 ・ PLAY ROOM', 50, Hh - 38);
  const d = new Date(); x.textAlign = 'right'; x.font = `500 26px ${G}`;
  x.fillText(`${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, W - 50, Hh - 38);
  return { c, x, G, top: 216, bottom: Hh - 92, left: 50, width: W - 100, blob: () => new Promise((ok, ng) => c.toBlob(b => b ? ok(b) : ng(new Error('blob')), 'image/png')) };
}
function bar(x, bx, by, w, h, rate) {
  x.fillStyle = '#fff'; x.fillRect(bx, by, w, h);
  x.fillStyle = '#f08fab'; x.fillRect(bx, by, rate > 0 ? Math.max(h / 2, w * Math.min(1, rate)) : 0, h);
  x.strokeStyle = '#282536'; x.lineWidth = 2.5; x.strokeRect(bx, by, w, h);
}
/* 全体：3×3。写真はその人の、いちばん番号の新しい持っている写真 */
async function drawCollection(p) {
  const o = M(p.oshi), k = await collCanvas('わたしのコレクション', shotCount(p), SHOT_TOTAL, `${o ? o.name + '推し ・ ' : ''}${p.pulls}袋 ・ 自引き${p.hits}回`);
  const { x, G } = k, gap = 22, cw = (k.width - gap * 2) / 3, ch = (k.bottom - k.top - gap * 2) / 3;
  const imgs = await Promise.all(MEMBERS.map(m => { const g = got(p, m.id); return g.length && m.shots[g[g.length - 1]] ? loadImg(m.shots[g[g.length - 1]]) : null; }));
  MEMBERS.forEach((m, i) => {
    const bx = k.left + i % 3 * (cw + gap), by = k.top + (i / 3 | 0) * (ch + gap), n = got(p, m.id).length, oshi = m.id === p.oshi;
    x.fillStyle = '#282536'; x.fillRect(bx + 6, by + 7, cw, ch);
    x.fillStyle = oshi ? '#ffd5df' : '#fff'; x.fillRect(bx, by, cw, ch); x.strokeStyle = '#282536'; x.lineWidth = 2.5; x.strokeRect(bx, by, cw, ch);
    const px = bx + 11, py = by + 11, pw = cw - 22, ph = ch - 96;
    x.fillStyle = m.secret && n ? '#1b2033' : '#ece8df'; x.fillRect(px, py, pw, ph);
    const im = imgs[i];
    if (im && m.secret) { const r = Math.min(pw / im.width, ph / im.height); x.drawImage(im, px + (pw - im.width * r) / 2, py + (ph - im.height * r) / 2, im.width * r, im.height * r); }
    else if (im) drawCover(x, im, px, py, pw, ph, .12);
    else if (!n) { x.fillStyle = '#b9b3c0'; x.textAlign = 'center'; x.font = `900 90px ${G}`; x.fillText('?', px + pw / 2, py + ph / 2 + 32); }
    if (oshi) { x.fillStyle = '#282536'; x.fillRect(px, py, 74, 38); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `900 23px ${G}`; x.fillText('推し', px + 37, py + 27); }
    x.fillStyle = '#282536'; x.textAlign = 'left'; x.font = `900 ${m.secret ? 26 : 30}px ${G}`; x.fillText(m.secret ? 'シークレット' : m.name, px, by + ch - 45);
    x.textAlign = 'right'; x.fillStyle = '#625f6d'; x.font = `700 25px ${G}`; x.fillText(`${n}/${m.shots.length}`, px + pw, by + ch - 45);
    bar(x, px, by + ch - 29, pw, 13, n / m.shots.length);
  });
  return k.blob();
}
/* 1人分：持っている写真は絵で、まだの写真は番号だけ。枚数が増えても1枚に収まるように列の数を決める */
async function drawAlbum(p, m) {
  const g = got(p, m.id).filter(n => n < m.shots.length), N = m.shots.length;
  const k = await collCanvas(m.secret ? 'シークレット' : `${m.name}のコレクション`, g.length, N, m.secret ? 'MAZZEL 集合写真' : m.id === p.oshi ? '推し' : 'MAZZEL');
  const { x, G } = k, gap = 9, H = k.bottom - k.top, ratio = m.secret ? 9 / 14 : 4 / 3;
  let cols = 3, cw, ch, rows;
  for (; ; cols++) { cw = (k.width - gap * (cols - 1)) / cols; ch = cw * ratio; rows = Math.ceil(N / cols); if (rows * (ch + gap) - gap <= H || cols > 20) break; }
  const y0 = k.top + (H - (rows * (ch + gap) - gap)) / 2;
  const imgs = new Map(await Promise.all(g.map(async n => [n, await loadImg(PRthumb(m.shots[n]))])));
  for (let n = 0; n < N; n++) {
    const bx = k.left + n % cols * (cw + gap), by = y0 + (n / cols | 0) * (ch + gap), im = imgs.get(n), has = g.includes(n);
    x.fillStyle = has ? '#fff' : 'rgba(40,37,54,.07)'; x.fillRect(bx, by, cw, ch);
    if (im) drawCover(x, im, bx, by, cw, ch, m.secret ? .5 : .15);
    if (!im) { x.fillStyle = has ? '#282536' : '#aaa4b2'; x.textAlign = 'center'; x.font = `700 30px ${G}`; x.fillText(String(n + 1).padStart(2, '0'), bx + cw / 2, by + ch / 2 + 11); }
    x.strokeStyle = has ? '#282536' : 'rgba(40,37,54,.22)'; x.lineWidth = 2; x.strokeRect(bx, by, cw, ch);
  }
  return k.blob();
}
function shareCollection() {
  const p = mine(); if (!p || !window.PRshare) return;
  const n = shotCount(p); if (!n) { toast('袋を開けると、コレクションをシェアできます'); return; }
  const o = M(p.oshi);
  PRshare.open({
    make: () => drawCollection(p), name: 'oshi-gacha-collection.png', title: '推しガチャのコレクション',
    text: `推しガチャのコレクション、${n}/${SHOT_TOTAL}種集まりました！${o ? `${o.name}は${got(p, o.id).length}/${o.shots.length}種` : ''} #推しガチャ開封所 #PLAYROOM`, url: SHARE_URL
  });
}
function shareAlbum(mid) {
  const p = mine(), m = M(mid); if (!p || !m || !window.PRshare) return;
  const n = got(p, m.id).length, who = m.secret ? 'シークレット' : m.name, d = $('cardsDlg');
  if (d && d.open) d.close(); // ダイアログは必ずいちばん手前に出るので、閉じてからシェアの画面を開く
  PRshare.open({
    make: () => drawAlbum(p, m), name: `oshi-gacha-${m.secret ? 'secret' : m.name.toLowerCase()}-collection.png`, title: `${who}のコレクション`,
    text: (n >= m.shots.length ? `推しガチャで${who}の写真を全${n}種コンプリートしました！` : `推しガチャの${who}コレクション、${n}/${m.shots.length}種集まりました！`) + ' #推しガチャ開封所 #PLAYROOM', url: SHARE_URL
  });
}

/* ---------- card list modal ---------- */
let dlgState = null; // {pid, mid, pick}
function openCards(pid, mid) {
  const p = players[pid], g = got(p, mid);
  dlgState = { pid, mid, pick: g.length ? g[g.length - 1] : null };
  let d = $('cardsDlg');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'cardsDlg'; d.className = 'cards-dlg';
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { dlgState = null; });
    document.body.appendChild(d);
  }
  renderCards();
  if (!d.open) d.showModal();
}
function renderCards() {
  const d = $('cardsDlg'); if (!d || !dlgState) return;
  const p = players[dlgState.pid], m = M(dlgState.mid);
  if (!p || !m) { d.close(); return; }
  const g = got(p, m.id), c = cnt(p, m.id), pick = dlgState.pick;
  d.innerHTML = `
    <div class="dlg-head">
      <div><b>${esc(m.name)}</b><span>${esc(p.name)}${dlgState.pid === me ? '（自分）' : ''}のカード ・ 写真${g.length}/${m.shots.length} ・ ${c}枚引いた（ダブり${dupOf(p, m.id)}枚）</span></div>
      <button class="dlg-x" id="dlgClose" aria-label="閉じる"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg></button>
    </div>
    ${pick !== null ? `<figure class="dlg-big"><img src="${esc(PRfull(m.shots[pick]))}" alt="${esc(m.name)}の写真 No.${pick + 1}"><figcaption>No.${String(pick + 1).padStart(2, '0')}</figcaption></figure>` : ''}
    ${dlgState.pid === me && g.length ? `<div class="coll-share"><button class="btn" id="dlgShare">${m.secret ? 'シークレット' : esc(m.name)}のコレクションをシェア</button></div>` : ''}
    <div class="dlg-grid">${m.shots.map((src, k) => g.includes(k)
      ? `<button class="dlg-cell ${k === pick ? 'on' : ''}" data-k="${k}" aria-label="No.${k + 1}を大きく見る"><img src="${esc(PRthumb(src))}" alt="" loading="lazy"><span>${String(k + 1).padStart(2, '0')}</span></button>`
      : `<div class="dlg-cell none"><span>${String(k + 1).padStart(2, '0')}</span>?</div>`).join('')}
    </div>`;
  $('dlgClose').onclick = () => d.close();
  if ($('dlgShare')) $('dlgShare').onclick = () => shareAlbum(m.id);
  d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { dlgState.pick = +b.dataset.k; renderCards(); d.scrollTo({ top: 0, behavior: 'smooth' }); });
}
const shotCount = p => MEMBERS.reduce((s, m) => s + got(p, m.id).length, 0);
// ダブり = 同じアー写をもう一度引いた枚数（引いた枚数 − 集めたアー写の種類）
const dupOf = (p, mid) => Math.max(0, cnt(p, mid) - got(p, mid).length);
function renderSettings(el) {
  const my = mine(), owner = isOwner();
  el.innerHTML = `
    ${my && my.name ? `<h2>自分</h2>
    <div class="row" style="grid-template-columns:${mode === 'local' ? '1fr' : '1fr 1fr'}">
      ${mode === 'local' ? '' : `<input type="text" id="myname" value="${esc(my.name)}" maxlength="12" aria-label="ニックネーム">`}
      <select id="myoshi" aria-label="推し">${NORMALS.map(m => `<option value="${m.id}" ${m.id === my.oshi ? 'selected' : ''}>${esc(m.name)}推し</option>`).join('')}</select></div>
    <div class="actions" style="justify-content:flex-start"><button class="btn ghost" id="resetMine">自分の開封記録をリセット</button></div>` : ''}
    <h2>パックの設定${mode === 'room' ? '（開封所の全員共通）' : ''}</h2>
    ${owner ? '' : '<p class="hint">開封所を作った人だけが変えられます。</p>'}
    <div class="field"><label for="rate">シークレット排出率：<b id="rv">${roomDoc.secretRate}%</b></label><input type="range" id="rate" min="0" max="20" value="${roomDoc.secretRate}" ${owner ? '' : 'disabled'}></div>
    ${owner && mode === 'room' ? `<h2>開封所を作った人用</h2><div class="actions" style="justify-content:flex-start"><button class="btn ghost" id="resetAll">全員の開封記録をリセット</button></div>` : ''}
    ${mode === 'local' ? '<p class="hint">推しを変えると、ここから先の自引き判定が新しい推しになります。</p>' : ''}
    <p class="hint">カードの写真は公式アーティスト写真です（各メンバー${Math.min(...NORMALS.map(m => m.shots.length))}〜${Math.max(...NORMALS.map(m => m.shots.length))}ショット、シークレットは集合写真${SECRETS[0].shots.length}ショット）。</p>`;
  const q = s => el.querySelector(s);
  if (my && my.name) {
    if (q('#myname')) q('#myname').onchange = e => { const v = e.target.value.trim(); if (v) { my.name = v; saveMe(); renderTop(); } };
    q('#myoshi').onchange = e => { my.oshi = e.target.value; saveMe(); renderAll(); };
  }
  if (owner) {
    q('#rate').oninput = e => { q('#rv').textContent = e.target.value + '%'; };
    q('#rate').onchange = e => saveRoom({ secretRate: +e.target.value });
  }
  // リセットは2回押し。1回目でボタン自体が「もう一度押すと消えます」に変わる（4秒で元に戻る）
  let resetTimer = null;
  const ask = (kind, btn, label, fn) => {
    clearTimeout(resetTimer);
    if (pendingReset === kind) {
      pendingReset = null; fn(); Object.assign(view, { stage: 'pack', last: null, hit: false });
      renderAll(); renderPanel(); toast('リセットしました'); return;
    }
    pendingReset = kind; const orig = btn.textContent;
    btn.textContent = label; btn.classList.add('danger');
    resetTimer = setTimeout(() => { if (pendingReset === kind) { pendingReset = null; if (btn.isConnected) { btn.textContent = orig; btn.classList.remove('danger'); } } }, 4000);
  };
  const wipe = p => Object.assign(p, { inv: {}, shots: {}, pulls: 0, hits: 0, queue: 0, recent: [] });
  const rm = q('#resetMine');
  if (rm) rm.onclick = () => ask('mine', rm, 'もう一度押すと記録が消えます', () => { wipe(my); saveMe(); });
  const ra = q('#resetAll');
  if (ra) ra.onclick = () => ask('all', ra, 'もう一度押すと全員の記録が消えます', () => { for (const id of Object.keys(players)) { wipe(players[id]); savePlayer(id); } });
}
document.getElementById('tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return; view.tab = b.dataset.tab; pendingReset = null; renderPanel();
});

// 画面の移動ボタン（data-go）
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (!g) return;
  e.preventDefault(); const t = g.dataset.go;
  go(t === 'start' ? {} : { play: t });
});

/* ---------- utils ---------- */
let tt;
function toast(t) {
  let d = document.querySelector('.toast');
  if (!d) { d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); document.body.appendChild(d); }
  d.textContent = t; clearTimeout(tt); tt = setTimeout(() => d.remove(), 2600);
}
function copy(text, done) {
  (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast(done)).catch(() => toast(text));
}
function renderAll() { renderAllInner(); try { warmCard(); } catch (e) {} }
function renderAllInner() {
  if (mode === 'loading') { $('banner').hidden = $('roombar').hidden = $('guide').hidden = $('tabs').hidden = $('panel').hidden = true; $('players').innerHTML = ''; renderStage(); return; }
  renderTop(); renderStage();
  const panel = $('panel');
  if (view.tab !== 'set' || !panel.contains(document.activeElement)) renderPanel();
  if (dlgState) renderCards();
}
setInterval(() => { if (view.tab === 'rank') renderPanel(); }, 30000);

boot();
})();
