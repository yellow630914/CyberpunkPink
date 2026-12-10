# 0s 重驗 0e0（自動產生）

tests/real-ai/verify-0e0.test.ts；2026-12-10T13:32:02.627Z；每個出身 2 個種子。開線是標明的繞過（test.verify_quest）。

- AI：87 次呼叫、約 US$0.061、錯誤 0

## 判定

- 1（hive）：✔ 槽 cs_support_hotline_1、cs_starter_pistol_1（期望 cs_support_hotline_1、cs_starter_pistol_1）
- 4（corp）：✔ 沒有甲板的出身槽是空的：[]
- 4（nomad）：✔ 沒有甲板的出身槽是空的：[]
- 4（pleasure）：✔ 沒有甲板的出身槽是空的：[]
- 1（oldport）：✔ 槽 cs_support_hotline_1、cs_starter_pistol_1（期望 cs_support_hotline_1、cs_starter_pistol_1）
- 1（sakura）：✔ 槽 cs_starter_pistol_1、cs_net_cable_1（期望 cs_starter_pistol_1、cs_net_cable_1）
- 1（under）：✔ 槽 cs_support_hotline_1、cs_starter_pistol_1、cs_heat_shroud_1（期望 cs_support_hotline_1、cs_starter_pistol_1、cs_heat_shroud_1）
- 3（hive＋加選 cs_net_cable_1）：✔ 加選的不在槽、在背包；建議的照順序在槽：true
- 1／2（sakura ④a）：✔ 開戰 2 場；第一回合能攻擊 2；「帶你潛」0 場（期望 0）；破損 1 場、換武器共 1 次；贏 0、輸 2、僵住 0、其他 0
- 1／2（under ④a）：✔ 開戰 2 場；第一回合能攻擊 2；「帶你潛」0 場（期望 0）；破損 0 場、換武器共 0 次；贏 1、輸 1、僵住 0、其他 0
- 6（破損的句子）：✔ 看到 4 種；兩層括號 0 種

## 1、2、4. 照建議配置建角之後的槽

- hive：ext.deck.slots ["cs_support_hotline_1","cs_starter_pistol_1"]；建議的構裝 ["cs_support_hotline_1","cs_starter_pistol_1"]；甲板 入門甲板-100（3 槽）；畫面的槽 構裝「客服專線」｜構裝「入門手槍」｜空；背包裡可裝的 （沒有）
- corp：ext.deck.slots []；建議的構裝 []；甲板 沒有；畫面的槽 （沒有槽）；背包裡可裝的 （沒有）
- nomad：ext.deck.slots []；建議的構裝 []；甲板 沒有；畫面的槽 （沒有槽）；背包裡可裝的 （沒有）
- pleasure：ext.deck.slots []；建議的構裝 []；甲板 沒有；畫面的槽 （沒有槽）；背包裡可裝的 （沒有）
- oldport：ext.deck.slots ["cs_support_hotline_1","cs_starter_pistol_1"]；建議的構裝 ["cs_support_hotline_1","cs_starter_pistol_1"]；甲板 入門甲板-100（3 槽）；畫面的槽 構裝「客服專線」｜構裝「入門手槍」｜空；背包裡可裝的 （沒有）
- sakura：ext.deck.slots ["cs_starter_pistol_1","cs_net_cable_1"]；建議的構裝 ["cs_starter_pistol_1","cs_net_cable_1"]；甲板 入門甲板-100（3 槽）；畫面的槽 構裝「入門手槍」｜構裝「網線」｜空；背包裡可裝的 （沒有）
- under：ext.deck.slots ["cs_support_hotline_1","cs_starter_pistol_1","cs_heat_shroud_1"]；建議的構裝 ["cs_support_hotline_1","cs_starter_pistol_1","cs_heat_shroud_1"]；甲板 入門甲板-100（3 槽）；畫面的槽 構裝「客服專線」｜構裝「入門手槍」｜構裝「散熱罩」；背包裡可裝的 （沒有）
- hive＋加選 cs_net_cable_1：ext.deck.slots ["cs_support_hotline_1","cs_starter_pistol_1"]；建議的構裝 ["cs_support_hotline_1","cs_starter_pistol_1"]；甲板 入門甲板-100（3 槽）；畫面的槽 構裝「客服專線」｜構裝「入門手槍」｜空；背包裡可裝的 cs_net_cable_1

## 1、2、6. 第一週 ④ 下去打 → ④a 開戰

- sakura#0：開戰那一則「帶你潛」沒有；主角的構裝 cs_starter_pistol_1(weapon)、cs_net_cable_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 lose
  - 開戰（summary）：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。
- sakura#1：開戰那一則「帶你潛」沒有；主角的構裝 cs_starter_pistol_1(weapon)、cs_net_cable_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 lose
  - 開戰（summary）：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。
- under#0：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)、cs_heat_shroud_1(defense)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰（summary）：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。
- under#1：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)、cs_heat_shroud_1(defense)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 lose
  - 開戰（summary）：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。

## 破損的句子（看到的）

- net_attack：構裝「入門手槍」破損了，戰鬥結束前用不了。
- net_melee：構裝「入門手槍」破損了，戰鬥結束前用不了。
- net_hit_wall：構裝「入門手槍」破損了，戰鬥結束前用不了。
- net_swap：其他的武器構裝都破損了。

