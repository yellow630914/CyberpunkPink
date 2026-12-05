# M7-media-followups（媒體、直播、輿論的小項一次做掉；使用者 2026-12-05 對 M7-plan 9.2、9.20、9.22 回「全照建議」；寫的人 cpp-feature，2026-12-05）

- 交給：cpp-feature（sonnet）。
- 目標：把使用者已裁決的八個小項一次做完：H（直播帶子記下拍到了誰）、CP（節目算發布）、CQ（`buzz.end`）、CR（直播收播產生閒話熱度）、CV（回到階段也退素材次數）、DG（找上門被帶走算戰役結束）、DH（外包的輿論戰帶對手 id）、DI（提早收播也走收播的鏈）。
- 規格出處：dev/work/M7-plan.md 9.2（H）、9.20（CP、CQ、CR、CV）、9.22（DG、DH、DI）；dev/adr/0026（第六節擅自發布、第七節閒話）；dev/work/M7-media-gaps.md；dev/work/M7-chains-a.md；MEDIA 2.3、13.1、13.3、第 6 節；OPINION 第 3、6、9 節；AI_TASKS 3.11、3.21 節。
- 可以改的路徑：
  - `engine/src/features/media/`（`consent.ts` 不動；`model.ts` 預設的 `consent.hows`）、`engine/src/features/live/`（`settle.ts`、`open.ts`、`model.ts`、`rewind.ts`、`index.ts`、新增 `buzz.ts`）、`engine/src/features/opinion/`（`chains.ts`、`lost.ts`、`refund.ts`、`outsource.ts`）、`engine/src/features/channel/episode.ts`（只把擅自發布的結果顯示在那一集的報告）。
  - 資料：`engine/data/rules/media_rules.json`、`live_rules.json`；`engine/data/schemas/live_rule.json`、`media_rule.json`（欄位表）。
  - 測試：`engine/tests/features/M7-media-followups.test.ts`（新）；因規則改動而變的既有斷言（M7-post-media、M7-media-gaps、M5-live*、M5-data-rules 等）。
  - 文件：`docs/systems/MEDIA.md`、`OPINION.md`、`AI_TASKS.md`、`DATA.md`、`docs/log/DECISIONS.md`；`dev/invariants.md`（1900～1919）、`dev/work/M7-plan.md`（9.2、9.20、9.22 的狀態）。
- 不可以做的事：不改核心（`engine/src/core`）與外殼（`engine/src/shell`）；不 import 別的 L6 功能；不動 `ui/`；不碰 M7-skill-keys 的路徑（abilities、roster、commission、away、netcombat、hack、`abilities.json`、`paths.json`）；不處理、不審核玩家匯入或寫的東西（擅自發布是遊戲內的後果，不是我們審核玩家內容；角色都是成人）。
- 完成時回報：每項做了什麼、改了哪些檔、不變式號碼、測試數、暫定的地方、給介面的資訊、需要使用者決定的題。

## 一、H：直播的帶子記下拍到了誰

- 出處：M7-plan 9.2 H；ADR 0026 6.3（直播收播請 media 記時，程式帶 `consent`）。
- 現況：`live/settle.ts` 收播請 media 記一則（掛點 `media.record`），hint 帶 `consent`（偷播 `covert`、其餘 `aware`），但沒有帶 `involves.people`，所以帶子的 `unconsented` 永遠是空的，偷播別人不會被算擅自發布。
- 做法：收播時算「拍到了誰」放進 hint 的 `involves.people`（原本只在有勢力時帶 `involves.factions`，兩個一起帶）：
  - 宿主是場景：場景開場那一拍 `scene.start` 的對象（`open.ts` 的 `sceneStart`，匯出）加上宿主結束時 `activity.end` 的 `result.with`、`result.pairs`（只有宿主結束那一條路有）；單人場景沒有人。
  - 宿主是戰鬥：戰場上敵方單位裡有 `actor` 的（和 media 記戰鬥那一則一樣）。
  - 其餘（副本、網內的行程、時段直播）沒有資料就不帶（暫定）。
  - 主角自己與隊伍裡的人不用過濾：media 的 `unconsentedOf` 本來就把他們當同意。
  - 提早收播（`live.cut`）、回到快照時還在播的那一場都走同一個算法（`settleSession`）。
