# 0s 重驗 0e0（AI 關閉）（自動產生）

tests/real-ai/verify-0e0.test.ts；2026-12-10T12:56:14.152Z；每個出身 6 個種子。開線是標明的繞過（test.verify_quest）。

- AI：0 次呼叫、約 US$0.000、錯誤 0

## 判定

- 1（hive）：✔ 槽 cs_support_hotline_1、cs_starter_pistol_1（期望 cs_support_hotline_1、cs_starter_pistol_1）
- 4（corp）：✔ 沒有甲板的出身槽是空的：[]
- 4（nomad）：✔ 沒有甲板的出身槽是空的：[]
- 4（pleasure）：✔ 沒有甲板的出身槽是空的：[]
- 1（oldport）：✔ 槽 cs_support_hotline_1、cs_starter_pistol_1（期望 cs_support_hotline_1、cs_starter_pistol_1）
- 1（sakura）：✔ 槽 cs_starter_pistol_1、cs_net_cable_1（期望 cs_starter_pistol_1、cs_net_cable_1）
- 1（under）：✔ 槽 cs_support_hotline_1、cs_starter_pistol_1、cs_heat_shroud_1（期望 cs_support_hotline_1、cs_starter_pistol_1、cs_heat_shroud_1）
- 3（hive＋加選 cs_net_cable_1）：✔ 加選的不在槽、在背包；建議的照順序在槽：true
- 1／2（hive ④a）：✔ 開戰 6 場；第一回合能攻擊 6；「帶你潛」0 場（期望 0）；破損 3 場、換武器共 3 次；贏 5、輸 1、僵住 0、其他 0
- 1／2（corp ④a）：✔ 開戰 6 場；第一回合能攻擊 6；「帶你潛」6 場（期望 6）；破損 1 場、換武器共 1 次；贏 5、輸 1、僵住 0、其他 0
- 1／2（nomad ④a）：✔ 開戰 6 場；第一回合能攻擊 6；「帶你潛」6 場（期望 6）；破損 4 場、換武器共 4 次；贏 3、輸 2、僵住 1、其他 0
- 1／2（pleasure ④a）：✔ 開戰 6 場；第一回合能攻擊 6；「帶你潛」6 場（期望 6）；破損 3 場、換武器共 2 次；贏 5、輸 0、僵住 1、其他 0
- 1／2（oldport ④a）：✔ 開戰 6 場；第一回合能攻擊 6；「帶你潛」0 場（期望 0）；破損 3 場、換武器共 3 次；贏 4、輸 1、僵住 1、其他 0
- 1／2（sakura ④a）：✔ 開戰 6 場；第一回合能攻擊 6；「帶你潛」0 場（期望 0）；破損 2 場、換武器共 2 次；贏 3、輸 3、僵住 0、其他 0
- 1／2（under ④a）：✔ 開戰 6 場；第一回合能攻擊 6；「帶你潛」0 場（期望 0）；破損 3 場、換武器共 3 次；贏 2、輸 3、僵住 1、其他 0
- 6（破損的句子）：✔ 看到 7 種；兩層括號 0 種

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

- hive#0：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- hive#1：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- hive#2：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- hive#3：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- hive#4：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- hive#5：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- corp#0：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。阿蓮帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。 
- corp#1：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。阿蓮帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- corp#2：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。阿蓮帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- corp#3：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。阿蓮帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。 
- corp#4：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。阿蓮帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- corp#5：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。阿蓮帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- nomad#0：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。瑪拉帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- nomad#1：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。瑪拉帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- nomad#2：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。瑪拉帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- nomad#3：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 13 回合））；最後一次攻擊灰的原因：net_attack 灰：構裝「客服專線」破損了，戰鬥結束前用不了。；net_swap 灰：其他的武器構裝都破損了。；net_melee 灰：構裝「客服專線」破損了，戰鬥結束前用不了。手上不是近戰構裝。
  - 開戰：第一場內海的仗：下去打：動手了。瑪拉帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- nomad#4：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。瑪拉帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。 
