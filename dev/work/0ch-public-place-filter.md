# 0ch：題材開關「公開場合」關掉時，場景地點是公共場所的成人場景選項也擋

來源：測試 session 真 AI 重驗 0bw 時發現；使用者裁決（2026-12-10）：「公開場合」關掉時，地點是公開場所的成人場景選項也一起擋。執行：cpp-feature（引擎）＋ 介面一句說明字。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收）
- 改動的路徑：
  - `engine/src/features/lure/themes.ts`（題材表加 `places`、`extraTags`；新函式 `placeKindOff`）、`engine/src/features/lure/index.ts`（回答掛點 `scene.start_block`）、`engine/src/features/index.ts`、`engine/src/index.ts`（匯出）。
  - `engine/src/features/scene/index.ts`、`engine/src/features/scene/window.ts`（掛點宣告）（新掛點 `scene.start_block`，由 scene 宣告、`startProblems` 問）。
  - `engine/src/features/director/run.ts`（`availability` 多問一次 `scene.start_block`，用字串名字問，不 import scene）。
  - `ui/src/lib/engineView.ts`（只改 `filterPublic` 的說明字；判斷不寫在介面，介面照舊只傳開關）。
  - 設計書：`docs/art/UI.md` 第 15.1 節內容篩選一條（0bw 改過的那段）、`docs/systems/LEWD_SYSTEM.md` 第 9 節（每一個流竄 AI 的題材那一條底下加一行）。
  - 測試：`engine/tests/features/0ch-public-place-filter.test.ts`（新）。
- 不可以做的事：不動 `ui/src/stores/engine.ts`、`engine/src/core/`、`engine/src/features/quest/`、`creation/`、`fixer/`、`engine/packs/`、`tools/import/`、`docs/content/QUESTS.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`；不變式寫「(待編號)」。
- 最高準則：不審核、不處理玩家匯入的任何東西。這是玩家自己關的偏好開關（預設開），不是審核；引擎不替任何內容擋，只看玩家關了什麼。

## 一、查到的（做之前）

- 0bw 的接法：UI 把一個題材的全部寫法寫進存檔規則 `contentOff`（`themeOffTags`；「公開場合」這一列還連同內容自己的 `public`），引擎各處照原樣 `contentOff.includes` 比對**標籤**（事件、任務、體位、夜課技能、流竄 AI 的 filter）。完全沒有看場景地點。
- 選項能不能出現：導演 `director/run.ts` 的 `availability`（`eventView` 與 `chooseOption` 共用）。只看選項的 `need`，不看 `adult_scene`。所以 `adult_scene.place_kind: 'public'` 的選項在「公開場合」關掉時照樣出現，選了之後要等場景開的那一刻才（因別的篩選）開不起來。
- `place_kind` 的值（`scene/skills.ts` `PLACE_KINDS`）：`private` 私人、`public` 公共場所、`outside` 場所外。另有一條推論（`inferPlaceKind`）：開場沒給 `place_kind` 時，現實的場景站在街區或設施而不在自己的住處就當 `public`（只回 public）。
- 出處：事件選項的 `adult_scene.place_kind`（`docs/content/ADULT_EVENTS.md` 寫了 189 個 private、32 個 public）；`scene_place` 條件（體位、夜課技能的 requires 與被動，`engine/data/schemas/params/condition/scene_place.json`）；任務的 `adult_scene`、被擊敗事件（defeat_event）的 `adult_scene` 在正式包裡都沒有寫 `place_kind`（全部靠推論）；AI 場景的 setup 可以帶 `place_kind`（`scene/index.ts` `startProblems`）。

## 二、做法

1. **資料驅動**：題材表 `THEMES` 的一項可以寫 `places`（這個題材關掉時也擋的場景地點）與 `extraTags`（介面的那一列另外會寫進 `contentOff` 的內容自己的標籤）。現在只有 `tg_exposure`（暴露＝介面的「公開場合」）：`places: ['public']`、`extraTags: ['public']`。`placeKindOff(contentOff, kind)` 回答這種地點現在是不是被關著。
2. **哪些值算**：只有 `public`。`outside`（場所外：野外、荒地，對到題材「野外」tg_outdoor）不算「公開場合」——「公開場合」說的是有旁人的公共場所，題材「野外」是另一個開關，現在不加（要加：在 `tg_outdoor` 寫 `places: ['outside']`，一行）。`private` 不擋。
3. **掛點 `scene.start_block`**（scene 宣告；`{ state, setup }` → 一句原因或不回）：lure 回答。兩處問它：
   - 導演的 `availability`：選項有 `adult_scene` 而被擋時，這個選項**不出現**（`eventView` 不列、`chooseOption` 丟「現在沒有這個選項」）；同一事件其他選項照常。
   - 場景的 `startProblems`：任何入口（任務、被擊敗事件、AI 場景的 setup、委託）開場景時 setup 帶明寫的 `place_kind: 'public'` 就開不起來（一句完整的原因，和別的內容篩選同一種寫法）。
4. **只看明寫的 `place_kind`**，不看推論：推論的結果取決於開場那一刻玩家站在哪，而現實的場景幾乎都站在街區或設施，若把推論的算進來，關掉「公開場合」會連帶擋掉幾乎所有成人場景（正式包 700 多個沒寫 place_kind 的 adult_scene），遠超過「題材」的意思。這一點列在回報請總指揮確認。
5. **全部選項都被擋**：照現有「選項的 `need` 不成立而不出現」的處理——事件照開，畫面沒有選項、只剩「我要做別的」（`free`）。不另外處理整個事件（事件層的題材篩選是 0bw 的標籤比對，不看選項）。

## 規格問題（請總指揮裁決）

- 推論出來的 public（沒寫 place_kind 的場景站在街區）不擋，見上第 4 點。
- 任務、被擊敗事件的 `adult_scene` 在正式包沒有明寫 `place_kind`，所以這次對它們沒有實際效果，只有開場景那一層的保險（`scene.start_block`）。任務那一邊的選項若要在畫面上收起來，要改 `features/quest/`（本張不可動），做不到，列出來。

## 測試

`engine/tests/features/0ch-public-place-filter.test.ts`：
- 關掉「公開場合」（用介面同一組寫法：`public` 加暴露的各種寫法）：`ev_ad_venue_overload_floor` 的 o3、`ev_ad_out_oldport_provoke` 的 o4 不出現（`eventView` 沒有、`chooseOption` 丟 ActionBlocked），其他選項在。
- 開著：兩個選項都在。
- 別的題材關掉（例：服從、束縛）：place_kind public 的選項照常出現。
- `placeKindOff`：public 擋、private 與 outside 不擋、只寫 `public` 也擋。
- `startProblems`：明寫 public 時關掉就開不起來、開著開得起來；沒寫 place_kind 不受影響。
- 題材表的 `places` 值都是 `PLACE_KINDS` 的值。
另跑：0bw 相關、lure／event 相關、`tests/smoke`、`npm run layers`、`python3 tools/docs/check.py`。

## 請測試 session 重驗

1. 設定 → 內容篩選關掉「公開場合」，進舞池接橋（`ev_ad_venue_overload_floor`）：沒有「跟那個人到樓上的休息區」，另兩個選項照常。
2. 舊港的挑釁（`ev_ad_out_oldport_provoke`）：沒有「問他們有什麼好玩的」。
3. 開著時兩個選項都在；關掉別的題材（服從）不影響這兩個選項。
4. 關掉「公開場合」後，其他 place_kind 是 private 的成人場景選項照常出現。
