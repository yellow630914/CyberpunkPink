# M7-skill-net-data
- 交給：cpp-data
- 目標：把測試夾具裡已經逐筆翻好的技能欄搬進正式資料（engine/data/rules/abilities.json、paths.json），先接上槍手與掮客的內海欄、輿論欄、共鳴；再把其餘六棵樹（改造師、機師、潛網者、名媛、主播、偶像）整棵搬進來，讓建角能選八棵樹。
- 規格出處：docs/content/SKILL_TREES.md（八棵樹各 27 個技能、5 個共鳴，各技能的現實、內海、輿論三欄）；dev/work/skill-gaps.md（D6 盤點、使用者 2026-12-05 對擋、代理、全城欠我三個技能的改設計裁決）；docs/systems/SKILLS.md 1.3、1.9、1.10 節。
- 翻譯的來源（照原樣轉寫，不改數值、不補沒寫的）：
  - 內海欄與樹的定義：engine/tests/fixtures/skills/{gunner,broker,medic,netrunner,pilot,socialite,streamer,idol}.ts（M3-skill-net-a、M3-skill-net-b；每筆有 status done／approx／none 與說明）。
  - 現實欄：改造師、名媛取自 engine/tests/features/M1b-skill-medic.test.ts、M1b-skill-social.test.ts 檔內的假資料；機師取自 engine/tests/fixtures/skills/pilot_meat.ts（M7-drone-tree 合成的版本）；潛網者沒有任何已翻好的現實欄，保留 pending 並抄 SKILL_TREES 原文；主播、偶像在現實沒有效果（domains.meat 是 none），是 null。
  - 輿論欄：名媛、掮客、主播、偶像取自夾具 socialite.ts、broker.ts、streamer.ts、idol.ts 的 *_OPINION 與 *_RESONANCE（M5-skill-opinion-a、M5-skill-opinion-b）。
  - 日常、預備、stats：夾具的 daily、prep、stats 與 medicM4()（M4-abilities-m4）的戰地手術現實欄。
- 可以改的路徑：engine/data/（abilities.json、paths.json、index.ts 的出處表、schemas/ability.json）、engine/tests/（data、features 的夾具與驗收測試）、dev/、docs/。
- 不可以做的事：不改 engine/src（另一位架構師在做 M7-engine-followups）；不改數值、不補設計書沒寫的東西；規格看不懂、矛盾或缺的值不猜，保留 pending 並回報；平衡在另一個工作階段做。
- 搬法：
  1. 一筆技能的 `use`：夾具寫在 `use.net` 的搬成照戰場分的 `{ meat, net, opinion }`；原本直接寫的（現實）放進 `use.meat`。
  2. `net` 欄：夾具 status 是 done 或 approx 的照夾具的寫法搬；none 保留 `{ pending: true, text }`（原文）。
  3. `opinion` 欄：同上，`use.opinion` 與 `daily` 一起搬。
  4. 共鳴：槍手 3、4（夾具的 effect.mods）；掮客 2（tags_any 含 remote_call）；掮客 4 寫在共鳴的 `opinion.mods`（open_hand）並拿掉 effect.pending；掮客 1（名冊容量）、5（輔助面與派工擲骰）引擎缺接口，保留 pending。其餘六棵樹的共鳴照夾具。
  5. id 用夾具的語意 id（sk_<樹>_<名字>，D2 已同意）。
- 三個使用者改設計的技能（2026-12-05；SKILL_TREES 已改）：
  - 擋 `sk_fixer_block` 內海：和現實欄同寫法，`trigger { on: hit, who: ally, if: wound }`、`react { no_wound: true }`；內海的破損聽 wound（netcombat/jam.ts），重創被改成一般的命中就不發 wound。花 1 個小人情、每場 2 次。測試證明內海裡不破損。
  - 代理 `sk_fixer_proxy` 內海：三選一（買情報、租守衛程式、回填 RAM），價錢暫時統一等級×300 C$（夾具做法）。**三選一各自的價錢（×300、×400、×200）要等 `choose[]` 能各寫花費才寫得出來。** 買情報只做「敵方下一次攻擊的命中 −2」（近似成敵方每個單位在自己的下一個回合命中 −2）；「這一場敵方全部單位的狀態攤開」沒有對應的效果，沒寫。目標寫 ally（現實欄也是 ally；引擎要求 meat、net 兩欄的目標種類一樣），所以內海只能指隊友、不能指自己。
  - 全城欠我 `sk_fixer_city_owes_me` 內海：開戰時用（use.net.first_round）；`picks` a、b、`choose` elite／minions、`branch needs { rank, tag: lace }`、`status lose_turn`（和現實欄同一招，只打蕾絲）；`net.trace −15`。
- 驗收測試：
  - engine/tests/data/M7-skill-net-data.test.ts（正式資料和夾具是同一份、保留 pending 的清單釘死、八棵樹 216 筆、共鳴）。
  - 擴充：engine/tests/features/M3-skill-net-b.test.ts（擋不破損、代理三選一、全城欠我）。
  - 改寫斷言：tests/data/M1-data-abilities.test.ts（八棵樹）、tests/data/M2-data-rules.test.ts（增援的內海欄不再是 pending）。
- 完成時回報：搬了幾欄、保留 pending 的清單與原因、引擎端要補的接口、測試結果、需要使用者或架構師決定的事。
