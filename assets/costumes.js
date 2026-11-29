/* PLAY ROOM 共通: 衣装名の名簿と、Xの投稿文の文字数
   PR_COSTUMES のキーは写真の番号。
     p01〜p23 … パフォ衣装（mazzel-best-visual-performance/images/<member>/NN）
     a01〜a15 … アー写（mazzel-best-visual/images/<member>/NN）
     n1〜n3   … アー写 NEW（mazzel-best-visual/images/new-20260918/<member>-N）
   full は正式な名前、short は投稿用の短い名前（数え方の合計16以内。なければ full を使う）。
   名前のない番号は、投稿文では順位やメンバー名だけになる。

   PRcostume(key, "full" | "short") … 名前（なければ ""）
   PRtweetLen(text, url) … Xでの文字数（日本語などは2、英数字は1、URLは23）
   PRtweetFits(text, url) … 280以内に収まるか（余裕を4残して276で判定） */
(function () {
  "use strict";
  window.PR_COSTUMES = {
    /* "p23": { full: "ベストアーティスト2026", short: "ベスアー2026" }, */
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
