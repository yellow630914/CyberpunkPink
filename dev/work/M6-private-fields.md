# M6-private-fields：私處的大小、類型、細節

使用者 2026-12-03。設計書：CHARACTER 1.2 節「私處的欄位」（值暫定）、1.1 節「身體」最後一列。交給 cpp-feature；可以改 `engine/src/features/creation/`（model、index、lookBody 或新檔）、`engine/tests/features/M6-private-fields.test.ts`（新）、dev/invariants.md。不改核心。

- `look.private` 收 `{ vulva?: { size?, shape? }, penis?: { size?, shape? }, detail?, text? }`（使用者 2026-12-03 更正：TS 一律男跨女、照陰莖；扶他兩組都有）（舊存檔的 `look.private` 若是舊格式——選的詞條＋自由輸入——讀成 `{ detail, text }`，舊詞條不在新清單時放進 `text` 前面，不丟字）。
- 依性別有哪幾組：女性只有 `vulva`；男性、男娘、TS 只有 `penis`；扶他兩組都有。寫了不屬於那個性別的組、或值不在清單裡：建角擋下並說原因（「女性沒有陰莖那一組。」「陰蒂的大小沒有「巨」這個選項。」）。值存中文詞（照 CHARACTER 1.2 節）。`detail` 一張共用清單。`text` 照 `look.body` 的 `_text` 規則（原樣、上限 60 字截斷並提醒）。
- 內容篩選關掉「身體的私密描寫」（`intimate_body`）時整份不寫（照現行 look.private 的處理）。
- `creationLook(...)` 給畫面用的選項：`private: { groups: [{ key: 'penis'|'vulva', name, size: [...], shape: [...] }], detail: [...] }`，`groups` 依草稿的性別（扶他兩組，陰莖在前；沒有性別時給女性）。
- 組字：私處一句「大小、類型、細節。」接在 look.body 的描寫之後，只進成人分頁與成人場景的資料（照現行 look.private 的去處）。
- 不做：NPC 生成時抽私處（之後）、`body_step` 改私處、條件讀私處。
- 驗收：五種性別各一條收得下（扶他兩組都收）、錯性別的值擋下、篩選關掉不寫、舊格式讀得回來、組字。回報設計書要拿掉的 ⚠。
