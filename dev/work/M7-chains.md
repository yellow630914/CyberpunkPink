# M7-chains（推遲功能補接 第 B4 批：任務鏈 7 → AI_TASKS 第 3 節的 23 節；總單；寫的人 cpp-architect，2026-12-05）

- 狀態：核心與外殼那一半做完（dev/adr/0029；不變式 1750～1765，`engine/tests/shell/M7-chains.test.ts` 28 條）。功能那一半與介面那一半在細單。
- 規格：AI_TASKS 第 2、3 節；PROMPTS 2.4、5.2 節；dev/adr/0016 第二節與 G15；dev/adr/0027。
- 細單：
  - dev/work/M7-chains-a.md：cpp-feature。十個功能登記路由、四個功能回答 `relate.cast`（不變式 1766～1768，`engine/tests/pending/M7-chains-a.test.ts` 7 條）。
  - dev/work/M7-chains-ui.md：cpp-ui，併進 B12 一起排。任務鏈分頁的「用在哪」、戰鬥中每一回合的一小段、路由接上之後變了的介面測試。
  - 資料：只有一筆，已做（`engine/data/rules/actions.json` 的 `npc_ask_big` 多 `"chain": "deal"`）。鏈的模板不放資料（ADR 0029 第一節），不開 cpp-data 的單。

## 一、這一批做了什麼（核心與外殼）

- 核心：路由表 `k.chainRoutes`（`engine/src/core/action/chainRoutes.ts`；可以寫 `when`）；掛點 `relate.cast`（`engine/src/core/state/hooks.ts`）。
- 外殼：
  - 12 條草稿鏈（`engine/src/shell/draftChains.ts`）：move、trade、rest_short、rest_long、event、pr_round、pr_end、commission_accept、gig_stage、gig_end、stream_end、work_shift。
  - 談判的鏈 deal（`engine/src/shell/ai/freeAction.ts`）：判定與結果照規則，算關係與寫正文照常。
  - `Game.commitNarrated` 照路由選鏈（`chainFor`）；`Game.act` 照行動種類的 chain 選鏈；`Game.chainUses`。
  - 判定的開關：事件與戰敗進行中的自由行動看 `judge_other`。
  - 自由行動的算關係多 `relate.cast` 的回答。
  - 寫正文的模式多 `gig`、`broadcast`、`combat_round`。
  - 散文槽 `battle_round`：設定 `combat_text` 開著時，戰鬥中每一回合寫一小段。
- 登記的鏈從 7 條變 20 條（`game.chains.ids()`）。

## 二、AI_TASKS 第 3 節 23 節的盤點

狀態：**已有**（B4 之前就接好）、**只差資料**（引擎有了，差功能登記或資料）、**新任務或掛點**（這一批補的，或還要補的）、**依賴 Agent**（照使用者裁決延後，不做）。

| 節 | 行動 | 鏈 | 狀態 | 這一批 | 還差 |
|---|---|---|---|---|---|
| 3.1 | 自由行動 | free_action | 已有 | 算關係多 `relate.cast` 的回答；事件中看 `judge_other` | `after_text` 掛點（依賴 Agent，延後） |
| 3.2 | 移動 | move | 只差資料 | 鏈（只在走進新的地方時寫） | world、transit 登記路由（-a）；`agent_event`（依賴 Agent，延後） |
| 3.3 | 交易 | trade | 只差資料 | 鏈（看 `trade_text`） | trade 登記路由（-a） |
| 3.4 | 喘口氣、睡一覺 | rest_short、rest_long | 只差資料 | 兩條鏈；重逢的近況已是填表 `npc_news` | rest 登記路由（-a）；`agent_night`（依賴 Agent，延後） |
| 3.5 | 可能進成人場景的行動 | adult_action | 已有 | — | — |
| 3.6 | 成人場景的一回合 | scene_round | 已有 | — | — |
| 3.7 | 成人場景的結束 | scene_round | 已有 | — | — |
| 3.8 | 成人場景的收尾段 | scene_round（closing） | 已有 | — | — |
| 3.9 | 戰鬥的一回合、戰鬥結束 | battle_end；散文槽 battle_round | 結束已有；每回合一小段是新掛點 | 散文槽 `battle_round`（`combat_text`） | 介面顯示（-ui 第二項） |
| 3.10 | 內海戰鬥 | battle_end | 已有 | — | — |
| 3.11 | 輿論戰 | pr_round、pr_end；判讀 pr_move | pr_move 已有；鏈只差資料 | 兩條鏈 | opinion 登記路由與 `relate.cast`（-a） |
| 3.12 | 事件的選項 | event；散文槽 event_open | 開頭已有；鏈只差資料 | 鏈（進不進場景、算關係、寫正文） | director 登記路由與 `relate.cast`（-a） |
| 3.13 | 打工的一班 | work_shift | 新任務或掛點（一半） | 鏈（算關係、寫正文） | work 登記路由與 `relate.cast`（-a）；**判定與小費**等使用者（題 1） |
| 3.14 | 戰敗事件 | 散文槽 defeat_cliffhanger；後半走 event | 前半已有；後半只差資料 | — | 後半跟著 event 的路由（-a） |
| 3.15 | 俘虜 | event ＋ scene_round | 已有 | — | — |
| 3.16 | 談判 | deal；讀表 npc_act | 新任務或掛點（做完） | 鏈 deal；資料 `npc_ask_big` 寫 `chain: deal` | — |
| 3.17 | 接委託 | commission_accept；讀表 commission_gen；散文槽 commission_pitch | 表與槽已有；鏈只差資料 | 鏈（不寫正文、算一樓） | fixer 登記路由（-a，修掉寫兩次正文）；`agent_commission`（依賴 Agent，延後） |
| 3.18 | 委託的階段、結束 | gig_stage、gig_end | 只差資料 | 兩條鏈（結束是 gig 模式） | commission 登記路由與 `relate.cast`（-a） |
| 3.19 | 進店、見到新的人、重逢 | 填表 flavor_shop、flavor_roster、npc_news | 已有（不是鏈） | — | `agent_flavor`（依賴 Agent，延後） |
| 3.20 | 未登錄零件 | part_unreg | 已有 | — | — |
| 3.21 | 直播 | stream_end；文字槽 stream_goal、stream_chat | 槽已有；收播只差資料 | 鏈（broadcast 模式） | live 登記路由（-a） |
| 3.22 | 把紀錄做成素材 | 文字槽 footage_caption、clip_caption、post_text；判讀 cut_angle、post_take | 已有（不是鏈） | — | — |
| 3.23 | 續寫與重寫 | `Game.moreText` | 已有（不是鏈） | — | — |

