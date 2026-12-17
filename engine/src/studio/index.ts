// studio（ADR 0024 D1、Q7）：世界編輯器與 AI 工坊的純函式。
// 分層：只 import core 與 shell；引擎的其他地方（core、features、shell）不 import 它（testkit/layers.ts 的規則 studio）。不碰瀏覽器、不 import 套件。
// cpp-feature 可以寫這裡（M7-studio-*）；欄位表的驗證器與讀取（schema/）是核心定的格式，改它找 cpp-architect。
export * from './schema'
// 世界編輯器的引擎那一半（M7-studio-world）：清單、空白與複製、檢查、用在哪、搜尋、差異、匯入匯出
export * from './world'
// AI 工坊的引擎那一半（M7-studio-prompts）：預覽、三方比較、變數字典、靜態檢查
export * from './prompts'
// SillyTavern 的預設與世界書的匯入（M7-st-import）：只轉換、不執行
export * from './st'
// 任務設計師的引擎那一半（不用工具版；dev/adr/0125；QD-2）：切目錄、組任務線、整條檢查與回送、三個階段的編排
export * from './designer'
