# 0al：功能自己的變更摘要與條件說明句寫名稱；reward、relate 在成人路由借 aftercare 的來源

- 做的人：cpp-feature（小改，沒有另開工單）。日期 2026-12-09。
- 出處：dev/待修清單.md 0al（0w、0ae-0af 交回）；不變式 2796～2797（暫編，提交時由總指揮重排）。

## 1. 摘要與說明句改寫名稱

只改字句；變更的 validate、apply 不動。查不到一律退回 id。

| 檔案 | 變更或條件 | 以前 | 現在 |
|---|---|---|---|
| channel/ops.ts | `channel.sponsor_end` | 終止 f_corp 的贊助 | 勢力名稱（沿用同檔 budget.ts 的 `poolName`：短名先） |
| channel/ops.ts | `channel.staff` | producer 的位子換成 a_x | 位子用 `ROLE_NAME`（製作、線人、公關），人用 `state.actors` 的名字 |
| channel/ops.ts | `channel.gear_add`（清單沒列，同類，順手） | 裝上設備 <item id> | `k.content.stackName` |
| bills/index.ts | `bills.tweak`、`bills.grace` | 寫帳單項目 id | 這一週項目表的名稱（`currentLines`，和效果的摘要同一個找法） |
| bills/index.ts | `bills.debt` | 債主勢力 id | 勢力的 `name` |
| home/shopInstall.ts | `shop.mark` | 住處 id、店面種類 id | `residenceEntry` 與 `shopKindOf` 的名稱 |
| home/index.ts | 條件 `home_has_item`、`home_mod` | 物品 id、改裝 id | `stackName`、`modEntry` 的名稱 |
| npcs/index.ts | `npcs.call` | npc id | `nameOf`（存檔的角色、再內容的 npc） |
| npcs/desc.ts | `npcs.desc` | npc id、欄位鍵 | 人名、外觀／穿著／性格（欄位名稱表 `DESC_FIELD_LABEL`，效果的摘要也改用它） |
| npcs/rel.ts | `npcs.rel` | npc id、標籤 id | 人名、標籤名稱（`tagName`） |
| security/floor.ts | `security.floor` | 勢力 id | `meterKeyLabel`（和同檔效果的摘要同一個找法，短名先） |
| vehicles/index.ts | `vehicle.wreck` | 車的 uid | 這一台的型號名稱；找不到那一台退回 uid |
| away/index.ts | `away.assign`、`away.recall`、`away.mark`、條件 `away_out` | 角色 id | 角色的名字（`whoName`） |

`c.field`（npcs.desc）有現成的中文標籤，所以換了；`c.tag`（npcs.rel）是關係標籤，用既有的 `tagName`。

## 2. ADULT_SOURCE_KEY

`engine/src/shell/ai/settings.ts`：加 `reward: 'aftercare'`、`relate: 'aftercare'`（註解寫了理由）。成人路由才看這張表，所以只有主角有說話（0ae）的場景收尾受影響；沒說話走一般路由，照舊用自己的來源。aftercare 沒設時退回自己的來源（成人來源預設和一般相同）。介面 `ui/src/lib/routeView.ts` 的 `adultKey` 讀同一張表，這兩個任務在設定頁會顯示成人來源「場景的收尾」，不用改。

## 測試

- 新增 `engine/tests/features/0al-names.test.ts`（14 條，不變式 2796）：每個改到的 describe，給名稱有的 id 寫名稱、沒有的退回 id。
- 新增 `engine/tests/shell/0al-adult-source.test.ts`（4 條，不變式 2797）：對照表、ProviderHub 的來源解析、整條鏈（有說話落在成人來源、沒說話落在自己的來源）。
- 跟著改的既有測試：`engine/tests/features/M5-home-conditions.whitebox.test.ts` 第 118、119 行，預期 `箱子裡要有it_tw_lic ×4` 改成 `箱子裡要有授權書「手槍」 ×4`、`箱子裡要有it_tw_cloud` 改成 `箱子裡要有雲絲`（測試世界裡這兩個 id 都有名字）。

## 要總指揮看的

- 設計書：PROMPTS 2.13、PROMPTS 第 4 節附近（`aftercare`（sex_record、sink、tendency 共用））與 DECISIONS 2026-11-20 那一行還寫三個任務；ADR 0084 第 90 行的「待總指揮確認」已定案。這次沒有動 docs，請同步（reward、relate 有說話時也共用 aftercare）。
- 暫編的 2796、2797 之前，invariants-doc 的「編號連續」會紅，要等 0ad 的 2796 起與 0ak 的號碼補齊後才連得起來。
