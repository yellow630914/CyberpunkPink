# ADR 0113：委託共用的現實戰敗事件不帶進內海面——內海面自己指定的才帶（字串用那一件、null 是不帶、沒寫用委託的）

- 工單：dev/work/0hz-0i0.md（待修 0hz①；來源 dev/work/0hf-0hk.md 的「要你決定」第 2 點，使用者 2026-12-11 裁決：戰敗醒來的地點——網路面開戰不帶 defeat_event；總指揮同日修正：只不帶委託共用的現實戰敗事件，內海面自己指定的照帶）
- 日期：2026-12-11
- 不變式：（待編號）
- 改掉的：`engine/src/features/commission/run.ts`（`faceLaunch` 內海面 `setup`：這一面自己寫了 `defeat_event` 就不再用委託的）、`engine/src/features/netrun/fight.ts`（只改註解）、`tools/import/lib/q_embed.py`（內嵌委託的內海面讀「戰敗事件：…」）、資料（押金的兩個內海面寫 `defeat_event: null`；`df_robbed_nora_roof` 改寫成不指定地點）；設計書 COMMISSIONS 第 8 節、QUESTS 1a、DATA 9.5 節附近、ADR 0018。**存檔格式不變，沒有新增核心欄位。**

## 背景

押金（`fx_lian_c_1a`）的 `defeat_event: df_robbed_nora_roof` 是現實面戰敗的醒來場景，字寫「蜂巢一棟公寓的屋頂上醒來」。委託的內海面開戰時，副本也把它放進 `setup.defeat_event`，`netrun` 的 `GIVEN_KEYS` 再帶進戰鬥的 `origin.ext`，戰敗流程（`features/defeat/choose.ts` 第 2 順位）就選到它：玩家在內海被打倒、醒來卻在現實的屋頂上（測試 session 0hf-2）。

## 資料裡「指定給哪一面」的寫法（查過）

- 委託只有一個 `defeat_event`（委託層，沒有分面）。正式包 56 件委託都是這樣；沒有任何一個面寫過 `defeat_event`。
- 面的資料「原樣交給那一段」（ADR 0018 第九節；`FaceDef` 有 `[extra: string]: unknown`，`faceLaunch` 把面的其餘欄位展開進 `setup`），所以**面自己寫 `defeat_event` 本來就會進內海的 `setup`**，只是以前被委託層的那一件蓋掉。這是現有的格式，沒有新增欄位；編輯器的欄位表（`face_net`）也沒有為它加欄位。

## 決定

1. **內海面的 `defeat_event` 這一面自己寫的優先**：寫字串＝指定給內海的那一件；寫 `null`＝不帶委託共用的那一件（內海打輸照敵人資料的 `defeat`、再來目標勢力的預設，`netrun` 的 `GIVEN_KEYS` 略過 null）；**沒寫＝用委託的 `defeat_event`（和以前一樣）**。所以主面是內海、或沒有特別指定的委託（例：`cp_akari_c_2a`）不受影響，內海打輸照它自訂的事件走。
2. **押金的兩個內海階段寫 `null`**：QUESTS 1a 內海那兩行加「戰敗事件：不帶這件委託的」，轉換器（`q_embed.py`）讀成 `defeat_event: null`；也可以寫「戰敗事件：`df_x`」指定一件。其餘委託沒有這一行，資料不變。
3. **`netrun` 的 `GIVEN_KEYS` 不改鍵**：它是「發起這一趟的人給的鍵」的通用清單，迷宮館（`maze_rule.defeat_event`）也從 `setup` 給它。
4. **押金的戰敗事件改寫成不指定地點**（資料）：`df_robbed_nora_roof` 的開場與段落不寫屋頂、水塔、曬衣繩，改成「一處沒什麼人的角落」；名字「屋頂的分贓」改「野良的分贓」；id 不動。不改成從勢力事件裡擲選。
5. 已知：押金的內海面是輔助面，打輸時敵人是野良的人，勢力預設多半仍選到這一件（現在不寫地點）；所以對押金來說，實際差別是「不再因為委託層指名而硬選到它」。

## 測試

`engine/tests/features/M3-commission-net.test.ts`（沒寫＝帶委託的、寫字串＝帶那一件、寫 null＝不帶）；`engine/tests/features/M3-netrun.test.ts`（setup 的 `defeat_event` 是 null 時戰鬥的 `origin.ext` 沒有它）；`engine/tests/features/0hz-0i0.test.ts`（正式包：押金兩個內海面是 null，`cp_akari_c_2a` 沒寫）。
