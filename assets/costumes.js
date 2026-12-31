/* PLAY ROOM 共通: 衣装名の名簿と、Xの投稿文の文字数
   PR_COSTUMES のキーは写真の番号。
     p01〜p31 … パフォ衣装（mazzel-best-visual-performance/images/<member>/NN）
     a01〜a15 … アー写（mazzel-best-visual/images/<member>/NN）
     n1〜n3   … アー写 NEW（mazzel-best-visual/images/new-20260918/<member>-N）
   full は正式な名前、short は投稿用の短い名前（数え方の合計16以内。なければ full を使う）。
   名前のない番号は、投稿文では順位やメンバー名だけになる。

   PRcostume(key, "full" | "short") … 名前（なければ ""）
   PRtweetLen(text, url) … Xでの文字数（日本語などは2、英数字は1、URLは23）
   PRtweetFits(text, url) … 280以内に収まるか（余裕を4残して276で判定） */
(function () {
  "use strict";
  /* 27番からは、全員分がそろっていない衣装がある（31 は4人だけの企画）。写真がある人をここに書く。
     ここにない番号は、全員分そろっている */
  var PERF_WHO = {
    31: ["seito", "ran", "ryuki", "takuto"]
  };
  /* PRperfHas("ran", 31 か "p31") … その人の写真があるか */
  window.PRperfHas = function (member, key) {
    var k = String(key), n = k[0] === "p" ? k.slice(1) : /^\d+$/.test(k) ? k : "";
    var who = n && PERF_WHO[Number(n)];
    return !who || who.indexOf(member) >= 0;
  };

  window.PR_COSTUMES = {
    "p31": { full: "今年イチバン聴いた歌 MJ企画", short: "MJ企画" },
    "p30": { full: "今年イチバン聴いた歌", short: "今年イチバン" },
    "p29": { full: "COUNTDOWN JAPAN 26/27", short: "CDJ26/27" },
    "p28": { full: "ミュージックステーション SUPERLIVE 2026", short: "Mステ SUPERLIVE" },
    "p27": { full: "Round 12", short: "Round 12" },
    "p26": { full: "ノンストップ！", short: "ノンストップ！" },
    "p25": { full: "THE MUSIC DAY 2026", short: "MUSIC DAY" },
    "p24": { full: "夜の音", short: "夜の音" },
    "p23": { full: "ベストアーティスト26", short: "ベスア26" },
    "p22": { full: "D.U.N.K. in the city", short: "D.U.N.K.特番" },
    "p21": { full: "VMAJ26", short: "VMAJ" },
    "p20": { full: "VMAJ26", short: "VMAJ" },
    "p19": { full: "BMSG FES’26", short: "FES’26" },
    "p18": { full: "歌の感謝祭26", short: "感謝祭26" },
    "p17": { full: "Nameless MythS", short: "Nameless" },
    "p16": { full: "マグロック", short: "マグロ" },
    "p15": { full: "CDTVライブ!ライブ!", short: "CDTV" },
    "p14": { full: "サマソニ大阪", short: "サマソニ" },
    "p13": { full: "BEAT AX", short: "ビトア" },
    "p11": { full: "NUMBER SHOT", short: "ナンショ" },
    "p10": { full: "a-nation", short: "エーネ" },
    "p09": { full: "BMSG FES’25", short: "FES’25" },
    "p08": { full: "HIROSHIMA CONTI-NeW FeS", short: "コンフェス" },
    "p07": { full: "ももいろ歌合戦", short: "ももいろ歌合戦" },
    "p06": { full: "ミニライブ", short: "ミニラ" },
    "p05": { full: "平安神宮", short: "平安" },
    "p04": { full: "Mステ", short: "Mステ" },
    "p03": { full: "D.U.N.K.", short: "D.U.N.K." },
    "p02": { full: "The Voice", short: "The Voice" },
    "p01": { full: "アリーナツアー", short: "アリツア" },
    "n1": { full: "BMSG FES’26", short: "FES’26" },
    "n2": { full: "PHOTO BOOK", short: "写真集" },
    "n3": { full: "Touch", short: "Touch" },
    "a01": { full: "Get Up And Dance", short: "GUAD" },
    "a02": { full: "BANQUET BANG", short: "BB" },
    "a03": { full: "Only You", short: "Only You" },
    "a04": { full: "DANGER", short: "DANGER" },
    "a05": { full: "King Kila Game", short: "KKG" },
    "a06": { full: "J.O.K.E.R.", short: "J.O.K.E.R." },
    "a07": { full: "MAZQUERADE", short: "MAZQUERADE" },
    "a08": { full: "Seaside Story", short: "SS" },
    "a09": { full: "Parade", short: "Parade" },
    "a10": { full: "Waterfall", short: "Waterfall" },
    "a11": { full: "Carnival", short: "Carnival" },
    "a12": { full: "Vivid", short: "Vivid" },
    "a13": { full: "BMSG FES’25", short: "FES’25" },
    "a14": { full: "BMSG FES’24", short: "FES’24" },
    "a15": { full: "So Strawberry", short: "So 🍓" }
  };

  window.PRcostume = function (key, kind) {
    var c = window.PR_COSTUMES[key];
    if (!c) return "";
    if (kind === "short") return c.short || c.full || "";
    return c.full || "";
  };

  function weight(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) {
      var o = s.codePointAt(i);
      if (o > 0xFFFF) i++;
      n += (o <= 0x10FF || (o >= 0x2000 && o <= 0x200D) || (o >= 0x2010 && o <= 0x201F) || (o >= 0x2032 && o <= 0x2037)) ? 1 : 2;
    }
    return n;
  }
  /* シェアでは「本文 + 改行 + URL」になる。URL は長さに関係なく23 */
  window.PRtweetLen = function (text, url) { return weight(text || "") + (url ? 1 + 23 : 0); };
  /* Xの数え方とのずれに備えて、4だけ余裕を残す */
  window.PRtweetFits = function (text, url) { return window.PRtweetLen(text, url) <= 276; };
})();
