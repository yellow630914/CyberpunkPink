// 測試的分類（0do；dev/test-harness.md 第 8 節）：describe 層級的標記，寫法 describe('…', { tags: ['code'] }, () => …)。
// 整檔的分類在 dev/tests-index.json（node ../tools/tests/kinds.mjs 查與檢查）；整檔照主要的那一類，只有另一類的那幾段才標。
// vitest 的 strictTags 預設開著：只能用這裡定義的標記。四份設定（主套件、pending、long、bench）都帶，測試檔搬來搬去照樣認得。
export const KIND_TAGS = [
  { name: 'business', description: '業務：遊戲規則、內容資料與玩家看得到的行為（照設計書）' },
  { name: 'code', description: '程式：分層、型別與欄位表、存檔與重播的格式、核心接縫、快取與效能、工具、轉換器、服務商的串接' },
]