- 結果：偷播（`secret`）的帶子裡拍到的人沒有同意；非偷播是 `aware`，沒有人。之後發文、上架、開節目用到這捲帶子，照 `media_rule.consent` 判定（親密與醜聞類才扣、親密度 60 以上或願意上鏡的原諒）。
- 不能變的：記不記得到（`recStatus`、no_rec）不受這一欄影響（`onRecord` 不把 hint 的人當作 no_rec 的對象）。
- 驗收（不變式 1900、1901）：偷播場景直播的帶子 `unconsented` 有場景對象、非偷播沒有、主角與隊友不在；戰鬥宿主取敵方的人；提早收播同；用這捲帶子發文與上架會扣擅自發布，原諒的條件照舊。

## 二、CP：節目算發布

- 出處：M7-plan 9.20 CP、9.2 D；ADR 0026 6.1。
- 做法：`media_rule.consent.hows` 預設與資料檔加 `episode`（`['post', 'upload', 'episode']`；`model.ts` 的預設、`media_rules.json`、欄位表的預設與說明同步，M5-data-rules 的測試要求預設與資料檔一致）。程式照舊：`channel.airEpisode` 本來就把 `media.spend`（`how: 'episode'`）的變更併進報告，扣分與 `media.charge` 跟著進來。
- 順手：那一集的報告要看得見後果。`EpisodeSpend` 多選填 `consent`（media 本來就回）；有料被扣擅自發布時，報告 `data.consent`（三份清單，沒有任何一份有人時不寫）與一句不帶數字的句子放進 `lines`（和上架一樣）。沒有扣、也沒有原諒的人時，`data` 與以前逐位元組一樣。
- 驗收（不變式 1902）：用 `unconsented` 的親密類料開節目，名單上的人親密度 −6（名冊上的忠誠 −10）、記 `media.charge`；60 以上與願意上鏡的原諒；同一件料之後再上架不重複扣；規則表把 `episode` 拿掉就不扣；規則表預設與資料檔含 `episode`。

## 三、CQ：`buzz.end`（平息閒話）——**卡在核心，這張不做**

- 出處：M7-plan 9.20 CQ；ADR 0026 7.3（「這一版沒有 `buzz.end`」）。
- 為什麼停：閒話存在核心的 `state.buzz`（L0 `core/types/buzz.ts`），ADR 0026 與 `core/rules/buzz.ts` 都寫明只經變更 `buzz.add` 改；功能沒有任何先例直接改核心的狀態欄（效果與變更都註冊在功能裡，但變更的 `apply` 不寫核心的欄位），輿論戰（opinion）也讀不到、寫不到。所以「結束一則閒話」要先在核心加變更與效果。照規定停下來、回報需要的介面（見回報）；這張只把設計寫進文件並標「待核心」，程式沒有動。
- 需要的介面（給架構師）：
  1. 核心變更 `buzz.end { keys: string[] }`（`core/rules/buzz.ts`，owner core）：從 `state.buzz.list` 拿掉那些 key（不存在的略過）；`describe: () => null`。
  2. 核心效果 `buzz_end`（同檔，`ai: false`，只有內建的與事件資料能寫；比照 `district_state` 的結束）：欄位 `npc?`、`faction?`、`pc?: true`（三個至少一個，和 `buzz` 一樣封閉清單）、`district?`、`count?`（1～30 的整數，預設全部）。`toChanges`：用 `buzzList`（`{ npc?, faction?, pc?, district? }`）找出還在傳的，熱度高的先（`buzzList` 的順序）取 `count` 則，發 `buzz.end`；找不到就不發變更（`describe` 說「沒有可以平息的閒話」）。參數表 `engine/data/schemas/params/effect/buzz_end.json` 與索引。
  3. 之後這邊（opinion）不需要改程式：輿論戰的後果本來就套議題的 `on_end`（OPINION 第 9 節），內容把 `{ kind: buzz_end, faction: '$foe_faction' }`、`{ kind: buzz_end, npc: … }` 寫進滅火與洗白議題的 `on_end` 大勝、小勝那一格就好；若要預設的後果（規則表 `after` 多 `buzz_end` 欄），等核心做完再開一張小單。