- nomad#5：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。瑪拉帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- pleasure#0：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。夢露帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- pleasure#1：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。夢露帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- pleasure#2：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。夢露帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- pleasure#3：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 0 次；結果 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 9 回合））；最後一次攻擊灰的原因：net_attack 灰：構裝「入門手槍」破損了，戰鬥結束前用不了。；net_swap 灰：其他的武器構裝都破損了。；net_melee 灰：構裝「入門手槍」破損了，戰鬥結束前用不了。手上不是近戰構裝。
  - 開戰：第一場內海的仗：下去打：動手了。夢露帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- pleasure#4：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。夢露帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- pleasure#5：開戰那一則「帶你潛」有；主角的構裝 cs_starter_pistol_1(weapon)、cs_support_hotline_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。夢露帶你潛，借來的構裝槽只在這一場算數。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- oldport#0：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。 
- oldport#1：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- oldport#2：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- oldport#3：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。 
- oldport#4：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- oldport#5：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 15 回合））；最後一次攻擊灰的原因：net_attack 灰：構裝「入門手槍」破損了，戰鬥結束前用不了。；net_swap 灰：其他的武器構裝都破損了。；net_melee 灰：構裝「入門手槍」破損了，戰鬥結束前用不了。手上不是近戰構裝。
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- sakura#0：開戰那一則「帶你潛」沒有；主角的構裝 cs_starter_pistol_1(weapon)、cs_net_cable_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- sakura#1：開戰那一則「帶你潛」沒有；主角的構裝 cs_starter_pistol_1(weapon)、cs_net_cable_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- sakura#2：開戰那一則「帶你潛」沒有；主角的構裝 cs_starter_pistol_1(weapon)、cs_net_cable_1(weapon)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- sakura#3：開戰那一則「帶你潛」沒有；主角的構裝 cs_starter_pistol_1(weapon)、cs_net_cable_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。 
- sakura#4：開戰那一則「帶你潛」沒有；主角的構裝 cs_starter_pistol_1(weapon)、cs_net_cable_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- sakura#5：開戰那一則「帶你潛」沒有；主角的構裝 cs_starter_pistol_1(weapon)、cs_net_cable_1(weapon)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- under#0：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)、cs_heat_shroud_1(defense)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。 
- under#1：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)、cs_heat_shroud_1(defense)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。 
- under#2：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)、cs_heat_shroud_1(defense)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 14 回合））；最後一次攻擊灰的原因：net_attack 灰：構裝「入門手槍」破損了，戰鬥結束前用不了。；net_swap 灰：其他的武器構裝都破損了。；net_melee 灰：構裝「入門手槍」破損了，戰鬥結束前用不了。手上不是近戰構裝。
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- under#3：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)、cs_heat_shroud_1(defense)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 win
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- under#4：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)、cs_heat_shroud_1(defense)；第一個回合 net_attack ok；破損 沒有；換武器 0 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 露。 
- under#5：開戰那一則「帶你潛」沒有；主角的構裝 cs_support_hotline_1(weapon)、cs_starter_pistol_1(weapon)、cs_heat_shroud_1(defense)；第一個回合 net_attack ok；破損 有；換武器 1 次；結果 lose
  - 開戰：第一場內海的仗：下去打：動手了。 戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。 

## 破損的句子（看到的）

- net_attack：構裝「客服專線」破損了，戰鬥結束前用不了。
- net_melee：構裝「客服專線」破損了，戰鬥結束前用不了。
- net_hit_wall：構裝「客服專線」破損了，戰鬥結束前用不了。
- net_swap：其他的武器構裝都破損了。
- net_attack：構裝「入門手槍」破損了，戰鬥結束前用不了。
- net_melee：構裝「入門手槍」破損了，戰鬥結束前用不了。
- net_hit_wall：構裝「入門手槍」破損了，戰鬥結束前用不了。

