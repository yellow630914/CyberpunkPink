# 0i9：batch4 複驗沒過的返工（0hp、0hv、0ho）

- 來源：測試分支 claude/0s-real-ai 的 dev/reports/0s-verify/batch4-ui.md（✘1）、batch4-ai-net.md（0ho、0hv）。
- 改的檔：`ui/src/screens/MainScreen.vue`、`engine/src/features/netcombat/actions.ts`、`engine/src/features/dive/ops.ts`、`engine/src/features/world/index.ts`。`ui/src/stores/engine.ts` 沒動。
- 新不變式：3115～3117（見測試檔頭）

## 0hp：手機窄寬度看不到「回退」「重擲」

- 原因：`MainScreen.vue` 在 720px 以下 `.center .tools { display: none; }`，整條工具列（連同放在它尾巴 slot 的 UndoButton、RerollButton）都藏起來；工具改到「工具」分頁，但那一頁沒有回退與重擲。
- 怎麼改：720px 以下不再整條藏起來，只藏工具按鈕與「更多」（`:deep(> .tool)`、`:deep(.more-wrap)`），留下尾巴的回退與重擲；工具列在「紀錄」分頁最上方，加 `position: sticky`，日誌捲動時還在。不寫死色碼與數字，間距用 `--space-*`。
- 我自己的驗證：Playwright（deviceScaleFactor 1）在 390、480、600、768 寬各截圖，並量按鈕位置。390／480／600 回退與重擲都在「紀錄」分頁最上方、看得到、按得到，捲到日誌底部它們仍黏在上面；768 本來就有（桌機工具列）。四種寬度我這邊的頁面都沒有橫向捲動（768 寬 scrollWidth 是 932，與本單無關，改之前就是；見回報）。
- 給測試 session 的重驗：390、480、600 寬開一局，停在「紀錄」分頁，最上方有灰色的「回退」「重擲」（沒擲過骰時灰、點了說「還沒有擲過骰」）；自由行動後「重擲」亮起、按了骰子重擲；日誌往下捲，這一列仍在上方；768 與桌機不變。

## 0hv：內海去處

三個現象，分開看：

1. 「人在鯨落還能再前往鯨落」：已修。
   - 原因：`dive/ops.ts siteBlock` 沒有檢查人是不是已經站在那塊網內街區。
   - 改法：人已經站在 `site.block`（沒站在設施上）時，原因句「你已經在「鯨落」了。」，按鈕灰掉。測試：`engine/tests/features/0i9-net-swap-dive-sites.test.ts`（②）；`0ds-whalefall-arrive.test.ts` 有一條測試依賴上一條把人留在鯨落，改成先回到現實街區再試。
2. 「潛入中按『E 回到街上』沒反應」：已修。
   - 原因：店裡門口 E 的項目（`world.leave`）、街區出口的「前往」（`world.go`）、「進去：店名」（`world.enter`）的 `block` 一律是 null，引擎沒有問活動（潛入中不放行 `commit:world.*`，原因是「你的意識在網內，身體躺在…。先登出。」）。畫面照 block 判斷，所以按鈕看起來能按、按下去被擋，提示又只是一閃的提示框。
   - 改法：`world/index.ts hereUses` 這三項的 block 改問 `k.activity.blockOf(state, 'commit:world.…')`；沒有活動擋著時還是 null。UI 不用改（現有的 ReasonButton／項目灰掉就會寫原因）。測試：`0r-2-enter.test.ts` 新增一條（玩具活動擋著時 block 是原因，沒擋是 null）。
3. 「網內去處只有鯨落，沒有港灣、大街」：**沒修，是資料還沒有**（要使用者／總指揮決定，見回報）。
   - 原因：正式包的 `inner_sea` 只有 `b_reef_whalefall` 一塊街區、`net_site` 只有「鯨落」與條件式的「渡口」。規格 SITES 第 13 節寫的 `data/world/net_blocks.json`（港灣、大街 3 塊、樂園島 3 塊、暗礁 2 塊、前台 9 塊）還不存在；潛入後人其實還站在身體躺的現實街區（0ho-0hv 工單 C6 已寫過，報告裡「落在大街的牆報廣場」是 AI 自己編的）。這是 0ct（網內地圖資料）的範圍，引擎與 UI 沒有可以列的去處。
   - 這一單做的補救只有上面兩條（原地不能再前往、E 灰掉寫原因）；「回大街」這條路等 0ct 的資料有了，才有去處可列。

- 給測試 session 的重驗：蜂巢西棟潛艙店潛入；①在店裡門口 E 的項目是灰的、旁邊（或點下去）寫「你的意識在網內，身體躺在…。先登出。」；②去處到鯨落後，鯨落那一格寫灰掉的「前往 鯨落」並說「你已經在「鯨落」了。」；③港灣、大街不會有，這是已知（0ct）。

## 0ho：按「換構裝」扣了行動點但構裝沒換

- 我沒能重現「扣了行動點卻沒換」。查過：引擎的 `net_swap` 直接呼叫（蜂巢出身的客服專線＋入門手槍）、用 `useBattle.chooseAction` 走 UI 兩次點擊，結果都是行動點 −1、`wield` 換過去、日誌有「露 換上構裝「入門手槍」。」、之後的攻擊用新的構裝。
- 唯一和報告對得上的 UI 行為：`net_swap` 宣告了一個「換上哪一個」的選項（可不選），所以按一下圓環只是選取它、停在選項面板（點兩次才用預設送出）。只有兩個構裝時，其實只有一個選擇（另一個「已經拿在手上」灰掉），選項面板是多餘的，玩家以為已經換了。
- 怎麼改：`netcombat/actions.ts` 的 `net_swap.picks`：換得過去（不是手上這個、沒破損）的構裝少於 2 個時不出選項，介面直接送出（UI 的 `chooseAction` 本來就是「沒有 picks 就直接送」）。三個以上才問換哪一個。測試：`0i9-net-swap-dive-sites.test.ts`（①，含「破損一個剩一個可換」直接換、手上變成第三個）。
- 沒有確認是不是真正原因；如果重驗還發生，請測試 session 附上換之前、之後的行動點、角色卡的構裝名、日誌，並說明是點一下、點兩下、還是按數字鍵 2（這一步我無法從程式碼看出別的路）。
- 給測試 session 的重驗：蜂巢出身進一場內海戰鬥（裝著客服專線、入門手槍）；按圓環「換構裝」，一下就換：行動點 −1、日誌「露 換上構裝「入門手槍」。」、角色卡的武器變入門手槍、下一次攻擊用它。

## 其他

- UI 沒有發現放在 `ui/src/lib/` 的規則需要搬走；本單 UI 只改 CSS。
