# 0gs：正式包的設施種類整筆蓋掉規則包，少了功能欄

- 狀態：做完（2026-12-11），待總指揮驗收與重建 `pack.json`；不 commit。
- 來源：`dev/待修清單.md` 0gs；`dev/work/0gb-consumables.md` 第六節第 1 點；做法參考 `dev/work/0di-arena-facility-type.md`。
- 規格出處：DATA 1.2.1（設施種類可蓋）、DATA 12（設施種類欄位）；SITES 16（設施總表）；DOWNTIME 2.3、3.3、3.5；CHARACTER 1.4；LEWD_SYSTEM 4；MEDIA 3、4.3a。

## 一、規則包與正式包每個欄位的完整差異

比對 `engine/data/rules/facility_types.json`（48 種）與 `engine/packs/base/pack.json` 的 `facility_type`（46 種），逐種逐欄。

**正式包少的欄位（15 個欄位、12 種設施）**——和工單列的一樣，沒有多出來的：

| 設施種類 | 缺的欄位（規則包的值） |
|---|---|
| `gun_shop`、`cyber_shop`、`apparel_shop` | `craft: { by: 'shop' }` |
| `apparel_shop` | `dye: true` |
| `fan_stall` | `craft: { by: 'doujin' }`、`unreg_desk: { faction: 'doujin' }` |
| `tuning_clinic` | `tuning: { install: true, quiet_room: true }` |
| `sanatorium` | `therapy: { kind: 'counsel' }`、`bodywork: {}` |
| `mission` | `therapy: { kind: 'retreat', favor: { faction: 'bare', min: 20 } }` |
| `aid_clinic` | `detox: { favor: { faction: 'honey', min: 30 } }` |
| `pod_shop` | `sleep: { rate: 0.2, cost: 10 }` |
| `hotel` | `sleep: { rate: 0.25, cost: 20 }` |
| `studio` | `edit: true` |
| `theater` | `stage: { size: 'theater' }` |

**其他差異（不是欄位缺漏，沒動）：**

- `clinic.functions`：規則包 `[heal, modify, rest, sell, train]`，正式包多一個 `work`（SITES 16.2 診所列寫了「打工（縫縫診所）」）。正式包照規格，是對的。
- 規則包有、正式包整筆沒有的種類：`clinic_unlicensed`、`clinic_black`（0gb 已記為暫定全部當 `clinic`，要分得改街區設施的種類）、`construct_store`。種類不是欄位，這張單不補整筆；`construct_store` 是新發現，SITES 16 沒有這一列，要不要補是設計決定。
- 正式包有、規則包沒有的種類：`clam_stall`（0cr 內海）。
- `name`：兩邊本來就不同（正式包照 SITES），不比。
- `hours`、`map`、`staff`、`reef_chart`、`dive`、`arena`、`clinic`、`sleep`（診所）：正式包有、已照 SITES，兩邊沒有缺。

## 二、修法與理由：選 (a)

新增 `tools/import/facility_carry.py`（在 build_all 裡接在 `facility_rooms.py` 之後）：讀規則包同 id 的那一筆，**把正式包這一筆沒有的欄位原樣補上**。

為什麼選 (a)，不選 (b)：

1. 規則包這十五個值本來就是照規格寫的，能逐項對回設計書（旅館 25%／20、潛艙店隔間 20%／10 晚：DOWNTIME 2.3；戒斷療程蜜糖會好感 30：DOWNTIME 3.5；斷線靜修素體教好感 20：DOWNTIME 3.3；療養院 `bodywork: {}`：DATA 12；其餘是引擎讀的「這間有這項服務」的旗標，形狀來自引擎欄位表）。選 (a) 值只有一份，不會兩處不一致；選 (b) 要在 SITES 16 的功能欄手抄一次同樣的值，之後改一邊忘了另一邊就分岔。
2. 0di 和 0gb 用的是 (b)，是因為當時規格裡沒有這些值、要先落在設計書；這張單的欄位多半連設計書都只有一句「有這項服務」，沒有可以抄的值。
3. 正式包以後新增設施種類時，規則包有的功能欄會自動帶過來，不用每次補一張單。

做法的限制（避免帶來不想要的東西）：

- 只補**缺的鍵**，正式包這一筆已經有的（含 `functions`、0gb 的 `clinic`／`sleep`、0di 的 `arena`）一個字不動。
- 不碰 `id`、`name`、`functions`、`hours`、`map`、`staff`、`reef_chart`、`dive`（別的步驟照 SITES 寫的；設計書沒寫就是沒有）。
- 補上的筆再過一次 `facility_type` 欄位表；沒過就整批不寫（hold）。
- 出處：每個補上的欄位記在該筆 `facility_type.src.json` 的 `extra[欄位]`：`doc` 是規則包檔、`section` 寫「規則包 <id>.<欄位>；對應規格：…」、`line` 是規則包檔裡那一種的行號。
- 重跑相同：先拿掉上一次帶來的欄位再補（`facility_rooms` 重跑會把自己的欄位排到最後，這裡跟著重排）。`tools/import/tests/test_0r5.py` 的 `test_same_twice` 順序跟著補上這一步。
- 規則包有、正式包整筆沒有的種類在 `out/facility_carry.unresolved.json` 記一條（`whole-type-missing`，不 hold）。

## 三、改了什麼（檔案）

- `tools/import/facility_carry.py`（新）。
- `tools/import/build_all.py`：STEPS 在 `facility_rooms.py` 後加 `facility_carry.py`。
- `tools/import/tests/test_0gs.py`（新，8 條）；`tools/import/tests/test_0r5.py`（重跑測試的步驟順序加 `facility_carry`）。
- `engine/tests/features/0gs-facility-fields.test.ts`（新，3 條）。
- 沒改引擎程式、設計書、`pack.json`、`out/`。