## 三、暫定（程式照這樣做，等使用者）

- 喘口氣、輿論戰的每一步、同一個街區裡的移動不寫正文、不算一樓（照 AI_TASKS 的步驟表）。
- 接委託的正文只有中間人的開場（散文槽），鏈上不另寫。
- 事件與等著回應的戰敗進行中的自由行動看 `judge_other`：用活動的 id（`event`、`defeat`）認。
- 每回合的一小段在戰鬥結束時不留。
- 草稿鏈算關係的人選：草稿的 actor、party 加 `relate.cast` 的回答。
- 打工的判定與小費照 dev/adr/0016 G15 仍由程式（`judge_work` 這個開關沒有東西接）。

## 四、等使用者決定的題目

1. **打工的判定與小費要不要改成 AI**。
   - 從哪裡冒出來：AI_TASKS 3.13 第 2、5 步（judge 預設每一班都走、小費走 reward）；設定有 `judge_work` 開關。
   - 前因：dev/adr/0016 G15 定「M2 由程式照 DC 判定（等於設定關掉）」；打工的擲骰、薪水、升階都在 `features/work/shift.ts`，用自己的擲骰用途字串。
   - 選項與後果：
     - (a) 照舊由程式：AI 關著與開著結算一樣；`judge_work` 開關沒有作用（介面有這個開關）。
     - (b) 程式先擲，AI 判定之後由 work 照新的成功程度重算這一班（核心多一個「重算」的接口）：AI 關著時逐位元組相同；要新的掛點與 work 的重算函式（M～L）。
     - (c) 打工改成行動種類、走行動的鏈：擲骰的用途字串會換，AI 關著時骰面也和現在不同（舊的種子重播對不上）。
   - 建議：(b)，排在 M7 之後；這一批先 (a)。
   - 不決定會卡住什麼：`judge_work` 開關、打工的小費 reward、玩家寫做法（「專心招呼熟客」）的打工。
2. **哪些報告不寫正文、不算一樓**。
   - 從哪裡冒出來：AI_TASKS 3.2 第 3 步（只在走進新的地方寫）、3.4 喘口氣（不寫正文）、3.11（每一步沒有寫正文）。
   - 前因：這幾種現在都走 narrated，每一步都寫、都算一樓；路由接上（-a）之後照 AI_TASKS 改。
   - 選項與後果：(a) 照 AI_TASKS（省 AI 呼叫，紀錄不會一步一樓；玩家看到這幾種併進上一樓）；(b) 照舊每一步都寫（AI 呼叫多、一場輿論戰十幾樓）。
   - 建議：(a)。
   - 不決定會卡住什麼：-a 接上之後的樓數與介面測試（-ui 第三項）。
3. **每回合的一小段在戰鬥結束時不留**。
   - 從哪裡冒出來：AI_TASKS 3.9 第 4 步「設定可以改成每回合一小段」。
   - 前因：戰鬥結束時每一步的報告收成一份（dev/adr/0011），寫在每一步上的正文跟著不見；結束時另外整場寫一次。
   - 選項與後果：(a) 不留（現在）；(b) 結束時把每回合的段落接進 battle.end 的正文（要改核心的收合，結束的正文會很長）；(c) 設定是「每回合一小段」時不再整場寫一次。
   - 建議：(a)。
   - 不決定會卡住什麼：-ui 第二項的顯示方式（戰鬥結束之後還看不看得到）。
4. **「我要做別的」的判定開關怎麼認**。
   - 從哪裡冒出來：AI_TASKS 3.13 最後一段（「事件的『我要做別的』」一個開關）。
   - 前因：外殼不知道哪一個活動是事件；現在用活動的 id `event`、`defeat` 認（director、defeat、work 都用這個字）。
   - 選項與後果：(a) 照活動 id 認（現在；以後別的功能開的類事件活動不算）；(b) 開一個掛點讓功能說「這是事件」（多一個掛點）。
   - 建議：(a)。
   - 不決定會卡住什麼：不卡（只影響以後新的活動）。
