# 0s 重驗 0dk、0da

自動產生（tests/real-ai/verify-0dk-0da.test.ts；2026-12-10T08:03:58.503Z）。開線、設旗標是標明的繞過。

- AI：117 次呼叫、約 US$0.067、錯誤 0

## 0dk

- late-pleasure.json（甲板：沒有）fc_netvigil 1：開點 你沒有甲板，不能在內海戰鬥。；動作 -，灰掉的原因：（沒灰）；選項 -
- late-pleasure.json（甲板：沒有）cp_mashiro 1：開點 你沒有甲板，不能在內海戰鬥。；動作 -，灰掉的原因：（沒灰）；選項 -
- late-pleasure.json（甲板：沒有）fx_lian 3a：開點 要先完成『稽核』；動作 -，灰掉的原因：（沒灰）；選項 -
- late-hive.json（甲板：有）cp_mashiro 1：開點 ok；動作 netfight，灰掉的原因：（沒灰）；選項 -
  - 照做之後：戰鬥 開了
- late-hive.json（甲板：有）fc_netvigil 1：開點 ok；動作 netfight，灰：（沒灰）
  - 照做之後：戰鬥 開了（net）
  - 開戰那一則：battle.start｜戰鬥開始。—— 第 1 回合 ——輪到 敵・獵犬程式。
  - 結果 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 6 回合））；這場叫了 narrate 6 次
  - battle.end：和聽見者的化身、獵犬程式打了 6 回合，全員拔線。全隊都平安離開了這場戰鬥。

## 0da：cp_shiori 4a「談條件」的 DC

| 來的路 | policy | reads | fought | DC | 期待 |
|---|---|---|---|---|---|
| 我去跟他談（talk） |  |  |  | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 19 ✘ |
| 我去跟他談（talk） |  |  | 有 | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 21 ✘ |
| 我去跟他談（talk） |  | 有 |  | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 17 ✘ |
| 我去跟他談（talk） |  | 有 | 有 | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 19 ✘ |
| 我去跟他談（talk） | 有 |  |  | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 16 ✘ |
| 我去跟他談（talk） | 有 |  | 有 | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 18 ✘ |
| 我去跟他談（talk） | 有 | 有 |  | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 14 ✘ |
| 我去跟他談（talk） | 有 | 有 | 有 | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 16 ✘ |
| 公開直播失敗（voice_lost） | 有 |  |  | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 19 ✘ |
| 公開直播失敗（voice_lost） | 有 |  | 有 | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 21 ✘ |
| 公開直播失敗（voice_lost） | 有 | 有 |  | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 17 ✘ |
| 公開直播失敗（voice_lost） | 有 | 有 | 有 | （進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。） | 19 ✘ |

## 0da：談不成的台詞

- onair 有：（開不了 4a：進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。）
- onair 沒有：（開不了 4a：進不了 b_kabuki42_hotel_slope/F8：這裡沒有可以進去的店。）

## 0da：bq_rin_1 的分支句

- fc_tokko_end_rin：凜把另一頂安全帽丟給主角，說今晚有一條巷子要巡到最後。她騎著那台紅色的四缸重機，排氣管的聲音在商店街的鐵捲門上來回彈。巡到神社的石階前，她把木刀交給主角，自己去幫一位老人抬貨箱。她說自己續任以後第一次有人願意坐後座。
- fc_tokko_end_eighth_kasumi：凜把另一頂安全帽丟給主角，說今晚有一條巷子要巡到最後。她騎著那台紅色的四缸重機，排氣管的聲音在商店街的鐵捲門上來回彈。巡到神社的石階前，她把木刀交給主角，自己去幫一位老人抬貨箱。她說她把總長的外套交出去之後，一個人巡了兩個月。
- fc_tokko_end_eighth_yours：凜把另一頂安全帽丟給主角，說今晚有一條巷子要巡到最後。她騎著那台紅色的四缸重機，排氣管的聲音在商店街的鐵捲門上來回彈。巡到神社的石階前，她把木刀交給主角，自己去幫一位老人抬貨箱。她說她把總長的外套交出去之後，一個人巡了兩個月。
- fc_tokko_end_rin＋fc_tokko_end_eighth_yours：凜把另一頂安全帽丟給主角，說今晚有一條巷子要巡到最後。她騎著那台紅色的四缸重機，排氣管的聲音在商店街的鐵捲門上來回彈。巡到神社的石階前，她把木刀交給主角，自己去幫一位老人抬貨箱。她說自己續任以後第一次有人願意坐後座。她說她把總長的外套交出去之後，一個人巡了兩個月。
