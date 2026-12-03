# M6-data-seams：資料匯入後要補的程式接縫

來源：M6-data-rules 回報「需要程式改動」（2026-12-03）。交給 cpp-architect（跨 testkit、director、事件效果與多個功能；核心若要動由架構師判斷）。

1. **M6_PACK 併回 CORE_PACK**：engine/data 現在另匯出 `M6_PACK`（deep_sea 八筆、帶 bosses 的 deep_rule、npc_life 的 nl_poached），因為 testkit 的 dataRules 把 overridable 的 deep_sea／deep_rule 搬進測試世界，而測試世界沒有 en_deep_*，deep 的 ready 丟錯；nl_poached 的 loyalty 條件在拿掉 roster 時也讓 ready 丟錯。擇一：dataRules 跳過這些，或相關 ready 對查不到的敵人與條件寬容。做完把三樣搬回 CORE_PACK、刪掉 M6_PACK（ui 若有引用一併改）。
2. **事件指「這個子網屬於哪家企業」**：`hostility` 的 key、`enemy_pick` 的 faction 支援代號（例如 `$faction`，取觸發點 where 或這一趟 netrun 的企業）。環礁四件與 cm_net_trace* 的「那家企業」靠它。
3. **事件 `where` 認布林**：deep_sea 的 `passing_ai: true` 比對不到；讓 where 比對認布林（或觸發點同時帶字串）。資料現在暫用 `where.state = 'passing_ai'`，改好後資料一起改回。
4. **事件效果缺 `logout`（拔線登出）與「往下一層」**：cm_net_trace30/60/90 與環礁「拔線」「趁牠到之前過閘門」要用。加兩個效果（只在網內行程中有效），並補回 events.json 那幾件的選項。
5. **雜訊包帶進戰鬥**：沒有甲板的人也能在網路戰鬥用消耗品（現在 `net_script` 只讀快取格）。
6. **身材帶加權**：`npc_rule` 加欄位（勢力／職業對身材帶的倍率、排除），generate.ts 讀它（NPC_SYSTEM 13.9 的 ⚠：星旗豐腴 ×2；舞者、人偶、偶像、特攻姬勻稱 ×1.5；碼頭工、契約農工、車族、私兵不抽纖細）。
7. **wreck 的 ready 寬容**：預設 reef_rule.events 用了 hostility、load、sink，拿掉 character 或 security 時 ready 丟錯（tests/smoke/m2-world 的 5 條舊紅）。
8. **deep_rule.dream_foe 預設**：程式預設 `en_deep_dream`、ENEMY_ROSTER 是 `en_deep_drift`，統一成 `en_deep_drift`（程式與 DATA 一起改）。
9. **evergleamView 補兩句**（M6-ui-evergleam 留）：`tollBlock`（往下一層被帳擋住的原因）、`stayLine`（留一會兒的完整說明），ui 之後換掉照抄的字。
10. **永晝園歡迎回來廳補血**：規格是**每場**戰鬥開場全隊 +10%，程式只在第一場（M6-evergleam 審出）；照規格改，不變式 1148 跟著改。

不改：環礁子網的 where（沒有環礁子網 id，內容問題）、nl_relation（缺值）、垃圾滑道的 area 條目（缺 id）——列入收尾的使用者決定。

驗收：各項至少一條測試；`npm test` 的 tests/data、相關功能檔、tests/smoke/m2-world 轉綠；回報設計書要改的地方。
