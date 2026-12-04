# M7-economy-gaps（推遲功能補接 第 B10 批；總指揮 2026-12-04）

- 交給：cpp-feature（sonnet）
- 目標：把「經濟與家園」這一側推遲的幾項接上：店面下游（自己的診所折扣與名冊免費、自己的工坊接訂做）、帶夥伴上自己店的班、`shop_trouble` 事件內容、生體件不能進箱子、以機代酬、黑市拍賣多次出價、黑市的進出與收贓、洗錢、長期折扣、月台市改人情加現金晶片。
- 規格出處：DOWNTIME 4.1b、4.1d（在自己的店工作也可以帶）、7.7（生體件不能放）、7.11（店面、下游尚未接）；CRAFTING 11.1（同人社團訂做）；ITEMS 14.6（以機代酬、黑市拍賣）；TRADE 2、3.2、4.4（月台市集）、5（長期折扣）、6（黑市：進出、價格、收贓）、7（洗錢）、9；FIXER 第 8 節（人情）；EVENTS 3.1、4.6（shop_trouble）；dev/work/audit-deferred.md「經濟與家園」；M7-plan 第 8 節 B10；使用者 2026-12-04（取消以物易物，改人情＋現金晶片；多輪談判不做）。
- 可以改的路徑：`engine/src/features/{medical,unreg,home,mech,trade,fixer}/`（fixer 只加 `fixer.reward` 掛點收到的 `commission.reward` 一個欄位）、`engine/data/rules/{shop_kinds,shop_types,trade_rules,mech_rules,medical_rules}.json`、`engine/data/schemas/`（對應的欄位表）、`engine/data/world/events.json`（五件 `shop_trouble` 事件）、`engine/tests/pending/M7-economy-gaps.test.ts`（完成後搬到 `engine/tests/features/`）、dev/invariants.md（1660～1679）、docs/（TRADE、DOWNTIME、ITEMS、CRAFTING、DATA 的同步）。
- 不可以做的事：不改核心（`engine/src/core`）；不 import 別的 L6 功能（跨功能只經條件、衍生數值、掛點、效果、變更）；不動 `ui/`；不做 AI 當日優惠（`flavor_shop`，B3 的事）、不碰 `src/shell/ai`；內容資料只放測試自帶的最小假資料（`engine/data` 的內容類是暫定示意）；**不審核**——玩家匯入的世界包與玩家寫的字只查格式；角色都是成年人、不寫血腥。
- 完成時回報：改了哪些檔、不變式號碼、測試數、暫定的地方、要架構師或介面接的事、等使用者決定的題目。

## 一、店面下游

### 1.1 自己的診所：治療與手術 −30%、名冊免費治療（medical）

- 有自己的診所（條件 `has_shop { shop: 'clinic' }`，home 註冊；沒有人註冊就當沒有）時，**診所治療**（`clinicQuote`／`clinicHealDraft`）與**重創手術的診所價**（`woundSurgeryQuote` 的 `via: 'clinic'`，含換義肢的價）× `medical_rule.own_clinic_mult`（預設 0.7）。對象：主角與名冊上的人（條件 `in_roster`；沒有人註冊名冊時只有主角）；不在名冊上的隊員照原價。
- 報價多帶 `own_clinic: boolean`（有沒有套用），折後的單價照一般的四捨五入。
- 診所的「名冊上的人免費治療」是在自己診所顧班的獎勵（DOWNTIME 4.1b 的表）：新效果 `free_treat`（`ai: false`，內建來源才收）：把隊上名冊上的人（不含主角）的生命值補滿，不收錢、不花時間、掛 `treated`；沒有人需要治療就落空。診所的 `shop_kind.rewards` 多一項 `{ id: 'free_treat', name: '替名冊上的人免費治療', chance: 0.2, effects: [{ kind: 'free_treat' }] }`（診所的獎勵機率合計 0.7）。
- **不動**：義體安裝手術（cyberware）與身體療程（bodywork）的診所價——它們的價錢表（`surgeons`、療程價）不是「治療」，且蜜腺的療養院折扣規則另有一套；本張不碰，回報列為待決。

