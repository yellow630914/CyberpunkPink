# 0044：委託的 where 帶階段與最後；事件給連動先挑現成的、沒有再做近似的；「輿論開場的一列」四處共用、格式放在核心；詞條的 opinion 進 mod_fx

- 工單：dev/work/M7-engine-C.md（AUDIT-events AUD-E9、AUD-E13；M7-engine-followups-5 GQ6 (a)、AM3）
- 日期：2026-12-05

## 一、`stage` 觸發點的 `where` 多 `stage`、`last`

**背景**：委託副本內的事件寫「第二階段以後」「最後一個階段」，觸發點的 `where` 讀不到。

**選項**：(a) 導演多一種條件 `commission_stage`；(b) 觸發點的 `where` 多兩個鍵。

**決定**：(b)。`stageWhere` 一處改，四個用到它的地方（`stage`、`pressure` 觸發點、內海與輿論面的 `setup.where`）一起帶；導演的 `matchesWhere` 已經會把數字與布林換成字串比、陣列是任一個。

**後果**：事件寫 `where: { stage: [2, 3, 4] }`、`where: { last: true }`；不用新條件，也不經過狀態。

## 二、事件效果 `commission_link`：先挑現成的連動，挑不到才做一個近似的

**背景**：53 件委託事件的成功是「連動」（代勞、減壓、開路），但事件是通用的（照委託的類型、面、詞條篩），不知道這一件委託的連動 id；只寫 `{ link: <id> }` 幾乎都用不了。

**選項**：(a) 只收 id；(b) 收種類，從副本的連動挑；(c) 收種類，一律做新的連動。

**決定**：(b)＋(c) 的退路。寫種類時先從這一件的 `links` 挑一個這一種、還沒拿到、作用在後面的（`next`）或最後一個階段（`last`）的；挑不到才做一個 `ev_<種類>_s<階段>`，效果是程式裡的一張小表（代勞：不必探索；減壓：遭遇少 1、追蹤度上升減半；開路：閘門不用破解、警戒起始 −10）。id 照收（內建的事件指定）。

**後果**：拿到的連動和輔助面給的一樣進 `run.links`，畫面、評價、`effectsFor` 都不用改。新做的連動寫進這一趟的 `run.def.links`（`def` 本來就是進副本時的複本）。退路那張表在程式裡（不進規則表），要調再搬（M7-engine-C GC2）。

## 三、輿論那一列：事件給的是「綁在一場的連動」

**背景**：輿論面的事件寫「開場聲量 +2」「開場風向 −1」，講的是這一場（OPINION 4.5：前面的事在開戰前結算）。副本的 `from_links` 是整趟的：拿到那個連動之後每一場輿論戰都算。

**選項**：(a) 照 `from_links` 整趟算；(b) 事件的那一列寫進 `mod_fx`（詞條的機制）；(c) `from_links` 的一列可以寫 `stage`，只在那個階段算。

**決定**：(c)。事件做一個連動 `ev_op_<n>`（畫面與評價照連動），在這一趟的 `from_links` 加一列帶 `stage`。開輿論面時 commission 把別的階段的列拿掉、刪掉 `stage` 再交給 opinion，opinion 不用知道這個鍵。「這一場」包含還沒開打的這一段（事件就在選面之後發）。

**後果**：作者也可以在副本的 `from_links` 寫 `stage`。(b) 沒選：`mod_fx` 的 `from` 記 `mod:<id>`，事件的東西混進詞條會讓畫面說錯來源。

## 四、「輿論開場的一列」的格式放在核心

**背景**：同一列寫在四處：副本的 `from_links`（commission）、模板的 `from_links`（fixer）、詞條的 `effect.opinion`（fixer → 副本的 `mod_fx`，commission 驗）、事件的 `commission_link`（commission）；opinion 讀。功能之間不能 import。以前三個功能各有一份檢查，鍵已經對不齊（模板寫了引擎沒接的 `opponent_pr_per_round`）。

**決定**：`core/content/opinionOpen.ts` 放鍵表、範圍、格子與行動 id、`opinionOpenProblems`（照 0039 武器 fx 的先例）。三個功能都用它；新的鍵只改這一個檔與 opinion 讀它的地方。格子與行動 id 和 opinion 自己的表由測試比對（不搬 opinion 的表，免得動到別的工單正在改的檔）。

**新鍵**：`strength`（−2～2，夾在 1～3）、`opponent_pr_per_round`（每回合，最少留 1）、`opponent_voice`、`opponent_cells`（對手開場佔著，沒人的才佔）、`opponent_cost`（`{ 行動: 點數 }`，蓋掉行動表與招牌）。七個輿論詞條要的就是這幾個（AM3）；「全城都在談」的雙方聲量各 +2 也因此不用近似。

**後果**：舊的三份檢查改成呼叫它；數字多了範圍（現有資料都在範圍內）。對手的狀態多 `foe_state.pr_round`、`foe_state.cost`；花費集中在 `actionCost`。

## 五、詞條的 `effect.opinion`：進 `mod_fx`，一筆只寫它

**背景**：GQ6 (a)。詞條的其他鍵已經有「生成時定階段、寫進 `mod_fx`、副本照它算」的路（0037）。

**決定**：照同一條路。寫 `opinion` 的那一筆只能有 `opinion`（`faceNeeded` 回 `opinion`，`pick`／`decisive` 落在有輿論面的階段）；別的鍵寫進 `also`。沒寫 `stage` 是每一場（沒有輿論面的委託就沒有效果，不擋這個詞條：同一個詞條的 `also` 可能還有現實面的事）。`effectsFor().opinion` 收列，不記進 `from`。opinion 的開場表多一種來源 `mod`，排在 `from_links` 之後、分支之前。

**後果**：`idol_involved` 這類兩面都有的詞條寫成 `{ opinion, also: [{ stage: pick, extra_encounter }] }`。
