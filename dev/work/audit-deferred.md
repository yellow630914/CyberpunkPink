# 盤點：M1～M6 推遲、至今沒接上的（總指揮 2026-12-04，唯讀盤點的整理）

> 使用者 2026-12-04：多輪談判不做；Agent 支線移到 roadmap 的 Agent 模式；以物易物取消（改人情＋現金晶片）；其他都要補，排程見 M7-plan 第 8 節。

證據以盤點代理的回報為準（檔案:行號見各條）；M7-plan 第 25～48 張不算。

## 最重要
1. 預備技能沒有遊戲入口（M2）：`features/abilities/prep.ts`，ui 沒包；SkillTreeDialog.vue:11 註解過時。M
2. 戰鬥外的姿態（偽裝、入戲）沒有入口（M2）：`abilities/out.ts` 的 stance。S～M
3. 感官擂台 arena 引擎做好、介面完全沒接（M4）：`features/arena`。M
4. 沒人註冊的事件效果：`district_state`、`start_commission`（M2）、`record_leak`（M4）、`neighborhood`；另「鄰里不差」條件、「一則傳聞」效果、箱子沒收違禁品。各 S～M
5. 區域狀態（DOWNTIME 第 6 節）整個沒做（M2 推遲後沒再排）。L

## AI 任務
- relate 在一般的鏈寫死不問 AI（`shell/ai/freeAction.ts` `relateEnabled = false`，M2）；當時的前置（關係記憶）已成立。M
- PROMPTS 第 5 節「還沒接」：pr_move（M5）、commission_gen、npc_act、flavor_roster、flavor_shop、npc_news（M2）、Agent 支線五個；narrate 的 continue／rewrite／event_open／defeat_cliffhanger；注入配方 recipe。L
- 多輪談判（AI_TASKS 3.16）沒有機制（M2）。L
- 事件開頭 AI 改寫、AI 提出的事件（M2）。M

## 戰鬥與內海
- 內海拔線不走沉溺區的拔線檢定（M6，已裁決要改）；M7-net-gaps 其餘四項（扣探索回合入口、setOut、永晝園 setup 兩欄、聚光 spot 進存檔）。S～M
- 器靈／輔助槽「每回合第一次換彈不花行動點」（M6）。S
- 機師樹與無人機相關的鍵（M1、M6）。M
- 戰鬥中的人氣條件 `pop_min`（M5）。S
- 原廠修復、天使像回灌 +10%、構裝體啟動鈕與修復畫面（M6）。S～M
- 帶潛、戰鬥外對裝置快駭、控制節點連到現實（M3）。L

## NPC
- NPC 主動上門（M5）。S～M
- 家園人手的後果：帳房自動付錢、看門的勢力好感、耳目與機娘被駭（M5）。各 S
- ~~好感度模板的門檻數字 W45~~：使用者 2026-12-04 定案，照夥伴線的數字（現值）。
- 無名路人、活動小字、NPC 在格子上走動（M6，ADR 0023）。M

## 媒體
- ~~頻道事件佇列（M5）~~：M7-media-gaps 做完（引擎：導演的 `director.pending`、頻道的 `channelEvents`；畫面接線另列，見 dev/work/M7-media-gaps.md）。
- ~~輿論戰決定性一場重來時素材次數不退（M5）~~：M7-media-gaps 做完（`media.refund`；回到階段、撤退、失敗仍不退）。
- ~~簽公司偶像製作費公司出一半（M5）~~：M7-media-gaps 做完（`cost_mult`、`idol_rule.signed`；人氣記在公司名下與橋權還沒有數字）。
- ~~發文的敵對值與親密度後果、傳聞（M5，要先補設計）~~：已由 ADR 0026 設計並做完大半（M7-post-core／-media／-social／-readers）；剩下的缺口見 M7-media-gaps 的回報。
- ~~內海開播追蹤度 `trace_round` 只留欄位（M5）~~：M5-live-houses 早已做完（本條過期）；M7-media-gaps 補回歸測試。

## 經濟與家園
- 店面下游：自己的診所折扣與名冊免費、自己的工坊接訂做（M5）。S～M
- 帶夥伴上自己店的班（M6，已裁決）。S
- `shop_trouble` 事件沒內容；生體件可放進箱子（M5）。S
- 以機代酬、黑市拍賣只能出價一次（M6）。M
- 交易：AI 當日優惠、以物易物、黑市進出與收贓、洗錢、長期折扣（M2）。L
- 手術、調校、診所不乘區物價倍率（設計要先定）。S

## 世界與劇情
- 系列、線索池與線索事件、城市的大事（MIGRATION F 組；已裁決 M7 之後第一批）；`city_event` 期限永不開。L
- 指南、動態牆路人模板、稱呼範例、競技場場地四種內容種類沒有。各 S～M
- ~~要地 `hazard`（已裁決）、`alarm_minutes`（M6）。S、M~~ 已做（M7-world-gaps，B11；暫定）。
- ~~任務區域：長休與營地、每週輪替小圖、淹水漲潮、重新生成；垃圾滑道 area 缺 id（M6）。M~~ 已做（M7-world-gaps，B11；暫定；垃圾滑道的 `ar_chute` 早已有）。
- 牆外最小版之後的內容（M6）。L
- ~~quest/check.ts:5 註解「逐筆剔除留給 M7」要核對~~ 已核對（M7-core-pack 做完了，註解已改；M7-world-gaps 加測試）。

## 介面
- 偽造授權、藥泵裝藥沒畫面（M4）。S～M
- 角色卡讀舊的假 store（信譽、六屬性、特質、出身）（M0～M1）。M
- 指南的收集記在假 store。S
- 「待處理」清單永遠是空的，引擎沒有查詢（M2）。M
- 主畫面「這裡」的服務一部分來自舊區資料，按下去只跳「第四版做」（M2）。M
- 存檔外層的 `legacy` 還裝舊假資料。S～M
- 車上能做的事、點一站改目的地（M6）。S～M
- 重設塑形的入口位置、兩個設定改名（M6）。S
- 橋參數的效果句引擎沒給。S
- 讀檔畫面每一樓的重試／回退（可能和 M7 鏈存輸入有關）。S

## 待使用者確認
- M7 的 Q2～Q7、Q9、Q12～Q15、Q17 細項、Q18～Q22、Q24～Q28（暫照建議）。
- 功能自己寫的旗標要不要算「有地方寫」。
- M6-fix-review 附錄二第 13、14、15 項；第 5 項（大修逐件價）M7 表裡沒有對應工單。
- 不變式 183 標「M3-fixer-net 待確認」。

## 設計書過時
- UI.md:192 MarkerView 的 ⚠ 可拿掉；SkillTreeDialog.vue:11 註解；ITEMS.md:3176 `has_vehicle` 沒寫入者（已有）。
- 任務鏈：引擎只登記 7 條（free_action、adult_action、scene_round、battle_end、narrated、narrated_gate、part_unreg），AI_TASKS 規劃 23 條（第 25 張回報）。M～L。**B4（M7-chains）核心與外殼已做**：登記 20 條、23 節都有對照（dev/work/M7-chains.md 第二節）；功能登記路由在 dev/work/M7-chains-a.md，介面在 dev/work/M7-chains-ui.md。