### 1.2 自己的工坊接訂做（unreg）

- 站在自己的同人工坊裡（條件 `at_own_shop { shop: 'workshop' }`，home 註冊）時，等於站在同人社團的委託台：`deskHere` 回傳一個「自己的同人工坊」委託台（牌子 `doujin`、勢力 `doujin`、**每天開**，不看星期），訂做與取貨都能在這裡做。價錢與等待天數照訂做規則（1.5 倍表價、3 天），不另打折。
- 「接別人的組裝與訂做委託」（CRAFTING 11 開頭）是店面的每週營收（已做），這一張不另做接單機制。

## 二、帶夥伴上自己店的班（home）

- `workShift(k, state, hours, { with })`：選填 `with: <npc id>`。不帶人時報告與以前逐位元組相同。
- 能不能帶（`shopPartnerBlocks`，一條一個原因、完整的句子）：名冊上（條件 `in_roster`）、在隊上或和主角同一處（隊伍或條件 `npc_here`）、沒有 `busy`（**店長與派工的人都有 busy，所以不能同時當陪班的人**；這一班的 busy 是 `by: 'home'`、`note: '一起顧店'`）、親密度達 `home_rule.shop.partner_affinity`（預設 40）。
- 每天第一班夥伴的親密度 +1（記在他自己身上 `actor.ext.shop_shift.day`，同一天第二班起不再加）；**店的收入不另加**（營收、每班獎勵、階段都只算主角）；夥伴不擲骰、不領錢。報告多拍 `shop.partner`。他在那一班 busy 到下班。
- 畫面資料：`shopView` 多 `partners: [{ id, name, ok, reason? }]`（名冊上每個人一列）。

## 三、`shop_trouble` 事件內容（data）

- `engine/data/world/events.json` 多五件 `scope: 'home'`、`triggers: ['shop_trouble']` 的事件，`where.shop` 分別是 `bar`、`clinic`、`doll`、`relay`、`workshop`；各有三個選項，結果只用封閉清單裡的效果（`cash`、`hostility`、`favor`、`memory`、`flag`……）。都是成年人的職場小狀況，不寫血腥。

## 四、生體件不能進箱子（home）

- `stashPutBlock`：背包那一疊是活的就不收，原因寫「生體件是活的，不能放進箱子。」。活的＝零件（`stackPart`）材質是 `bio`、物品的貿易類別或標籤是 `bio`、組裝成品全是生體件。寄放處（depot）取出放進箱子也照同一條。暗格、保險箱一樣不收。

## 五、以機代酬（mech、fixer）

- `fixer.reward` 掛點的 `commission` 多選填 `reward`（那件委託的現金報酬）；fixer 的生成照實填。
- mech 回答這個掛點（phase `offer`）：`mech_rule.routes.pay`（新）`{ grade_min: 3, chance: 0.5, ratio: 0.5, grade_cap: 3, by: { <委託人的勢力 id>: <骨架 id> } }`；委託人在 `by` 裡、等級 ≥ `grade_min`、現金報酬 ≥ 該骨架標售價（骨架價 × `routes.auction.start_mult`）× `ratio`、擲過 `chance`（亂數用途 `mech/pay/<種子>`，和 unreg 的零件報酬同一個做法）才回答：`{ by: 'mech', label: '一台<骨架名>（退役機，連核心，已大修）', cash_pct: 0, effects: [{ kind: 'mech_grant', frame, grade: min(委託等級 − 1, grade_cap, 骨架等級), pilot: '$pc', where: 'yard', overhauled: true }] }`。機體的級＝委託等級 − 1（最高 III）。機師已經有機甲時 `mech_grant` 自己落空（沿用既有規矩），所以這一筆多給的不再開（回答前先問 `routePilots`，沒有可選的機師就不回答，不給「拿來賣掉」的出口）。
- `routes.pay.by` 預設空（內容之後補：星旗→野馬、孤星連→M-40、車隊→回收者、熔爐→拼裝機；不寫死骨架 id）。

## 六、黑市拍賣多次出價（mech）