- 文件：OPINION 第 9 節、MEDIA 13.3 寫成「暫定，待核心的 `buzz.end`」。

## 四、CR：直播收播產生閒話熱度

- 出處：M7-plan 9.20 CR（只做直播收播，戰場成名、偶像不做）；ADR 0026 第七節（效果 `buzz` 已有，`from` 是內建的來源記號）。
- 做法：
  - 規則表 `live_rule.buzz: { cold, hot, blast }`，每格是這一級的閒話熱度 0～3（0 是不放）；預設 `{ cold: 0, hot: 1, blast: 2 }`（暫定）。欄位表、資料檔、`ruleProblems`、`liveRules` 同步。
  - 收播（`settleSession`）：這一場有進頻道（`to_channel !== false`；館的內場等不公開的不放），照這一場的級（`viewers.tier`）查規則表，大於 0 就放一則閒話：效果 `{ kind: 'buzz', text, pc: true, heat, from: 'live', district?, adult?, tags? }`，`district` 是這一場開播的所在地的區（`session.where.district`，查不到這一區就略過這一欄），`adult` 與 `tags` 照直播的種類與館（和紀錄同一組標籤）。字是固定的一句（不帶數字）：熱的是「{主角名}的直播很熱，有人在傳。」、爆的是「{主角名}的直播爆了，整個城都在傳。」。
  - 變更併進收播的變更（照 `media.record` 的位置，在 `activity.end` 之前）；`Settled` 多選填 `buzz`（`{ heat, text, district?, adult?, tags? }`），回到快照時補回直播的結果（`rewind.ts` 的 `replay`）把這一則閒話一起補回去（直播是真的播出去了；和訂閱、打賞一樣）。沒有人定義的世界（沒有 `buzz` 效果，例如不是整組功能的測試遊戲）不放。
  - `live.end` 的收播句多一句「直播的事在城裡傳開了。」（有放閒話才有，不帶數字）。
- 暫定：不放閒話的情況：冷清、不進頻道、規則表蓋成 0；偷播不特別處理；只放關於主角（`pc`）的一則，不分關於勢力或對象。
- 驗收（不變式 1903、1904）：熱與爆各放一則、熱度照規則表、關於主角、來源 `live`、`district` 與標籤；冷清與不進頻道不放；規則表蓋掉的熱度與 0；提早收播同；回到快照補回；規則表格式與資料檔。

## 五、CV：回到這個階段開始也退素材次數

- 出處：M7-plan 9.20 CV；OPINION 第 3 節。
- 做法（`opinion/refund.ts`、`lost.ts`）：`refundAnswer` 除了原本的「這一步有沒有被收回的報告帶 `rewind.kind === 'opinion'`」，多認「這一步有沒有被收回的報告 action 是 `opinion.back`、`rewind.kind === 'stage'`」；退的還是最近一份 opinion 快照的 `setup.bring`。`opinion.back` 回到階段時那一拍的 `data` 在有退料時多 `refund: string[]`（沒有退料時和以前逐位元組一樣；沒有階段快照改走重來的那一條本來就帶）。別的功能因為別的理由回到 stage 快照（不是 `opinion.back`）不退。
- 驗收（不變式 1905）：`opinion.back` 回到階段退回帶進去的料、不超過回去之後的次數；沒帶料不退；`data.refund`；別的 stage 回退不退；重來照舊。
- 文件：OPINION 第 3 節（「回到這個階段開始（不退次數）」改寫）、MEDIA 2.1。

## 六、DG：找上門被帶走收掉戰役

