# FIX-ui-2：待修清單 0x、0b、0d、0q、0t

日期：2026-12-09　負責：cpp-ui　依據：dev/待修清單.md 0x、0b、0d、0q、0t。不變式 2711～2715。

## 改動

| 條 | 原因 | 改了什麼 |
|---|---|---|
| 0x | `home.layout()` 用 `layoutOf`，只讀住處自己寫的 id | `ui/src/stores/engine.ts`：改走引擎的 `homeLayout`（沒寫退回內建預設）。`HomeScreen.vue`：沒有地圖時多「睡覺」（`rest.sleepBlock` 決定可不可按、按了走 `rest.sleep('home')`）與「整理家具」（切到擺設、開家具分頁）。 |
| 0b | 設計如此的退路：ADR 0006「介面在沒有金鑰時也接假的服務商」，`ProviderHub.resolve` 在來源用不上時回 `fake`；介面的 `build` 永遠給 `new FakeProvider()` | `engine.ts` 的 `build`：正式世界（`formal`）不給 `fakeProvider`，hub 回 null，寫正文略過、走寫好的文字；示意世界與測試維持假的服務商。引擎沒動。 |
| 0d | 操作格是格線的一格，日誌沒高度上限，整頁被日誌撐高 | `AdultSceneScreen.vue`：`.acts` sticky 貼底（高度上限 60vh 自己捲）；`.log` 高度上限、自己捲。 |
| 0q | 不是路由，也不是元件卸載：戰報卡用結束那一刻存的副本（`sceneEnded`）。背景寫的正文是之後才寫進狀態裡同一份報告；寫完時即時正文消失，副本又沒有文字，卡上就空了 | `engine.ts` 的 `scene.debrief()`：讀狀態裡現在那一份同 id 的報告（找不到才用副本）。`AdultSceneScreen.vue`：離開鈕改「繼續」，只有玩家按才離開。 |
| 0t | 引擎場景的那一句只寫「說了幾句話」，原文只放在那一步報告的 `input` | `engine.ts` 的 `scene.lines()` 多 `said`：照順序把那一步報告的 `input` 對到同一句；日誌畫面每句下面寫原文。 |

## 測試

- 新增 `ui/tests/fix/FIX-ui-2.test.ts`（7 條）。
- 相關檔跑過：FIX-ui-2、FIX-ui-1、M5-ui-home、M2/M4-ui-scene、M7-live-text-ui-2、src/stores/engine.test.ts，共 152 條過；`vue-tsc --noEmit` 0 錯；`tools/docs/check.py` 0 問題。

## 要總指揮或引擎端處理

1. 0t（引擎，cpp-architect）：`engine/src/features/scene/play.ts` 的 `talk()` 把原文只放進 `this.said`（取前 200 字），那一句 line／beat 只寫「說了幾句話」。送進 AI 的情況：`said` 只在 `stepDraft`、結束的 draft（`end.ts`）設 `d.input`，而且是那一次呼叫的 Play 的值。預設的 closing 模式只在進場與收尾問 AI，收尾那一步的 Play 通常沒有說話，所以整場正文拿到的 timeline 只有「說了幾句話」，原文漏掉。只有 `sceneAi: 'full'` 時 `scene_talk` 任務（`sceneChains.ts`）收到原文。建議：line 與 beat 的字帶上原文（或 beat.data 放 `said`），收尾的 draft 把整場說過的話收進 `input` 或收尾提示詞。
2. 0x 的「整理」：清單沒說引擎有對應的動作。我做成介面導覽（切到擺設的家具分頁），沒有新規則。若原意是別的（例如引擎的某個整理動作），請說。
3. 0b：正式世界沒金鑰時「寫正文」那一步狀態是 fallback（不是 skipped），日誌顯示的是事件寫好的文字。示意世界玩家若自己遊玩仍會看到假的服務商；目前畫面開新局預設正式世界。
4. 0t 的對應是用文字（同一句 timeline 文字與順序）配 `input`，場景日誌被引擎截斷（MAX_LINES）時理論上可能錯位；引擎若在 `SceneLine` 加 `said` 欄位就可以直接用。

## 總指揮審定（2026-12-09）

收下。
- 0b：正式世界不接假服務商，示意世界與測試照舊，同意。
- 0x：「整理」做成介面導覽，同意。
- 0t 引擎端（收尾的 draft 沒收整場說過的話；line 和 beat 沒帶原文）另開工單，列入待修 0ab，排在 FIX-npc-home 之後交給 cpp-architect。
- 0d 沒用瀏覽器看過，留給 0s 或使用者實機確認。