- 每一筆出價（`offers.auctions[]`）多選填 `bid: { price, top: 'pc' | 'rival', rounds, out? }`（沒人出過價就沒有）。對手固定一位（暫定）：預算上限 `cap` 不存，由（存檔種子、出價 id）固定亂數算出：起標價 × [`rival_cap_min`, `rival_cap_max`] 內的一個固定值（預設 0.8～1.3；實作時改，見下面的「實作時和上面不同的地方」）。
- 新動作 `mech.bid`（`bidDraft`／`bidBlock`）：主角加價一階（`bid_step`，預設起標價的 10%，四捨五入）。加完當場擲對手的回應（亂數用途 `mech.bid/<id>/<第幾輪>`）：加後的價超過對手預算、或這一輪擲不中（`rival_chance`，預設 0.7）、或已到 `max_rounds`（預設 6）→ 對手退出（`out: true`），主角領先；否則對手再加一階，對手領先。
- `buyDraft` 的拍賣路線：照目前的價（沒人出過價就是起標價，和以前相同）成交；**對手領先時買不了**（「對手領先中，要先加價。」）；對手退出之後主角領先，照目前的價成交，交涉照舊（最多壓兩成，壓的是目前的價）。對手在場、主角也沒出過價時照舊可以直接買起標價（一口價）。
- 出價期限 `until` 到了沒成交就整筆消失（既有）。`routeOffers().auction.offers[]` 多 `bid`（`price` 是目前的價、`top`、`rounds`、`out`）；對手的預算不給畫面。
- 規則表 `mech_rule.routes.auction` 多 `bid_step`、`rival_cap_min`、`rival_cap_max`、`rival_chance`、`max_rounds`。

## 七、黑市與月台市（trade）

### 7.1 資料格式

- `shop_type` 多選填：`black: true`（黑市：進出要資格、價格每天浮動、收贓）、`platform: true`（月台市集）。`shop` 多選填 `launder: <洗錢據點 id>`。
- `trade_rule`（蓋掉預設）多：`black { fluctuate: 0.3, fence_ratio: 0.3, rep_min: 1, favor_min: 20, named_share: 0.5, escort: { size: 'small' } }`、`platform { cash_mult: 1.5, favor_small: 300, favor_mid: 1500 }`、`long { affinity_min: 40, success: 0.05, critical: 0.1, minutes: 30 }`、`launder: { <id>: { name, fee, cap, hours?: [起, 訖], weekdays?: [0～6], favor?: { faction, min }, own_shop?: true } }`。

### 7.2 進出（TRADE 6.2）

- 黑市的店：街頭信譽（量表 `rep`）要「熟面孔」以上（`black.rep_min` 階）、後台勢力好感 ≥ `favor_min`（沒有後台勢力不看）；不夠時「進不去」（原因一條一句）。**帶路**：沒有信譽的人可以用掉一個欠你的小人情（`favor.spend`）請中間人帶進去，帶一次當天有效（記 `state.ext.trade.passes[店] = 今天`）。
- 信譽看得到什麼：熟面孔看到 III 級以內；有號起 IV 級的一部分（`named_share`，依（存檔種子、店、第幾天、物品）固定亂數決定每件看不看得到）；搶手以上全部。看不到的東西不上架（`stockOf` 的結果不變；`shopView` 與 `buyBlock` 擋）。
- 每樣東西每天浮動 ±30%（亂數看存檔種子、店、第幾天、物品），做成報價多一步 `black_swing`（只有黑市）。

### 7.3 收贓（TRADE 6.4）

- 黑市的店收：違禁品（`legal: 'banned'`）、有授權鎖的戰利品（背包那疊 `data.locked`）、別人登記過的東西（`data.registered_to` 有寫）、剛拆下來的義體（`data.fresh_cut`）：收購比例 `fence_ratio`（30%），不套一般的 `buys` 清單與收購遞減。報價多一步 `fence`。

### 7.4 洗錢（TRADE 7）

- 新動作 `launder`（`launderBlock`／`launderDraft`）：據點要站對（站在 `shop.launder` 那間店的設施上，或自己的店 `own_shop: true`）、營業時間與星期、勢力好感；方向 `to: 'cred' | 'cash'`；抽成 `fee`；每週上限 `cap`（記 `state.ext.trade.laundered[據點] = { week, amount }`，換週歸零）。報告 `trade.launder`（kind `deal`）：兩種錢分開記。