- 出處：M7-plan 9.22 DG；M7-chains-a 回報的缺口。
- 做法（`opinion/chains.ts`）：`opinion.visit` 登記 `pr_end` 的路由，`when` 是「這一份收掉戰役，而且沒有帶戰敗入口的 `launch`」。`relate.cast` 的回答也認 `opinion.visit`（草稿收掉戰役才答）。
- 重複寫正文的檢查結果：被帶走時，世界裡有戰敗入口（`defeat.entry`）就會帶 `launch`，接下來戰敗事件的開頭由散文槽 `defeat_cliffhanger` 寫（AI_TASKS 3.12 第 2 步）；`pr_end` 這條鏈也會替 `opinion.visit` 那一份寫正文，同樣在寫「被帶走」，會寫兩次。外殼沒有「算關係但不寫正文」的草稿鏈（`DraftChainSpec` 在外殼，這張不能動），所以暫定：**帶戰敗入口的那一份仍走 `opinion.*` 的 `pr_round`（和以前一樣，不寫正文、不算關係，關係由戰敗事件的選項那一步照它的 cast 算）；沒有戰敗入口的世界（交回 `lost`、`captured`，沒有 `launch`）才走 `pr_end`（算關係、寫正文）**。要真的做到「戰敗那段為主、鏈上不寫正文但照樣算關係」，需要外殼多一條 `relate: true, text: false` 的鏈（例：`pr_end_taken`），列在回報。
- 驗收（不變式 1906）：被帶走而且沒有 `launch` → `pr_end`；帶 `defeat.entry` 的 launch → `pr_round`；擋住或牽制（沒收掉戰役）→ `pr_round`；`relate.cast` 在收掉戰役時回對手、其餘不回答。

## 七、DH：外包的輿論戰帶對手 id

- 出處：M7-plan 9.22 DH。
- 現況：外包不開棋盤，`relate.cast` 讀 `readWar(state)` 讀不到對手。
- 做法（`outsource.ts`、`chains.ts`）：外包那一拍（`opinion.outsource`）的 `data` 多 `foe: <對手 id>`；`relate.cast` 在狀態裡沒有戰役時改讀草稿裡 `opinion.outsource` 那一拍的 `data.foe`，是狀態裡的角色才回。外包決定性而且沒贏（留一份戰役等三選一）時戰役在狀態裡，照原本的路。
- 驗收（不變式 1907）：外包結束的草稿帶 `data.foe`；`relate.cast` 回對手（對手是狀態裡的角色）、對手只是內容的一筆不回答；其他欄位不變。

## 八、DI：提早收播也走收播的鏈

- 出處：M7-plan 9.22 DI。
- 做法（`live/index.ts`）：登記 `live.cut` → `stream_end`（和 `live.end` 一致）。
- 驗收（不變式 1908）：`chainRoutes.of('live.cut')` 是 `stream_end`；`live.go`、`live.start` 照舊不登記。

## 不變式（1900～1919）

| 編號 | 內容 |
|---|---|
| 1900 | H：直播收播的紀錄帶 `involves.people`（場景對象、戰鬥敵方的人）；偷播沒有同意、非偷播沒有人、主角與隊友不算；提早收播同 |
| 1901 | H：偷播的帶子發文、上架被扣擅自發布，原諒的條件照舊 |
| 1902 | CP：節目算發布（預設含 `episode`）；扣分、記號、報告 `data.consent`；規則表拿掉就不扣 |
| 1903 | CR：直播收播放一則關於主角的閒話（熱與爆、熱度照規則表、來源 `live`）；冷清、不進頻道不放；回到快照補回 |
| 1904 | CR：`live_rule.buzz` 的格式、預設、資料檔與欄位表 |
| 1905 | CV：`opinion.back` 回到階段退素材次數；別的 stage 回退不退 |
| 1906 | DG：`opinion.visit` 收掉戰役的路由與 `relate.cast`；帶戰敗入口的照舊 |
| 1907 | DH：外包的草稿帶對手 id、`relate.cast` 回答 |
| 1908 | DI：`live.cut` 走 `stream_end` |
| 1909～1919 | 保留（`buzz.end` 等核心做完之後的後續也用這一段） |