## 四、pack 差異

隔離複本（`tar` 主工作區、不含 `.git` 與 `node_modules`，到 scratchpad 的 `c/`），在複本跑完整 `python3 -I tools/import/build_all.py`，和主工作區現有 `pack.json` 逐筆比對：

- **`facility_type`：12 種改了（46 種中其餘 34 種逐筆相同）**，全是補欄位，沒有任何既有欄位被改：`aid_clinic`＋`detox`；`apparel_shop`＋`craft`、`dye`；`cyber_shop`＋`craft`；`fan_stall`＋`craft`、`unreg_desk`；`gun_shop`＋`craft`；`hotel`＋`sleep`；`mission`＋`therapy`；`pod_shop`＋`sleep`；`sanatorium`＋`therapy`、`bodywork`；`studio`＋`edit`；`theater`＋`stage`；`tuning_clinic`＋`tuning`。（共 15 個欄位，值見第一節。）
- `quest`：`org_pleasure` 一筆不同。**不是這張單**：是主工作區未提交的 `docs/content/QUESTS.md`（0gi 驗證中）與現有 `pack.json` 的差，重建時會一起進包。
- 其他種類零差異（0gb 提到的 `event`／`npc` 差異這次沒有）。

## 五、驗證

- 複本重建後：`tools/import` 全套 `python3 -I -m unittest discover -s tests`：1164 個全過（含新的 `test_0gs` 8 條、`test_0gb`、`test_0r5`）。
- 複本重建後：`engine` 的 `0gs-facility-fields.test.ts` 與 `0gb-consumables.test.ts`：13 個全過。
- 主工作區（`pack.json` 還沒重建）：`0gs-facility-fields.test.ts` 的三條都紅，是預期的，重建後轉綠。同理主工作區 `out/` 沒重建，`test_0gb` 有幾條會讀 `out/` 而紅（和這張單無關，0gb 已記）。
- `python3 tools/docs/check.py`：0 個問題（沒改 docs）。`npm run -s layers`：通過（退出碼 0）。`npx tsc --noEmit`：src 0 錯；共 35 個錯誤全在別人的 `tests/`（例如 `tests/shell/0ds-*`、`0ec-*`），沒有一個和 0gs 的檔案有關。

## 六、不變式

- 3036：正式包每一種設施種類的功能欄至少包含規則包同 id 的功能欄（`hours`、`map`、`staff`、`reef_chart`、`dive`、`id`、`name`、`functions` 除外，那幾個由 SITES 轉）；在旅館與潛艙店能睡一晚，在服飾店能代染。（`tools/import/tests/test_0gs.py`、`engine/tests/features/0gs-facility-fields.test.ts`）

## 七、沒做、要總指揮決定的

1. **`construct_store`、`clinic_unlicensed`、`clinic_black` 整種沒進正式包**（見第一節）。`construct_store` 目前沒有任何 SITES 列；要補得先在 SITES 16 加一列。
2. 欄位值「規格只寫有這項服務、值來自引擎」的有：`craft.by`、`dye`、`unreg_desk.faction`、`tuning`、`therapy.kind: counsel`、`edit`、`stage.size`。我沒有在設計書補這些值的寫法（照工單「不補沒寫的東西」）；若要讓設計書也有一份，在 SITES 16 的功能欄補寫法即可，`facility_carry.py` 不用改（正式包自己有的欄位優先，值要一致）。
3. 0gb 說的「灰色、黑診所分種類」不在這張單。

## 給測試 session 的確切步驟

先確認版本含這張單，且重建後的 `engine/packs/base/pack.json` 裡 `facility_type` 的 `hotel` 有 `sleep`、`apparel_shop` 有 `dye`。用「建議」建角、AI 可關。

1. **旅館能睡**：蜂巢出身 → 蜂巢西棟（b_hive_west）→ 走進「膠囊旅館「繭」」（F1）。預期睡覺的選項有「睡在設施（膠囊旅館「繭」）」，回復 25%、20 一晚，現金或帳戶付得起就能選；睡下去錢少 20。再去歌舞伎 42 番的旅館坡（愛情旅館群、無人櫃檯的商務旅館）、鏽帶東門外的廉價旅社各試一次，都有同樣的睡處。
2. **潛艙店隔間能睡**：蜂巢西棟的潛艙店（b_hive_west F2）。預期睡覺選項有「睡在設施」，20%、10 一晚。
3. **服飾店能染色**：櫻町劇場通的「周邊商場」（b_sakuramachi_theater F3）、歌舞伎 42 番上城段的精品店（b_kabuki42_upper F6）、玻璃岸的高級訂製店。背包先放一件可染色的衣物 → 站進店，開裝備的染色：預期可選「店家代染」並報價；到天井市場的桃子屋（非服飾店）就沒有代染。
4. **其他服務各看一眼**（站進去，右欄列得出對應項目）：槍店、義體店、服飾店、同人攤的「代工／製作」；同人攤的同人委託台（`unreg_desk`，週六夜市）；調校診所（歌舞伎 42 番中城段・北）的調校與靜室；療養院（玻璃岸）的心理治療與身體療程；鏽帶的傳教所斷線靜修（素體教好感 20 以上）；互助診所（中城段・南）的戒斷療程（蜜糖會好感 30 以上免費）；片場（下城段）的剪輯；劇場的舞台。哪一項右欄還是「沒有可以用的服務」，記進 `dev/待修清單.md`，並寫明設施 id 與種類。
