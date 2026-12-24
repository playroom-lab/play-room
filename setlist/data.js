/* セトリ予想のデータ
   new1・new2 は「新曲がくる」という予想用。実際のセトリを入れるときも、発表前だった曲は new1・new2 を使う
   SONGS：公式ディスコグラフィー（https://mazzel.tokyo/discography/）から。id は保存ずみの予想と結びつくので変えない・消さない
     [id, 曲名, 歌うメンバー（ユニット曲だけ）]
   PAST：過去のライブのセトリ。"MC" と "EN"（アンコール）はしるし
   LIVES：予想する公演。ACTUAL：公演後に正しいセトリを入れると、答え合わせで選べる（{ 公演id: [曲id…] }） */
window.SETLIST = {
  SONGS: [
    ["新曲（まだ発表されていない曲）", [["new1", "新曲"], ["new2", "新曲（2曲目）"]]],
    ["Touch", [["touch", "Touch"], ["sost", "So Strawberry"], ["round12", "Round 12"]]],
    ["Banquet", [["bang", "BANQUET BANG"], ["guad", "Get Up And Dance"], ["top", "T.O.P"], ["makerz", "MAKERZ"], ["clover", "Clover"], ["voice", "The Voice"]]],
    ["Only You", [["onlyyou", "Only You"], ["danger", "DANGER"], ["trap", "Trap"]]],
    ["Royal Straight Flush", [["kkg", "King Kila Game"], ["joker", "J.O.K.E.R."], ["yours", "I’m yours, You’re mine", "KAIRYU・RAN・TAKUTO"], ["tome", "to me", "NAOYA・HAYATO"], ["herosuit", "HERO SUIT", "SEITO・RYUKI・EIKI"], ["herosuit8", "HERO SUIT -All Members ver.-", "8人バージョン"]]],
    ["MAZQUERADE", [["mazq", "MAZQUERADE"], ["counter", "Counterattack"], ["seaside", "Seaside Story"], ["ourlife", "Our Life Is Always Right"]]],
    ["Parade", [["parade", "Parade"], ["kk", "K&K"], ["waterfall", "Waterfall"], ["aintnofun", "Ain’t no fun"], ["firstdate", "1st Date"], ["ice", "ICE feat. REIKO"], ["loveletter", "Love Letter"]]],
    ["Carnival", [["carnival", "Carnival"], ["lightning", "LIGHTNING"], ["fire", "Fire"], ["holiday", "Holiday"]]],
    ["Vivid・MISSION", [["vivid", "Vivid"], ["cametodance", "CAME TO DANCE"], ["fantasy", "Fantasy"], ["mission", "MISSION"]]],
    ["ライブで歌った曲", [["getdown", "Get Down"], ["firstlove", "First Love"]]]
  ],
  PAST: [
    { id: "fm2", name: "2nd ファンミーティング", when: "2026年10〜12月", list: "sost kk joker clover MC lightning carnival firstdate aintnofun guad round12 trap makerz kkg MC onlyyou holiday touch" },
    { id: "arena", name: "1st アリーナツアー（代々木）", when: "2026年6月", list: "bang mazq makerz fire getdown cametodance MC tome top fantasy yours trap danger kk herosuit8 joker mission guad parade kkg sost MC onlyyou clover ourlife seaside vivid bang voice" },
    { id: "parade", name: "1st ワンマンツアー（追加公演）", when: "2024年10月", list: "fire lightning carnival cametodance getdown kk counter waterfall aintnofun firstlove firstdate seaside fantasy ice mission loveletter holiday vivid parade mazq" }
  ],
  LIVES: [
    ["dome27-nagoya-1", "5/4 バンテリンドーム ナゴヤ"], ["dome27-nagoya-2", "5/5 バンテリンドーム ナゴヤ"],
    ["dome27-tokyo-1", "5/19 東京ドーム"], ["dome27-tokyo-2", "5/20 東京ドーム"],
    ["dome27-osaka-1", "6/5 京セラドーム大阪"], ["dome27-osaka-2", "6/6 京セラドーム大阪"]
  ],
  /* 同じ曲のバージョンちがい。答え合わせでは、どちらを選んでも当たりにする */
  SAME: { herosuit8: "herosuit" },
  ACTUAL: {}
};
