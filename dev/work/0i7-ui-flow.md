# 0i7 畫面與流程

## 1. 項目結果
- 已修：0hy 出門提示、C2 請託先問要什麼、C3 關係提議進待處理、主文標記改為提示文字、🔞 不再混進摘要、「目標」冒號、≡ 選單點外面關閉、排除理由「共 N 處」、內建世界提醒收合、倉庫代碼、睡眠 4/6/8、TS 命名統一、「狀態：蜜」說明、「-100（5）」、NPC 日子記錄前綴、確認框「重擲 ×N」、商店每週授權費、警戒「+0」、地圖圖例、腳下多餘「・a」、名冊拿出確認、潛入出口理由、店員旁「回到街上」、狀態列舊數字、創角部位來歷限制、acc:leg／perception 名稱、霓虹網圖示、0go-8 戰鬥地點。
- 已不成立：右欄「任務」空白（0hi 的「下一步」）、誘惑檢定缺漏（0id）、每回合一句順序（0id）。
- 轉 0i8：接委託前預付額（引擎預覽）、成人場景回合編號與頂點順序、押金圖有人質格（資料）、兩條 M2 腿合併（疊加語意）、點數不足仍可選部位、匯入說沒問題卻丟條目。
- 不碰（0if／0ct）：委託頁頭、監看記錄、內海第二批等。

## 2. 改動檔
ui：LogView、RunStatusBar、commissionView、MainScreen、RunHere、StatusBar、WorldReport、StashPanel、RestDialog、lifeView、engineView、originCard、engine store、BattleBoard、DefeatPanel、afterBattleView、SceneConfirm、sceneBefore、RosterDialog、worldView、CyberStep、bodyView、itemInfo、ShopDialog、HomeMapPane、TalkDialog、pendingView。
engine：director/roleCheck、home/stash、character/effects、npcs/life、npcs/rel（pending.list 掛鉤）、explore/uses、trade/license／index／view（ShelfRow.fee_weekly）、cyberware/license。

## 3. 新不變式（3158～3165）
- 3158：主文標記只放在提示文字與 data-text-marks，不顯示成可見標籤。
- 3159：≡ 選單點外面即關閉。
- 3160：睡眠選項依時數 4/6/8 遞增，預設以 auto 標記。
- 3161：ShelfRow.fee_weekly 只在授權品出現，UI 僅顯示。
- 3162：戰鬥地點用 runPlaceOf（engine.battlePlace）。
- 3163：AI 關係提議列入 pending.list（kind relation）。
- 3164：名冊拿出須先確認；exitList 的 lock 蓋過各出口自己的理由。
- 3165：委託地圖圖例只列出現的格種。

## 4. 測試
engine tsc、ui vue-tsc 乾淨；相關 vitest 檔全過（ui 42+ 檔、engine 17 檔）；docs check 見交回報告。
