# 工單 0km-AP：0km／0kn 剩下的近似與捨棄（使用者 2026-12-18）

負責：cpp-feature。不 commit、不 stash；不要改 `ui/src/stores/engine.ts`。新的不變式寫在 `dev/invariants.md` 最後一段「（待編號）」，總指揮再編號。

## 1. 0kn M 類「算數」標籤（不難就做，難就停下回報）

`dev/work/0kn-scene-items.md` 的 M 類：掛著／用著的道具讓角色「算」帶著某個東西，讓夜課技能的條件（`needs`、`scene_vs_beast`、`scene_skin`、`wearing` 等）認得。範例：
- 感官隔離頭套「算人偶」→「聽你擺佈」可以對戴頭套的人用。
- 虛擬主播面罩、換臉戒（`acc_hologram_ring`）「算戴著 SKIN」→「用這個聲音叫你」。
- 玩具變身手環「算帶著魔法少女服」。
- 換裝包、全息衣櫥、cosplay 列印「算穿著那個風格」（可先看有回合數的 fx `wear_style`／`borrow_tag` 是否已經夠用）。
- 全息獸化、EMG 尾巴、活體尾巴「算有獸化改造」；變形外皮「多一個加裝部位」。

做法建議：掛載（`scene.mount`）或道具的狀態帶 `grants`（beast／skin／doll／style／outfit…），條件判斷處統一讀「本來就有 或 grants 給了」。先評估：若只要在條件判斷處加一個「掛載與狀態的 grants」來源、改動集中，就做；若要動很多處或牽涉核心，停下回報評估結果，不要硬做。

## 2. 三件飾品的場後代價：捨棄

心跳頸圈、換臉戒、翻譯耳夾說明裡「場後夜鶯／崑崙收到資料、被回報」不做。若資料或 `item.unresolved` 裡還掛著，標成已決定捨棄（理由：使用者 2026-12-18，只保留場景內效果）。

## 3. 藥與道具的近似

| 項目 | 近似 |
|---|---|
| 火花 | 帶著餘韻時，傷害再 +1（固定值），取代「再多半顆」 |
| 犰狳 | 吃了就開場帶 5 點感載（不看慾求 60） |
| 鏽水 | 對「壓制」的豁免 +2（取代恐懼與威嚇的定力 +2） |
| 醫療包補充三分之一價 | 捨棄 |
| 諦聽 | 只保留對失去回合的人用；被制伏的人、戰鬥外打給綁好的人捨棄，交給 AI 敘事 |

說明文字（ITEMS.md 等）若和近似不同，照近似改成玩家看得懂的一句；不加額外說明段落。

## 4. 五個能力的近似（不做「偽裝身分」與「導流」系統）

| 能力 | id | 近似 |
|---|---|---|
| 偽裝 | `sk_socialite_disguise` | 戰鬥第一回合第一次攻擊命中 +2（不看有沒有被識破） |
| 好演員／演技派 | `sk_socialite_good_actor` | 相關檢定 +2 |
| 千面／眾生相 | `sk_socialite_everyone` | 內海：第一回合讓一個有橋的敵人失去回合，每場一次 |
| 讀人 | `sk_socialite_read_people` | 輿論戰開打前先看到對手第一回合的行動 |
| 聚光 | `sk_streamer_spotlight` | 內海維持空著，等導流系統 |

先讀各技能的原文與現有 pending 狀態（`dev/work/0km-plan.md` 附錄、不變式 3925「讀人、偽裝、好演員、千面、聚光維持 pending」），近似後更新那條的敘述（寫成新不變式取代它，讓總指揮處理舊列）。

## 驗收
- 驗收測試 `engine/tests/features/0km-AP.test.ts`；Python 改動補 `tools/import/tests`。
- 改了 `tools/import` 或 ITEMS 就重建 pack（見工作流程），`npm run -s check-pack` 過。
- `npx tsc --noEmit`、相關測試、`python3 tools/docs/check.py` 0 個問題。
- 回報：做了什麼、哪些停下沒做與理由、新的不變式條數。