### 7.5 長期折扣（TRADE 5、9）

- 新動作 `negotiateLong`：店主親密度 ≥ `long.affinity_min`（40）；魅力＋交涉，DC 照殺價（原廠直營脾氣當 0），每間店每天一次。大成功 −10%、成功 −5%（記 `state.ext.trade.long[店] = { pct, day }`，取比較大的）、失敗無、大失敗店主親密度 −3。折扣合計仍上限 30%；`discountOf` 多回選填 `long`。

### 7.6 月台市（TRADE 4.4）

- 月台市的店：不收帳戶、也不收東西作價（`buys` 沒有、賣東西擋）。付款多一種 `favor`（`Cart.pay: 'favor'`，`Cart.favors { small?, mid? }`）：用掉欠你的小（300）與中（1,500）人情，面額加起來要 ≥ 這一車的價（不找零）；人情數量讀衍生數值 `favor_small`／`favor_mid`；價錢不乘 1.5。付現金晶片：每樣東西 ×`cash_mult`（1.5，報價多一步 `platform`）。

## 暫定

- 自己的診所折扣只算診所治療與重創手術；cyberware、bodywork 的診所價不動。
- 以機代酬由機率決定（接之前看得到簡報的報酬欄，但玩家不能選）；「現金報酬 ≥ 標售價一半」用 fixer 給的 `reward` 判斷。
- 黑市拍賣只有一位對手；對手預算與回應都是固定亂數。
- 黑市後門與追蹤器、鑑定不做（trade 沒有二手與鑑定機制）。
- 洗錢的「自己的店面」只用固定上限（home 沒有給營收的查詢）、不觸發稽查事件。
- 人情的面額與月台市現金倍率寫在 `trade_rule.platform`。

## 實作時和上面不同的地方（完工時補記，皆為暫定）

- **多次出價的數字**：起手價 ＝ 起標價 ×（1 − `max_discount`）（等於原本交涉壓到底的價），一階 `bid_step` × 起標價；對手的預算是起標價 × [`rival_cap_min`（0.8）, `rival_cap_max`（1.3）]（不是 1.2～2.0 倍）：這樣加價是一場真的賭，預算低的對手早退出、可以撿到比交涉更便宜的價，預算高的對手會把價追到比一口價更貴。出過價之後買不再交涉（`buyDraft` 照喊的價）；沒出過價照舊（一口價起標價、可以交涉）。`max_rounds` 的下限是 1（0 讓拍賣永遠無法出價，載入時擋）。
- **以機代酬**：`mech_grant` 沒有 `registered` 欄位，給的是 `where: 'yard'`、`overhauled: true`（已大修的整台、連核心、落在整備坑）。
- **帶夥伴顧店**：夥伴不領薪（店的錢只算主角）；`data.with` 放在 `shop.partner` 拍子裡（`workShift` 的報告用自訂拍子，沒有 `outcome.data`）。
- **洗錢**：預設的五個據點都寫在 `DEFAULT_TRADE_RULES.launder`（資料同值，`tests/data/M2-data-rules` 要求預設與資料相等）；自己的店面固定 10,000；`state.ext.trade.laundered` 的週數可以是負的（第一個週一之前），讀回時不能丟掉。
- **內容沒有補**：資料裡沒有加黑市店、月台市店、洗錢店的內容（只有規則與 schema，內容是暫定示意）；黑市後門與追蹤器、鑑定、AI 的當日優惠都沒做。
- **月台市**：貨架的現金價在 `ShelfRow.price_cash`（`price` 是付人情的面額價）；付人情的這一車不能同時賣東西。

## 驗收

`engine/tests/pending/M7-economy-gaps.test.ts` 全過後搬到 `engine/tests/features/M7-economy-gaps.test.ts`；不變式 1660～1679（dev/invariants.md）；`npx tsc --noEmit` 的錯誤只剩別人的；`tests/core/layers.test.ts` 過；`python3 tools/docs/check.py` 0 問題。
